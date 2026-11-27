# Publishes the signed release APK to catbox.moe and prints a public download link.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/publish-apk.ps1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$apk = Join-Path $root 'android\app\build\outputs\apk\release\app-release.apk'
if (-not (Test-Path $apk)) {
  throw "Release APK not found: $apk. Run npm run android:release first."
}

$version = (Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
$releaseDir = Join-Path $root 'release'
New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null
$artifact = Join-Path $releaseDir "MoneyTrack-$version.apk"
Copy-Item $apk $artifact -Force

$hash = (Get-FileHash $artifact -Algorithm SHA256).Hash.ToLowerInvariant()
$size = (Get-Item $artifact).Length
Write-Output "APK: $artifact"
Write-Output "Size: $size bytes"
Write-Output "SHA-256: $hash"

$url = & curl.exe -sS --max-time 300 -F 'reqtype=fileupload' -F "fileToUpload=@$artifact;type=application/vnd.android.package-archive" https://catbox.moe/user/api.php
$url = "$url".Trim()
if ($LASTEXITCODE -ne 0 -or $url -notmatch '^https?://') {
  throw "Upload failed: $url"
}
Write-Output "Public URL: $url"
