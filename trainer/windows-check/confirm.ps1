param([int]$GameId)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $GameId -le 0) { throw 'Expected an isolated Windows test' }
$exe = Join-Path $env:LOCALAPPDATA 'Programs\Slotcar Training\app\Slotcar.exe'
if ((Get-Process -Id $GameId).Path -ne $exe) { throw 'Unrecognised game process' }
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$root = [System.Windows.Automation.AutomationElement]::RootElement
$type = [System.Windows.Automation.AutomationElement]
$process = New-Object System.Windows.Automation.PropertyCondition($type::ProcessIdProperty,$GameId)
$name = New-Object System.Windows.Automation.PropertyCondition($type::NameProperty,'Обновить')
$tree = [System.Windows.Automation.TreeScope]
$end = [DateTime]::UtcNow.AddSeconds(35)
do {
    foreach ($window in $root.FindAll($tree::Children,$process)) {
        if ($window.Current.Name -ne 'Обновление Slotcar Training') { continue }
        $button = $window.FindFirst($tree::Descendants,$name)
        if ($null -eq $button) { continue }
        $button.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
        Write-Output 'Accepted the in-game Windows confirmation'
        exit 0
    }
    Start-Sleep -Milliseconds 250
} until ([DateTime]::UtcNow -gt $end)
throw 'No update confirmation for this game window'
