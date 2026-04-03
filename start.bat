@echo off
chcp 65001 >nul 2>&1
title School Attendance System
color 0e

echo.
echo ===================================================
echo     School Attendance System (HTTPS)
echo ===================================================
echo.

:: Check if node is installed
where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo Error: Node.js is not installed!
    echo Download it from: https://nodejs.org
    pause
    exit /b 1
)

:: Install dependencies if needed
if not exist "node_modules" (
    echo Installing libraries...
    npm install
    echo.
)

echo Starting the Server...
echo.
echo ===================================================
echo Scanning Page:     http://localhost:3000
echo Admin Page:        http://localhost:3000/admin.html
echo Dashboard:         http://localhost:3000/dashboard.html
echo ===================================================
echo.

:: Open browser
start http://localhost:3000

:: Start server
node server.js

pause
