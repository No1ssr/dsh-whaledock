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
$scriptPath = Join-Path $PSScriptRoot '..\tray.ps1'
$scriptPath = [System.IO.Path]::GetFullPath($scriptPath)

$argument = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}" -Config "{1}"' -f $scriptPath, $Config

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
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $argument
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
            if (-not (Get-Task)) { Register-WhaleDockTask $false }
            # A stop flag left over from an earlier stop must not immediately
            # kill the instance we are starting now.
            $stale = Join-Path $cfg.dataDir 'tray.stop'
            Remove-Item $stale -Force -ErrorAction SilentlyContinue
            Start-ScheduledTask -TaskName $TaskName
            Start-Sleep -Milliseconds 1200
            Out-Json (Get-TaskStatus)
        }
        'stop' {
            try { Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue } catch {}
            # The tray polls its stop flag; both paths converge on the same exit.
            $flag = Join-Path $cfg.dataDir 'tray.stop'
            try {
                New-Item -ItemType Directory -Path $cfg.dataDir -Force | Out-Null
                Set-Content -Path $flag -Value (Get-Date).ToString('o') -Encoding UTF8
            } catch {}
            Start-Sleep -Milliseconds 1500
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
