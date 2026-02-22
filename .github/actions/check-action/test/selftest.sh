#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ACTION_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
RUN_SCRIPT="${ACTION_DIR}/run.sh"

TMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/bloktor-check-action-selftest-XXXXXX")"
MOCK_BIN="${TMP_ROOT}/mock-bin"
mkdir -p "${MOCK_BIN}"

cleanup() {
  if [[ "${KEEP_TMP:-0}" == "1" ]]; then
    echo "Keeping temp directory: ${TMP_ROOT}" >&2
    return
  fi

  rm -rf "${TMP_ROOT}"
}
trap cleanup EXIT

cat > "${MOCK_BIN}/npm" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail

command=""
format=""
command_fail_on=""
while [[ $# -gt 0 ]]; do
  if [[ "$1" == "bloktor" ]]; then
    command="${2:-}"
    shift 2
    continue
  fi
  if [[ "$1" == "--format" ]]; then
    format="${2:-}"
    shift 2
    continue
  fi
  if [[ "$1" == "--fail-on" ]]; then
    command_fail_on="${2:-}"
    shift 2
    continue
  fi
  shift
done

if [[ -z "${command}" ]]; then
  echo "mock npm: missing bloktor command" >&2
  exit 99
fi

if [[ -z "${format}" ]]; then
  echo "mock npm: missing --format" >&2
  exit 99
fi

if [[ -n "${MOCK_NPM_LOG:-}" ]]; then
  mkdir -p "$(dirname "${MOCK_NPM_LOG}")"
  echo "${command}|${format}|${command_fail_on}" >>"${MOCK_NPM_LOG}"
fi

counts="${MOCK_COUNTS:-0,0,0}"
IFS=',' read -r errors warns infos <<<"${counts}"

if [[ "${command}" == "diagnose" && "${format}" != "json" ]]; then
  echo "mock npm: diagnose supports only json in this test harness" >&2
  exit 96
fi

case "${format}" in
  json)
    if [[ "${command}" == "diagnose" ]]; then
      total=$((errors + warns + infos))
      printf '{"counts":{"error":%s,"warn":%s,"info":%s},"summary":{"errors":%s,"warnings":%s,"info":%s,"total":%s},"score":{"score":81,"label":"good"},"findings":[{"ruleId":"bloktor/mock","severity":"warn","message":"Mock diagnosis finding"}],"failOn":"%s","exitCode":0}\n' \
        "${errors}" "${warns}" "${infos}" "${errors}" "${warns}" "${infos}" "${total}" "${command_fail_on:-none}"
    else
      printf '{"counts":{"error":%s,"warn":%s,"info":%s},"findings":[]}\n' "${errors}" "${warns}" "${infos}"
    fi
    exit "${MOCK_STATUS_JSON:-0}"
    ;;
  markdown)
    printf '# Bloktor Report\n\n- Errors: %s\n- Warnings: %s\n- Info: %s\n' "${errors}" "${warns}" "${infos}"
    exit "${MOCK_STATUS_MARKDOWN:-0}"
    ;;
  sarif)
    printf '{"version":"2.1.0","runs":[]}\n'
    exit "${MOCK_STATUS_SARIF:-0}"
    ;;
  *)
    echo "mock npm: unsupported format ${format}" >&2
    exit 98
    ;;
esac
EOF

cat > "${MOCK_BIN}/gh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail

if [[ "${1:-}" != "api" ]]; then
  echo "mock gh: only 'api' is supported" >&2
  exit 97
fi

shift

method="GET"
args=()
has_form="false"
body_file=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --method)
      method="${2:-GET}"
      shift 2
      ;;
    -F)
      has_form="true"
      if [[ "${2:-}" == body=@* ]]; then
        body_file="${2#body=@}"
      fi
      shift 2
      ;;
    *)
      args+=("$1")
      shift
      ;;
  esac
done

endpoint="${args[0]:-}"
if [[ "${method}" == "GET" && "${has_form}" == "true" ]]; then
  method="POST"
fi
log_path="${GH_MOCK_LOG:-/tmp/gh-mock.log}"
mkdir -p "$(dirname "${log_path}")"
echo "${method} ${endpoint}" >>"${log_path}"

if [[ -n "${GH_MOCK_BODY_OUT:-}" && -n "${body_file}" && -f "${body_file}" ]]; then
  cp "${body_file}" "${GH_MOCK_BODY_OUT}"
fi

if [[ "${endpoint}" == *"/comments?per_page=100" ]]; then
  if [[ "${GH_MOCK_EXISTING_COMMENT:-false}" == "true" ]]; then
    printf '[{"id":42,"body":"<!-- bloktor-check-action --> previous"}]\n'
  else
    printf '[]\n'
  fi
  exit 0
fi

printf '{}\n'
exit 0
EOF

chmod +x "${MOCK_BIN}/npm" "${MOCK_BIN}/gh"

ACTION_PATH_ENV="${ACTION_DIR}"
ORIGINAL_PATH="${PATH}"

assert_contains() {
  local file="$1"
  local pattern="$2"
  if ! grep -qE "${pattern}" "${file}"; then
    echo "Assertion failed: expected '${pattern}' in ${file}" >&2
    exit 1
  fi
}

assert_not_contains() {
  local file="$1"
  local pattern="$2"
  if grep -qE "${pattern}" "${file}"; then
    echo "Assertion failed: expected '${pattern}' to be absent from ${file}" >&2
    exit 1
  fi
}

run_case() {
  local name="$1"
  local expected_status="$2"
  local mode="$3"
  local fail_on="$4"
  local counts="$5"
  local comment="$6"
  local existing_comment="$7"

  local case_dir="${TMP_ROOT}/${name}"
  mkdir -p "${case_dir}/tmp"

  local event_json="${case_dir}/event.json"
  cat >"${event_json}" <<'EOF'
{"pull_request":{"number":123}}
EOF

  local output_file="${case_dir}/github-output.txt"
  local summary_file="${case_dir}/summary.md"
  local gh_log="${case_dir}/gh.log"
  local json_report="${case_dir}/report.json"
  local markdown_report="${case_dir}/report.md"
  local sarif_report="${case_dir}/report.sarif"
  local comment_body="${case_dir}/comment-body.md"
  local npm_log="${case_dir}/npm.log"

  export PATH="${MOCK_BIN}:${ORIGINAL_PATH}"
  export GITHUB_ACTION_PATH="${ACTION_PATH_ENV}"
  export RUNNER_TEMP="${case_dir}/tmp"
  export GITHUB_OUTPUT="${output_file}"
  export GITHUB_STEP_SUMMARY="${summary_file}"
  export GITHUB_EVENT_NAME="pull_request"
  export GITHUB_EVENT_PATH="${event_json}"
  export GITHUB_REPOSITORY="acme/bloktor"
  export GH_TOKEN="test-token"

  export INPUT_SPACE="123"
  export INPUT_TOKEN="token-xyz"
  export INPUT_MODE="${mode}"
  export INPUT_CONFIG=""
  export INPUT_REGION=""
  export INPUT_FAIL_ON="${fail_on}"
  export INPUT_COMMENT="${comment}"
  export INPUT_PACKAGE="bloktor@mock"
  export INPUT_JSON_REPORT="${json_report}"
  export INPUT_MARKDOWN_REPORT="${markdown_report}"
  export INPUT_SARIF_REPORT="${sarif_report}"
  export INPUT_EXTRA_ARGS=""

  export MOCK_COUNTS="${counts}"
  export MOCK_STATUS_JSON="0"
  export MOCK_STATUS_MARKDOWN="0"
  export MOCK_STATUS_SARIF="0"
  export GH_MOCK_LOG="${gh_log}"
  export GH_MOCK_EXISTING_COMMENT="${existing_comment}"
  export GH_MOCK_BODY_OUT="${comment_body}"
  export MOCK_NPM_LOG="${npm_log}"

  set +e
  bash "${RUN_SCRIPT}" >"${case_dir}/stdout.log" 2>"${case_dir}/stderr.log"
  local status=$?
  set -e

  if [[ "${status}" -ne "${expected_status}" ]]; then
    echo "Case '${name}' failed: expected status ${expected_status}, got ${status}" >&2
    cat "${case_dir}/stderr.log" >&2 || true
    exit 1
  fi

  assert_contains "${output_file}" '^error-count='
  assert_contains "${output_file}" '^warning-count='
  assert_contains "${output_file}" '^info-count='
  assert_contains "${output_file}" '^total-findings='
  assert_contains "${output_file}" '^exit-code='

  [[ -s "${json_report}" ]] || { echo "Missing json report for case '${name}'" >&2; exit 1; }
  [[ -s "${markdown_report}" ]] || { echo "Missing markdown report for case '${name}'" >&2; exit 1; }
  [[ -s "${sarif_report}" ]] || { echo "Missing sarif report for case '${name}'" >&2; exit 1; }
  [[ -s "${npm_log}" ]] || { echo "Missing npm call log for case '${name}'" >&2; exit 1; }

  assert_contains "${summary_file}" "^## Bloktor "
  assert_contains "${summary_file}" "^- Mode: ${mode}$"
  assert_contains "${markdown_report}" "^# Bloktor "

  if [[ "${mode}" == "check" ]]; then
    assert_contains "${npm_log}" '^check\|json\|$'
    assert_contains "${npm_log}" '^check\|markdown\|$'
    assert_contains "${npm_log}" '^check\|sarif\|$'
  else
    assert_contains "${npm_log}" "^diagnose\\|json\\|${fail_on}$"
    assert_not_contains "${npm_log}" '^diagnose\|markdown\|'
    assert_not_contains "${npm_log}" '^diagnose\|sarif\|'
    assert_contains "${markdown_report}" '^# Bloktor Diagnose Report'
    assert_contains "${sarif_report}" '"name": "bloktor-diagnose"'
  fi

  if [[ "${comment}" == "true" ]]; then
    [[ -s "${comment_body}" ]] || { echo "Missing comment body for case '${name}'" >&2; exit 1; }
    assert_contains "${comment_body}" '<!-- bloktor-check-action -->'
    if [[ "${mode}" == "check" ]]; then
      assert_contains "${comment_body}" '^# Bloktor Report'
    else
      assert_contains "${comment_body}" '^# Bloktor Diagnose Report'
    fi
    assert_contains "${comment_body}" '_Generated by bloktor/check-action_'
  fi
}

run_case "check_fail_on_none_allows_findings" "0" "check" "none" "1,2,3" "false" "false"
run_case "check_fail_on_error_blocks_errors" "1" "check" "error" "1,0,0" "false" "false"
run_case "check_fail_on_warning_blocks_warnings" "1" "check" "warning" "0,1,0" "false" "false"
run_case "check_fail_on_warning_clean" "0" "check" "warning" "0,0,0" "false" "false"
run_case "check_comment_updates_existing" "0" "check" "none" "0,0,0" "true" "true"
run_case "check_comment_creates_new" "0" "check" "none" "0,0,0" "true" "false"
run_case "diagnose_fail_on_none_allows_findings" "0" "diagnose" "none" "1,2,3" "false" "false"
run_case "diagnose_fail_on_error_blocks_errors" "1" "diagnose" "error" "1,0,0" "false" "false"
run_case "diagnose_comment_creates_new" "0" "diagnose" "none" "0,0,0" "true" "false"

assert_contains "${TMP_ROOT}/check_comment_updates_existing/gh.log" 'GET repos/acme/bloktor/issues/123/comments\?per_page=100'
assert_contains "${TMP_ROOT}/check_comment_updates_existing/gh.log" 'PATCH repos/acme/bloktor/issues/comments/42'
assert_contains "${TMP_ROOT}/check_comment_creates_new/gh.log" 'GET repos/acme/bloktor/issues/123/comments\?per_page=100'
assert_contains "${TMP_ROOT}/check_comment_creates_new/gh.log" 'POST repos/acme/bloktor/issues/123/comments$'
assert_contains "${TMP_ROOT}/diagnose_comment_creates_new/gh.log" 'GET repos/acme/bloktor/issues/123/comments\?per_page=100'
assert_contains "${TMP_ROOT}/diagnose_comment_creates_new/gh.log" 'POST repos/acme/bloktor/issues/123/comments$'

# invalid fail-on returns 2 and exits before report generation
INVALID_DIR="${TMP_ROOT}/invalid_fail_on"
mkdir -p "${INVALID_DIR}/tmp"
export PATH="${MOCK_BIN}:${ORIGINAL_PATH}"
export RUNNER_TEMP="${INVALID_DIR}/tmp"
export GITHUB_OUTPUT="${INVALID_DIR}/github-output.txt"
export GITHUB_STEP_SUMMARY="${INVALID_DIR}/summary.md"
export GITHUB_EVENT_NAME="pull_request"
export GITHUB_EVENT_PATH="${INVALID_DIR}/event.json"
printf '{"pull_request":{"number":1}}\n' >"${GITHUB_EVENT_PATH}"
export GITHUB_REPOSITORY="acme/bloktor"
export GH_TOKEN="test-token"

export INPUT_SPACE="123"
export INPUT_TOKEN="token-xyz"
export INPUT_MODE="check"
export INPUT_CONFIG=""
export INPUT_REGION=""
export INPUT_FAIL_ON="invalid-value"
export INPUT_COMMENT="false"
export INPUT_PACKAGE="bloktor@mock"
export INPUT_JSON_REPORT="${INVALID_DIR}/report.json"
export INPUT_MARKDOWN_REPORT="${INVALID_DIR}/report.md"
export INPUT_SARIF_REPORT="${INVALID_DIR}/report.sarif"
export INPUT_EXTRA_ARGS=""

set +e
bash "${RUN_SCRIPT}" >"${INVALID_DIR}/stdout.log" 2>"${INVALID_DIR}/stderr.log"
INVALID_STATUS=$?
set -e

if [[ "${INVALID_STATUS}" -ne 2 ]]; then
  echo "Invalid fail-on case expected status 2, got ${INVALID_STATUS}" >&2
  exit 1
fi

assert_contains "${INVALID_DIR}/stderr.log" 'Invalid fail-on value'

# invalid mode returns 2 and exits before report generation
INVALID_MODE_DIR="${TMP_ROOT}/invalid_mode"
mkdir -p "${INVALID_MODE_DIR}/tmp"
export PATH="${MOCK_BIN}:${ORIGINAL_PATH}"
export RUNNER_TEMP="${INVALID_MODE_DIR}/tmp"
export GITHUB_OUTPUT="${INVALID_MODE_DIR}/github-output.txt"
export GITHUB_STEP_SUMMARY="${INVALID_MODE_DIR}/summary.md"
export GITHUB_EVENT_NAME="pull_request"
export GITHUB_EVENT_PATH="${INVALID_MODE_DIR}/event.json"
printf '{"pull_request":{"number":1}}\n' >"${GITHUB_EVENT_PATH}"
export GITHUB_REPOSITORY="acme/bloktor"
export GH_TOKEN="test-token"

export INPUT_SPACE="123"
export INPUT_TOKEN="token-xyz"
export INPUT_MODE="wrong"
export INPUT_CONFIG=""
export INPUT_REGION=""
export INPUT_FAIL_ON="error"
export INPUT_COMMENT="false"
export INPUT_PACKAGE="bloktor@mock"
export INPUT_JSON_REPORT="${INVALID_MODE_DIR}/report.json"
export INPUT_MARKDOWN_REPORT="${INVALID_MODE_DIR}/report.md"
export INPUT_SARIF_REPORT="${INVALID_MODE_DIR}/report.sarif"
export INPUT_EXTRA_ARGS=""

set +e
bash "${RUN_SCRIPT}" >"${INVALID_MODE_DIR}/stdout.log" 2>"${INVALID_MODE_DIR}/stderr.log"
INVALID_MODE_STATUS=$?
set -e

if [[ "${INVALID_MODE_STATUS}" -ne 2 ]]; then
  echo "Invalid mode case expected status 2, got ${INVALID_MODE_STATUS}" >&2
  exit 1
fi

assert_contains "${INVALID_MODE_DIR}/stderr.log" 'Invalid mode value'

echo "check-action selftests passed."
