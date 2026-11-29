# Review first. Registers an opt-in, current-user task; no admin escalation.
# The local Ollama service/model must be installed and running separately.
[CmdletBinding(DefaultParameterSetName="Install")]
param(
  [Parameter(Mandatory=$true,ParameterSetName="Install")][string]$Repo,
  [Parameter(Mandatory=$true,ParameterSetName="Install")][string]$State,
  [Parameter(Mandatory=$true,ParameterSetName="Install")][string]$Policy,
  [Parameter(Mandatory=$true,ParameterSetName="Install")][ValidatePattern('^[a-zA-Z0-9:_.-]+$')][string]$Model,
  [Parameter(ParameterSetName="Install")][ValidateSet("Ollama","Llama")][string]$Backend = "Ollama",
  [Parameter(Mandatory=$true,ParameterSetName="Remove")][switch]$Remove,
  [ValidatePattern('^[a-zA-Z0-9_-]+$')][string]$TaskName = "AV2-Live-QA"
)
$ErrorActionPreference = "Stop"
if ($Remove) {
  Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  return
}
if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
  throw "Task already exists. Remove it explicitly or choose a different name."
}
$runtime = (Resolve-Path (Join-Path $PSScriptRoot "..\av2.py")).Path
$repoFull = (Resolve-Path -LiteralPath $Repo).Path
$policyFull = (Resolve-Path -LiteralPath $Policy).Path
$stateFull = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($State)
$python = (Get-Command python.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
foreach($value in @($runtime,$repoFull,$stateFull,$policyFull)) {
  if($value -match '[\x00-\x1f"]' -or $value.EndsWith('\')) { throw "Unsupported task argument path." }
}
& $python -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 11) else 1)"
if($LASTEXITCODE -ne 0){throw "Python 3.11+ is required."}
$backendFlag = if ($Backend -eq 'Llama') { '--llama' } else { '--ollama' }
$argsText = '"{0}" --repo "{1}" --state "{2}" --policy "{3}" watch {4} "{5}"' -f $runtime,$repoFull,$stateFull,$policyFull,$backendFlag,$Model
$action = New-ScheduledTaskAction -Execute $python -Argument $argsText -WorkingDirectory (Split-Path $runtime)
$identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $identity
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Seconds 0) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $TaskName -Action $action -Principal $principal -Trigger $trigger -Settings $settings | Out-Null
Start-ScheduledTask -TaskName $TaskName
Write-Output "Registered and started $TaskName for this user session. Inspect with av2.py ... status."
