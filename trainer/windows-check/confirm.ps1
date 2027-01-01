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
// CCCommandLink does not implement UI Automation InvokePattern.
// TDM_CLICK_BUTTON targets one control in one Windows TaskDialog.
// Electron 45.7.0 shell/browser/ui/message_box_win.cc uses 100 + index
// for custom buttons. Verify both visible labels and their order below.
[System.Runtime.InteropServices.DllImport("user32.dll")]
private static extern bool PostMessage(System.IntPtr hwnd, int message, System.IntPtr id, System.IntPtr extra);
public static bool ClickUpdate(System.IntPtr dialog) {
    return PostMessage(dialog, 0x0400 + 102, new System.IntPtr(100), System.IntPtr.Zero);
}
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
        if ($window.Current.Name -ne 'Обновление Slotcar Training' -or $window.Current.ClassName -ne '#32770') { continue }
        $controls = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
        $expected = "Установить версию $env:TARGET с GitHub и перезапустить тренажёр?"
        $matchesVersion = @($controls | Where-Object { $_.Current.Name -eq $expected }).Count -gt 0
        $links = @($controls | Where-Object { $_.Current.ClassName -eq 'CCCommandLink' })
        if (-not $matchesVersion -or $links.Count -ne 2) { continue }
        if ($links[0].Current.Name -ne 'Обновить' -or $links[1].Current.Name -ne 'Отмена') { throw 'Unexpected confirmation actions' }
        if (-not $links[0].Current.IsEnabled -or $links[0].Current.IsOffscreen) { continue }
        if (-not [InstalledTest.GameWindow]::ClickUpdate($handle)) { throw 'Could not click the update button' }
        Start-Sleep -Seconds 1
        if ([InstalledTest.GameWindow]::Visible($GameId) -contains $handle) { throw 'The confirmation did not close' }
        Write-Output 'Accepted the in-game Windows confirmation'
        exit 0
    }
    Start-Sleep -Milliseconds 250
} until ([DateTime]::UtcNow -gt $end)
Write-Output "Main window title $((Get-Process -Id $GameId).MainWindowTitle)"
throw 'No update confirmation for this game window'
