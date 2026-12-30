@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Mo: http://127.0.0.1:8148/?present=energy^&roof=ton^&panels=9^&kwp=5.58^&pvModel=longi-620
echo Nhan Ctrl+C de dung may chu.
node tools\serve-energy-preview.mjs
pause
