#!/usr/bin/env python3
"""Tiered LLM Model Router & Cost Savings Calculator (Python 3.12 stdlib)."""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class ModelTier:
    name: str
    tier_id: str
    input_per_m: float
    cached_input_per_m: float
    output_per_m: float


TIERS: dict[str, ModelTier] = {
    "flash-lite/haiku": ModelTier(
        name="flash-lite/haiku",
        tier_id="Tier 1",
        input_per_m=0.10,
        cached_input_per_m=0.01,
        output_per_m=0.40,
    ),
    "flash/sonnet": ModelTier(
        name="flash/sonnet",
        tier_id="Tier 2",
        input_per_m=0.80,
        cached_input_per_m=0.08,
        output_per_m=3.20,
    ),
    "pro/opus": ModelTier(
        name="pro/opus",
        tier_id="Tier 3",
        input_per_m=5.00,
        cached_input_per_m=0.50,
        output_per_m=25.00,
    ),
}

HIGH_SIGNALS: dict[str, int] = {
    "architecture": 26,
    "distributed": 24,
    "microservice": 20,
    "concurrency": 22,
    "threat model": 24,
    "security": 22,
    "oauth": 20,
    "cryptographic": 24,
    "hmac": 20,
    "audit": 18,
    "vulnerability": 22,
    "math": 22,
    "proof": 24,
    "multi-file": 18,
    "refactor": 18,
    "idempotent": 18,
}

MID_SIGNALS: dict[str, int] = {
    "implement": 14,
    "debug": 14,
    "middleware": 14,
    "controller": 12,
    "unit test": 12,
    "integration": 14,
    "hydration": 14,
    "responsive": 10,
    "migration": 12,
}

LOW_SIGNALS: dict[str, int] = {
    "extract": -14,
    "format": -16,
    "csv": -14,
    "json": -10,
    "boilerplate": -16,
    "normalize": -14,
    "classify": -14,
    "changelog": -14,
    "release notes": -14,
    "summarize": -10,
    "jsdoc": -12,
}


def score_task(
    task_text: str,
    input_tokens: int = 8000,
    files_touched: int = 1,
) -> tuple[int, list[str]]:
    """Score task complexity on a 0-100 scale and return matched signals."""
    lowered = task_text.lower()
    score = 22  # neutral baseline
    reasons: list[str] = []

    for kw, weight in HIGH_SIGNALS.items():
        if re.search(rf"\b{re.escape(kw)}\b", lowered):
            score += weight
            reasons.append(f"+{weight}:{kw}")

    mid_total = 0
    for kw, weight in MID_SIGNALS.items():
        if re.search(rf"\b{re.escape(kw)}\b", lowered):
            mid_total += weight
            reasons.append(f"+{weight}:{kw}")
    score += min(mid_total, 26)

    for kw, weight in LOW_SIGNALS.items():
        if re.search(rf"\b{re.escape(kw)}\b", lowered):
            score += weight
            reasons.append(f"{weight}:{kw}")

    if files_touched >= 5:
        score += 16
        reasons.append("+16:files>=5")
    elif files_touched >= 2:
        score += 6
        reasons.append("+6:files>=2")

    if input_tokens >= 25000:
        score += 10
        reasons.append("+10:tokens>=25k")
    elif input_tokens >= 10000:
        score += 4
        reasons.append("+4:tokens>=10k")

    clamped = max(0, min(100, score))
    return clamped, reasons


def select_tier(score: int) -> ModelTier:
    if score < 35:
        return TIERS["flash-lite/haiku"]
    if score < 70:
        return TIERS["flash/sonnet"]
    return TIERS["pro/opus"]


def compute_cost_usd(
    tier: ModelTier,
    input_tokens: int,
    output_tokens: int,
    cacheable_ratio: float = 0.0,
    cache_hit_rate: float = 0.0,
) -> float:
    cached_tokens = input_tokens * cacheable_ratio * cache_hit_rate
    uncached_tokens = max(0.0, input_tokens - cached_tokens)
    cost = (
        (uncached_tokens * tier.input_per_m)
        + (cached_tokens * tier.cached_input_per_m)
        + (output_tokens * tier.output_per_m)
    ) / 1_000_000.0
    return cost


def route_batch(payload: dict[str, Any]) -> dict[str, Any]:
    baseline_name = payload.get("baseline_model", "pro/opus")
    baseline_tier = TIERS.get(baseline_name, TIERS["pro/opus"])
    cache_hit_rate = float(payload.get("cache_hit_rate", 0.9))
    tasks = payload.get("tasks", [])

    results: list[dict[str, Any]] = []
    total_baseline = 0.0
    total_routed_uncached = 0.0
    total_routed_cached = 0.0

    for idx, item in enumerate(tasks, start=1):
        task_id = item.get("id", f"T-{idx:03d}")
        task_desc = str(item.get("task", ""))
        in_tok = int(item.get("input_tokens", 8000))
        out_tok = int(item.get("output_tokens", 1500))
        cache_ratio = float(item.get("cacheable_ratio", 0.8))
        files = int(item.get("files_touched", 1))

        score, reasons = score_task(task_desc, in_tok, files)
        chosen = select_tier(score)

        base_cost = compute_cost_usd(baseline_tier, in_tok, out_tok, 0.0, 0.0)
        routed_uncached = compute_cost_usd(chosen, in_tok, out_tok, 0.0, 0.0)
        routed_cached = compute_cost_usd(chosen, in_tok, out_tok, cache_ratio, cache_hit_rate)

        total_baseline += base_cost
        total_routed_uncached += routed_uncached
        total_routed_cached += routed_cached

        results.append(
            {
                "id": task_id,
                "score": score,
                "tier": chosen.tier_id,
                "model": chosen.name,
                "signals": reasons,
                "baseline_usd": round(base_cost, 6),
                "routed_usd": round(routed_uncached, 6),
                "routed_cached_usd": round(routed_cached, 6),
            }
        )

    savings_routing_only = (
        ((total_baseline - total_routed_uncached) / total_baseline * 100.0)
        if total_baseline > 0
        else 0.0
    )
    savings_combined = (
        ((total_baseline - total_routed_cached) / total_baseline * 100.0)
        if total_baseline > 0
        else 0.0
    )

    return {
        "batch_name": payload.get("batch_name", "unnamed-batch"),
        "baseline_model": baseline_tier.name,
        "cache_hit_rate": cache_hit_rate,
        "task_count": len(results),
        "total_baseline_usd": round(total_baseline, 6),
        "total_routed_usd": round(total_routed_uncached, 6),
        "total_routed_cached_usd": round(total_routed_cached, 6),
        "savings_routing_only_pct": round(savings_routing_only, 2),
        "savings_combined_pct": round(savings_combined, 2),
        "tasks": results,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Tiered LLM Model Router & Cost Savings Calculator"
    )
    parser.add_argument("positional_input", nargs="?", help="Path to workload JSON file")
    parser.add_argument("--input", "-i", dest="input_path", help="Path to workload JSON file")
    parser.add_argument("--task", "-t", help="Single task description to score and route")
    parser.add_argument("--input-tokens", type=int, default=12000, help="Estimated input tokens")
    parser.add_argument("--output-tokens", type=int, default=2000, help="Estimated output tokens")
    parser.add_argument("--files", type=int, default=1, help="Number of files touched")
    parser.add_argument("--json", action="store_true", help="Output JSON instead of table")
    args = parser.parse_args()

    target_file = args.input_path or args.positional_input

    if args.task:
        score, reasons = score_task(args.task, args.input_tokens, args.files)
        tier = select_tier(score)
        base_cost = compute_cost_usd(TIERS["pro/opus"], args.input_tokens, args.output_tokens)
        routed_cost = compute_cost_usd(tier, args.input_tokens, args.output_tokens, 0.8, 0.9)
        pct = ((base_cost - routed_cost) / base_cost * 100.0) if base_cost > 0 else 0.0
        out = {
            "task": args.task,
            "score": score,
            "selected_tier": asdict(tier),
            "signals": reasons,
            "baseline_opus_usd": round(base_cost, 6),
            "routed_cached_usd": round(routed_cost, 6),
            "savings_pct": round(pct, 2),
        }
        print(json.dumps(out, indent=2))
        return 0

    if not target_file:
        parser.error("Provide --input <workload.json> or --task '<description>'")

    path = Path(target_file)
    if not path.is_file():
        print(f"Error: file not found: {path}", file=sys.stderr)
        return 1

    payload = json.loads(path.read_text(encoding="utf-8"))
    report = route_batch(payload)

    if args.json:
        print(json.dumps(report, indent=2))
        return 0

    print(f"Batch: {report['batch_name']} | Baseline: {report['baseline_model']} | Cache Hit: {report['cache_hit_rate'] * 100:.0f}%")
    print("-" * 86)
    print(f"{'ID':<7} {'Score':>5} {'Tier':<7} {'Routed Model':<18} {'Base ($)':>10} {'Routed+Cache ($)':>16}")
    print("-" * 86)
    for row in report["tasks"]:
        print(
            f"{row['id']:<7} {row['score']:>5} {row['tier']:<7} {row['model']:<18} "
            f"{row['baseline_usd']:>10.5f} {row['routed_cached_usd']:>16.5f}"
        )
    print("-" * 86)
    print(f"Total Baseline (Uncached {report['baseline_model']}): ${report['total_baseline_usd']:.5f}")
    print(f"Total Routed Only:                      ${report['total_routed_usd']:.5f} ({report['savings_routing_only_pct']:.2f}% saved)")
    print(f"Total Routed + 90% Cache Hit:           ${report['total_routed_cached_usd']:.5f} ({report['savings_combined_pct']:.2f}% saved)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
