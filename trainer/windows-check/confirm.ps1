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
[System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Sequential)]
private struct Point {public int X,Y;}
[System.Runtime.InteropServices.DllImport("user32.dll")]
private static extern System.IntPtr WindowFromPoint(Point pt);
[System.Runtime.InteropServices.DllImport("user32.dll")]
private static extern System.IntPtr GetAncestor(System.IntPtr hwnd, int flags);
[System.Runtime.InteropServices.DllImport("user32.dll")]
private static extern bool ScreenToClient(System.IntPtr hwnd, ref Point pt);
[System.Runtime.InteropServices.DllImport("user32.dll")]
private static extern bool PostMessage(System.IntPtr hwnd, int message, System.IntPtr key, System.IntPtr coords);
// DirectUI command links can expose their bounds but no InvokePattern.
// Deliver a click solely to the window within the verified game dialog.
public static void Click(System.IntPtr dialog, int x, int y) {
    var p = new Point { X=x, Y=y };
    var child = WindowFromPoint(p);
    if (child == System.IntPtr.Zero || GetAncestor(child, 2) != dialog || !ScreenToClient(child, ref p))
        throw new System.Exception("The command link is not within the update dialog");
    var coords = new System.IntPtr((p.Y << 16) | p.X);
    if (!PostMessage(child, 0x0201, new System.IntPtr(1), coords) ||
        !PostMessage(child, 0x0202, System.IntPtr.Zero, coords)) throw new System.Exception("Click failed");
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
        foreach ($control in $controls) {
            if (-not $reported) { Write-Output "$($control.Current.ClassName) $($control.Current.Name)" }
            if ($control.Current.ClassName -ne 'CCCommandLink' -and $control.Current.ControlType -ne [System.Windows.Automation.ControlType]::Button) { continue }
            if ($control.Current.Name.Replace('&','') -ne 'Обновить') { continue }
            if (-not $matchesVersion) { continue }
            $box = $control.Current.BoundingRectangle
            if ($box.IsEmpty -or $control.Current.IsOffscreen -or -not $control.Current.IsEnabled) { continue }
            [InstalledTest.GameWindow]::Click($handle,($box.X+$box.Width/2),($box.Y+$box.Height/2))
            Write-Output 'Accepted the in-game Windows confirmation'
            exit 0
        }
    }
    Start-Sleep -Milliseconds 250
} until ([DateTime]::UtcNow -gt $end)
Write-Output "Main window title $((Get-Process -Id $GameId).MainWindowTitle)"
throw 'No update confirmation for this game window'
