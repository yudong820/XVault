@echo off
setlocal
chcp 65001 >nul
title XVault Update
pushd "%~dp0" || exit /b 1
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  echo 未找到 Node.js，请先安装 Node.js 22 或更新版本。
  goto fail
)
if "%~1"=="" (
  node.exe "XVault-Update\update.cjs"
) else (
  node.exe "XVault-Update\update.cjs" --from "%~f1"
)
if errorlevel 1 goto fail
popd
echo.
pause
exit /b 0
:fail
popd
echo.
pause
exit /b 1
