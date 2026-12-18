#!/usr/bin/env node
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

interface PromptMessage {
  role: string;
  name?: string;
  content: string;
  cache_control?: { type: string };
}

interface PromptPayload {
  workload_name?: string;
  messages: PromptMessage[];
}

interface BreakerFinding {
  messageIndex: number;
  role: string;
  name: string;
  category: string;
  match: string;
  severity: "HIGH" | "MEDIUM";
  reason: string;
}

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));

const BREAKER_RULES: Array<{
  category: string;
  regex: RegExp;
  severity: "HIGH" | "MEDIUM";
  reason: string;
}> = [
  {
    category: "ISO_TIMESTAMP",
    regex: /\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/,
    severity: "HIGH",
    reason: "Per-request timestamp in prefix invalidates 100% of downstream KV cache.",
  },
  {
    category: "UUID_V4",
    regex: /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/i,
    severity: "HIGH",
    reason: "Random UUID in early message breaks byte-exact prefix matching.",
  },
  {
    category: "SESSION_OR_TRACE_ID",
    regex: /\b(?:sess|req|trace|run)_(?=[a-zA-Z0-9_-]*\d)[a-zA-Z0-9_-]{6,}\b/,
    severity: "HIGH",
    reason: "Ephemeral session/trace ID should move to the final Dynamic Query block.",
  },
  {
    category: "TEMPLATE_VARIABLE",
    regex: /\{\{[a-zA-Z0-9_.]+\}\}|\$\{[a-zA-Z0-9_.]+\}/,
    severity: "MEDIUM",
    reason: "Dynamic template placeholder before static docs causes per-user cache misses.",
  },
];

function classifyZone(msg: PromptMessage, index: number, total: number): string {
  const isLast = index === total - 1;
  const hasCacheControl = Boolean(msg.cache_control);
  if (msg.role === "system" && !hasCacheControl && index === 0) {
    return "Static Prefix";
  }
  if (hasCacheControl || (msg.role === "system" && !isLast)) {
    return "Cached Docs";
  }
  return "Dynamic Query";
}

function auditMessages(payload: PromptPayload): {
  workload: string;
  findings: BreakerFinding[];
  recommendedOrder: string[];
  cacheEfficiencyEstimate: string;
} {
  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  const findings: BreakerFinding[] = [];

  messages.forEach((msg, idx) => {
    const isFinalMessage = idx === messages.length - 1;
    if (isFinalMessage && msg.role === "user") {
      return; // Dynamic variables are expected in the final user query
    }
    for (const rule of BREAKER_RULES) {
      const hit = msg.content.match(rule.regex);
      if (hit) {
        findings.push({
          messageIndex: idx,
          role: msg.role,
          name: msg.name ?? `msg_${idx}`,
          category: rule.category,
          match: hit[0],
          severity: rule.severity,
          reason: rule.reason,
        });
      }
    }
  });

  const hasEarlyDynamic = findings.some((f) => f.messageIndex === 0);
  const recommendedOrder = [
    "1. Static Prefix: Immutable system policy, output schema, and tool definitions (no timestamps/IDs)",
    "2. Cached Docs: Repository files, API manuals, and few-shot examples with cache_control breakpoint",
    "3. Dynamic Query: Session ID, timestamp, user variables, and current request at the tail",
  ];

  const cacheEfficiencyEstimate = hasEarlyDynamic
    ? "0% - 10% (CRITICAL: index 0 cache breaker invalidates entire prefix)"
    : findings.length > 0
      ? "35% - 60% (DEGRADED: mid-prefix dynamic tokens reduce cache hit depth)"
      : "85% - 95% (OPTIMAL: Static Prefix -> Cached Docs -> Dynamic Query)";

  return {
    workload: payload.workload_name ?? "unnamed-prompt",
    findings,
    recommendedOrder,
    cacheEfficiencyEstimate,
  };
}

function parseArgs(argv: string[]): { inputPath: string; json: boolean } {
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
    inputPath = path.resolve(SCRIPT_DIR, "..", "templates", "sample-prompt-messages.json");
  }
  return { inputPath, json };
}

function main(): void {
  const { inputPath, json } = parseArgs(process.argv.slice(2));
  const raw = readFileSync(path.resolve(inputPath), "utf8");
  const payload = JSON.parse(raw) as PromptPayload;
  const report = auditMessages(payload);

  if (json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log(`Prompt Cache Prefix Audit: ${report.workload}`);
  console.log(`Estimated Cache Hit Rate: ${report.cacheEfficiencyEstimate}`);
  console.log("-".repeat(78));
  if (report.findings.length === 0) {
    console.log("PASS: No prompt cache breakers detected in static prefix or cached docs.");
  } else {
    console.log(`FOUND ${report.findings.length} CACHE BREAKER(S):`);
    for (const f of report.findings) {
      console.log(
        `  [${f.severity}] msg[${f.messageIndex}] (${f.role}:${f.name}) ${f.category} -> "${f.match}"`
      );
      console.log(`         ${f.reason}`);
    }
  }
  console.log("-".repeat(78));
  console.log("Recommended Ordering (Static Prefix -> Cached Docs -> Dynamic Query):");
  for (const step of report.recommendedOrder) {
    console.log(`  ${step}`);
  }
}

main();
