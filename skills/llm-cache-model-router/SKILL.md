---
name: llm-cache-model-router
description: Use when optimizing LLM API costs by routing tasks across tiered models (flash-lite/haiku, flash/sonnet, pro/opus), auditing prompt message arrays for KV cache breakers, or simulating batch token and USD savings. | Kích hoạt khi cần tối ưu 60-85% chi phí LLM API bằng định tuyến model phân tầng, kiểm tra lỗi phá vỡ Prompt Cache trong mảng messages hoặc mô phỏng chi phí batch.
---

> **Language Rule / Quy tắc ngôn ngữ:** Respond in the same language as the user's request (English or Vietnamese). Keep model tier identifiers (`flash-lite/haiku`, `flash/sonnet`, `pro/opus`) and CLI commands exact.

# LLM Cache & Tiered Model Router

Save **60-85% LLM API spend** by combining complexity-based **Tiered Model Routing** with **Prompt Cache Prefix Ordering** (`Static Prefix -> Cached Docs -> Dynamic Query`).

## Core Capabilities

1. **Tiered Model Routing (`scripts/model_router.py`)**
   - Scores task complexity (0-100) using architectural, security, math, and multi-file signals versus formatting, extraction, and boilerplate signals.
   - Routes to:
     - **Tier 1 (`flash-lite/haiku`)**: score 0-34 (extraction, formatting, classification, boilerplate).
     - **Tier 2 (`flash/sonnet`)**: score 35-69 (feature implementation, unit tests, bug fixes).
     - **Tier 3 (`pro/opus`)**: score 70-100 (distributed architecture, security audits, formal proofs, large multi-file refactors).
2. **Prompt Cache Prefix Auditing (`scripts/cache_prefix_auditor.ts`)**
   - Scans `messages` arrays for **Prompt Cache breakers** (ISO timestamps, UUIDs, `sess_`/`req_`/`trace_` IDs, `{{var}}`/`${var}` placeholders) appearing before static system instructions or cached docs.
   - Enforces canonical 3-zone ordering: `Static Prefix -> Cached Docs -> Dynamic Query`.
3. **Batch Cost Simulation (`scripts/batch_cost_simulator.js`)**
   - Calculates baseline uncached flagship (`pro/opus`) cost vs tiered routing + 90% prompt cache hit savings across a batch workload.

## Standard Workflow

1. **Audit Prompt Prefixes** before deploying or scaling a prompt template:
   ```bash
   node scripts/cache_prefix_auditor.ts --input templates/sample-prompt-messages.json
   ```
   Move any flagged timestamps, session IDs, or user variables from Zone 1/2 to the final Zone 3 user message.
2. **Route & Score Workloads** to verify tier assignments:
   ```bash
   python scripts/model_router.py --input templates/sample-workload-batch.json
   ```
3. **Simulate Batch Savings** to quantify USD reduction:
   ```bash
   node scripts/batch_cost_simulator.js --input templates/sample-workload-batch.json
   ```

## Reference Guides

- [Prompt Caching Architecture](references/prompt-caching-architecture.md)
- [Tiered Model Routing Matrix](references/tiered-model-routing-matrix.md)
