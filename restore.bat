@echo off
setlocal

if "%~1"=="" (
  echo Usage: restore.bat N
  exit /b 1
)

set "SRC=_backups\version%~1"
if not exist "%SRC%" (
  echo Backup %SRC% not found.
  exit /b 1
)

robocopy "%SRC%" "." /E /XD node_modules dist .vite coverage _backups DebugSageSecrets .git /XF .env *.env *.key *.pem *.log /NFL /NDL /NJH /NJS /NC /NS
if errorlevel 8 (
  echo Restore failed.
  exit /b 1
)

echo Restored from %SRC%
exit /b 0
