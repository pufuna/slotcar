param([switch]$First)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
    throw 'Only run on an isolated GitHub Windows runner'
}
$base = Join-Path $env:LOCALAPPDATA 'Programs\Slotcar Training'
$exe = Join-Path $base 'app\Slotcar.exe'
$wanted = $env:TARGET
if ($First) {
    if (Test-Path $base) { throw 'Expected a clean runner' }
    $wanted = $env:BASELINE
}
if ($First -or $env:METHOD -eq 'installer') {
    $file = Join-Path $env:RUNNER_TEMP "Slotcar-Training-$wanted.exe"
    $setup = Start-Process -FilePath $file -PassThru
    if (-not $setup.WaitForExit(150000) -or $setup.ExitCode -ne 0) { throw 'Setup did not complete successfully' }
}
$deadline = [DateTime]::UtcNow.AddSeconds(150)
$main = $null
do {
    Start-Sleep -Milliseconds 500
    $main = Get-Process -Name Slotcar -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -eq $exe -and $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -like 'Slotcar Training*' } |
        Select-Object -First 1
} until ($main -or [DateTime]::UtcNow -gt $deadline)
if (-not $main) { throw "No automatic launch after setup of $wanted" }
Write-Output "Setup launched $($main.MainWindowTitle) ($($main.Id))"
$meta = Get-Content -Raw (Join-Path $base 'app\resources\app\package.json') | ConvertFrom-Json
$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\SlotcarTraining'
$version = (Get-ItemProperty $key).DisplayVersion
if ($meta.version -ne $wanted -or $version -ne $wanted) { throw "Version mismatch $($meta.version) / $version vs $wanted" }
if (-not (Test-Path (Join-Path $base 'Uninstall.exe'))) { throw 'Missing uninstaller' }
$shell = New-Object -ComObject WScript.Shell
foreach ($folder in 'DesktopDirectory','Programs') {
    $file = Join-Path ([Environment]::GetFolderPath($folder)) 'Slotcar Training.lnk'
    if (-not (Test-Path $file) -or $shell.CreateShortcut($file).TargetPath -ne $exe) { throw "Broken shortcut in $folder" }
}
foreach ($name in 'previous','staging') {
    if (Test-Path (Join-Path $base $name)) { throw "Unexpected leftover directory $name" }
}
Write-Output "Registry, files and both shortcuts verified for $wanted"
if (-not $main.CloseMainWindow() -or -not $main.WaitForExit(90000)) { throw 'Could not close the game cleanly' }
