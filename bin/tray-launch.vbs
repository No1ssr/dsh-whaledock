' WhaleDock tray launcher.
'
' Starts tray.ps1 with NO console window.
'
' Why this file exists: powershell.exe is a console executable. Even with
' `-WindowStyle Hidden`, when a scheduled task (or a logged-on shell) starts it,
' Windows allocates a console for it and — depending on the machine's default
' terminal host — a window can appear and follow the tray icon. Launching it
' from wscript.exe with a window style of 0 sets STARTF_USESHOWWINDOW/SW_HIDE,
' so the console is created hidden instead of being shown and then hidden by
' tray.ps1. wscript.exe itself is a GUI-subsystem host and never shows a window.
'
' Run(cmd, 0, True): style 0 = hidden, True = wait. Waiting keeps this wscript
' process alive for as long as the tray runs, so the scheduled task still
' reports State = Running (which is what the Host and the tray menu read).
'
' Usage: wscript.exe //B //NoLogo tray-launch.vbs <tray.config.json>

Option Explicit

Dim fso, shell, cfg, here, tray, cmd

If WScript.Arguments.Count < 1 Then WScript.Quit 2
cfg = WScript.Arguments(0)

Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

' This script lives in <plugin>\bin, next to task.ps1; tray.ps1 is one level up.
here = fso.GetParentFolderName(WScript.ScriptFullName)
tray = fso.GetParentFolderName(here) & "\tray.ps1"

If Not fso.FileExists(tray) Then WScript.Quit 3

cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & tray & """ -Config """ & cfg & """"

' 0 = hidden window, True = wait for the tray to exit.
shell.Run cmd, 0, True
