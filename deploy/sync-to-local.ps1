# Copies code/config changes from the dev copy (U:\Smart_Boards) to the
# locally-running production copy (C:\SmartBoards), WITHOUT touching the
# live database or uploaded photos (those only exist in C:\SmartBoards now).
# Run this after any code change, then restart the service (needs an
# elevated/Administrator terminal):
#
#   powershell -File deploy\sync-to-local.ps1
#   Restart-Service SmartBoards

$source = Split-Path -Parent $PSScriptRoot
$dest = "C:\SmartBoards"

robocopy $source $dest /E `
  /XD node_modules uploads .git "server\daemon" "server\logos" `
  /XF data.sqlite data.sqlite-wal data.sqlite-shm `
  /NFL /NDL /NJH /NJS

Write-Host ""
Write-Host "Synced code/config from $source to $dest."
Write-Host "If package.json changed, also run: cd C:\SmartBoards; npm install"
Write-Host "Then apply it with (elevated PowerShell): Restart-Service SmartBoards"
