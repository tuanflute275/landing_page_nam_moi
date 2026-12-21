@echo off
chcp 65001 >nul
setlocal

cd /d "%~dp0"

if not exist "node_modules" (
    echo [test] Chua co node_modules, dang chay npm install...
    call npm install
    if errorlevel 1 (
        echo [test] npm install that bai.
        pause
        exit /b 1
    )
)

rem Tai trinh duyet Chromium cho Playwright (da co thi bo qua rat nhanh)
echo [test] Kiem tra trinh duyet Chromium cho Playwright...
call npx playwright install chromium
if errorlevel 1 (
    echo [test] Khong cai duoc Chromium. Kiem tra ket noi mang roi chay lai.
    pause
    exit /b 1
)

rem Chay toan bo test. Co the truyen them tham so, vi du:
rem   test.bat tests\api.spec.js        (chi chay 1 file)
rem   test.bat --grep "Giao thua"       (chi chay test co ten khop)
rem   test.bat --headed                 (mo cua so trinh duyet de xem)
echo [test] Dang chay test Playwright...
call npx playwright test %*
set "RESULT=%ERRORLEVEL%"

echo.
if "%RESULT%"=="0" (
    echo [test] TAT CA TEST DEU QUA.
) else (
    echo [test] CO TEST LOI. Dang mo bao cao chi tiet tren trinh duyet...
    call npx playwright show-report
)
pause
endlocal & exit /b %RESULT%
