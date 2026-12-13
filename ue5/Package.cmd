@echo off
call "%~dp0Tools\Launch.cmd" Package
if errorlevel 1 (pause & exit /b 1)
