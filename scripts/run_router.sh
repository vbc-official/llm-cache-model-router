#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

BATCH_FILE="${1:-${REPO_ROOT}/templates/sample-workload-batch.json}"
PROMPT_FILE="${2:-${REPO_ROOT}/templates/sample-prompt-messages.json}"

PYTHON_BIN="${PYTHON_BIN:-python3}"
if ! command -v "${PYTHON_BIN}" >/dev/null 2>&1; then
  PYTHON_BIN="python"
fi

echo "=== 1. Tiered Model Routing ==="
"${PYTHON_BIN}" "${SCRIPT_DIR}/model_router.py" --input "${BATCH_FILE}"

echo ""
echo "=== 2. Prompt Cache Prefix Audit ==="
node "${SCRIPT_DIR}/cache_prefix_auditor.ts" --input "${PROMPT_FILE}"

echo ""
echo "=== 3. Batch Cost Simulation ==="
node "${SCRIPT_DIR}/batch_cost_simulator.js" --input "${BATCH_FILE}"
