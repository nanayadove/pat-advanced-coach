@echo off
chcp 65001 >nul
cd /d "%~dp0"
set ELECTRON_RUN_AS_NODE=
if exist "%~dp0PAT甲级冲刺教练.exe" (
    start "" "%~dp0PAT甲级冲刺教练.exe"
) else (
    start "" "%~dp0node_modules\electron\dist\electron.exe" .
)
