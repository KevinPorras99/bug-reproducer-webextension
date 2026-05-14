Add-Type -AssemblyName System.Drawing

function New-BugIcon {
  param([int]$Size, [string]$Path)

  $bmp = New-Object System.Drawing.Bitmap($Size, $Size)
  $g   = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

  # Background circle — dark
  $bgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 13, 13, 20))
  $g.FillEllipse($bgBrush, 0, 0, $Size - 1, $Size - 1)

  # Outer ring — red gradient approximated as solid
  $ringPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 255, 64, 87), [float]([math]::Max(1, $Size * 0.06)))
  $pad = [int]($Size * 0.05)
  $g.DrawEllipse($ringPen, $pad, $pad, $Size - $pad * 2 - 1, $Size - $pad * 2 - 1)

  # Bug body — red ellipse (body)
  $bodyBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 64, 87))
  $bx = [int]($Size * 0.28); $by = [int]($Size * 0.30)
  $bw = [int]($Size * 0.44); $bh = [int]($Size * 0.42)
  $g.FillEllipse($bodyBrush, $bx, $by, $bw, $bh)

  # Bug head — slightly lighter red
  $headBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 220, 50, 70))
  $hx = [int]($Size * 0.32); $hy = [int]($Size * 0.20)
  $hw = [int]($Size * 0.36); $hh = [int]($Size * 0.20)
  $g.FillEllipse($headBrush, $hx, $hy, $hw, $hh)

  # Eyes — white dots
  if ($Size -ge 48) {
    $eyeBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
    $er = [int]([math]::Max(2, $Size * 0.06))
    $g.FillEllipse($eyeBrush, [int]($Size * 0.35), [int]($Size * 0.23), $er, $er)
    $g.FillEllipse($eyeBrush, [int]($Size * 0.57), [int]($Size * 0.23), $er, $er)
    $eyeBrush.Dispose()
  }

  # Legs — 3 on each side (white lines)
  if ($Size -ge 32) {
    $legPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(200, 255, 255, 255), [float]([math]::Max(1, $Size * 0.04)))
    $cx  = $Size / 2
    $lx1 = [int]($Size * 0.28); $rx1 = [int]($Size * 0.72)
    foreach ($frac in @(0.35, 0.45, 0.55)) {
      $ly = [int]($Size * $frac)
      $g.DrawLine($legPen, $lx1, $ly, [int]($Size * 0.10), $ly - [int]($Size * 0.08))
      $g.DrawLine($legPen, $rx1, $ly, [int]($Size * 0.90), $ly - [int]($Size * 0.08))
    }
    $legPen.Dispose()
  }

  $g.Dispose()
  $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  $bgBrush.Dispose(); $ringPen.Dispose(); $bodyBrush.Dispose(); $headBrush.Dispose()
  Write-Host "  Created: $Path"
}

$iconsDir = Join-Path $PSScriptRoot "icons"
if (-not (Test-Path $iconsDir)) { New-Item -ItemType Directory -Path $iconsDir | Out-Null }

Write-Host "Generating Bug Reproducer icons..."
New-BugIcon -Size 16  -Path (Join-Path $iconsDir "icon16.png")
New-BugIcon -Size 48  -Path (Join-Path $iconsDir "icon48.png")
New-BugIcon -Size 128 -Path (Join-Path $iconsDir "icon128.png")
Write-Host "Done! Icons saved to ./icons/"
