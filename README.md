# LLM Cache & Tiered Model Router

**Save 60-85% LLM API spend with deterministic Tiered Model Routing and Prompt Cache Prefix Ordering.**  
**Tiết kiệm 60-85% chi phí LLM API nhờ định tuyến model phân tầng và tối ưu thứ tự Prompt Cache.**

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](LICENSE)
[![Python 3.12+](https://img.shields.io/badge/Python-3.12%2B-blue.svg)](scripts/model_router.py)
[![Node.js 26+ ESM](https://img.shields.io/badge/Node.js-26%2B%20ESM-green.svg)](scripts/cache_prefix_auditor.ts)

---

## Overview | Tổng quan

Sending every prompt to a flagship reasoning model (`pro/opus`) with uncached dynamic prefixes burns 60-85% of your AI API budget unnecessarily. `llm-cache-model-router` provides a zero-dependency toolkit to:

1. **Score & Route Tasks (`scripts/model_router.py`)**: Classify tasks by complexity (`architecture`, `security`, `multi-file`, `math` vs `formatting`, `extraction`, `boilerplate`) into 3 cost tiers (`flash-lite/haiku`, `flash/sonnet`, `pro/opus`).
2. **Audit Prompt Cache Breakers (`scripts/cache_prefix_auditor.ts`)**: Detect timestamps, UUIDs, session IDs, and dynamic user variables placed before static system prompts or docs, enforcing `Static Prefix -> Cached Docs -> Dynamic Query`.
3. **Simulate Batch Cost Savings (`scripts/batch_cost_simulator.js`)**: Compare uncached single-flagship spend against tiered routing + 90% prompt cache hits.

Việc gửi mọi tác vụ lên model cao cấp nhất (`pro/opus`) kèm tiền tố prompt bị phá cache gây lãng phí 60-85% ngân sách API. Bộ công cụ `llm-cache-model-router` giúp phân tầng độ phức tạp tác vụ, phát hiện sớm các biến động làm gãy Prompt Cache và mô phỏng chính xác chi phí USD tiết kiệm được.

---

## 3-Tier Model Routing Matrix | Ma trận định tuyến 3 tầng

| Tier | Model Profile | Input / 1M | Cached Input / 1M | Output / 1M | Complexity Score | Best For |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **Tier 1** | `flash-lite/haiku` | \$0.10 | \$0.01 | \$0.40 | 0 - 34 | JSON/CSV extraction, formatting, classification, boilerplate |
| **Tier 2** | `flash/sonnet` | \$0.80 | \$0.08 | \$3.20 | 35 - 69 | Feature code, unit tests, bug fixes, API integration |
| **Tier 3** | `pro/opus` | \$5.00 | \$0.50 | \$25.00 | 70 - 100 | Distributed architecture, security audits, formal math/proofs |

---

## Prompt Cache Prefix Ordering | Thứ tự tiền tố Prompt Cache

```text
[1. Static Prefix]  Immutable system policy, schemas, tool definitions (0 dynamic tokens)
        |
        v
[2. Cached Docs]    Shared codebase files, API manuals + cache_control breakpoint
        |
        v
[3. Dynamic Query]  Timestamp, session ID, user variables, and current request at tail
```

Moving a single timestamp or UUID from index 0 to Zone 3 restores **85-95% KV cache hit rates** on Zones 1 and 2.

---

## Quick Start | Bắt đầu nhanh

### 1. Tiered Model Routing (Python 3.12 stdlib)
```bash
python scripts/model_router.py --input templates/sample-workload-batch.json
python scripts/model_router.py --task "Audit OAuth2 PKCE and HMAC-SHA256 verification" --files 6
```

### 2. Prompt Cache Prefix Audit (Node 26 Type-Stripping ESM)
```bash
node scripts/cache_prefix_auditor.ts --input templates/sample-prompt-messages.json
```

### 3. Batch Cost Simulation (Node.js)
```bash
node scripts/batch_cost_simulator.js --input templates/sample-workload-batch.json
```

### 4. End-to-End Runners
- **POSIX / Linux / macOS**: `bash scripts/run_router.sh`
- **Windows PowerShell**: `./scripts/Invoke-ModelRouter.ps1`

---

## Repository Structure | Cấu trúc thư mục

- `scripts/model_router.py` - Complexity scorer & 3-tier cost router
- `scripts/cache_prefix_auditor.ts` - Prompt message cache-breaker auditor (Node 26 ESM)
- `scripts/batch_cost_simulator.js` - Batch token & USD savings simulator
- `scripts/run_router.sh` & `scripts/Invoke-ModelRouter.ps1` - Cross-platform runners
- `references/prompt-caching-architecture.md` - 3-zone KV cache architecture guide
- `references/tiered-model-routing-matrix.md` - Pricing, scoring signals, and formulas
- `templates/sample-prompt-messages.json` - Sample prompt payload with cache breakers
- `templates/sample-workload-batch.json` - Sample 8-task engineering/ops batch

---

## License

MIT License (c) 2026 VBC
