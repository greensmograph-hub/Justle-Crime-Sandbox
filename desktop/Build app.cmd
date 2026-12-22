@echo off
rem Double-click to rebuild Justle.exe from the current game code.
cd /d "%~dp0.."
call npm install || goto fail
cd desktop
call npm install || goto fail
call npm run pack || goto fail
echo.
echo Done. The app is desktop\out\Justle-win32-x64\Justle.exe
pause
exit /b 0
:fail
echo.
echo The build failed. See the messages above. Close Justle if it is running and try again.
pause
exit /b 1
