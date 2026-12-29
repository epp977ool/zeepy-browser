; Zeepy Browser 1.0, by Zeepy
; Installs for the person signed in only, so Windows does not ask for an administrator.
Unicode true
ManifestDPIAware true
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
!include "MUI2.nsh"
!include "FileFunc.nsh"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\Zeepy"
!define CLIENT "Software\Clients\StartMenuInternet\Zeepy"
Name "Zeepy Browser"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Zeepy"
BrandingText "Zeepy Browser ${VERSION}"
VIProductVersion "${VERSION}.0"
VIFileVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Zeepy Browser"
VIAddVersionKey "FileDescription" "Zeepy Browser installer"
VIAddVersionKey "CompanyName" "Zeepy"
VIAddVersionKey "LegalCopyright" "Zeepy"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
!define MUI_ICON "${APP}\assets\icon.ico"
!define MUI_UNICON "${APP}\assets\icon.ico"
!define MUI_FINISHPAGE_TITLE "Zeepy is ready"
!define MUI_FINISHPAGE_TEXT "Open it from the Zeepy icon on your desktop or in the Start menu."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Zeepy.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Zeepy now"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

; Files that are in use cannot be replaced, so an open Zeepy has to close first.
; Run by Zeepy itself (/AUTO), it waits up to 90 seconds for that instead of asking.
Var Auto
Var Left
!macro WAITCLOSED UNF
Function ${UNF}WaitClosed
  StrCpy $Left 90
  again:
  IfFileExists "$INSTDIR\Zeepy.exe" 0 free
  ClearErrors
  FileOpen $0 "$INSTDIR\Zeepy.exe" a
  IfErrors 0 closed
  StrCmp $Auto 1 0 ask
  IntOp $Left $Left - 1
  IntCmp $Left 0 ask ask
  Sleep 1000
  Goto again
  ask:
  MessageBox MB_RETRYCANCEL|MB_ICONINFORMATION "Zeepy is open. Close it, then press Retry." /SD IDCANCEL IDRETRY again
  Abort "Zeepy was still open."
  closed:
  FileClose $0
  free:
FunctionEnd
!macroend
!insertmacro WAITCLOSED ""
!insertmacro WAITCLOSED "un."

Var Open
Var Had
Function .onInit
  ReadRegDWORD $0 HKLM "SOFTWARE\Microsoft\Windows NT\CurrentVersion" "CurrentMajorVersionNumber"
  IntCmp $0 10 ok 0 ok
  MessageBox MB_OK|MB_ICONSTOP "Zeepy needs Windows 10 or 11."
  Abort
  ok:
  ; Always the same folder, so an update never removes anything else.
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Zeepy"
  StrCpy $Auto 0
  StrCpy $Open 0
  ${GetParameters} $1
  ClearErrors
  ${GetOptions} $1 "/AUTO" $2
  IfErrors +2
  StrCpy $Auto 1
  ClearErrors
  ${GetOptions} $1 "/OPEN" $2
  IfErrors +2
  StrCpy $Open 1
FunctionEnd

Function .onInstFailed
  SetErrorLevel 2
FunctionEnd

Section
  Call WaitClosed
  ; The new version is unpacked beside the old one and then takes its place in one step. If anything
  ; stops it half way, the old version is still whole.
  RMDir /r "$INSTDIR-new"
  SetOutPath "$INSTDIR-new"
  ClearErrors
  File /r "${FILES}\*.*"
  IfErrors 0 unpacked
  SetOutPath "$TEMP"
  RMDir /r "$INSTDIR-new"
  Abort "Zeepy could not be unpacked. Is the disk full?"
  unpacked:
  SetOutPath "$TEMP"
  StrCpy $Had 0
  IfFileExists "$INSTDIR\Zeepy.exe" 0 +2
  StrCpy $Had 1
  Call WaitClosed
  RMDir /r "$INSTDIR-old"
  IfFileExists "$INSTDIR\*.*" 0 swap
  StrCpy $Left 10
  move:
  ClearErrors
  Rename "$INSTDIR" "$INSTDIR-old"
  IfErrors 0 swap
  IntOp $Left $Left - 1
  Sleep 1000
  IntCmp $Left 0 0 0 move
  RMDir /r "$INSTDIR-new"
  MessageBox MB_OK|MB_ICONEXCLAMATION "Zeepy's folder is in use. Close any window that shows it, then run this again." /SD IDOK
  Abort "Zeepy's folder was in use."
  swap:
  ClearErrors
  Rename "$INSTDIR-new" "$INSTDIR"
  IfErrors 0 swapped
  Rename "$INSTDIR-old" "$INSTDIR"
  Abort "The new version could not be put in place."
  swapped:
  RMDir /r "$INSTDIR-old"
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall Zeepy.exe"
  ; An update does not bring back a desktop icon that was removed.
  StrCmp $Had 1 0 +2
  IfFileExists "$DESKTOP\Zeepy Browser.lnk" 0 +2
  CreateShortCut "$DESKTOP\Zeepy Browser.lnk" "$INSTDIR\Zeepy.exe" "" "$INSTDIR\Zeepy.exe" 0
  CreateShortCut "$SMPROGRAMS\Zeepy Browser.lnk" "$INSTDIR\Zeepy.exe" "" "$INSTDIR\Zeepy.exe" 0

  ; Settings, Apps
  WriteRegStr HKCU "${UN}" "DisplayName" "Zeepy Browser"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UN}" "Publisher" "Zeepy"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\Zeepy.exe"
  WriteRegStr HKCU "${UN}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Uninstall Zeepy.exe"'
  WriteRegDWORD HKCU "${UN}" "NoModify" 1
  WriteRegDWORD HKCU "${UN}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UN}" "EstimatedSize" "$0"

  ; Lists Zeepy as a browser that can be picked in Windows. It does not make it the default.
  WriteRegStr HKCU "Software\Classes\ZeepyURL" "" "Zeepy web link"
  WriteRegStr HKCU "Software\Classes\ZeepyURL\DefaultIcon" "" "$INSTDIR\Zeepy.exe,0"
  WriteRegStr HKCU "Software\Classes\ZeepyURL\shell\open\command" "" '"$INSTDIR\Zeepy.exe" "%1"'
  WriteRegStr HKCU "${CLIENT}" "" "Zeepy Browser"
  WriteRegStr HKCU "${CLIENT}\DefaultIcon" "" "$INSTDIR\Zeepy.exe,0"
  WriteRegStr HKCU "${CLIENT}\shell\open\command" "" '"$INSTDIR\Zeepy.exe"'
  WriteRegStr HKCU "${CLIENT}\Capabilities" "ApplicationName" "Zeepy Browser"
  WriteRegStr HKCU "${CLIENT}\Capabilities" "ApplicationDescription" "Browser with tabs that dock side by side"
  WriteRegStr HKCU "${CLIENT}\Capabilities" "ApplicationIcon" "$INSTDIR\Zeepy.exe,0"
  WriteRegStr HKCU "${CLIENT}\Capabilities\Startmenu" "StartMenuInternet" "Zeepy"
  WriteRegStr HKCU "${CLIENT}\Capabilities\URLAssociations" "http" "ZeepyURL"
  WriteRegStr HKCU "${CLIENT}\Capabilities\URLAssociations" "https" "ZeepyURL"
  WriteRegStr HKCU "Software\RegisteredApplications" "Zeepy" "${CLIENT}\Capabilities"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  StrCmp $Open 1 0 +2
  Exec '"$INSTDIR\Zeepy.exe"'
SectionEnd

Section "Uninstall"
  StrCpy $Auto 0
  Call un.WaitClosed
  Delete "$DESKTOP\Zeepy Browser.lnk"
  Delete "$SMPROGRAMS\Zeepy Browser.lnk"
  DeleteRegKey HKCU "${UN}"
  DeleteRegKey HKCU "${CLIENT}"
  DeleteRegKey HKCU "Software\Classes\ZeepyURL"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Zeepy"
  ; Only the folder the installer made.
  StrCmp $INSTDIR "$LOCALAPPDATA\Programs\Zeepy" 0 keep
  RMDir /r "$LOCALAPPDATA\Programs\Zeepy"
  keep:
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Delete your Zeepy history, logins, bookmarks and designs too?$\n$\nChoose No to keep them for next time." /SD IDNO IDNO done
  RMDir /r "$APPDATA\Pane Browser 2"
  done:
SectionEnd
