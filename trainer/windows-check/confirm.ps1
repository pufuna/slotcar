param([int]$GameId)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $GameId -le 0) { throw 'Expected an isolated Windows test' }
$exe = Join-Path $env:LOCALAPPDATA 'Programs\Slotcar Training\app\Slotcar.exe'
if ((Get-Process -Id $GameId).Path -ne $exe) { throw 'Unrecognised game process' }
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
# Owned dialogs can be nested below their owner in Windows UI Automation.
# Locate this game's exact top-level dialog, then check its process ID.
Add-Type -Name GameWindow -Namespace InstalledTest -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll", CharSet=System.Runtime.InteropServices.CharSet.Unicode)]
public static extern System.IntPtr FindWindow(string className, string title);
'@
$end = [DateTime]::UtcNow.AddSeconds(25)
$reported = $false
do {
    $handle = [InstalledTest.GameWindow]::FindWindow($null,'Обновление Slotcar Training')
    if ($handle -ne [IntPtr]::Zero) {
        $window = [System.Windows.Automation.AutomationElement]::FromHandle($handle)
        if ($window.Current.ProcessId -ne $GameId) { throw 'Wrong process for the dialog' }
        $controls = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
        foreach ($control in $controls) {
            if (-not $reported) { Write-Output "$($control.Current.ClassName) $($control.Current.Name)" }
            if ($control.Current.ControlType -ne [System.Windows.Automation.ControlType]::Button) { continue }
            if ($control.Current.Name.Replace('&','') -ne 'Обновить') { continue }
            $control.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
            Write-Output 'Accepted the in-game Windows confirmation'
            exit 0
        }
        $reported = $true
    }
    Start-Sleep -Milliseconds 250
} until ([DateTime]::UtcNow -gt $end)
Write-Output "Main window title $((Get-Process -Id $GameId).MainWindowTitle)"
throw 'No update confirmation for this game window'
