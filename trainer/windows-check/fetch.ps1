$ErrorActionPreference = 'Stop'
if ($env:BASELINE -notmatch '^\d{1,6}\.\d{1,6}\.\d{1,6}$') { throw 'Expected a version number' }
$api = 'https://api.github.com/repos/pufuna/slotcar/releases'
$old = Invoke-RestMethod "$api/tags/v$env:BASELINE"
$new = Invoke-RestMethod "$api/latest"
if ($new.tag_name -notmatch '^v(\d{1,6}\.\d{1,6}\.\d{1,6})$') { throw 'Unexpected target tag' }
$target = $Matches[1]
if ([version]$target -le [version]$env:BASELINE) { throw 'Baseline must precede the latest version' }
foreach ($release in @($old,$new)) {
    if ($release.draft -or $release.prerelease) { throw 'Only stable releases can be tested' }
    $tag = $release.tag_name
    $version = $tag.Substring(1)
    $name = "Slotcar-Training-$version.exe"
    $asset = @($release.assets | Where-Object name -CEQ $name)
    $url = "https://github.com/pufuna/slotcar/releases/download/$tag/$name"
    if ($asset.Count -ne 1 -or $asset[0].browser_download_url -cne $url -or $asset[0].digest -notmatch '^sha256:[0-9a-f]{64}$') {
        throw 'Missing verified installer'
    }
    if ($release -eq $old -and $tag -cne "v$env:BASELINE") { throw 'Unexpected baseline tag' }
    if ($release -eq $old -or $env:METHOD -eq 'installer') {
        $file = Join-Path $env:RUNNER_TEMP $name
        curl.exe --retry 2 -fsSL $url -o $file
        if ($LASTEXITCODE -or "sha256:$((Get-FileHash $file -Algorithm SHA256).Hash)" -ne $asset[0].digest) { throw 'Bad installer download' }
    }
    Write-Output "$tag $($asset[0].digest)"
}
"TARGET=$target" >> $env:GITHUB_ENV
