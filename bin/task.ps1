# WhaleDock tray lifetime.
#
# The tray must NOT live in the Harness process tree: everything Harness spawns
# dies with it, which would make "stop DSH" also kill the icon that is supposed
# to start DSH again. A per-user scheduled task is the smallest owner that
# survives, and it doubles as start-at-sign-in.
#
# Actions:
#   register   create/refresh the task pointing at the tray config
#   start      run the task now
#   stop       end the running instance (the tray also exits on its stop flag)
#   unregister delete the task
#   autostart-on   add the AtLogOn trigger
#   autostart-off  remove the AtLogOn trigger (task stays for manual start)
#   status     report task presence, running state and trigger state
#
# Only -Config is passed, so no caller has to quote a path with spaces.

param(
    [Parameter(Mandatory = $true)][string]$Config,
    [Parameter(Mandatory = $true)][ValidateSet('register', 'start', 'stop', 'unregister', 'autostart-on', 'autostart-off', 'status')][string]$Action,
    [string]$TaskName = 'WhaleDock Tray'
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Out-Json($value) {
    $value | ConvertTo-Json -Compress -Depth 6
}

try {
    $cfg = Get-Content $Config -Raw -Encoding UTF8 | ConvertFrom-Json
} catch {
    Out-Json @{ ok = $false; error = "cannot read tray config: $($_.Exception.Message)" }
    exit 1
}

$user = "$env:USERDOMAIN\$env:USERNAME"

# Start the tray through wscript.exe, not powershell.exe directly.
#
# A scheduled task that runs powershell.exe always allocates a console for it;
# with a machine whose default terminal host is a real window (ConHost, or the
# Windows Terminal hand-off that can reparent itself) that console can show a
# window that follows the tray icon around. `-WindowStyle Hidden` only hides it
# after the console exists, which is the flicker/leftover window users see.
#
# wscript.exe is a GUI-subsystem host and never shows a window; tray-launch.vbs
# in turn runs powershell.exe with SW_HIDE, so the console is created hidden
# from the start. The VBS waits for the tray to exit, so this task still reads
# as Running for exactly as long as the tray runs.
$launcher = Join-Path $PSScriptRoot 'tray-launch.vbs'
$launcher = [System.IO.Path]::GetFullPath($launcher)

$argument = '//B //NoLogo "{0}" "{1}"' -f $launcher, $Config

$wscript = if ($env:SystemRoot) { Join-Path $env:SystemRoot 'System32\wscript.exe' } else { 'wscript.exe' }

# True while any tray.ps1 host process is still alive (old launcher or new).
function Get-TrayProcessCount {
    try {
        return @(Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue |
            Where-Object { $_.CommandLine -and $_.CommandLine -match 'tray\.ps1' }).Count
    } catch {
        return 0
    }
}

function Write-StopFlag {
    $flag = Join-Path $cfg.dataDir 'tray.stop'
    try {
        New-Item -ItemType Directory -Path $cfg.dataDir -Force | Out-Null
        Set-Content -Path $flag -Value (Get-Date).ToString('o') -Encoding UTF8
    } catch {}
}

function Get-Task {
    Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
}

function Get-TaskStatus {
    $task = Get-Task
    if (-not $task) {
        return @{ ok = $true; exists = $false; running = $false; autostart = $false }
    }
    $info = Get-ScheduledTaskInfo -TaskName $TaskName -ErrorAction SilentlyContinue
    $autostart = $false
    try {
        $triggers = @($task.Triggers | Where-Object { $_ -and $_.CimClass.CimClassName -eq 'MSFT_TaskLogonTrigger' })
        $autostart = $triggers.Count -gt 0
    } catch {}
    return @{
        ok        = $true
        exists    = $true
        running   = ($task.State -eq 'Running')
        state     = [string]$task.State
        autostart = $autostart
        lastRun   = if ($info) { [string]$info.LastRunTime } else { '' }
        lastCode  = if ($info) { $info.LastTaskResult } else { 0 }
    }
}

function Register-WhaleDockTask([bool]$withLogon) {
    $action = New-ScheduledTaskAction -Execute $wscript -Argument $argument
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
        -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -StartWhenAvailable
    $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
    if ($withLogon) {
        $trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
        Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
            -Principal $principal -Description 'WhaleDock tray icon for DeepSeek Harness (pm2 console).' -Force | Out-Null
    } else {
        # A task without triggers is valid and only runs when started by hand.
        Register-ScheduledTask -TaskName $TaskName -Action $action -Settings $settings `
            -Principal $principal -Description 'WhaleDock tray icon for DeepSeek Harness (pm2 console).' -Force | Out-Null
    }
}

try {
    switch ($Action) {
        'register' {
            $existing = Get-TaskStatus
            Register-WhaleDockTask ([bool]$existing.autostart)
            Out-Json (Get-TaskStatus)
        }
        'start' {
            # Always (re)register, not only when the task is missing: an install
            # upgraded from a pre-0.2.1 version still carries the old
            # powershell.exe action that shows the console window. Re-registering
            # here moves it to the wscript launcher the first time the tray is
            # (re)started.
            $existing = Get-TaskStatus
            Register-WhaleDockTask ([bool]$existing.autostart)
            # A stop flag left over from an earlier stop must not immediately
            # kill the instance we are starting now.
            $stale = Join-Path $cfg.dataDir 'tray.stop'
            Remove-Item $stale -Force -ErrorAction SilentlyContinue
            Start-ScheduledTask -TaskName $TaskName
            Start-Sleep -Milliseconds 1800
            Out-Json (Get-TaskStatus)
        }
        'stop' {
            # Stop the scheduled task, then end the tray host process by name.
            # Two reasons for the second step: Stop-ScheduledTask does not reach
            # a tray that was started by the OLD launcher (a separate
            # powershell.exe), and a tray that has hidden its own window can keep
            # running detached from the task. Ending it removes the console-
            # window host too, so an upgraded install never leaves a duplicate
            # hidden console behind.
            try { Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue } catch {}
            Write-StopFlag
            try {
                Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue |
                    Where-Object { $_.CommandLine -and $_.CommandLine -match 'tray\.ps1' } |
                    ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } catch {} }
            } catch {}
            $deadline = (Get-Date).AddSeconds(4)
            while ((Get-Date) -lt $deadline -and (Get-TrayProcessCount) -gt 0) { Start-Sleep -Milliseconds 200 }
            Out-Json (Get-TaskStatus)
        }
        'unregister' {
            Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
            Out-Json @{ ok = $true; exists = $false; running = $false; autostart = $false }
        }
        'autostart-on' {
            Register-WhaleDockTask $true
            Out-Json (Get-TaskStatus)
        }
        'autostart-off' {
            if (Get-Task) { Register-WhaleDockTask $false }
            Out-Json (Get-TaskStatus)
        }
        'status' {
            Out-Json (Get-TaskStatus)
        }
    }
} catch {
    Out-Json @{ ok = $false; error = $_.Exception.Message }
    exit 1
}
