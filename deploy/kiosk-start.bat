@echo off
REM Starts the Smart Boards display in kiosk fullscreen mode.
REM Copy this file to the Windows PC behind the respective board.
REM Optional: pass the address as first argument, e.g. kiosk-start.bat http://localhost:5500/

set SMART_BOARDS_URL=%~1
if "%SMART_BOARDS_URL%"=="" set SMART_BOARDS_URL=http://localhost:5500/

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --kiosk --noerrdialogs --disable-infobars --incognito "%SMART_BOARDS_URL%"
    goto :eof
)

if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" --kiosk --noerrdialogs --disable-infobars --incognito "%SMART_BOARDS_URL%"
    goto :eof
)

if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --kiosk --noerrdialogs --disable-infobars --inprivate "%SMART_BOARDS_URL%"
    goto :eof
)

if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --kiosk --noerrdialogs --disable-infobars --inprivate "%SMART_BOARDS_URL%"
    goto :eof
)

if exist "%ProgramFiles%\Mozilla Firefox\firefox.exe" (
    start "" "%ProgramFiles%\Mozilla Firefox\firefox.exe" -kiosk -private-window "%SMART_BOARDS_URL%"
    goto :eof
)

if exist "%ProgramFiles(x86)%\Mozilla Firefox\firefox.exe" (
    start "" "%ProgramFiles(x86)%\Mozilla Firefox\firefox.exe" -kiosk -private-window "%SMART_BOARDS_URL%"
    goto :eof
)

echo Neither Chrome, Edge, nor Firefox found. Please install one of these browsers.
pause
