# Generates source images for @capacitor/assets from the MoneyTrack logo.
# Requires Windows PowerShell (System.Drawing).
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$assets = Join-Path $root 'assets'
New-Item -ItemType Directory -Force -Path $assets | Out-Null

function New-Bitmap([int]$size, [System.Drawing.Color]$background) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear($background)
  return @($bmp, $g)
}

function Draw-Mark([System.Drawing.Graphics]$g, [double]$cx, [double]$cy, [double]$scale, [bool]$withDot) {
  $points = @(
    @(16, 42), @(16, 26), @(26, 34), @(32, 22), @(38, 34), @(48, 26), @(48, 42)
  )
  $pts = New-Object 'System.Drawing.PointF[]' $points.Count
  for ($i = 0; $i -lt $points.Count; $i++) {
    $pts[$i] = New-Object System.Drawing.PointF(
      [float]($cx + ($points[$i][0] - 32) * $scale),
      [float]($cy + ($points[$i][1] - 32) * $scale)
    )
  }

  $rect = New-Object System.Drawing.RectangleF(
    [float]($cx - 32 * $scale), [float]($cy - 32 * $scale),
    [float](64 * $scale), [float](64 * $scale)
  )
  $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $rect,
    [System.Drawing.Color]::FromArgb(255, 52, 211, 153),
    [System.Drawing.Color]::FromArgb(255, 5, 150, 105),
    [System.Drawing.Drawing2D.LinearGradientMode]::ForwardDiagonal
  )
  $pen = New-Object System.Drawing.Pen($brush, [float](5.2 * $scale))
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $g.DrawLines($pen, $pts)

  if ($withDot) {
    $dot = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 52, 211, 153))
    $dotSize = [float](8 * $scale)
    $g.FillEllipse($dot, [float]($cx + (48 - 32) * $scale - $dotSize / 2), [float]($cy + (18 - 32) * $scale - $dotSize / 2), $dotSize, $dotSize)
    $dot.Dispose()
  }

  $pen.Dispose()
  $brush.Dispose()
}

function Save-Asset([string]$name, [int]$size, [System.Drawing.Color]$background, [double]$markScale, [bool]$withDot) {
  $pair = New-Bitmap $size $background
  $bmp = $pair[0]; $g = $pair[1]
  Draw-Mark $g ($size / 2.0) ($size / 2.0) $markScale $withDot
  $path = Join-Path $assets $name
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
  Write-Output "Created $path"
}

$navy = [System.Drawing.Color]::FromArgb(255, 11, 18, 32)
$transparent = [System.Drawing.Color]::FromArgb(0, 0, 0, 0)

# Legacy icon and store icon: dark square with the green mark.
Save-Asset 'icon-only.png' 1024 $navy 10.5 $true
# Adaptive icon layers: transparent foreground + solid background.
Save-Asset 'icon-foreground.png' 1024 $transparent 7.2 $true
$pair = New-Bitmap 1024 $navy
$pair[0].Save((Join-Path $assets 'icon-background.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$pair[1].Dispose(); $pair[0].Dispose()
Write-Output "Created $(Join-Path $assets 'icon-background.png')"

# Splash screens (Android 12+ uses the icon; legacy uses this image).
Save-Asset 'splash.png' 2732 $navy 20 $true
Save-Asset 'splash-dark.png' 2732 $navy 20 $true
