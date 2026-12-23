; SciePad was first released as "Offline Markdown Editor". Installing SciePad removes that version, so people do not end up
; with both. Documents are kept: they live under the app identifier, which has not changed, and the old uninstaller only
; deletes them when someone ticks its box. This runs before installing because both versions register the same file types.
!define OLD_NAME "Offline Markdown Editor"
!define OLD_BINARY "offline-markdown-editor.exe"

; Tauri's installer and uninstaller stop at once with "Insufficient permissions to close" when a program they may not close
; has the app's file open. It may only be a virus scanner that soon lets go, so wait up to 15 seconds for it first.
; Anything else, such as the app itself running, is left to Tauri's own check, which asks the person what to do.
!define WAIT_TRIES 30 ; half a second each

!macro WAIT_FOR_PROTECTED_USE file name
  Push $0
  Push $1
  Push $2
  Push $3
  Push $4
  Push $R9
  StrCpy $4 0
  ${Do}
    StrCpy $3 0
    !insertmacro RestartManager_StartSession $R9
    ${If} $R9 != ""
      !insertmacro RestartManager_RegisterFile $R9 "${file}"
      ${If} $0 = 0
        System::Call 'RSTRTMGR::RmGetList(i $R9, *i .r1, *i .r2, p 0, *i .r3) i .r0'
        ${If} $0 <> 234 ; ERROR_MORE_DATA: something has the file open
          StrCpy $3 0
        ${EndIf}
      ${EndIf}
      !insertmacro RestartManager_EndSession $R9
    ${EndIf}
    IntOp $3 $3 & ${RmRebootReasonPermissionDenied}
    ${If} $3 = 0
    ${OrIf} $4 >= ${WAIT_TRIES}
      ${Break}
    ${EndIf}
    ${If} $4 = 0
      DetailPrint "Waiting for another program to finish using ${name}"
    ${EndIf}
    IntOp $4 $4 + 1
    Sleep 500
  ${Loop}
  Pop $R9
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Pop $0
!macroend

; Uninstalling gives .md and .markdown files back to the app that had them before, which Tauri notes while installing. But
; installing over an existing copy makes it note SciePad itself, and uninstalling gives them back to the noted app even if
; the person has chosen another one since. These macros keep the note right. FILE_CLASS must match the name under
; fileAssociations in tauri.conf.json.
!define FILE_CLASS "Markdown document"
Var PreviousMd
Var PreviousMarkdown

; Reads the app to give the files back to, or nothing if that is unknown.
!macro READ_PREVIOUS_APP ext result
  ReadRegStr ${result} SHCTX "Software\Classes\.${ext}" ""
  ${If} ${result} == "${FILE_CLASS}"
    ReadRegStr ${result} SHCTX "Software\Classes\.${ext}" "${FILE_CLASS}_backup"
    ${If} ${result} == "${FILE_CLASS}" ; an earlier update already lost it
      StrCpy ${result} ""
    ${EndIf}
  ${EndIf}
  ClearErrors
!macroend

!macro NOTE_PREVIOUS_APP ext value
  WriteRegStr SHCTX "Software\Classes\.${ext}" "${FILE_CLASS}_backup" "${value}"
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro WAIT_FOR_PROTECTED_USE "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
  !insertmacro READ_PREVIOUS_APP "md" $PreviousMd
  !insertmacro READ_PREVIOUS_APP "markdown" $PreviousMarkdown
  !insertmacro NOTE_PREVIOUS_APP "md" $PreviousMd
  !insertmacro NOTE_PREVIOUS_APP "markdown" $PreviousMarkdown
!macroend

!macro NSIS_HOOK_POSTINSTALL
  !insertmacro NOTE_PREVIOUS_APP "md" $PreviousMd
  !insertmacro NOTE_PREVIOUS_APP "markdown" $PreviousMarkdown
!macroend

!macro NSIS_HOOK_PREINSTALL
  ReadRegStr $R8 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${OLD_NAME}" "InstallLocation"
  ${If} $R8 == ""
    StrCpy $R8 "$LOCALAPPDATA\${OLD_NAME}"
  ${EndIf}
  ; The registry value is stored in quotes.
  StrCpy $R7 $R8 1
  ${If} $R7 == '"'
    StrCpy $R8 $R8 -1 1
  ${EndIf}
  ${If} ${FileExists} "$R8\uninstall.exe"
    old_version_running:
    nsis_tauri_utils::FindProcessCurrentUser "${OLD_BINARY}"
    Pop $R7
    ${If} $R7 = 0
      IfSilent old_version_done
      MessageBox MB_OKCANCEL|MB_ICONINFORMATION "Please save your work and close ${OLD_NAME}, then choose OK. SciePad replaces it and keeps your documents." IDOK old_version_running
      Goto old_version_done
    ${EndIf}
    DetailPrint "Replacing ${OLD_NAME}"
    !insertmacro WAIT_FOR_PROTECTED_USE "$R8\${OLD_BINARY}" "${OLD_NAME}"
    ; The old uninstaller stops without removing anything when something it may not close is using the program. Its own
    ; file must then stay, or the old version could no longer be uninstalled. $R7 stays empty if it cannot be started.
    StrCpy $R7 ""
    ExecWait '"$R8\uninstall.exe" /S _?=$R8' $R7
    ${If} $R7 != "0"
    ${OrIf} ${FileExists} "$R8\${OLD_BINARY}"
      DetailPrint "Could not remove ${OLD_NAME} (result: $R7)"
      ClearErrors
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "${OLD_NAME} could not be removed. Another program may be using it. Choose Retry to try again, or Cancel to install SciePad and keep the old version, which you can uninstall later." /SD IDCANCEL IDRETRY old_version_running
      Goto old_version_done
    ${EndIf}
    Delete "$R8\uninstall.exe"
    RMDir "$R8"
    old_version_done:
  ${EndIf}
  ; Installing over an existing copy runs the same check.
  !insertmacro WAIT_FOR_PROTECTED_USE "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
  !insertmacro READ_PREVIOUS_APP "md" $PreviousMd
  !insertmacro READ_PREVIOUS_APP "markdown" $PreviousMarkdown
!macroend
