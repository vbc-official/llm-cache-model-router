# Tiered Model Routing Matrix

## 3-Tier Cost & Complexity Architecture
Routing every request to a flagship reasoning model (`pro/opus`) wastes 60-85% of API budget on routine extraction, formatting, and single-file edits.

| Tier | Model Profile | Input $/1M | Cached Input $/1M | Output $/1M | Score Range | Ideal Workloads |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **Tier 1** | `flash-lite/haiku` | \$0.10 | \$0.01 | \$0.40 | 0 - 34 | JSON/CSV extraction, formatting, translation, classification, boilerplate |
| **Tier 2** | `flash/sonnet` | \$0.80 | \$0.08 | \$3.20 | 35 - 69 | Single/multi-file feature code, unit tests, bug fixes, API integration |
| **Tier 3** | `pro/opus` | \$5.00 | \$0.50 | \$25.00 | 70 - 100 | Distributed architecture, security audits, formal math/proofs, large refactors |

## Complexity Scoring Signals (`scripts/model_router.py`)
- **High-Complexity Signals (+18 to +30 pts)**:
  - `architecture`, `distributed`, `microservice`, `concurrency`, `threat model`
  - `security`, `oauth`, `cryptographic`, `hmac`, `vulnerability`, `audit`
  - `math`, `proof`, `algorithm`, `optimization`, `multi-file`, `refactor`
- **Mid-Complexity Signals (+8 to +15 pts)**:
  - `implement`, `debug`, `middleware`, `controller`, `unit test`, `integration`, `migration`
- **Low-Complexity Signals (-10 to -20 pts)**:
  - `extract`, `format`, `csv`, `json`, `boilerplate`, `normalize`, `classify`, `changelog`, `summarize`
- **Structural Multipliers**:
  - `files_touched >= 5`: +18 pts (`>= 2`: +8 pts)
  - `input_tokens >= 25000`: +12 pts (`>= 10000`: +5 pts)

## Combined Savings Formula
$$\text{Total Cost} = \frac{T_{\text{uncached}} \cdot P_{\text{in}} + T_{\text{cached}} \cdot P_{\text{cache}} + T_{\text{out}} \cdot P_{\text{out}}}{10^6}$$
Combining Tiered Routing (sending 50-70% of volume to Tier 1/2) with 90% Prompt Cache hits on static prefixes typically yields **60-85% total USD reduction** compared to uncached `pro/opus`.
