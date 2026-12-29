@echo off
cd /d "%~dp0"

set CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
if not exist "%CSC%" set CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe

"%CSC%" /nologo /target:winexe /out:host\yt-presence.exe host\host.cs
if errorlevel 1 (
  echo.
  echo Couldn't build it. If it's already running, close your browser and try again.
  pause
  exit /b 1
)

for %%B in (Google\Chrome Microsoft\Edge Chromium) do (
  reg add "HKCU\Software\%%B\NativeMessagingHosts\com.aero.yt_presence" /ve /t REG_SZ /d "%~dp0host\com.aero.yt_presence.json" /f >nul
)

echo Installed.
findstr /r "clientId.*[0-9]" config.json >nul || echo Don't forget to put your clientId in config.json.
pause
