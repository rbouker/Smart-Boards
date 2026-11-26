# Helpers to read/update single KEY=value lines in the .env file without
# touching the rest. Dot-source this file: . .\env-helpers.ps1

function Get-EnvValue([string]$File, [string]$Key) {
  if (-not (Test-Path $File)) { return '' }
  $pattern = '^\s*' + [regex]::Escape($Key) + '\s*=(.*)$'
  foreach ($l in (Get-Content $File)) {
    if ($l -match $pattern) { return $Matches[1].Trim().Trim('"') }
  }
  return ''
}

# -Quote wraps the value in double quotes: needed for WiFi names/passwords, because
# an unquoted "#" would cut the value off when the .env is read.
function Set-EnvValue([string]$File, [string]$Key, [string]$Value, [switch]$Quote) {
  if ($Value -match '"') { throw "The value for $Key must not contain a double quote." }
  if ($Quote) { $text = '"' + $Value + '"' } else { $text = $Value }
  $pattern = '^\s*' + [regex]::Escape($Key) + '\s*='
  $lines = @()
  if (Test-Path $File) { $lines = @(Get-Content $File) }
  $found = $false
  $out = @()
  foreach ($l in $lines) {
    if ($l -match $pattern) { $out += ($Key + '=' + $text); $found = $true } else { $out += $l }
  }
  if (-not $found) { $out += ($Key + '=' + $text) }
  # UTF-8 *without* BOM: a BOM would corrupt the first key when the .env is read.
  [System.IO.File]::WriteAllLines($File, [string[]]$out, (New-Object System.Text.UTF8Encoding($false)))
}
