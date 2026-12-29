@echo off
title Zeepy Browser
cd /d "%~dp0"
where npm >nul 2>nul || (echo Install Node.js from https://nodejs.org first, then run this again. & pause & exit /b 1)
if not exist node_modules\electron (echo First run: getting Electron, this takes a few minutes. & call npm ci || (pause & exit /b 1))
if not exist node_modules\resedit (echo Setting up the Zeepy name, one time only. & call npm install)
call npm start
if errorlevel 1 pause
