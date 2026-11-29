@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo 请先安装 Node.js 18 或更高版本，然后重新打开此文件。
  pause
  exit /b 1
)
echo 正在启动内容管理后台，请保持此窗口打开。
echo 后台地址：http://127.0.0.1:4173/admin/
start "" "http://127.0.0.1:4173/admin/"
node scripts/serve.mjs
pause
