@echo off
setlocal EnableExtensions
pushd "%~dp0.." || exit /b 1
set "ROOT=%CD%"
set "PROJECT=%ROOT%\SlotLab.uproject"
if not defined UE_ROOT for %%V in (5.6 5.7 5.8) do (
    if not defined UE_ROOT if exist "%ProgramFiles%\Epic Games\UE_%%V\Engine\Build\BatchFiles\Build.bat" set "UE_ROOT=%ProgramFiles%\Epic Games\UE_%%V"
    if not defined UE_ROOT for /f "tokens=2,*" %%A in ('reg query "HKLM\SOFTWARE\EpicGames\Unreal Engine\%%V" /v InstalledDirectory 2^>nul') do if "%%A"=="REG_SZ" set "UE_ROOT=%%B"
)
set "BIN=%UE_ROOT%\Engine\Binaries\Win64"
set "TOOLS=%UE_ROOT%\Engine\Build\BatchFiles"
if not exist "%BIN%\UnrealEditor-Cmd.exe" (
    echo Unreal Engine 5.6 not found. See README.md or set UE_ROOT to your engine folder.
    goto :fail
)
echo [1/3] Building the editor module using "%UE_ROOT%"
call "%TOOLS%\Build.bat" SlotLabEditor Win64 Development -Project="%PROJECT%" -WaitMutex -NoHotReloadFromIDE
if errorlevel 1 goto :fail
if exist "Saved\SlotLab.ready" if exist "Content\Generated\M_Body.uasset" if exist "Content\Generated\M_T_Club0.uasset" goto :ready
echo [2/3] Importing textures and creating materials
if exist "Saved\SlotLab.ready" del "Saved\SlotLab.ready"
"%BIN%\UnrealEditor-Cmd.exe" "%PROJECT%" -run=pythonscript -script="%ROOT%\Tools\prepare.py" -unattended -nop4 -nosplash -nullrhi -stdout
if errorlevel 1 goto :fail
if not exist "Saved\SlotLab.ready" goto :fail
:ready
if /I "%~1"=="Package" goto :package
echo [3/3] Starting SlotLab
"%BIN%\UnrealEditor.exe" "%PROJECT%" /Engine/Maps/Entry -game -windowed -ResX=1600 -ResY=900 -NoSplash
if errorlevel 1 goto :fail
goto :done
:package
echo [3/3] Packaging Windows Development build
call "%TOOLS%\RunUAT.bat" BuildCookRun -project="%PROJECT%" -noP4 -platform=Win64 -clientconfig=Development -build -cook -map=/Engine/Maps/Entry -stage -pak -prereqs -archive -archivedirectory="%ROOT%\Builds" -unattended
if errorlevel 1 goto :fail
echo Open Builds\Windows\SlotLab.exe. Distribute the whole Windows directory.
:done
popd
exit /b 0
:fail
echo SlotLab did not start or package. Check Saved\Logs and the first error above.
popd
exit /b 1
