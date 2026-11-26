# Daily backup of the Smart Boards database and uploaded photos.
# Makes a consistent snapshot of the live SQLite database (safe even while
# the server is running) and copies it, plus all uploaded photos, into a
# timestamped folder on a different machine (the U: network share) - so a
# disk failure on the server PC doesn't take the backups down with it.
#
# Meant to run automatically once a day via Windows Task Scheduler.
# Keeps the last 14 daily backups, deletes older ones.

# Default target = network share (dev PC). The board uses a local folder instead:
# install-backup-task.ps1 passes -BackupRoot "C:\SmartBoards-backups".
# UNC path, not the U: drive letter - mapped drives aren't available when
# this runs unattended (no interactive login session).
param([string]$BackupRoot = "\\fileserver\share\Smart_Boards\backups")

$ErrorActionPreference = "Stop"

$liveDir = "C:\SmartBoards\server"
$backupRoot = $BackupRoot
$stamp = Get-Date -Format "yyyy-MM-dd_HH-mm"
$dest = Join-Path $backupRoot $stamp

New-Item -ItemType Directory -Path $dest -Force | Out-Null

# Consistent snapshot of the live database (works even while the server has it open)
node "$PSScriptRoot\backup-db.js" "$liveDir\data.sqlite" "$dest\data.sqlite"

# Photos
robocopy "$liveDir\uploads" "$dest\uploads" /E /NFL /NDL /NJH /NJS | Out-Null

# Logos uploaded in the admin (header settings themselves are in the database)
if (Test-Path "$liveDir\logos") {
    robocopy "$liveDir\logos" "$dest\logos" /E /NFL /NDL /NJH /NJS | Out-Null
}

Write-Host "Backup created at $dest"

# Keep only the last 14 backups
$all = Get-ChildItem $backupRoot -Directory | Sort-Object Name -Descending
$old = $all | Select-Object -Skip 14
foreach ($folder in $old) {
    Remove-Item $folder.FullName -Recurse -Force
    Write-Host "Removed old backup: $($folder.Name)"
}
