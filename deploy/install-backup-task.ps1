# Sets up the automatic daily backup ON THE BOARD (local folder C:\SmartBoards-backups).
# Run ONCE from an ELEVATED (Administrator) PowerShell:
#   powershell -ep bypass -f C:\SmartBoards\deploy\install-backup-task.ps1
# Safe to run again.
#
# - Runs every day at 12:00 (the board is switched off at night, so not at 03:00).
#   If the board was off at that time, the backup runs as soon as it is on again.
# - Runs as SYSTEM, no login needed.
# - Keeps the last 14 backups (database snapshot + photos + logos).
# - The folder is outside C:\SmartBoards, so updates never touch it.
# To be safe against a dead disk, copy C:\SmartBoards-backups to a USB stick now and then.

$script = "C:\SmartBoards\deploy\backup.ps1"
if (-not (Test-Path $script)) { Write-Host "Missing: $script"; exit 1 }
$target = "C:\SmartBoards-backups"

$action   = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`" -BackupRoot `"$target`""
$trigger  = New-ScheduledTaskTrigger -Daily -At "12:00"
$principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 30)

Unregister-ScheduledTask -TaskName "SmartBoardsBackup" -Confirm:$false -ErrorAction SilentlyContinue
Register-ScheduledTask -TaskName "SmartBoardsBackup" -Action $action -Trigger $trigger -Principal $principal -Settings $settings | Out-Null
Write-Host "Task SmartBoardsBackup created (daily 12:00, target $target)."

Write-Host "Running one backup now..."
Start-ScheduledTask -TaskName "SmartBoardsBackup"
Start-Sleep -Seconds 20
Write-Host "Backups in ${target}:"
Get-ChildItem $target -Directory -ErrorAction SilentlyContinue | Select-Object Name | Format-Table -AutoSize
Write-Host "Empty list? Wait a few seconds and run:  dir $target"
