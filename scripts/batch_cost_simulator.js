#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const TIER_PRICING = {
  "flash-lite/haiku": { tier: "Tier 1", inPerM: 0.10, cachePerM: 0.01, outPerM: 0.40 },
  "flash/sonnet": { tier: "Tier 2", inPerM: 0.80, cachePerM: 0.08, outPerM: 3.20 },
  "pro/opus": { tier: "Tier 3", inPerM: 5.00, cachePerM: 0.50, outPerM: 25.00 },
};

const HIGH_KW = [
  "architecture", "distributed", "microservice", "concurrency", "threat model",
  "security", "oauth", "cryptographic", "hmac", "audit", "vulnerability",
  "math", "proof", "multi-file", "refactor", "idempotent",
];
const MID_KW = [
  "implement", "debug", "middleware", "controller", "unit test",
  "integration", "hydration", "responsive", "migration",
];
const LOW_KW = [
  "extract", "format", "csv", "json", "boilerplate", "normalize",
  "classify", "changelog", "release notes", "summarize", "jsdoc",
];

function classifyTask(taskText, inputTokens, filesTouched) {
  const lower = String(taskText || "").toLowerCase();
  let score = 22;
  for (const kw of HIGH_KW) {
    if (lower.includes(kw)) score += 22;
  }
  let midTotal = 0;
  for (const kw of MID_KW) {
    if (lower.includes(kw)) midTotal += 12;
  }
  score += Math.min(midTotal, 26);

  for (const kw of LOW_KW) {
    if (lower.includes(kw)) score -= 14;
  }
  if (filesTouched >= 5) score += 16;
  else if (filesTouched >= 2) score += 6;

  if (inputTokens >= 25000) score += 10;
  else if (inputTokens >= 10000) score += 4;

  score = Math.max(0, Math.min(100, score));
  if (score < 35) return "flash-lite/haiku";
  if (score < 70) return "flash/sonnet";
  return "pro/opus";
}

function calcCost(pricing, inputTokens, outputTokens, cacheableRatio, cacheHitRate) {
  const cachedTokens = inputTokens * cacheableRatio * cacheHitRate;
  const uncachedTokens = Math.max(0, inputTokens - cachedTokens);
  return (
    (uncachedTokens * pricing.inPerM +
      cachedTokens * pricing.cachePerM +
      outputTokens * pricing.outPerM) /
    1_000_000
  );
}

function parseArgs(argv) {
  let inputPath = "";
  let json = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--json") {
      json = true;
    } else if ((arg === "--input" || arg === "-i") && argv[i + 1]) {
      inputPath = argv[i + 1];
      i += 1;
    } else if (!arg.startsWith("-") && !inputPath) {
      inputPath = arg;
    }
  }
  if (!inputPath) {
    inputPath = path.resolve(__dirname, "..", "templates", "sample-workload-batch.json");
  }
  return { inputPath, json };
}

function main() {
  const { inputPath, json } = parseArgs(process.argv.slice(2));
  const payload = JSON.parse(fs.readFileSync(path.resolve(inputPath), "utf8"));
  const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];
  const cacheHitRate = typeof payload.cache_hit_rate === "number" ? payload.cache_hit_rate : 0.9;
  const baseModel = TIER_PRICING[payload.baseline_model] ? payload.baseline_model : "pro/opus";
  const basePricing = TIER_PRICING[baseModel];

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCachedTokens = 0;
  let baselineUsd = 0;
  let routedOnlyUsd = 0;
  let routedCachedUsd = 0;

  const tierCounts = { "flash-lite/haiku": 0, "flash/sonnet": 0, "pro/opus": 0 };

  for (const t of tasks) {
    const inTok = Number(t.input_tokens || 8000);
    const outTok = Number(t.output_tokens || 1500);
    const cacheRatio = typeof t.cacheable_ratio === "number" ? t.cacheable_ratio : 0.8;
    const files = Number(t.files_touched || 1);

    const model = classifyTask(t.task, inTok, files);
    tierCounts[model] += 1;
    const pricing = TIER_PRICING[model];

    totalInputTokens += inTok;
    totalOutputTokens += outTok;
    totalCachedTokens += Math.round(inTok * cacheRatio * cacheHitRate);

    baselineUsd += calcCost(basePricing, inTok, outTok, 0, 0);
    routedOnlyUsd += calcCost(pricing, inTok, outTok, 0, 0);
    routedCachedUsd += calcCost(pricing, inTok, outTok, cacheRatio, cacheHitRate);
  }

  const savingsPct = baselineUsd > 0 ? ((baselineUsd - routedCachedUsd) / baselineUsd) * 100 : 0;
  const summary = {
    batch_name: payload.batch_name || "unnamed-batch",
    task_count: tasks.length,
    cache_hit_rate: cacheHitRate,
    total_input_tokens: totalInputTokens,
    total_cached_input_tokens: totalCachedTokens,
    total_output_tokens: totalOutputTokens,
    tier_distribution: tierCounts,
    baseline_flagship_usd: Number(baselineUsd.toFixed(6)),
    routed_only_usd: Number(routedOnlyUsd.toFixed(6)),
    routed_plus_cache_usd: Number(routedCachedUsd.toFixed(6)),
    total_savings_pct: Number(savingsPct.toFixed(2)),
  };

  if (json) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  console.log(`Batch Cost Simulation: ${summary.batch_name} (${summary.task_count} tasks)`);
  console.log(
    `Tokens -> Input: ${summary.total_input_tokens.toLocaleString()} | Cached: ${summary.total_cached_input_tokens.toLocaleString()} | Output: ${summary.total_output_tokens.toLocaleString()}`
  );
  console.log(
    `Tier Split -> Tier1(flash-lite/haiku): ${tierCounts["flash-lite/haiku"]}, Tier2(flash/sonnet): ${tierCounts["flash/sonnet"]}, Tier3(pro/opus): ${tierCounts["pro/opus"]}`
  );
  console.log("-".repeat(72));
  console.log(`Baseline (${baseModel}, uncached):     $${summary.baseline_flagship_usd.toFixed(5)}`);
  console.log(`Tiered Routing Only:                   $${summary.routed_only_usd.toFixed(5)}`);
  console.log(
    `Tiered Routing + ${(cacheHitRate * 100).toFixed(0)}% Cache Hit:     $${summary.routed_plus_cache_usd.toFixed(5)} (${summary.total_savings_pct.toFixed(2)}% saved)`
  );
}

main();
