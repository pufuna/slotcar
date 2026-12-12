Unicode true
Icon "slotcar.ico"
UninstallIcon "slotcar.ico"
RequestExecutionLevel user
!include "LogicLib.nsh"
!include "x64.nsh"
!define APPKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\SlotcarTraining"
Name "Slotcar Training ${VERSION}"
OutFile "dist/Slotcar-Training.exe"
InstallDir "$LOCALAPPDATA\Programs\Slotcar Training"
SetCompressor zlib
SetCompress auto
ShowInstDetails nevershow
AutoCloseWindow true
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
LoadLanguageFile "${NSISDIR}\Contrib\Language files\Russian.nlf"
Section
 ${IfNot} ${RunningX64}
  MessageBox MB_ICONSTOP "Требуется Windows x64."
  Abort
 ${EndIf}
 SetShellVarContext current
 StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Slotcar Training"
 SetOutPath "$INSTDIR\staging"
 File /r "dist/win/*.*"
 SetOutPath "$INSTDIR"
 IfFileExists "$INSTDIR\app\Slotcar.exe" 0 activate
 retry:
 ClearErrors
 Rename "$INSTDIR\app" "$INSTDIR\previous"
 IfErrors 0 activate
 MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Закройте Slotcar Training и повторите установку." IDRETRY retry
 Abort
 activate:
 ClearErrors
 Rename "$INSTDIR\staging" "$INSTDIR\app"
 IfErrors 0 success
 Rename "$INSTDIR\previous" "$INSTDIR\app"
 MessageBox MB_ICONSTOP "Не удалось установить новую версию. Проверьте права на папку приложения."
 Abort
 success:
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 SetOutPath "$INSTDIR\app"
 CreateShortCut "$SMPROGRAMS\Slotcar Training.lnk" "$INSTDIR\app\Slotcar.exe"
 CreateShortCut "$DESKTOP\Slotcar Training.lnk" "$INSTDIR\app\Slotcar.exe"
 WriteRegStr HKCU "${APPKEY}" "DisplayName" "Slotcar Training"
 WriteRegStr HKCU "${APPKEY}" "DisplayVersion" "${VERSION}"
 WriteRegStr HKCU "${APPKEY}" "DisplayIcon" "$INSTDIR\app\Slotcar.exe"
 WriteRegStr HKCU "${APPKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 StrCpy $0 "$INSTDIR\previous"
 !include "dist/prune.nsh"
 Exec '"$INSTDIR\app\Slotcar.exe"'
SectionEnd
Section "Uninstall"
 SetShellVarContext current
 Delete "$SMPROGRAMS\Slotcar Training.lnk"
 Delete "$DESKTOP\Slotcar Training.lnk"
 DeleteRegKey HKCU "${APPKEY}"
 StrCpy $0 "$INSTDIR\app"
 !include "dist/prune.nsh"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
SectionEnd
