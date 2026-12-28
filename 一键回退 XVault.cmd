@echo off
setlocal
chcp 65001 >nul
title XVault Rollback
pushd "%~dp0" || exit /b 1
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  echo 未找到 Node.js，请先安装 Node.js 22 或更新版本。
  popd
  pause
  exit /b 1
)
node.exe "XVault-Update\update.cjs" --rollback
set "result=%errorlevel%"
popd
pause
exit /b %result%
