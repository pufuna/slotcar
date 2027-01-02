# Run only on a fresh machine against the installer from this workflow.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_REPOSITORY -ne 'pufuna/slotcar' -or $env:GITHUB_ACTIONS -ne 'true' -or
    $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
    throw 'Only run on an isolated GitHub Windows runner'
}
$base = Join-Path $env:LOCALAPPDATA 'Programs\Slotcar Training'
if (Test-Path $base) { throw 'Expected a clean runner' }
$env:TARGET = (Get-Content -Raw ../package.json | ConvertFrom-Json).version
$env:BASELINE = $env:TARGET
$env:METHOD = 'recovery'
$installer = Join-Path $env:RUNNER_TEMP "Slotcar-Training-$env:TARGET.exe"
$log = Join-Path $base 'Slotcar-setup.log'
$exe = Join-Path $base 'app\Slotcar.exe'
$marker = [guid]::NewGuid().ToString()
# Hold a directory open without FILE_SHARE_DELETE. This blocks its
# rename even on a system where an open file would not block the parent.
Add-Type -TypeDefinition @'
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class SetupTest {
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern SafeFileHandle CreateFile(string path, uint access,
        uint share, System.IntPtr security, uint mode, uint flags, System.IntPtr template);
}
'@
function Open-DirectoryLock([string] $Name) {
    $path = Join-Path $base $Name
    # FILE_READ_ATTRIBUTES alone does not participate in sharing checks.
    # Request FILE_LIST_DIRECTORY, then prove a DELETE open is refused.
    $handle = [SetupTest]::CreateFile($path,1,3,[IntPtr]::Zero,3,0x02000000,[IntPtr]::Zero)
    if ($handle.IsInvalid) { throw "Could not lock $Name" }
    $probe = [SetupTest]::CreateFile($path,0x10000,7,[IntPtr]::Zero,3,0x02000000,[IntPtr]::Zero)
    $code = [Runtime.InteropServices.Marshal]::GetLastWin32Error()
    $denied = $probe.IsInvalid
    $probe.Dispose()
    if (-not $denied -or $code -ne 32) {
        $handle.Dispose()
        throw "Expected a sharing violation for $Name, received $code"
    }
    return $handle
}
function Start-Attempt {
    Set-Content $log 'awaiting setup'
    Start-Process -FilePath $installer -ArgumentList '/S' -PassThru
}
function Wait-Stage([string] $Line) {
    $end = [DateTime]::UtcNow.AddSeconds(50)
    do {
        if ((Get-Content $log -ErrorAction SilentlyContinue) -contains $Line) { return }
        Start-Sleep -Milliseconds 75
    } until ([DateTime]::UtcNow -gt $end)
    throw "Did not reach $Line"
}
function Confirm-Exit($Process, [int] $Code) {
    if (-not $Process.WaitForExit(90000)) { throw "Timeout waiting for installer $($Process.Id)" }
    if ($Process.ExitCode -ne $Code) { throw "Exit code $($Process.ExitCode), expected $Code" }
}
function Confirm-Application {
    if ((Get-FileHash $exe).Hash -ne $expected) { throw 'Installed executable changed' }
    if (Test-Path (Join-Path $base 'app\partial.txt')) { throw 'Stale content activated' }
}
function Write-Marker([string] $Folder) {
    $dir = New-Item -ItemType Directory -Path (Join-Path $base $Folder)
    Set-Content (Join-Path $dir.FullName 'partial.txt') $marker
}
function Confirm-Marker([string] $Folder) {
    if ((Get-Content (Join-Path $base "$Folder\partial.txt")) -ne $marker) { throw "Lost $Folder" }
}

& ./installation.ps1 -First
$expected = (Get-FileHash $exe).Hash

# A permanent lock must leave the previous version runnable, and a
# second installer must exit before it can touch the first one's files.
$lock = Open-DirectoryLock 'app'
try {
    $one = Start-Attempt
    Wait-Stage 'waiting app -> previous'
    $two = Start-Process -FilePath $installer -ArgumentList '/S' -PassThru
    Confirm-Exit $two 3
    Confirm-Exit $one 2
} finally { $lock.Dispose() }
Wait-Stage 'blocked app -> previous'
Wait-Stage 'cancelled'
if (Test-Path (Join-Path $base 'staging')) { throw 'Cancelled payload left behind' }
Confirm-Application
Write-Output 'Persistent lock and concurrent setup OK'

# Simulate a crash after the first rename. Recovery must happen before
# extraction and must not overwrite previously saved directories.
Rename-Item (Join-Path $base 'app') 'previous'
Write-Marker 'staging'
Write-Marker 'saved-staging-1'
$lock = Open-DirectoryLock 'previous'
try {
    $one = Start-Attempt
    Wait-Stage 'waiting previous -> app'
} finally { $lock.Dispose() }
Confirm-Exit $one 0
Wait-Stage 'moved previous -> app'
Confirm-Marker 'saved-staging-1'
Confirm-Marker 'saved-staging-2'
Confirm-Application
& ./installation.ps1
Write-Output 'Interrupted extraction and restoration OK'

# Block activation only after the new files have been fully extracted.
# The same installer must roll back and leave the old copy ready to use.
$lock = Open-DirectoryLock 'app'
$block = $null
try {
    $one = Start-Attempt
    Wait-Stage 'waiting app -> previous'
    $block = Open-DirectoryLock 'staging'
    $lock.Dispose()
    Confirm-Exit $one 2
} finally {
    $lock.Dispose()
    if ($block) { $block.Dispose() }
}
Wait-Stage 'blocked staging -> app'
Wait-Stage 'moved previous -> app'
Confirm-Application
Write-Output 'Failed activation restored the running copy OK'

# A stale backup plus a short lock on the active game must not stop
# the next update. Verify actual startup, registry and both shortcuts.
Write-Marker 'previous'
$lock = Open-DirectoryLock 'app'
try {
    $one = Start-Attempt
    Wait-Stage 'waiting app -> previous'
    Start-Sleep -Milliseconds 700
} finally { $lock.Dispose() }
Confirm-Exit $one 0
Wait-Stage 'started'
Confirm-Marker 'saved-previous-1'
Confirm-Application
& ./installation.ps1
Write-Output 'Short lock, stale backup and automatic launch OK'
