@echo off
setlocal
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0start.ps1"
if errorlevel 1 (
  echo.
  echo OneGrape could not start. See docs\windows-guide.md.
  pause
  exit /b 1
)
