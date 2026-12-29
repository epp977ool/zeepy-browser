; Zeepy Browser 1.0, by Zeepy
; The small installer. It gets the full installer of the same version from Zeepy's GitHub releases,
; checks that it is exactly the file this was made for, and runs it.
; Needs: -DURL, -DURL2 (the same without the v in the tag), -DSHA (SHA-256 of the full installer), -DVERSION, -DAPP, -DOUT
Unicode true
ManifestDPIAware true
RequestExecutionLevel user
SetCompressor /SOLID lzma
!addplugindir /x86-unicode "${APP}\tools\nsis"
!include "MUI2.nsh"
!include "FileFunc.nsh"
Name "Zeepy Browser"
OutFile "${OUT}"
BrandingText "Zeepy Browser ${VERSION}"
VIProductVersion "${VERSION}.0"
VIFileVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Zeepy Browser"
VIAddVersionKey "FileDescription" "Zeepy Browser setup"
VIAddVersionKey "CompanyName" "Zeepy"
VIAddVersionKey "LegalCopyright" "Zeepy"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
!define MUI_ICON "${APP}\assets\icon.ico"
!define MUI_FINISHPAGE_TITLE "Zeepy is ready"
!define MUI_FINISHPAGE_TEXT "Open it from the Zeepy icon on your desktop or in the Start menu."
!define MUI_FINISHPAGE_RUN "$LOCALAPPDATA\Programs\Zeepy\Zeepy.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Zeepy now"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_LANGUAGE "English"
Var From
Var Sum

Function .onInit
  ReadRegDWORD $0 HKLM "SOFTWARE\Microsoft\Windows NT\CurrentVersion" "CurrentMajorVersionNumber"
  IntCmp $0 10 ok 0 ok
  MessageBox MB_OK|MB_ICONSTOP "Zeepy needs Windows 10 or 11." /SD IDOK
  Abort
  ok:
  ; Another address can be given for testing. The file still has to be the right one.
  StrCpy $From "${URL}"
  ${GetParameters} $1
  ClearErrors
  ${GetOptions} $1 "/FROM=" $2
  IfErrors +2
  StrCpy $From $2
FunctionEnd

Function .onInstFailed
  SetErrorLevel 2
FunctionEnd

Section
  again:
  IfFileExists "$LOCALAPPDATA\Programs\Zeepy\Zeepy.exe" 0 free
  ClearErrors
  FileOpen $0 "$LOCALAPPDATA\Programs\Zeepy\Zeepy.exe" a
  IfErrors 0 closed
  MessageBox MB_RETRYCANCEL|MB_ICONINFORMATION "Zeepy is open. Close it, then press Retry." /SD IDCANCEL IDRETRY again
  Abort "Zeepy was still open."
  closed:
  FileClose $0
  free:

  InitPluginsDir
  DetailPrint "Downloading Zeepy ${VERSION} (about 110 MB)..."
  fetch:
  inetc::get /CAPTION "Zeepy" /CONNECTTIMEOUT 30 /RECEIVETIMEOUT 60 /RESUME "The connection was lost. Try again?" "$From" "$PLUGINSDIR\zeepy.exe" /END
  Pop $0
  StrCmp $0 "OK" got
  StrCmp $0 "Cancelled" 0 +2
  Abort "Cancelled."
  StrCmp $0 "File Not Found (404)" 0 trouble
  ; The release may be tagged 1.0.1 instead of v1.0.1.
  StrCmp $From "${URL}" 0 missing
  StrCpy $From "${URL2}"
  Goto fetch
  missing:
  StrCmp $From "${URL2}" 0 +2
  StrCpy $From "${URL}"
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Zeepy ${VERSION} is not on its GitHub page right now.$\n$\nTry again later, or get the newest version from github.com/epp977ool/zeepy-browser/releases" /SD IDCANCEL IDRETRY fetch
  Abort "This version is not on GitHub."
  trouble:
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Zeepy could not be downloaded ($0).$\n$\nCheck your internet, then press Retry." /SD IDCANCEL IDRETRY fetch
  Abort "The download failed: $0"
  got:

  DetailPrint "Checking the download..."
  ; The file stays open from here on, so it cannot be swapped between the check and the start.
  StrCpy $Sum ""
  System::Call 'kernel32::CreateFileW(w "$PLUGINSDIR\zeepy.exe", i 0x80000000, i 1, p 0, i 3, i 0, p 0) p .r1'
  System::Call 'kernel32::GetFileSize(p r1, p 0) i .r2'
  System::Call 'kernel32::CreateFileMappingW(p r1, p 0, i 2, i 0, i 0, p 0) p .r3'
  System::Call 'kernel32::MapViewOfFile(p r3, i 4, i 0, i 0, p 0) p .r4'
  System::Alloc 32
  Pop $5
  StrCmp $4 0 checked
  ; 0x41 is SHA-256 in Windows' own crypto library.
  System::Call 'bcrypt::BCryptHash(p 0x41, p 0, i 0, p r4, i r2, p r5, i 32) i .r6'
  StrCmp $6 0 0 checked
  System::Call 'crypt32::CryptBinaryToStringW(p r5, i 32, i 0x4000000C, w .r7, *i 1024) i .r6'
  StrCpy $Sum $7
  checked:
  System::Free $5
  System::Call 'kernel32::UnmapViewOfFile(p r4)'
  System::Call 'kernel32::CloseHandle(p r3)'
  StrCmp $Sum "${SHA}" right
  System::Call 'kernel32::CloseHandle(p r1)'
  Delete "$PLUGINSDIR\zeepy.exe"
  MessageBox MB_OK|MB_ICONSTOP "The download is not the file it should be, so it was not opened. Try again, or tell us on Zeepy's GitHub page." /SD IDOK
  Abort "The download did not pass the check."
  right:

  DetailPrint "Unpacking and installing. This can take a few minutes, and the bar stands still meanwhile..."
  ClearErrors
  ExecWait '"$PLUGINSDIR\zeepy.exe" /S' $0
  IfErrors 0 +2
  StrCpy $0 "blocked"
  System::Call 'kernel32::CloseHandle(p r1)'
  Delete "$PLUGINSDIR\zeepy.exe"
  StrCmp $0 0 done
  MessageBox MB_OK|MB_ICONSTOP "Zeepy could not be installed ($0). If your antivirus stopped it, the full installer is on Zeepy's GitHub releases page." /SD IDOK
  Abort "The install did not finish."
  done:
SectionEnd
