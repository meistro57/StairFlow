@echo off
REM filename: run.bat - start StairFlow on Windows.
REM With Go installed: builds stairflow.exe (shared bids for the whole LAN).
REM Without Go: serves the app with Python (bids save in your browser).
cd /d "%~dp0"
where go >nul 2>nul
if errorlevel 1 goto nogo
go build -o stairflow.exe . && stairflow.exe %*
goto :eof
:nogo
echo Go not found - serving with Python. Bids save in your browser only.
python serve.py %*
