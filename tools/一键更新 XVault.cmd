@echo off
setlocal
chcp 65001 >nul
title XVault Update
set "sourceFile=%~f1"
pushd "%~dp0" || exit /b 1
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  echo 未找到 Node.js，请先安装 Node.js 22 或更新版本。
  goto fail
)
if not defined sourceFile (
  node.exe "update.cjs"
) else (
  node.exe "update.cjs" --from "%sourceFile%"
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
