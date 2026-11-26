# Sets up the Windows Firewall rule for the Smart Boards server.
# Run from an ELEVATED (Administrator) PowerShell:
#   powershell -ep bypass -f deploy\setup-firewall.ps1
#
# One ALLOW rule for port 5500, limited to these networks:
#   131.220.0.0/16   University of Bonn campus (incl. VPN)
#   10.249.0.0/16    eduroam / WiFi addresses in the HIM building
#   192.168.137.0/24 the board's own Windows Mobile Hotspot (guest WiFi)
#   192.168.50.0/24 the Fritz!Box WiFi "Guest-WiFi"
# Everything else is already refused: Windows blocks inbound connections that match
# no Allow rule. Do NOT add an extra "Block" rule for the same port - in the Windows
# Firewall a Block rule always wins over an Allow rule and would shut out the networks above too.
# What guests may do in the guest networks is limited by the app itself
# (GUEST_IP_RANGES in .env: submission form only).
# Safe to run again: existing rules with these names are replaced.

Remove-NetFirewallRule -DisplayName "Smart Boards (allowed networks)" -ErrorAction SilentlyContinue
# older versions of this script also created a block rule - remove it if it is still there
Remove-NetFirewallRule -DisplayName "Smart Boards (block others)" -ErrorAction SilentlyContinue

New-NetFirewallRule -DisplayName "Smart Boards (allowed networks)" -Direction Inbound -Protocol TCP -LocalPort 5500 -RemoteAddress 131.220.0.0/16,10.249.0.0/16,192.168.137.0/24,192.168.50.0/24 -Action Allow | Out-Null

Write-Host ""
Write-Host "Firewall rule created. Port 5500 is reachable only from 131.220.0.0/16, 10.249.0.0/16, 192.168.137.0/24 and 192.168.50.0/24."
