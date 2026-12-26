!include "MUI2.nsh"

Name "Spark Professional"
OutFile "dist/Spark-Professional-Windows-Setup.exe"
Unicode True
InstallDir "$LOCALAPPDATA\Programs\Spark Professional"
InstallDirRegKey HKCU "Software\Spark Professional" "Install_Dir"
RequestExecutionLevel user
SetCompressor zlib

!define MUI_ABORTWARNING
!define MUI_ICON "build/icon.ico"
!define MUI_UNICON "build/icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Spark Professional.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Launch Spark Professional (Infinity Engine)"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

Section "Spark Professional" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"
  File /r "dist\win-unpacked\*.*"

  WriteRegStr HKCU "Software\Spark Professional" "Install_Dir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SparkProfessional" "DisplayName" "Spark Professional (Infinity Engine)"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SparkProfessional" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SparkProfessional" "DisplayIcon" "$INSTDIR\Spark Professional.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SparkProfessional" "Publisher" "Trevor Galactic / Totally New Technologies"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SparkProfessional" "DisplayVersion" "1.1.0"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SparkProfessional" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SparkProfessional" "NoRepair" 1

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  CreateDirectory "$SMPROGRAMS\Spark Professional"
  CreateShortcut "$SMPROGRAMS\Spark Professional\Spark Professional.lnk" "$INSTDIR\Spark Professional.exe" "" "$INSTDIR\resources\app\build\icon.ico" 0
  CreateShortcut "$SMPROGRAMS\Spark Professional\Uninstall Spark Professional.lnk" "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\Spark Professional.lnk" "$INSTDIR\Spark Professional.exe" "" "$INSTDIR\resources\app\build\icon.ico" 0
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\Spark Professional.lnk"
  RMDir /r "$SMPROGRAMS\Spark Professional"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SparkProfessional"
  DeleteRegKey HKCU "Software\Spark Professional"
SectionEnd
