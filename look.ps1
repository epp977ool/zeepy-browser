# Zeepy Browser 1.0, by Zeepy
# Small helpers for the Windows test in .github/workflows/build.yml.
$ErrorActionPreference = 'Stop'
function Need($ok, $what) { if ($ok) { Write-Host "OK: $what" } else { throw "FAILED: $what" } }
function Close { Get-Process Zeepy -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 3 }
function Look($name) {
  foreach ($i in 1..60) { if (Get-Process Zeepy -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0) { break }; Start-Sleep 1 }
  Start-Sleep 12
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $pic = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($pic)
  $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  New-Item -ItemType Directory -Force pictures | Out-Null
  $pic.Save("$pwd\pictures\$name.png")
  $open = Get-Process Zeepy -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0
  Need $open 'Zeepy opens a window and stays open'
}
