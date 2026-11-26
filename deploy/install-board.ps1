# One-shot setup of the Smart Boards server on the board PC (or any Windows PC).
#
# 1. Put the project into C:\SmartBoards - a LOCAL drive. A Windows service
#    cannot use network drives, so this script refuses other locations.
# 2. From an ELEVATED (Administrator) PowerShell:
#      powershell -ExecutionPolicy Bypass -File C:\SmartBoards\deploy\install-board.ps1
#
# It installs the dependencies, sets up the guest WiFi QR code, installs the
# Windows service (starts at boot, no login needed), opens the firewall and
# puts a "Smart Boards Gallery" shortcut on the desktop. Safe to run again.
#
#   -DryRun   only check and print what would happen, change nothing

param([switch]$DryRun)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root '.env'
. (Join-Path $PSScriptRoot 'env-helpers.ps1')

$total = 8
$script:n = 0
function Step([string]$text) {
  $script:n = $script:n + 1
  Write-Host ''
  Write-Host ('[' + $script:n + '/' + $total + '] ' + $text) -ForegroundColor Cyan
}
function Run-Unless-DryRun([scriptblock]$action) {
  if ($DryRun) { Write-Host '    (dry run - skipped)' -ForegroundColor DarkGray } else { & $action }
}

if ($DryRun) { Write-Host 'DRY RUN - nothing will be changed.' -ForegroundColor Yellow }

# ---------------------------------------------------------------- 1. checks
Step 'Checking the environment'

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltinRole]::Administrator)
if (-not $isAdmin) {
  if ($DryRun) { Write-Host '    not elevated (fine for a dry run)' -ForegroundColor DarkGray }
  else { throw 'Please run this from an Administrator PowerShell (right-click PowerShell -> Run as administrator).' }
}

$drive = $root.Substring(0, 2)
$disk = Get-CimInstance Win32_LogicalDisk -Filter ("DeviceID='" + $drive + "'")
if ((-not $disk) -or ($disk.DriveType -ne 3)) {
  throw ('The project is in ' + $root + ', which is not on a local disk. Move it to C:\SmartBoards first - a Windows service cannot use network drives.')
}
Write-Host ('    project folder: ' + $root)

try { $nodeVersion = (& node -v) } catch { $nodeVersion = $null }
if (-not $nodeVersion) { throw 'Node.js is not installed. Install the LTS version from https://nodejs.org and run this script again.' }
if ([version]($nodeVersion.TrimStart('v')) -lt [version]'22.5.0') { throw ('Node.js ' + $nodeVersion + ' is too old, version 22.5 or newer is needed (https://nodejs.org).') }
Write-Host ('    Node.js ' + $nodeVersion)

if (-not (Test-Path $envFile)) { throw ('.env is missing in ' + $root + ' - copy it from the package or from .env.example.') }

# ------------------------------------------------------------- 2. dependencies
Step 'Installing dependencies (needs internet once)'
Run-Unless-DryRun {
  Push-Location $root
  try {
    & npm.cmd install --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' }
  } finally { Pop-Location }
}

# --------------------------------------------------------------- 3. guest WiFi
Step 'Configuring the guest WiFi QR code (Windows Mobile Hotspot)'
Write-Host '    Turn the hotspot on in Settings > Network & internet > Mobile hotspot first.'
Write-Host '    Guests then scan code 1 to join this WiFi and code 2 to open the form.'
$ssid = Get-EnvValue $envFile 'WIFI_SSID'
$wifiPw = Get-EnvValue $envFile 'WIFI_PASSWORD'
if ($DryRun) {
  Write-Host ('    current: WIFI_SSID="' + $ssid + '"') -ForegroundColor DarkGray
} else {
  if (-not $ssid) {
    $ssid = Read-Host '    Hotspot name (as shown in the hotspot settings; just Enter = no WiFi QR code)'
    if ($ssid) { $wifiPw = Read-Host '    Hotspot password' }
  } else {
    Write-Host ('    keeping the existing WiFi name "' + $ssid + '" from .env')
  }
  if ($ssid) {
    Set-EnvValue $envFile 'WIFI_SSID' $ssid -Quote
    Set-EnvValue $envFile 'WIFI_PASSWORD' $wifiPw -Quote
    Set-EnvValue $envFile 'WIFI_SECURITY' 'WPA'
  }
  # The Windows hotspot always gives the host 192.168.137.1 and its guests 192.168.137.x.
  if (-not (Get-EnvValue $envFile 'PUBLIC_URL')) { Set-EnvValue $envFile 'PUBLIC_URL' 'http://192.168.137.1:5500' }
  if (-not (Get-EnvValue $envFile 'GUEST_IP_RANGES')) { Set-EnvValue $envFile 'GUEST_IP_RANGES' '192.168.137.0/24' }
}

# ------------------------------------------------------------ 4. Windows service
Step 'Installing the Windows service (starts at boot, no login needed)'
Run-Unless-DryRun {
  Push-Location $root
  try {
    $old = Get-Service | Where-Object { $_.Name -eq 'smartboards.exe' -or $_.DisplayName -eq 'SmartBoards' }
    if ($old) {
      Write-Host '    an existing service was found - replacing it'
      & npm.cmd run uninstall-service
      Start-Sleep -Seconds 4
    }
    & npm.cmd run install-service
    if ($LASTEXITCODE -ne 0) { throw 'install-service failed.' }
  } finally { Pop-Location }
}

# ------------------------------------------------------------------ 5. firewall
Step 'Setting up the firewall'
Run-Unless-DryRun { & (Join-Path $PSScriptRoot 'setup-firewall.ps1') }

# ------------------------------------------------------------------ 6. shortcut
Step 'Creating the desktop shortcut "Smart Boards Gallery"'
Run-Unless-DryRun {
  $desktop = [Environment]::GetFolderPath('CommonDesktopDirectory')
  $shell = New-Object -ComObject WScript.Shell
  $lnk = $shell.CreateShortcut((Join-Path $desktop 'Smart Boards Gallery.lnk'))
  $lnk.TargetPath = Join-Path $root 'deploy\kiosk-start.bat'
  $lnk.Arguments = 'http://localhost:5500/'
  $lnk.WorkingDirectory = $root
  $lnk.Save()
  Write-Host '    opens the gallery fullscreen (leave with Alt+F4)'
}

# ------------------------------------------------------------------ 7. health check
Step 'Checking that the server answers'
Run-Unless-DryRun {
  $ok = $false
  for ($i = 0; $i -lt 30; $i++) {
    try {
      $r = Invoke-WebRequest -Uri 'http://127.0.0.1:5500/' -UseBasicParsing -TimeoutSec 3
      if ($r.StatusCode -eq 200) { $ok = $true; break }
    } catch { Start-Sleep -Seconds 1 }
  }
  if (-not $ok) { throw 'The server does not answer on http://127.0.0.1:5500/. Look at C:\SmartBoards\server\daemon\smartboards.err.log' }
  $guests = (Invoke-RestMethod -Uri 'http://127.0.0.1:5500/api/guests' -TimeoutSec 5)
  Write-Host ('    server is up, ' + @($guests).Count + ' guests in the database') -ForegroundColor Green
}

# ------------------------------------------------------------------ 8. summary
Step 'Done'
Write-Host '    Gallery on this board:   http://localhost:5500/'
Write-Host '    Admin:                   http://localhost:5500/admin'
Write-Host '    From a phone: join the hotspot, then open  http://192.168.137.1:5500/submit'
Write-Host '    Reminder: in the hotspot settings switch off "turn off automatically when no devices are connected".'
