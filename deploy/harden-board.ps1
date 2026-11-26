# Locks the program and data folders on the BOARD so that only Administrators and the
# system (the SmartBoards service, the backup task) can open them. A normal Windows user
# - e.g. the account the board is signed in with - can no longer read photos, the
# database, the passwords in .env or the backups, and cannot change the program either.
#
# Run from an ELEVATED (Administrator) PowerShell ON THE BOARD, signed in as an admin account:
#   powershell -ep bypass -f C:\SmartBoards\deploy\harden-board.ps1
# Undo (gives every user the old default access back):
#   powershell -ep bypass -f C:\SmartBoards\deploy\harden-board.ps1 -Undo
# Only show what would be done:
#   powershell -ep bypass -f C:\SmartBoards\deploy\harden-board.ps1 -DryRun
#
# What stays possible for a normal user: the folder "deploy" is readable (the desktop
# shortcut starts kiosk-start.bat from there, the hotspot task reads its script there).
# Nothing in it can be changed by a normal user - several tasks run these scripts as SYSTEM.
# This only protects anything if the board's everyday account is NOT an administrator.

param([switch]$Undo, [switch]$DryRun)

$admins = "*S-1-5-32-544"   # Administrators
$system = "*S-1-5-18"       # SYSTEM
$users  = "*S-1-5-32-545"   # Users

$isAdmin = (New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin -and -not $DryRun) { Write-Host "Please run this from a PowerShell opened with 'Run as administrator'."; exit 1 }

$root    = Split-Path -Parent $PSScriptRoot          # C:\SmartBoards
$backups = "C:\SmartBoards-backups"
if (-not (Test-Path (Join-Path $root "server\index.js"))) { Write-Host "$root does not look like the Smart Boards folder."; exit 1 }

function Run([string]$text, [scriptblock]$action) {
  Write-Host "  $text"
  if (-not $DryRun) { & $action | Out-Null }
}

Write-Host ""
Write-Host "Accounts that are Administrators on this PC right now:"
try {
  Get-LocalGroupMember -SID $admins -ErrorAction Stop | ForEach-Object { Write-Host "  $($_.Name)" }
} catch {
  # fallback that also works with a localized group name and without elevation
  $groupName = (New-Object Security.Principal.SecurityIdentifier("S-1-5-32-544")).Translate([Security.Principal.NTAccount]).Value.Split("\")[1]
  net localgroup $groupName | Where-Object { $_ -and $_ -notmatch "^(Alias|Comment|Members|-----|The command)" } | ForEach-Object { Write-Host "  $_" }
}
Write-Host ""

if ($Undo) {
  Write-Host "Restoring the default access ..."
  Run "$root back to inherited default rights" { icacls $root /reset /T /C }
  if (Test-Path $backups) { Run "$backups back to inherited default rights" { icacls $backups /reset /T /C } }
  Write-Host "Done."
  exit 0
}

Write-Host "Locking the folders ..."
Run "${root}: remove inherited rights" { icacls $root /inheritance:r }
Run "${root}: full access only for Administrators and SYSTEM" { icacls $root /grant:r "${admins}:(OI)(CI)F" "${system}:(OI)(CI)F" }
Run "everything inside $root takes over these rights (this can take a minute)" { icacls "$root\*" /reset /T /C }
Run "$root\deploy: readable for normal users (no changes)" { icacls "$root\deploy" /grant "${users}:(OI)(CI)RX" }

if (Test-Path $backups) {
  Run "${backups}: only Administrators and SYSTEM" { icacls $backups /inheritance:r }
  Run "${backups}: full access for Administrators and SYSTEM" { icacls $backups /grant:r "${admins}:(OI)(CI)F" "${system}:(OI)(CI)F" }
  Run "$backups contents take over these rights" { icacls "$backups\*" /reset /T /C }
}

if ($DryRun) { Write-Host ""; Write-Host "Dry run only - nothing was changed."; exit 0 }

Write-Host ""
Write-Host "Restarting the service and checking that the server still answers ..."
Restart-Service SmartBoards
Start-Sleep -Seconds 6
try {
  $r = Invoke-WebRequest -Uri "http://localhost:5500/api/guests" -UseBasicParsing -TimeoutSec 10
  Write-Host "Server answers (HTTP $($r.StatusCode))."
} catch {
  Write-Host "The server does NOT answer: $($_.Exception.Message)"
  Write-Host "Undo with:  powershell -ep bypass -f $PSCommandPath -Undo"
  exit 1
}

Write-Host ""
Write-Host "Done. Rights on $root :"
icacls $root
Write-Host ""
Write-Host "Reminder: updates (copying new files into C:\SmartBoards) now need an administrator account."
