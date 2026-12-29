@echo off
setlocal
cd /d "%~dp0.."

echo Starting AgriTrace...
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" -Detached %*

if errorlevel 1 (
    echo.
    echo AgriTrace failed to start.
    pause
    exit /b 1
)

echo.
echo AgriTrace started successfully.
pause
