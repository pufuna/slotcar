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

AllowSkipFiles off

; An install and an uninstall must not swap the same folders. The
; process owns the handle until it exits, even on a failed setup.
!macro ClaimSetup
 System::Call 'kernel32::CreateMutexW(p 0, i 0, w "Local\SlotcarTrainingSetup") p.r0 ?e'
 Pop $1
 ${If} $0 == 0
 ${OrIf} $1 == 183
  MessageBox MB_OK|MB_ICONEXCLAMATION "Установка или удаление Slotcar Training уже выполняется. Дождитесь завершения." /SD IDOK
  SetErrorLevel 3
  Abort
 ${EndIf}
!macroend

; Record only setup stages. Close on every line so an interrupted run
; leaves a readable trace, even while a retry dialog is on screen.
!macro Stage message
 ClearErrors
 FileOpen $8 "$INSTDIR\Slotcar-setup.log" a
 IfErrors +4
 FileSeek $8 0 END
 FileWrite $8 "${message}$\r$\n"
 FileClose $8
 ClearErrors
!macroend

Var sourceDir
Var destDir
Var attempts
Var suffix
Function MoveFolder
 StrCpy $attempts 0
 retry:
 ClearErrors
 Rename "$INSTDIR\$sourceDir" "$INSTDIR\$destDir"
 IfErrors 0 done
 ${If} $attempts == 0
  !insertmacro Stage "waiting $sourceDir -> $destDir"
 ${EndIf}
 ${If} $attempts >= 40
  !insertmacro Stage "blocked $sourceDir -> $destDir"
  SetErrors
  Return
 ${EndIf}
 Sleep 250
 IntOp $attempts $attempts + 1
 Goto retry
 done:
 !insertmacro Stage "moved $sourceDir -> $destDir"
FunctionEnd

; A stale extraction must never be merged into the new payload. Keep
; it intact, including any files not covered by our removal manifest.
Function Preserve
 StrCpy $suffix 0
 next:
 IntOp $suffix $suffix + 1
 StrCpy $destDir "saved-$sourceDir-$suffix"
 IfFileExists "$INSTDIR\$destDir" next
 Call MoveFolder
FunctionEnd

!macro Keep name
 IfFileExists "$INSTDIR\${name}" 0 +4
 StrCpy $sourceDir "${name}"
 Call Preserve
 IfErrors recoveryError
!macroend

!macro Move from to
 StrCpy $sourceDir "${from}"
 StrCpy $destDir "${to}"
 Call MoveFolder
!macroend

Section
 ${IfNot} ${RunningX64}
  MessageBox MB_OK|MB_ICONSTOP "Требуется Windows x64." /SD IDOK
  Abort
 ${EndIf}
 !insertmacro ClaimSetup
 SetShellVarContext current
 StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Slotcar Training"
 SetOutPath "$INSTDIR"
 ClearErrors
 FileOpen $8 "$INSTDIR\Slotcar-setup.log" w
 IfErrors +3
 FileWrite $8 "setup ${VERSION}$\r$\n"
 FileClose $8
 ; If setup stopped between the two renames, restore the working
 ; application before doing any extraction or moving other files.
 IfFileExists "$INSTDIR\app\Slotcar.exe" prepared
 !insertmacro Keep "app"
 IfFileExists "$INSTDIR\previous\Slotcar.exe" 0 prepared
 !insertmacro Move "previous" "app"
 IfErrors recoveryError
 prepared:
 !insertmacro Keep "previous"
 !insertmacro Keep "staging"
 !insertmacro Stage "extracting"
 SetOutPath "$INSTDIR\staging"
 File /r "dist/win/*.*"
 SetOutPath "$INSTDIR"
 !insertmacro Stage "extracted"
 IfFileExists "$INSTDIR\app\Slotcar.exe" 0 activate
 retry:
 !insertmacro Move "app" "previous"
 IfErrors 0 activate
 MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Windows не освободила папку игры. Закройте Slotcar Training и нажмите «Повторить». При отмене прежняя версия останется на месте." /SD IDCANCEL IDRETRY retry
 Goto cancel
 activate:
 !insertmacro Move "staging" "app"
 IfErrors 0 success
 IfFileExists "$INSTDIR\previous\Slotcar.exe" 0 failed
 !insertmacro Move "previous" "app"
 IfErrors recoveryError
 failed:
 MessageBox MB_OK|MB_ICONSTOP "Не удалось установить новую версию. Проверьте права на папку игры и повторите установку." /SD IDOK
 cancel:
 ; Only remove files from this setup's own fresh extraction.
 StrCpy $0 "$INSTDIR\staging"
 !include "dist/prune.nsh"
 !insertmacro Stage "cancelled"
 SetErrorLevel 2
 Abort
 recoveryError:
 !insertmacro Stage "recovery pending"
 MessageBox MB_OK|MB_ICONSTOP "Не удалось переместить папку $sourceDir. Закройте игру и снова запустите установщик. Сохранённые файлы остались в папке Slotcar Training." /SD IDOK
 SetErrorLevel 2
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
 !insertmacro Stage "installed"
 Exec '"$INSTDIR\app\Slotcar.exe"'
 ${If} ${Errors}
  !insertmacro Stage "launch failed"
  MessageBox MB_OK|MB_ICONEXCLAMATION "Игра установлена. Запустите её с рабочего стола." /SD IDOK
 ${Else}
  !insertmacro Stage "started"
 ${EndIf}
SectionEnd
Section "Uninstall"
 !insertmacro ClaimSetup
 SetShellVarContext current
 Delete "$INSTDIR\Slotcar-setup.log"
 Delete "$SMPROGRAMS\Slotcar Training.lnk"
 Delete "$DESKTOP\Slotcar Training.lnk"
 DeleteRegKey HKCU "${APPKEY}"
 StrCpy $0 "$INSTDIR\app"
 !include "dist/prune.nsh"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
SectionEnd
