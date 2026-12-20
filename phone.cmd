@echo off
cd /d "%~dp0"
if not exist "dist\sw.js" (
  call npm run build
  if errorlevel 1 goto failed
)
node scripts\phone.mjs
if not errorlevel 1 exit /b 0
:failed
pause
exit /b 1
