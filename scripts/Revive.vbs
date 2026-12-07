' V5.4.4 - starts scripts\Revive.ps1 with NO window at all (even "powershell -WindowStyle Hidden" flashes a console each time it starts).
' Used only by the small user task "WebNine PDF Voice - revive" (hooks\pre-run.d\30-register-revive.ps1). Argument 1 = the main project folder, no trailing backslash.
Set sh = CreateObject("WScript.Shell")
root = WScript.Arguments(0)
sh.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -File """ & root & "\scripts\Revive.ps1"" -Root """ & root & """", 0, False
