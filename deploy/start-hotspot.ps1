# Turns the Windows Mobile Hotspot on (guest WiFi of the board).
# Windows does not remember "hotspot on" after a restart, so this runs at every logon
# (scheduled task "SmartBoardsHotspot", created by install-hotspot-task.ps1).
# It retries for a few minutes because the network is not ready right after boot.
# Log: C:\SmartBoards\hotspot.log

$log = "C:\SmartBoards\hotspot.log"
function Log($m) { try { Add-Content -Path $log -Value ("{0}  {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $m) } catch {} }
Log "script started as $env:USERNAME"

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]
function Await($op, $resultType) {
  $task = $asTaskGeneric.MakeGenericMethod($resultType).Invoke($null, @($op))
  $task.Wait(-1) | Out-Null
  $task.Result
}

$null = [Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType = WindowsRuntime]
$null = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]

for ($i = 1; $i -le 20; $i++) {
  try {
    # Prefer the connection that has internet; the board may have none, then take any connection.
    $profile = [Windows.Networking.Connectivity.NetworkInformation]::GetInternetConnectionProfile()
    if (-not $profile) {
      $profile = [Windows.Networking.Connectivity.NetworkInformation]::GetConnectionProfiles() | Select-Object -First 1
    }
    if (-not $profile) { Log "attempt ${i}: no network connection yet"; Start-Sleep -Seconds 15; continue }

    $manager = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager]::CreateFromConnectionProfile($profile)
    if ($manager.TetheringOperationalState -eq 1) { Log "hotspot already on"; exit 0 }

    $result = Await ($manager.StartTetheringAsync()) ([Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult])
    if ($result.Status -eq 0) { Log "hotspot started (attempt $i)"; exit 0 }
    Log "attempt ${i}: status $($result.Status) $($result.AdditionalErrorMessage)"
  } catch {
    Log "attempt ${i}: $($_.Exception.Message)"
  }
  Start-Sleep -Seconds 15
}
Log "giving up after 20 attempts"
exit 1
