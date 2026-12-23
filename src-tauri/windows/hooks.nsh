; SciePad was first released as "Offline Markdown Editor". Installing SciePad removes that version, so people do not end up
; with both. Documents are kept: they live under the app identifier, which has not changed, and the old uninstaller only
; deletes them when someone ticks its box. This runs before installing because both versions register the same file types.
!define OLD_NAME "Offline Markdown Editor"
!define OLD_BINARY "offline-markdown-editor.exe"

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
!macroend
