# WhaleDock tray icon.
#
# Started detached by the Host plugin. It only ever calls
# `node bin/pm2ctl.mjs <command>`: it never starts `dsh web` itself and never
# kills a process by command line, so pm2 stays the single owner of DSH.
#
# Menu: open UI · logs · status · start / stop / restart · check update ·
#       switch icon · exit tray

#
# The Host writes one JSON file and passes only its path, so no launcher
# (scheduled task, debug console, manual run) ever has to quote a path with
# spaces.
#
#   tray.config.json:
#   { "node": "...", "pm2ctl": "...", "appName": "dsh-web", "port": 3080,
#     "dataDir": "...", "iconKey": "whale-girl", "iconDir": "...", "pollMs": 5000 }

param(
    [Parameter(Mandatory = $true)][string]$Config
)

$ErrorActionPreference = 'SilentlyContinue'

$trayConfig = $null
try { $trayConfig = Get-Content $Config -Raw -Encoding UTF8 | ConvertFrom-Json } catch { exit 3 }
if (-not $trayConfig) { exit 3 }

$Node    = [string]$trayConfig.node
$Pm2ctl  = [string]$trayConfig.pm2ctl
$AppName = if ($trayConfig.appName) { [string]$trayConfig.appName } else { 'dsh-web' }
$Port    = if ($trayConfig.port) { [int]$trayConfig.port } else { 3080 }
$DataDir = [string]$trayConfig.dataDir
$IconKey = if ($trayConfig.iconKey) { [string]$trayConfig.iconKey } else { 'whale-girl' }
$IconDir = [string]$trayConfig.iconDir
$PollMs  = if ($trayConfig.pollMs) { [int]$trayConfig.pollMs } else { 5000 }

if (-not $Node -or -not (Test-Path $Node)) { exit 4 }
if (-not $Pm2ctl -or -not (Test-Path $Pm2ctl)) { exit 5 }
if (-not $DataDir) { exit 6 }

[System.Threading.Thread]::CurrentThread.CurrentCulture = [System.Globalization.CultureInfo]::InvariantCulture

$logDir = Join-Path $DataDir 'logs'
New-Item -ItemType Directory -Path $logDir -Force | Out-Null
$trayLog = Join-Path $logDir 'tray.log'
$stopFlag = Join-Path $DataDir 'tray.stop'
$statePath = Join-Path $DataDir 'state.json'
$url = "http://127.0.0.1:$Port/"

function Write-TrayLog($message) {
    try {
        $line = '{0} {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $message
        Add-Content -Path $trayLog -Value $line -Encoding UTF8
        $content = Get-Content -Path $trayLog -ErrorAction SilentlyContinue
        if ($content -and $content.Count -gt 200) {
            $content | Select-Object -Last 200 | Set-Content -Path $trayLog -Encoding UTF8
        }
    } catch {}
}

# Hide any console this process may have inherited, without a respawn.
try {
    Add-Type -Name WDock -Namespace Win32 -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern bool FreeConsole();
[DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow();
[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
'@
    [void][Win32.WDock]::ShowWindow([Win32.WDock]::GetConsoleWindow(), 0)
    [void][Win32.WDock]::FreeConsole()
} catch {}

# Single instance: the Host may spawn us again after a restart.
$createdNew = $null
$mutex = New-Object System.Threading.Mutex($true, 'Global\dsh-whaledock-tray', [ref]$createdNew)
if (-not $createdNew) { exit 0 }
Write-TrayLog "tray started for $AppName on port $Port"

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

function Get-CtlArgs([string[]]$extra) {
    return @($Pm2ctl) + $extra + @('--json', '--data-dir', $DataDir, '--app', $AppName, '--port', "$Port")
}

# Run pm2ctl and return its JSON object, or $null. Never shows a console.
function Invoke-Ctl([string[]]$extra, [int]$timeoutMs = 30000) {
    try {
        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = $Node
        $psi.Arguments = (Get-CtlArgs $extra | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } }) -join ' '
        $psi.UseShellExecute = $false
        $psi.CreateNoWindow = $true
        $psi.RedirectStandardOutput = $true
        $psi.RedirectStandardError = $true
        $process = New-Object System.Diagnostics.Process
        $process.StartInfo = $psi
        [void]$process.Start()
        if (-not $process.WaitForExit($timeoutMs)) {
            try { $process.Kill() } catch {}
            return $null
        }
        $text = $process.StandardOutput.ReadToEnd()
        $line = ($text -split "`r?`n" | Where-Object { $_.Trim() -ne '' } | Select-Object -Last 1)
        if (-not $line) { return $null }
        return $line | ConvertFrom-Json
    } catch {
        Write-TrayLog ('ctl failed: ' + $_.Exception.Message)
        return $null
    }
}

function Get-StateJson {
    try {
        if (Test-Path $statePath) { return (Get-Content $statePath -Raw | ConvertFrom-Json) }
    } catch {}
    return $null
}

function Save-StateField([string]$name, $value) {
    try {
        $current = Get-StateJson
        if (-not $current) { $current = [pscustomobject]@{} }
        $current | Add-Member -MemberType NoteProperty -Name $name -Value $value -Force
        $current | ConvertTo-Json -Depth 8 | Set-Content -Path $statePath -Encoding UTF8
    } catch {}
}

$icons = @{
    'liangzu'    = 'liangzu.ico'
    'whale-girl' = 'whale-girl.ico'
    'deepseek'   = 'deepseek.ico'
}
if (-not $icons.ContainsKey($IconKey)) { $IconKey = 'whale-girl' }

function Resolve-Icon([string]$key) {
    if ($IconDir) {
        $candidate = Join-Path $IconDir $icons[$key]
        if (Test-Path $candidate) {
            try { return New-Object System.Drawing.Icon($candidate) } catch {}
        }
    }
    return [System.Drawing.SystemIcons]::Application
}

$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Icon = Resolve-Icon $IconKey
$tray.Text = "WhaleDock · $AppName"
$tray.Visible = $true

# Only a stop flag written after this instance started counts. Otherwise a
# flag from an earlier "stop" would terminate the next launch immediately.
$script:startedAt = Get-Date
try { Remove-Item $stopFlag -Force -ErrorAction SilentlyContinue } catch {}

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$menu.ShowImageMargin = $false

$miOpen = $menu.Items.Add('打开界面 / Open UI')
$miStatus = $menu.Items.Add('状态未知')
$miStatus.Enabled = $false
$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator)) | Out-Null
$miStart = $menu.Items.Add('启动 / Start')
$miAdopt = $menu.Items.Add('接管端口上的 dsh / Adopt stray dsh')
$miRestart = $menu.Items.Add('重启 / Restart')
$miStop = $menu.Items.Add('停止 / Stop')
$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator)) | Out-Null
$miLogsOut = $menu.Items.Add('输出日志 / Output log')
$miLogsErr = $menu.Items.Add('错误日志 / Error log')
$miUpdate = $menu.Items.Add('检查更新 / Check update')
$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator)) | Out-Null
$miIcon = $menu.Items.Add('切换图标 / Icon')
$miExit = $menu.Items.Add('退出托盘 / Exit tray')

$iconMenu = New-Object System.Windows.Forms.ContextMenuStrip
foreach ($key in @('liangzu', 'whale-girl', 'deepseek')) {
    $item = $iconMenu.Items.Add($key)
    $item.Tag = $key
    $item.add_Click({
        param($sender, $eventArgs)
        $key = $sender.Tag
        $tray.Icon = Resolve-Icon $key
        Save-StateField 'trayIcon' $key
        Write-TrayLog "icon switched to $key"
    }.GetNewClosure())
}
$miIcon.DropDown = $iconMenu
$tray.ContextMenuStrip = $menu

$miOpen.add_Click({ Start-Process $url })
$miStart.add_Click({
    [void](Invoke-Ctl @('start'))
    Write-TrayLog 'start requested'
})
$miAdopt.add_Click({
    $answer = [System.Windows.Forms.MessageBox]::Show(
        '端口上有 pm2 之外的 dsh 进程在运行。接管会结束它，改由 pm2 拉起受管实例，页面会短暂断开。' + "`r`n`r`nAn unmanaged dsh holds the port. Adopt ends it and lets pm2 serve. The page disconnects briefly.",
        'WhaleDock',
        [System.Windows.Forms.MessageBoxButtons]::YesNo,
        [System.Windows.Forms.MessageBoxIcon]::Warning)
    if ($answer -eq [System.Windows.Forms.DialogResult]::Yes) {
        [void](Invoke-Ctl @('adopt') 40000)
        Write-TrayLog 'adopt requested'
    }
})
$miRestart.add_Click({
    [void](Invoke-Ctl @('restart'))
    Write-TrayLog 'restart requested'
})
$miStop.add_Click({
    $answer = [System.Windows.Forms.MessageBox]::Show(
        '停止后 DSH 页面会断开，pm2 不会自动拉起。继续？' + "`r`n`r`nStopping disconnects this page and pm2 will not bring it back.",
        'WhaleDock',
        [System.Windows.Forms.MessageBoxButtons]::YesNo,
        [System.Windows.Forms.MessageBoxIcon]::Warning)
    if ($answer -eq [System.Windows.Forms.DialogResult]::Yes) {
        [void](Invoke-Ctl @('stop'))
        Write-TrayLog 'stop requested'
    }
})
$miLogsOut.add_Click({
    $status = Invoke-Ctl @('status')
    $file = if ($status -and $status.app -and $status.app.outLog) { $status.app.outLog } else { Join-Path $logDir 'dsh-web.out.log' }
    if (Test-Path $file) { Start-Process notepad.exe $file } else { [System.Windows.Forms.MessageBox]::Show("没有日志文件：$file", 'WhaleDock') }
})
$miLogsErr.add_Click({
    $status = Invoke-Ctl @('status')
    $file = if ($status -and $status.app -and $status.app.errLog) { $status.app.errLog } else { Join-Path $logDir 'dsh-web.err.log' }
    if (Test-Path $file) { Start-Process notepad.exe $file } else { [System.Windows.Forms.MessageBox]::Show("没有日志文件：$file", 'WhaleDock') }
})
$miUpdate.add_Click({
    $result = Invoke-Ctl @('update')
    $tray.BalloonTipTitle = 'WhaleDock'
    if (-not $result) {
        $tray.BalloonTipText = '检查更新失败 / update check failed'
    } elseif ($result.error) {
        $tray.BalloonTipText = "检查失败: $($result.error)"
    } elseif ($result.isNewer) {
        $tray.BalloonTipText = "有新版本 $($result.latest)（当前 $($result.runningVersion)）"
    } else {
        $tray.BalloonTipText = "已是最新 $($result.runningVersion)"
    }
    $tray.ShowBalloonTip(4000)
    Write-TrayLog ('update check: ' + ($result | ConvertTo-Json -Compress))
})
$miExit.add_Click({
    Write-TrayLog 'tray exit requested'
    $tray.Visible = $false
    [System.Windows.Forms.Application]::Exit()
})

$script:lastOnline = $null

function Update-Tray {
    if (Test-Path $stopFlag) {
        $written = $null
        try { $written = (Get-Item $stopFlag -ErrorAction Stop).LastWriteTime } catch {}
        if ($written -and $written -gt $script:startedAt) {
            Remove-Item $stopFlag -Force -ErrorAction SilentlyContinue
            Write-TrayLog 'stop flag found; exiting'
            $tray.Visible = $false
            [System.Windows.Forms.Application]::Exit()
            return
        }
    }

    $status = Invoke-Ctl @('status') 20000
    if (-not $status) {
        $miStatus.Text = 'pm2 无响应 / pm2 not responding'
        $tray.Text = "WhaleDock · $AppName · ?"
        return
    }

    if (-not $status.installed) {
        $miStatus.Text = '未安装 pm2 / pm2 not installed'
        $tray.Text = "WhaleDock · pm2 missing"
        $miStart.Enabled = $false
        $miAdopt.Visible = $false
        $miRestart.Enabled = $false
        $miStop.Enabled = $false
        return
    }

    if (-not $status.daemonOnline) {
        $miStatus.Text = 'pm2 守护进程未运行 / daemon down'
        $tray.Text = "WhaleDock · daemon down"
        $miStart.Enabled = $true
        $miAdopt.Visible = $false
        $miRestart.Enabled = $false
        $miStop.Enabled = $false
        return
    }

    if (-not $status.app) {
        $miStatus.Text = "$AppName 未创建 / app missing"
        $tray.Text = "WhaleDock · no app"
        $miStart.Enabled = $false
        $miAdopt.Visible = $false
        $miRestart.Enabled = $false
        $miStop.Enabled = $false
        return
    }

    $app = $status.app
    $online = ($app.status -eq 'online')
    $memoryMb = if ($app.memory) { [math]::Round(($app.memory / 1MB)) } else { 0 }
    $miStatus.Text = '{0} · {1} · {2} MB · 重启 {3}' -f $app.name, $app.status, $memoryMb, $app.restarts
    $tray.Text = "WhaleDock · $AppName · $($app.status)"
    $miStart.Enabled = -not $online
    $miRestart.Enabled = $online
    $miStop.Enabled = $online

    # An unmanaged dsh on the port is the one case "start" cannot fix, so the
    # menu swaps in the takeover item and says why in the status line.
    $strangers = @($status.strangers | Where-Object { $_ })
    $dshStrangers = @($strangers | Where-Object { $_.isDsh })
    $showAdopt = ($status.portHeldByStranger -eq $true) -and ($strangers.Count -gt 0) -and
                ($dshStrangers.Count -eq $strangers.Count)
    $miAdopt.Visible = $showAdopt
    $miStart.Enabled = (-not $online) -and (-not $strangers.Count)
    if ($strangers.Count) {
        $pids = ($strangers | ForEach-Object { $_.pid }) -join ','
        $miStatus.Text = if ($showAdopt) {
            "端口被 pm2 外的 dsh 占用 (pid $pids) · pm2 $($app.status)"
        } else {
            "端口被非 dsh 进程占用 (pid $pids) · pm2 $($app.status)"
        }
    }

    if ($script:lastOnline -ne $online) {
        if ($null -ne $script:lastOnline) {
            $tray.BalloonTipTitle = 'WhaleDock'
            $tray.BalloonTipText = if ($online) { 'DSH 已启动 / online' } else { 'DSH 已停止 / stopped' }
            $tray.ShowBalloonTip(2500)
        }
        $script:lastOnline = $online
    }
}

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = [Math]::Max(2000, $PollMs)
$timer.add_Tick({ Update-Tray })
$timer.Start()
Update-Tray

[System.Windows.Forms.Application]::Run()

$timer.Stop()
$tray.Visible = $false
$tray.Dispose()
try { [void]$mutex.ReleaseMutex() } catch {}
Write-TrayLog 'tray exited'
