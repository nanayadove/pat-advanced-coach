@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动 PAT 甲级 2026 冬考冲刺与 Python3 实战辅助系统...
start "" "http://127.0.0.1:5488"
"C:\Users\26574\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" server.mjs
pause
