@echo off
setlocal
pushd "%~dp0" || exit /b 1
node ".pi\extensions\web-chat\install-launcher.mjs"
set "INSTALL_RESULT=%ERRORLEVEL%"
popd
if not "%INSTALL_RESULT%"=="0" echo Installation failed. See the message above.
pause
exit /b %INSTALL_RESULT%
