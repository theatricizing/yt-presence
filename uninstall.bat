@echo off
for %%B in (Google\Chrome Microsoft\Edge Chromium) do (
  reg delete "HKCU\Software\%%B\NativeMessagingHosts\com.aero.yt_presence" /f >nul 2>&1
)
echo Uninstalled. You can delete this folder and remove the extension now.
pause
