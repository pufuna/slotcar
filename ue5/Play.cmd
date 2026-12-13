@echo off
call "%~dp0Tools\Launch.cmd" Play
if errorlevel 1 (pause & exit /b 1)
