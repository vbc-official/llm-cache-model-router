# Prompt Caching Architecture & Prefix Ordering

## Why Prefix Ordering Matters
LLM providers (Anthropic Claude, Google Gemini, OpenAI) cache the key-value (KV) attention state of identical prompt **prefixes** from byte 0 onward. If a single dynamic character (such as a timestamp, UUID, request ID, or user profile variable) appears at index 0 of the `system` prompt, **100% of the remaining system instructions, tool schemas, and reference documents miss the cache**.

## Canonical 3-Zone Ordering (`Static Prefix -> Cached Docs -> Dynamic Query`)
1. **Zone 1: Static Prefix (`system`)**
   - Immutable role definition, output format rules, and tool/function declarations.
   - Zero runtime timestamps, random IDs, or per-user variables.
2. **Zone 2: Cached Docs (`system` / `user` context block)**
   - Large, shared repository files, API manuals, or few-shot examples.
   - Mark the end of Zone 2 with provider cache breakpoints (e.g., `cache_control: { "type": "ephemeral" }`).
3. **Zone 3: Dynamic Query (`user` tail)**
   - Per-request timestamp, session ID, user metadata, and the actual prompt/diff.
   - Always placed **last** so Zones 1 and 2 achieve 85-95% cache hit rates.

## Common Cache Breakers Detected by `cache_prefix_auditor.ts`
- **ISO-8601 / Unix Timestamps**: `2026-12-18T03:26:02Z`, `1766028362`
- **UUIDs & Trace IDs**: `550e8400-e29b-41d4-a716-446655440000`, `req_...`, `sess_...`
- **Template Variables**: `{{user_id}}`, `${sessionToken}`, `{current_date}`
- **Non-deterministic Ordering**: Unsorted JSON object keys or shuffled tool lists in Zone 1/2.
