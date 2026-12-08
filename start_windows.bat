@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo === Semiconductor Light Absorption ^& Band-Gap Simulator ===

set "PY_CMD="
where py >nul 2>&1
if %errorlevel%==0 (
    py -3 -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 12) else 1)" >nul 2>&1
    if %errorlevel%==0 (
        set "PY_CMD=py -3"
    )
)

if not defined PY_CMD (
    where python >nul 2>&1
    if %errorlevel%==0 (
        python -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 12) else 1)" >nul 2>&1
        if %errorlevel%==0 (
            set "PY_CMD=python"
        )
    )
)

if not defined PY_CMD (
    echo.
    echo Error: Python 3.12 or newer was not found.
    echo Download Python 3.12+ from: https://www.python.org/downloads/windows/
    echo During setup, check "Add python.exe to PATH" and the "py" launcher.
    echo Note: If "python" opens Microsoft Store, use "py -3 server.py" or disable the alias in Windows Settings.
    echo.
    pause
    exit /b 1
)

for /f "delims=" %%V in ('%PY_CMD% -c "import sys; print('.'.join(map(str, sys.version_info[:3])))"') do set "PY_VER=%%V"
echo Using %PY_CMD% (Python %PY_VER%)
echo Starting local offline server ^(open http://127.0.0.1:8000 in your browser^)...
echo Press Ctrl+C to stop.

%PY_CMD% server.py %*
set "EXIT_CODE=%errorlevel%"
if not "%EXIT_CODE%"=="0" (
    echo.
    echo Server exited with error code %EXIT_CODE%.
    pause
    exit /b %EXIT_CODE%
)
exit /b 0
