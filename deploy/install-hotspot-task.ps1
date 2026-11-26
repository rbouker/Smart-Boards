# Makes the hotspot start by itself after every restart.
# Run ONCE from an ELEVATED (Administrator) PowerShell:
#   powershell -ep bypass -f C:\SmartBoards\deploy\install-hotspot-task.ps1
# Safe to run again. Creates two tasks (the second one is a safety net):
#   SmartBoardsHotspot      at logon of the user who is logged in right now
#   SmartBoardsHotspotBoot  at system start (before anyone logs in)
# The script exits immediately if the hotspot is already on, so both can run.

$script = "C:\SmartBoards\deploy\start-hotspot.ps1"
if (-not (Test-Path $script)) { Write-Host "Missing: $script"; exit 1 }

$user = (Get-CimInstance Win32_ComputerSystem).UserName   # e.g. PCNAME\ViewSonic
if (-not $user) { $user = "$env:COMPUTERNAME\$env:USERNAME" }
Write-Host "Logon task for user: $user"

$action   = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 15)

Unregister-ScheduledTask -TaskName "SmartBoardsHotspot" -Confirm:$false -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName "SmartBoardsHotspotBoot" -Confirm:$false -ErrorAction SilentlyContinue

$t1 = New-ScheduledTaskTrigger -AtLogOn -User $user
$p1 = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName "SmartBoardsHotspot" -Action $action -Trigger $t1 -Principal $p1 -Settings $settings | Out-Null

$t2 = New-ScheduledTaskTrigger -AtStartup
$p2 = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskName "SmartBoardsHotspotBoot" -Action $action -Trigger $t2 -Principal $p2 -Settings $settings | Out-Null

Write-Host "Tasks created:"
Get-ScheduledTask -TaskName "SmartBoardsHotspot*" | Select-Object TaskName, State | Format-Table -AutoSize
Start-ScheduledTask -TaskName "SmartBoardsHotspot"
Write-Host "Check after ~30 seconds:  Get-Content C:\SmartBoards\hotspot.log"
