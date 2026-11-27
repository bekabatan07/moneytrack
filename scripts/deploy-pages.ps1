# Builds the site for GitHub Pages and publishes dist/ to the gh-pages branch.
# Usage: npm run deploy:pages
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$repo = 'bekabatan07/moneytrack'
$base = '/moneytrack/'

$git = (Get-Command git -ErrorAction SilentlyContinue).Source
if (-not $git) {
  $candidate = Join-Path $env:ProgramFiles 'Git\cmd\git.exe'
  if (Test-Path $candidate) { $git = $candidate }
}
if (-not $git) { throw "git not found. Install Git for Windows." }

Set-Location $root

if (-not (Test-Path 'node_modules')) {
  throw "node_modules not found. Run npm install first."
}

$env:VITE_BASE = $base
& npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Build failed." }

$tmp = Join-Path $env:TEMP ("mt-pages-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
Get-ChildItem 'dist' -Force | Copy-Item -Destination $tmp -Recurse -Force

Set-Location $tmp
& $git init -b gh-pages | Out-Null
if ($LASTEXITCODE -ne 0) { throw "git init failed." }
& $git config user.name 'bekabatan07'
& $git config user.email '277450530+bekabatan07@users.noreply.github.com'
& $git add -A
& $git commit -m ("Deploy " + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')) | Out-Null
& $git remote add origin "https://github.com/$repo.git"
& $git push -f origin gh-pages
if ($LASTEXITCODE -ne 0) { throw "git push failed." }

Set-Location $root
Remove-Item -Recurse -Force $tmp
Write-Output "Published: https://bekabatan07.github.io/moneytrack/"

