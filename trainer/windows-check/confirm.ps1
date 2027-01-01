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
private delegate bool Window(System.IntPtr hwnd, System.IntPtr arg);
[System.Runtime.InteropServices.DllImport("user32.dll")]
private static extern bool EnumWindows(Window visit, System.IntPtr arg);
[System.Runtime.InteropServices.DllImport("user32.dll")]
private static extern int GetWindowThreadProcessId(System.IntPtr hwnd, out int pid);
[System.Runtime.InteropServices.DllImport("user32.dll")]
private static extern bool IsWindowVisible(System.IntPtr hwnd);
public static System.IntPtr[] Visible(int game) {
    var found = new System.Collections.Generic.List<System.IntPtr>();
    EnumWindows(delegate(System.IntPtr hwnd, System.IntPtr arg) {
        int owner;
        GetWindowThreadProcessId(hwnd, out owner);
        if (owner == game && IsWindowVisible(hwnd)) found.Add(hwnd);
        return true;
    }, System.IntPtr.Zero);
    return found.ToArray();
}
'@
$end = [DateTime]::UtcNow.AddSeconds(25)
$seen = @{}
do {
    foreach ($handle in [InstalledTest.GameWindow]::Visible($GameId)) {
        $window = [System.Windows.Automation.AutomationElement]::FromHandle($handle)
        if ($window.Current.ProcessId -ne $GameId) { throw 'Wrong process for the dialog' }
        $reported = $seen.ContainsKey($handle)
        $seen[$handle] = $true
        if (-not $reported) { Write-Output "Window $($window.Current.ClassName) $($window.Current.Name)" }
        if ($window.Current.Name -ne 'Обновление Slotcar Training' -and $window.Current.ClassName -ne '#32770') { continue }
        $controls = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
        $expected = "Установить версию $env:TARGET с GitHub и перезапустить тренажёр?"
        $matchesVersion = @($controls | Where-Object { $_.Current.Name -eq $expected }).Count -gt 0
        foreach ($control in $controls) {
            if (-not $reported) { Write-Output "$($control.Current.ClassName) $($control.Current.Name)" }
            if ($control.Current.ControlType -ne [System.Windows.Automation.ControlType]::Button) { continue }
            if ($control.Current.Name.Replace('&','') -ne 'Обновить') { continue }
            if (-not $matchesVersion -and $window.Current.Name -ne 'Обновление Slotcar Training') { continue }
            $control.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
            Write-Output 'Accepted the in-game Windows confirmation'
            exit 0
        }
    }
    Start-Sleep -Milliseconds 250
} until ([DateTime]::UtcNow -gt $end)
Write-Output "Main window title $((Get-Process -Id $GameId).MainWindowTitle)"
throw 'No update confirmation for this game window'
