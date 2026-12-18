<#
.SYNOPSIS
    Run the LLM Cache & Tiered Model Router suite (routing, prefix audit, cost simulation).
.DESCRIPTION
    Chay bo cong cu toi uu chi phi LLM API: dinh tuyen model phan tang, kiem tra Prompt Cache va mo phong chi phi batch.
    Executes model_router.py, cache_prefix_auditor.ts, and batch_cost_simulator.js on target templates.
.PARAMETER BatchFile
    Path to the batch workload JSON file.
.PARAMETER PromptFile
    Path to the prompt messages JSON file.
.PARAMETER PythonExe
    Path or command name for Python 3.12+.
#>
[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [string]$BatchFile = "",

    [Parameter(Position = 1)]
    [string]$PromptFile = "",

    [string]$PythonExe = "python"
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $ScriptDir

if ([string]::IsNullOrWhiteSpace($BatchFile)) {
    $BatchFile = Join-Path $RepoRoot "templates\sample-workload-batch.json"
}
if ([string]::IsNullOrWhiteSpace($PromptFile)) {
    $PromptFile = Join-Path $RepoRoot "templates\sample-prompt-messages.json"
}

Write-Host "=== 1. Tiered Model Routing ===" -ForegroundColor Cyan
& $PythonExe (Join-Path $ScriptDir "model_router.py") --input $BatchFile
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`n=== 2. Prompt Cache Prefix Audit ===" -ForegroundColor Cyan
& node (Join-Path $ScriptDir "cache_prefix_auditor.ts") --input $PromptFile
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`n=== 3. Batch Cost Simulation ===" -ForegroundColor Cyan
& node (Join-Path $ScriptDir "batch_cost_simulator.js") --input $BatchFile
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
