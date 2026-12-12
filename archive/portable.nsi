Unicode true
RequestExecutionLevel user
Name "Slotcar Training"
OutFile "dist/Slotcar-Training.exe"
SetCompressor zlib
SetCompress auto
SilentInstall silent
Section
 InitPluginsDir
 SetOutPath "$PLUGINSDIR\Slotcar"
 File /r "dist/win/*.*"
 ExecWait '"$PLUGINSDIR\Slotcar\Slotcar.exe"'
 IfErrors 0 +2
 MessageBox MB_ICONSTOP "Не удалось запустить Slotcar Training. Требуется Windows 10 или 11 x64."
SectionEnd
