@echo off
chcp 65001 >nul
echo İkili Mühür Co-op başlatılıyor...
start "" "http://localhost:3080"
node "%~dp0server.js"
pause
