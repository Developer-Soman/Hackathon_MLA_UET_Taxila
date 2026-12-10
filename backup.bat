@echo off
setlocal enabledelayedexpansion

if not exist "_backups" mkdir "_backups"

set /a n=1
:find_next
if exist "_backups\version!n!" (
  set /a n+=1
  goto find_next
)

set "DEST=_backups\version!n!"
mkdir "!DEST!"

robocopy "." "!DEST!" /E /XD node_modules dist .vite coverage _backups DebugSageSecrets .git /XF .env *.env *.key *.pem *.log Thumbs.db /NFL /NDL /NJH /NJS /NC /NS
if errorlevel 8 (
  echo Backup failed.
  exit /b 1
)

echo Created backup at !DEST!
exit /b 0
