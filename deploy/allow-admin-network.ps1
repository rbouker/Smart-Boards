# Lets another PC open the admin area of the board over the Fritz!Box WiFi "Guest-WiFi".
# Run from an ELEVATED (Administrator) PowerShell ON THE BOARD:
#   powershell -ep bypass -f C:\SmartBoards\deploy\allow-admin-network.ps1
# Optional: only ONE admin PC instead of the whole network:
#   powershell -ep bypass -f C:\SmartBoards\deploy\allow-admin-network.ps1 -Range 192.168.50.50/32
#
# 1. adds the network to ALLOWED_IP_RANGES in C:\SmartBoards\.env (the old entries stay)
# 2. restarts the SmartBoards service
# The Windows Firewall rule already allows 192.168.50.0/24 (setup-firewall.ps1).
# The admin area is still protected by the admin password.

param([string]$Range = "192.168.50.0/24")

. "$PSScriptRoot\env-helpers.ps1"
$envFile = Join-Path (Split-Path -Parent $PSScriptRoot) ".env"
if (-not (Test-Path $envFile)) { Write-Host "Missing: $envFile"; exit 1 }

$current = Get-EnvValue $envFile 'ALLOWED_IP_RANGES'
if (-not $current) { $current = "131.220.0.0/16,10.249.0.0/16" }   # the server's built-in default

$list = @($current -split '\s*,\s*' | Where-Object { $_ })
if ($list -contains $Range) {
  Write-Host "$Range is already allowed."
} else {
  $list += $Range
  Set-EnvValue $envFile 'ALLOWED_IP_RANGES' ($list -join ',')
  Write-Host "ALLOWED_IP_RANGES is now: $($list -join ',')"
}

Restart-Service SmartBoards
Write-Host "Service restarted."
Write-Host ""
Write-Host "Board address(es) on the WiFi:"
Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" } |
  Select-Object InterfaceAlias, IPAddress | Format-Table -AutoSize
Write-Host "From the other PC (same WiFi) open:  http://<one of these addresses>:5500/admin"
