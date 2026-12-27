; Removing Gatekeeper (not updating it) also takes it out of the browsers it was locked in (src/browsers.ts).
; The app keeps that script in its data folder while the lock is on; Windows asks for administrator rights.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    IfFileExists "$APPDATA\Gatekeeper\browser-unlock.ps1" 0 +2
      ExecWait `powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "try { Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File \"$APPDATA\Gatekeeper\browser-unlock.ps1\"' } catch {}"`
  ${endIf}
!macroend
