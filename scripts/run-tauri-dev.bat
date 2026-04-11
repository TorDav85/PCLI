@echo off
set PATH=C:\Users\aurelien\.cargo\bin;%%PATH%%
for %%%%P in (1420 1421) do (
  for /f \"tokens=5\" %%%%I in ('C:\Windows\System32\netstat.exe -ano -p tcp | C:\Windows\System32\findstr.exe /r /c:\":%%%%P .*LISTENING\"') do C:\Windows\System32\taskkill.exe /PID %%%%I /F /T
)
call npm run tauri:dev:raw
