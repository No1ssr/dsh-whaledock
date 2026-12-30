window.__ModuleLoader__.load({
  id: '@no1ssr/dsh-whaledock',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useRef, useState } = React;

    // ------------------------------------------------------------ dictionary
    const DICT = {
      zh: {
        section: '鲸坞',
        subtitle: 'pm2 托盘控制台：观察、重启、停止，不改动 pm2 里已有的应用定义。',
        versionTitle: '鲸坞版本',
        refresh: '刷新',
        checking: '检测中…',
        pm2Missing: '没有找到 pm2',
        pm2MissingHint: '鲸坞通过 pm2 管理 DSH。装好之后点「重新检测」即可。',
        copy: '复制命令',
        copied: '已复制',
        recheck: '重新检测',
        daemonDown: 'pm2 守护进程没有运行',
        daemonDownHint: '此时 DSH 不受 pm2 管理。请在终端执行 pm2 resurrect 把保存过的应用拉起来。',
        appMissing: 'pm2 里还没有这个应用',
        appMissingHint: '请从终端创建并启动这个应用，或在下方把应用名改成 pm2 里实际使用的名字。',
        portStranger: '端口上有 pm2 之外的 DSH 在运行',
        portStrangerHint: '这是「pm2 显示 stopped 但页面能用」的原因：有个不受 pm2 管辖的 dsh 进程占着端口。「接管」会结束它，再让 pm2 拉起受管实例。页面会短暂断开。',
        adopt: '接管',
        adopting: '接管中…',
        portStrangerForeign: '端口被非 dsh 进程占用，请手工处理',
        status: '状态',
        online: '运行中',
        stopped: '已停止',
        restarts: '重启次数',
        memory: '内存',
        cpu: 'CPU',
        uptime: '已运行',
        script: '脚本',
        cwd: '工作目录',
        stop: '停止',
        restart: '重启',
        confirmStop: '停止后 DSH 页面会断开，pm2 不会自动拉起。确认停止？',
        confirmRestart: '重启期间页面会断开几秒，确认重启？',
        logs: '日志',
        logsOut: '输出',
        logsErr: '错误',
        logsEmpty: '暂无日志',
        close: '关闭',
        autostart: '开机自启',
        autostartHint: '登录 Windows 后由 pm2 resurrect 把应用拉起来。',
        autostartOn: '已启用',
        autostartOff: '未启用',
        autostartUnsupported: '当前平台不支持。',
        autostartNoTask: '尚未创建计划任务，先点「启动托盘」即可。',
        autostartTray: '托盘图标随登录启动',
        autostartPm2: 'pm2 应用随登录恢复',
        autostartPm2Hint: '由 pm2-windows-startup 的登录项执行 pm2 resurrect，与托盘开关互相独立。',
        autostartPm2Missing: '没装 pm2-windows-startup，开启后鲸坞会直接写等价的登录项。',
        autostartPm2EnableFailed: '开启失败：',
        update: '检查更新',
        updateHint: '只检查新版，不下载、不安装。升级请走你自己的流程。',
        channel: '通道',
        running: '当前',
        latest: '最新',
        upToDate: '已是最新',
        newer: '有新版本',
        unknownVersion: '未知',
        checkNow: '立即检查',
        releaseNotes: '发布说明',
        checkedAt: '检查于',
        updateError: '检查失败',
        tray: '托盘',
        trayHint: '托盘图标随窗口常驻，右键即可开关 DSH。',
        trayOff: '未运行',
        trayOld: 'dsh-tray-launcher 的托盘正在运行，鲸坞没有启动自己的托盘。',
        trayStart: '启动托盘',
        trayStop: '关闭托盘',
        trayForce: '强制启动',
        trayRunning: '托盘运行中',
        trayTask: '计划任务',
        unsupported: '托盘与开机自启仅支持 Windows；其余功能照常可用。',
        reconnecting: '重启中，页面会在服务回来后自动刷新…',
        stopping: '正在停止…',
        stoppedHint: '服务已停止，本页也随之失效。要重新启动，请用右下角托盘的「启动」。',
        adoptHint: '正在结束端口上的旧 dsh，等待 pm2 接管…页面会在服务回来后自动刷新。',
        timeout: '等待超时，请查看日志或点「刷新」。',
        timeoutHint: 'pm2 状态可查，但页面一直没等到服务返回。下面可以打开错误日志。',
        viewLogs: '查看错误日志',
        failed: '操作失败',
        portBusy: '端口被非 pm2 进程占用',
        pm2App: 'pm2 应用',
        advanced: '连接与配置',
        advancedHint: '应用名与端口要与 pm2 里的应用一致。改应用名等于新建一个应用，旧应用不会被删除。',
        save: '保存',
        saved: '已保存',
        appNameLabel: '应用名',
        portLabel: '端口',
        cwdLabel: '工作目录（留空用默认）',
        dshBinLabel: 'dsh 入口（留空自动识别）',
        registryLabel: 'npm registry',
        iconLabel: '托盘图标',
      },
      en: {
        section: 'WhaleDock',
        subtitle: 'A pm2 console for the tray: watch, restart, stop. Existing pm2 apps are never redefined.',
        versionTitle: 'WhaleDock version',
        refresh: 'Refresh',
        checking: 'Checking…',
        pm2Missing: 'pm2 not found',
        pm2MissingHint: 'WhaleDock manages Harness through pm2. Install it, then press Recheck.',
        copy: 'Copy command',
        copied: 'Copied',
        recheck: 'Recheck',
        daemonDown: 'The pm2 daemon is not running',
        daemonDownHint: 'DSH is not managed by pm2 right now. Run pm2 resurrect in a terminal to bring back the saved apps.',
        appMissing: 'No pm2 app for this setup yet',
        appMissingHint: 'Create and start the app from a terminal, or change the app name below to the one pm2 actually uses.',
        portStranger: 'A dsh outside pm2 is holding the port',
        portStrangerHint: 'This is why pm2 says stopped while the page still works: an unmanaged dsh holds the port. Adopt ends it and lets pm2 start the managed instance. The page disconnects briefly.',
        adopt: 'Adopt',
        adopting: 'Adopting…',
        portStrangerForeign: 'The port is held by a process that is not dsh; fix it by hand',
        status: 'Status',
        online: 'Online',
        stopped: 'Stopped',
        restarts: 'Restarts',
        memory: 'Memory',
        cpu: 'CPU',
        uptime: 'Uptime',
        script: 'Script',
        cwd: 'Working directory',
        stop: 'Stop',
        restart: 'Restart',
        confirmStop: 'This page disconnects and pm2 will not bring it back. Stop anyway?',
        confirmRestart: 'This page disconnects for a few seconds. Restart now?',
        logs: 'Logs',
        logsOut: 'Output',
        logsErr: 'Errors',
        logsEmpty: 'No log lines yet',
        close: 'Close',
        autostart: 'Start at sign-in',
        autostartHint: 'Runs pm2 resurrect after you sign in to Windows.',
        autostartOn: 'Enabled',
        autostartOff: 'Disabled',
        autostartUnsupported: 'Not supported on this platform.',
        autostartNoTask: 'No scheduled task yet. Press Start tray to create it.',
        autostartTray: 'Tray icon at sign-in',
        autostartPm2: 'Restore pm2 apps at sign-in',
        autostartPm2Hint: 'Runs pm2 resurrect from the pm2-windows-startup logon entry; independent of the tray switch.',
        autostartPm2Missing: 'pm2-windows-startup is not installed; WhaleDock writes the equivalent logon entry itself.',
        autostartPm2EnableFailed: 'Could not enable: ',
        update: 'Update check',
        updateHint: 'Read-only: WhaleDock reports versions and never installs them.',
        channel: 'Channel',
        running: 'Running',
        latest: 'Latest',
        upToDate: 'Up to date',
        newer: 'Newer version available',
        unknownVersion: 'unknown',
        checkNow: 'Check now',
        releaseNotes: 'Release notes',
        checkedAt: 'Checked',
        updateError: 'Check failed',
        tray: 'Tray',
        trayHint: 'The icon lives in the notification area; right-click it to control DSH.',
        trayOff: 'Not running',
        trayOld: 'The dsh-tray-launcher tray is running, so WhaleDock did not start its own.',
        trayStart: 'Start tray',
        trayStop: 'Stop tray',
        trayForce: 'Start anyway',
        trayRunning: 'Tray running',
        trayTask: 'Scheduled task',
        unsupported: 'Tray and start-at-sign-in are Windows-only; the rest still works.',
        reconnecting: 'Restarting. This page reloads as soon as the service is back…',
        stopping: 'Stopping…',
        stoppedHint: 'The service is stopped, so this page no longer works. Use Start in the tray icon to bring it back.',
        adoptHint: 'Ending the old dsh on the port and waiting for pm2 to take over… the page reloads when the service is back.',
        timeout: 'Timed out. Check the logs or press Refresh.',
        timeoutHint: 'pm2 status is readable but the service never came back. Open the error log below.',
        viewLogs: 'Open error log',
        failed: 'Action failed',
        portBusy: 'Port held by a process outside pm2',
        pm2App: 'pm2 app',
        advanced: 'Connection and settings',
        advancedHint: 'App name and port must match the pm2 app. Renaming creates a new app; the old one is not deleted.',
        save: 'Save',
        saved: 'Saved',
        appNameLabel: 'App name',
        portLabel: 'Port',
        cwdLabel: 'Working directory (empty uses the default)',
        dshBinLabel: 'dsh entry (empty is auto-detected)',
        registryLabel: 'npm registry',
        iconLabel: 'Tray icon',
      },
    };

    const zh = (lang) => String(lang || '').toLowerCase().startsWith('zh');

    // --------------------------------------------------------------- styles
    const S = {
      wrap: { display: 'flex', flexDirection: 'column', gap: 20, padding: '8px 0 24px', width: '100%', minWidth: 0 },
      head: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
      // Matches the host settings page title (18px / 500).
      title: { fontSize: 18, lineHeight: '28px', fontWeight: 500, color: 'var(--dsw-alias-label-primary)' },
      titleRow: { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 },
      version: {
        fontSize: 11.5,
        lineHeight: '18px',
        padding: '0 7px',
        borderRadius: 999,
        border: '1px solid var(--dsw-alias-border-l2)',
        color: 'var(--dsw-alias-label-secondary)',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        whiteSpace: 'nowrap',
      },
      subtitle: { fontSize: 12.5, color: 'var(--dsw-alias-label-secondary)', marginTop: 4, lineHeight: 1.5 },
      card: {
        // Same card chrome as the host's own settings sections.
        border: '0.5px solid var(--dsw-alias-settings-card-stroke)',
        background: 'var(--dsw-alias-settings-card-fill)',
        borderRadius: 'var(--dsw-radius-xl)',
        padding: '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        minWidth: 0,
      },
      cardHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
      cardTitle: { fontSize: 13, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
      hint: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.55 },
      row: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
      grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 },
      metric: {
        border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: 8,
        padding: '8px 10px',
        background: 'var(--dsw-alias-bg-layer-2)',
        minWidth: 0,
      },
      metricLabel: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' },
      metricValue: { fontSize: 13, color: 'var(--dsw-alias-label-primary)', marginTop: 2, wordBreak: 'break-all' },
      actions: { display: 'flex', gap: 8, flexWrap: 'wrap' },
      btn: {
        appearance: 'none',
        border: '1px solid var(--dsw-alias-border-l2)',
        background: 'transparent',
        color: 'var(--dsw-alias-label-primary)',
        borderRadius: 8,
        padding: '5px 12px',
        fontSize: 12.5,
        cursor: 'pointer',
        lineHeight: 1.6,
      },
      btnPrimary: {
        appearance: 'none',
        border: '1px solid var(--dsw-alias-brand-primary)',
        background: 'var(--dsw-alias-brand-primary)',
        color: 'var(--dsw-alias-bg-base)',
        borderRadius: 8,
        padding: '5px 12px',
        fontSize: 12.5,
        cursor: 'pointer',
        lineHeight: 1.6,
      },
      btnDanger: {
        appearance: 'none',
        border: '1px solid var(--dsw-alias-state-error-primary)',
        background: 'transparent',
        color: 'var(--dsw-alias-state-error-primary)',
        borderRadius: 8,
        padding: '5px 12px',
        fontSize: 12.5,
        cursor: 'pointer',
        lineHeight: 1.6,
      },
      disabled: { opacity: 0.45, cursor: 'not-allowed' },
      pill: { fontSize: 11.5, padding: '2px 8px', borderRadius: 999, border: '1px solid var(--dsw-alias-border-l2)' },
      code: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize: 11.5,
        background: 'var(--dsw-alias-bg-layer-2)',
        border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: 6,
        padding: '6px 8px',
        color: 'var(--dsw-alias-label-primary)',
        overflowX: 'auto',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-all',
      },
      logBody: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize: 11,
        lineHeight: 1.5,
        background: 'var(--dsw-alias-bg-layer-2)',
        border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: 8,
        padding: 10,
        maxHeight: 240,
        overflow: 'auto',
        whiteSpace: 'pre-wrap',
        color: 'var(--dsw-alias-label-secondary)',
        margin: 0,
      },
      overlay: {
        position: 'fixed',
        inset: 0,
        background: 'color-mix(in srgb, var(--dsw-alias-bg-base) 78%, transparent)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 60,
      },
      overlayCard: {
        border: '0.5px solid var(--dsw-alias-settings-card-stroke)',
        background: 'var(--dsw-alias-bg-overlay)',
        borderRadius: 'var(--dsw-radius-xl)',
        padding: '18px 22px',
        maxWidth: 420,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        boxShadow: 'var(--dsw-elevation-panel)',
      },
      error: { fontSize: 12, color: 'var(--dsw-alias-state-error-primary)', lineHeight: 1.55 },
      ok: { fontSize: 12, color: 'var(--dsw-alias-state-success-primary)' },
      warn: { fontSize: 12, color: 'var(--dsw-alias-state-warn-primary)', lineHeight: 1.55 },
      tab: (active) => ({
        appearance: 'none',
        border: 'none',
        borderBottom: `2px solid ${active ? 'var(--dsw-alias-brand-primary)' : 'transparent'}`,
        background: 'transparent',
        color: active ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
        padding: '3px 2px',
        fontSize: 12,
        cursor: 'pointer',
      }),
    };

    // ------------------------------------------------------------- utilities
    const api = (path, init) =>
      fetch(path, {
        credentials: 'same-origin',
        ...init,
        headers: { 'content-type': 'application/json', ...(init && init.headers) },
      }).then(async (response) => {
        let body = null;
        try {
          body = await response.json();
        } catch {
          body = null;
        }
        if (!response.ok) {
          const reason = body && (body.error || body.detail) ? body.error || body.detail : `HTTP ${response.status}`;
          throw new Error(reason);
        }
        return body;
      });

    const post = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body || {}) });

    const bytes = (n) => {
      const value = Number(n) || 0;
      if (value >= 1024 ** 3) return `${(value / 1024 ** 3).toFixed(1)} GB`;
      if (value >= 1024 ** 2) return `${Math.round(value / 1024 ** 2)} MB`;
      if (value >= 1024) return `${Math.round(value / 1024)} KB`;
      return `${value} B`;
    };

    const duration = (since) => {
      if (!since) return '—';
      const ms = Date.now() - Number(since);
      if (!Number.isFinite(ms) || ms < 0) return '—';
      const minutes = Math.floor(ms / 60_000);
      if (minutes < 1) return '<1m';
      if (minutes < 60) return `${minutes}m`;
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return `${hours}h ${minutes % 60}m`;
      return `${Math.floor(hours / 24)}d ${hours % 24}h`;
    };

    const time = (iso, lang) => {
      if (!iso) return '—';
      try {
        return new Date(iso).toLocaleString(zh(lang) ? 'zh-CN' : 'en-US', { hour12: false });
      } catch {
        return iso;
      }
    };

    function Card(props) {
      return h('section', { style: S.card }, props.children);
    }

    function Metric({ label, value, mono }) {
      return h(
        'div',
        { style: S.metric },
        h('div', { style: S.metricLabel }, label),
        h('div', { style: { ...S.metricValue, ...(mono ? { fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: 11.5 } : null) } }, value),
      );
    }

    function Btn({ children, onClick, kind, disabled, title }) {
      const base = kind === 'primary' ? S.btnPrimary : kind === 'danger' ? S.btnDanger : S.btn;
      return h(
        'button',
        {
          type: 'button',
          onClick: disabled ? undefined : onClick,
          title,
          style: { ...base, ...(disabled ? S.disabled : null) },
        },
        children,
      );
    }

    function Field({ label, value, onChange, placeholder, disabled }) {
      return h(
        'label',
        { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
        h('span', { style: S.metricLabel }, label),
        h('input', {
          type: 'text',
          value: value ?? '',
          placeholder,
          disabled,
          onChange: (event) => onChange(event.target.value),
          style: {
            border: '1px solid var(--dsw-alias-border-l2)',
            background: 'var(--dsw-alias-bg-base)',
            color: 'var(--dsw-alias-label-primary)',
            borderRadius: 8,
            padding: '5px 9px',
            fontSize: 12.5,
            fontFamily: 'inherit',
          },
        }),
      );
    }

    // ---------------------------------------------------------------- page
    function makePage(ctx) {
      const langOf = () => {
        try {
          return ctx.locale.getLocale().active;
        } catch {
          return (typeof navigator !== 'undefined' && navigator.language) || 'en';
        }
      };

      return function WhaleDockPage() {
        const [lang, setLang] = useState(langOf);
        const t = useCallback((key) => (zh(lang) ? DICT.zh : DICT.en)[key] ?? key, [lang]);
        const [data, setData] = useState(null);
        const [error, setError] = useState('');
        const [busy, setBusy] = useState('');
        const [notice, setNotice] = useState('');
        const [copied, setCopied] = useState(false);
        const [logTab, setLogTab] = useState('');
        const [logText, setLogText] = useState(null);
        const [phase, setPhase] = useState(null);
        const [draft, setDraft] = useState(null);
        const [settingsSaved, setSettingsSaved] = useState(false);
        const [timedOut, setTimedOut] = useState(false);
        const mounted = useRef(true);

        useEffect(() => {
          mounted.current = true;
          let unsubscribe = () => {};
          try {
            unsubscribe = ctx.locale.subscribe(() => setLang(langOf()));
          } catch {
            // locale service absent: keep the initial language
          }
          return () => {
            mounted.current = false;
            unsubscribe();
          };
        }, []);

        const load = useCallback(
          async (quiet) => {
            try {
              const next = await api('/api/whaledock/status');
              if (!mounted.current) return;
              setData(next);
              setError('');
              const app = next && next.app;
              if (phase && next && next.installed) {
                if (phase === 'stop') {
                  if (!app || app.status !== 'online') setPhase({ kind: 'stopped' });
                } else if (app && app.status === 'online') {
                  // pm2 keeps reporting the OLD process as online for about a
                  // second after we ask for a restart, so "online" alone would
                  // reload straight into a refused connection. Wait for the
                  // pid to change (restart) or for the app to be seen down
                  // first (start), and only then reload.
                  const replaced = phase.pidAtStart === undefined || app.pid !== phase.pidAtStart;
                  // An adopt is only done when no unmanaged listener still
                  // holds the port. Reloading on `online` alone would bounce
                  // straight back into the crash loop the moment pm2 reports a
                  // transient child — which made the old adopt look like a
                  // no-op while the tray kept flapping.
                  const adoptedClean = phase.kind !== 'adopt' || next.portHeldByStranger !== true;
                  if ((phase === 'start' || replaced) && adoptedClean) window.location.reload();
                }
              }
            } catch (failure) {
              if (!mounted.current) return;
              if (!quiet) setError(String(failure.message || failure));
              if (phase === 'stop') setPhase({ kind: 'stopped' });
            }
          },
          [phase],
        );

        useEffect(() => {
          load(true);
          const timer = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            load(true);
          }, 5000);
          return () => clearInterval(timer);
        }, [load]);

        // A restart that never comes back must say so instead of spinning
        // forever: after this long the overlay offers logs and a manual retry.
        useEffect(() => {
          if (!phase || phase.kind === 'stopped') return undefined;
          setTimedOut(false);
          const timer = setTimeout(() => setTimedOut(true), 90_000);
          return () => clearTimeout(timer);
        }, [phase]);

        const act = useCallback(
          async (name, path, body, nextPhase) => {
            setBusy(name);
            setNotice('');
            try {
              await post(path, body);
              if (nextPhase) setPhase(nextPhase);
              else await load(true);
            } catch (failure) {
              setNotice(`${t('failed')}: ${failure.message || failure}`);
            } finally {
              setBusy('');
            }
          },
          [t],
        );

        const pm2 = data || {};
        const app = pm2.app;
        const online = Boolean(app && app.status === 'online');
        const pm2Ready = Boolean(pm2.installed);
        const daemonOnline = Boolean(pm2.daemonOnline);
        const settings = pm2.settings || {};

        useEffect(() => {
          if (!data || draft) return;
          setDraft({
            appName: settings.appName ?? '',
            port: String(settings.port ?? ''),
            cwd: settings.cwd ?? '',
            dshBin: settings.dshBin ?? '',
            registryBase: settings.registryBase ?? '',
            trayIcon: settings.trayIcon ?? 'whale-girl',
          });
        }, [data]);

        const copyCommand = useCallback(async () => {
          const text = (pm2.installCommand || 'npm i -g pm2').trim();
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          } catch {
            setNotice(text);
          }
        }, [pm2.installCommand]);

        const openLogs = useCallback(
          async (which) => {
            setLogTab(which);
            setLogText(null);
            try {
              const logs = await api(`/api/whaledock/logs?which=${which}&lines=120`);
              setLogText((logs && logs.lines ? logs.lines : []).join('\n') || '');
            } catch (failure) {
              setLogText(String(failure.message || failure));
            }
          },
          [],
        );

        // This is WhaleDock's own version, read by the Host from its package
        // manifest. It is separate from the "Running" DSH version in the update
        // card. An older Host that does not send the field simply shows no badge.
        const pluginVersion = typeof pm2.whaleDockVersion === 'string' ? pm2.whaleDockVersion.trim() : '';
        const versionBadge = pluginVersion
          ? h('span', {
              style: S.version,
              title: `${t('versionTitle')} ${pluginVersion}`,
              'aria-label': `${t('versionTitle')} ${pluginVersion}`,
            }, `v${pluginVersion}`)
          : null;

        const header = h(
          'div',
          null,
          h('div', { style: S.head }, h('div', { style: S.titleRow }, h('div', { style: S.title }, t('section')), versionBadge), h(Btn, { onClick: () => load(false), disabled: busy === 'refresh' }, busy === 'refresh' ? t('checking') : t('refresh'))),
          h('div', { style: S.subtitle }, t('subtitle')),
        );

        // ------------------------------------------------------------ pm2 card
        let pm2Body;
        if (!data) {
          // Before the first status arrives the page must not claim anything
          // about pm2: an unknown state is not the same as "not installed".
          pm2Body = h('div', { style: S.hint }, t('checking'));
        } else if (!pm2Ready) {
          pm2Body = h(
            React.Fragment,
            null,
            h('div', { style: S.cardTitle }, t('pm2Missing')),
            h('div', { style: S.hint }, t('pm2MissingHint')),
            h('div', { style: S.row }, h('code', { style: { ...S.code, flex: 1 } }, pm2.installCommand || 'npm i -g pm2'), h(Btn, { onClick: copyCommand }, copied ? t('copied') : t('copy'))),
            h('div', { style: S.actions }, h(Btn, { kind: 'primary', onClick: () => act('recheck', '/api/whaledock/pm2/install-check'), disabled: busy === 'recheck' }, t('recheck'))),
            pm2.searched && pm2.searched.length ? h('div', { style: S.hint }, pm2.searched.join('  ·  ')) : null,
          );
        } else if (!daemonOnline) {
          pm2Body = h(
            React.Fragment,
            null,
            h('div', { style: S.cardTitle }, t('daemonDown')),
            h('div', { style: S.hint }, t('daemonDownHint')),
            pm2.detail ? h('pre', { style: S.logBody }, String(pm2.detail)) : null,
          );
        } else if (!app) {
          pm2Body = h(
            React.Fragment,
            null,
            h('div', { style: S.cardTitle }, t('appMissing')),
            h('div', { style: S.hint }, t('appMissingHint')),
            pm2.portBusyByOther ? h('div', { style: S.warn }, `${t('portBusy')}: pid ${(pm2.portOwners || []).join(', ')}`) : null,
          );
        } else {
          // A stopped pm2 record plus a live port means an unmanaged dsh owns
          // the port; "start" can only ever fail there, so the page offers the
          // one action that actually fixes it.
          const stranger = pm2.portHeldByStranger ? (pm2.strangers || []) : [];
          const strangerIsDsh = stranger.length > 0 && stranger.every((o) => o.isDsh);
          pm2Body = h(
            React.Fragment,
            null,
            h(
              'div',
              { style: S.cardHead },
              h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                h('span', { style: S.cardTitle }, `${app.name}`),
                h('span', { style: { ...S.pill, color: online ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-idle-primary)' } }, online ? t('online') : t('stopped')),
              ),
              // No "start" button on purpose: this page only exists while DSH
              // is running, so a start control can never be the thing that
              // brings it back. The real states are restart, stop, and the
              // unmanaged-port takeover below.
              h('div', { style: S.actions },
                strangerIsDsh
                  ? h(Btn, {
                      kind: 'primary',
                      onClick: () => {
                        if (!window.confirm(t('portStrangerHint'))) return;
                        act('adopt', '/api/whaledock/app/adopt', {}, { kind: 'adopt' });
                      },
                      disabled: busy === 'adopt',
                    }, busy === 'adopt' ? t('adopting') : t('adopt'))
                  : null,
                h(Btn, { onClick: () => { if (!window.confirm(t('confirmRestart'))) return; act('restart', '/api/whaledock/app/restart', {}, { kind: 'restart', pidAtStart: app.pid }); }, disabled: !online || busy === 'restart' }, t('restart')),
                h(Btn, { kind: 'danger', onClick: () => { if (!window.confirm(t('confirmStop'))) return; act('stop', '/api/whaledock/app/stop', {}, { kind: 'stop', pidAtStart: app.pid }); }, disabled: !online || busy === 'stop' }, t('stop')),
              ),
            ),
            stranger.length
              ? h('div', { style: S.warn },
                  strangerIsDsh
                    ? `${t('portStranger')}: pid ${stranger.map((o) => o.pid).join(', ')}。${t('portStrangerHint')}`
                    : `${t('portStrangerForeign')}: pid ${stranger.map((o) => o.pid).join(', ')}`)
              : null,
            h(
              'div',
              { style: S.grid },
              h(Metric, { label: t('restarts'), value: String(app.restarts ?? 0) }),
              h(Metric, { label: t('memory'), value: bytes(app.memory) }),
              h(Metric, { label: t('cpu'), value: `${app.cpu ?? 0}%` }),
              h(Metric, { label: t('uptime'), value: duration(app.uptime) }),
              h(Metric, { label: t('pm2App'), value: `${app.name} · pid ${app.pid || '—'}` }),
            ),
            h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
              h('div', { style: S.metricLabel }, t('script')),
              h('code', { style: S.code }, app.script || '—'),
              h('div', { style: S.metricLabel }, t('cwd')),
              h('code', { style: S.code }, app.cwd || '—'),
            ),
            h('div', { style: S.actions },
              h(Btn, { onClick: () => (logTab === 'out' ? (setLogTab(''), setLogText(null)) : openLogs('out')) }, t('logsOut')),
              h(Btn, { onClick: () => (logTab === 'err' ? (setLogTab(''), setLogText(null)) : openLogs('err')) }, t('logsErr')),
            ),
            logTab
              ? h(
                  'div',
                  null,
                  h('pre', { style: S.logBody }, logText === null ? t('checking') : logText || t('logsEmpty')),
                )
              : null,
          );
        }

        // --------------------------------------------------------- autostart
        const autostart = pm2.autostart || {};
        const logon = pm2.logonStartup || {};
        const trayKnown = Boolean(data);

        const Switch = ({ on, disabled, onToggle, label, name }) =>
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 } },
            h('span', { style: { ...S.hint, whiteSpace: 'nowrap', color: on ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-label-secondary)' } }, label),
            h(
              'button',
              {
                type: 'button',
                role: 'switch',
                'aria-checked': on ? 'true' : 'false',
                'aria-label': `${name}: ${label}`,
                disabled,
                onClick: disabled ? undefined : onToggle,
                style: {
                  width: 38,
                  height: 22,
                  borderRadius: 999,
                  border: '1px solid var(--dsw-alias-border-l2)',
                  background: on ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-bg-layer-2)',
                  position: 'relative',
                  cursor: disabled ? 'not-allowed' : 'pointer',
                  padding: 0,
                  opacity: disabled ? 0.45 : 1,
                },
              },
              h('span', {
                style: {
                  position: 'absolute',
                  top: 2,
                  left: on ? 18 : 2,
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  background: on ? 'var(--dsw-alias-bg-base)' : 'var(--dsw-alias-label-secondary)',
                  transition: 'left 120ms ease',
                },
              }),
            ),
          );

        // Two independent logon hooks; showing both stops the "I enabled
        // autostart but DSH did not come back" confusion.
        const autostartRow = h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 14 } },
          h(
            'div',
            { style: S.row },
            h('div', { style: { minWidth: 0 } },
              h('div', { style: S.cardTitle }, t('autostartTray')),
              h('div', { style: S.hint }, !data ? t('checking') : autostart.supported === false ? t('autostartUnsupported') : autostart.taskName ? t('autostartHint') : t('autostartNoTask')),
              autostart.taskName ? h('div', { style: S.hint }, `${t('trayTask')}: ${autostart.taskName}`) : null,
            ),
            h(Switch, {
              on: Boolean(autostart.enabled),
              disabled: busy === 'autostart' || !pm2Ready,
              label: autostart.enabled ? t('autostartOn') : t('autostartOff'),
              name: t('autostartTray'),
              onToggle: () => act('autostart', '/api/whaledock/autostart', { enabled: !autostart.enabled, target: 'tray' }),
            }),
          ),
          h(
            'div',
            { style: S.row },
            h('div', { style: { minWidth: 0 } },
              h('div', { style: S.cardTitle }, t('autostartPm2')),
              h('div', { style: S.hint }, !data ? t('checking') : logon.supported === false ? t('autostartUnsupported') : t('autostartPm2Hint')),
              logon.supported && logon.helperInstalled === false ? h('div', { style: S.warn }, t('autostartPm2Missing')) : null,
              logon.value ? h('div', { style: S.hint, wordBreak: 'break-all' }, logon.value) : null,
            ),
            h(Switch, {
              on: Boolean(logon.enabled),
              disabled: busy === 'logonStartup' || !pm2Ready,
              label: logon.enabled ? t('autostartOn') : t('autostartOff'),
              name: t('autostartPm2'),
              onToggle: () => act('logonStartup', '/api/whaledock/autostart', { enabled: !logon.enabled, target: 'pm2' }),
            }),
          ),
        );

        // ------------------------------------------------------------- update
        const update = pm2.update || {};
        const updateCard = h(
          Card,
          null,
          h('div', { style: S.cardHead },
            h('div', null, h('div', { style: S.cardTitle }, t('update')), h('div', { style: S.hint }, t('updateHint'))),
            h(Btn, { onClick: () => act('update', '/api/whaledock/update?force=1'), disabled: busy === 'update' }, busy === 'update' ? t('checking') : t('checkNow')),
          ),
          h('div', { style: S.grid },
            h(Metric, { label: t('running'), value: update.runningVersion || t('unknownVersion'), mono: true }),
            h(Metric, { label: `${t('latest')} (${update.channel || 'latest'})`, value: update.latest || '—', mono: true }),
            h(Metric, { label: t('channel'), value: update.channel || 'latest' }),
            h(Metric, { label: t('checkedAt'), value: update.checkedAt ? time(update.checkedAt, lang) : '—' }),
          ),
          update.error
            ? h('div', { style: S.error }, `${t('updateError')}: ${update.error}`)
            : update.latest
              ? h('div', { style: update.isNewer ? S.warn : S.ok }, update.isNewer ? `${t('newer')}: ${update.latest}` : t('upToDate'))
              : null,
          h('div', { style: S.actions },
            update.npmUrl ? h('a', { href: update.npmUrl, target: '_blank', rel: 'noreferrer', style: { ...S.hint, color: 'var(--dsw-alias-brand-primary)' } }, 'npm') : null,
            update.pageUrl ? h('a', { href: update.pageUrl, target: '_blank', rel: 'noreferrer', style: { ...S.hint, color: 'var(--dsw-alias-brand-primary)' } }, t('releaseNotes')) : null,
          ),
        );

        // ---------------------------------------------------------------- tray
        const tray = pm2.tray || {};
        const trayCard = h(
          Card,
          null,
          h('div', { style: S.cardHead },
            h('div', null,
              h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                h('span', { style: S.cardTitle }, t('tray')),
                tray.running || tray.oldTrayRunning
                  ? h('span', { style: { ...S.pill, color: 'var(--dsw-alias-state-success-primary)' } }, t('trayRunning'))
                  : h('span', { style: { ...S.pill, color: 'var(--dsw-alias-state-idle-primary)' } }, trayKnown ? t('trayOff') : t('checking')),
              ),
              h('div', { style: S.hint }, !pm2.supported ? t('unsupported') : t('trayHint')),
              pm2.supported && tray.taskExists
                ? h('div', { style: S.hint }, `${t('trayTask')}: WhaleDock Tray · ${t('autostart')}: ${pm2.autostart && pm2.autostart.enabled ? t('autostartOn') : t('autostartOff')}`)
                : null,
              tray.notice === 'dsh-tray-launcher' ? h('div', { style: S.warn }, t('trayOld')) : null,
            ),
            h('div', { style: S.actions },
              h(Btn, { onClick: () => act('trayStart', '/api/whaledock/tray/start', { force: false }), disabled: !pm2.supported || busy === 'trayStart' }, busy === 'trayStart' ? t('checking') : t('trayStart')),
              tray.notice === 'dsh-tray-launcher' ? h(Btn, { onClick: () => act('trayForce', '/api/whaledock/tray/start', { force: true }), disabled: busy === 'trayForce' }, t('trayForce')) : null,
              h(Btn, { onClick: () => act('trayStop', '/api/whaledock/tray/stop'), disabled: !pm2.supported || busy === 'trayStop' || !(tray.running || tray.taskExists) }, busy === 'trayStop' ? t('stopping') : t('trayStop')),
            ),
          ),
        );

        const advancedCard = h(
          Card,
          null,
          h('div', { style: S.cardHead },
            h('div', null, h('div', { style: S.cardTitle }, t('advanced')), h('div', { style: S.hint }, t('advancedHint'))),
            h('div', { style: S.actions },
              settingsSaved ? h('span', { style: S.ok }, t('saved')) : null,
              h(
                'button',
                {
                  type: 'button',
                  style: S.btnPrimary,
                  onClick: async () => {
                    setBusy('save');
                    setSettingsSaved(false);
                    try {
                      await post('/api/whaledock/config', {
                        ...draft,
                        port: Number(draft.port) || undefined,
                      });
                      setSettingsSaved(true);
                      await load(false);
                    } catch (failure) {
                      setNotice(`${t('failed')}: ${failure.message || failure}`);
                    } finally {
                      setBusy('');
                    }
                  },
                  disabled: busy === 'save' || !draft,
                },
                t('save'),
              ),
            ),
          ),
          draft
            ? h(
                'div',
                { style: S.grid },
                h(Field, { label: t('appNameLabel'), value: draft.appName, onChange: (v) => setDraft({ ...draft, appName: v }) }),
                h(Field, { label: t('portLabel'), value: draft.port, onChange: (v) => setDraft({ ...draft, port: v }) }),
                h(Field, { label: t('cwdLabel'), value: draft.cwd, onChange: (v) => setDraft({ ...draft, cwd: v }) }),
                h(Field, { label: t('dshBinLabel'), value: draft.dshBin, onChange: (v) => setDraft({ ...draft, dshBin: v }) }),
                h(Field, { label: t('registryLabel'), value: draft.registryBase, onChange: (v) => setDraft({ ...draft, registryBase: v }) }),
                h(
                  'label',
                  { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
                  h('span', { style: S.metricLabel }, t('iconLabel')),
                  h(
                    'select',
                    {
                      value: draft.trayIcon,
                      onChange: (event) => setDraft({ ...draft, trayIcon: event.target.value }),
                      style: {
                        border: '1px solid var(--dsw-alias-border-l2)',
                        background: 'var(--dsw-alias-bg-base)',
                        color: 'var(--dsw-alias-label-primary)',
                        borderRadius: 8,
                        padding: '6px 9px',
                        fontSize: 12.5,
                      },
                    },
                    ['liangzu', 'whale-girl', 'deepseek'].map((key) => h('option', { key, value: key }, key)),
                  ),
                ),
              )
            : null,
        );

        // The heading must name the action the user actually pressed; a
        // "start" must never be titled "restart".
        const overlayTitle = !phase
          ? ''
          : phase.kind === 'stopped' || phase.kind === 'stop'
            ? t('stopped')
            : phase.kind === 'adopt'
              ? t('adopt')
              : t('restart');
        const overlayBody = !phase
          ? ''
          : phase.kind === 'stopped'
            ? t('stoppedHint')
            : phase.kind === 'stop'
              ? t('stopping')
              : phase.kind === 'adopt'
                ? t('adoptHint')
                : t('reconnecting');

        const overlay = phase
          ? h('div', { style: S.overlay },
              h('div', { style: S.overlayCard },
                h('div', { style: S.cardTitle }, overlayTitle),
                h('div', { style: S.hint }, timedOut ? t('timeout') : overlayBody),
                timedOut
                  ? h('div', { style: S.warn }, t('timeoutHint'))
                  : null,
                h('div', { style: S.actions },
                  // No start control here either: this page is served by the
                  // very process that was stopped, so its own buttons cannot
                  // be the path back. The tray icon owns restarting.
                  timedOut
                    ? h(Btn, { onClick: () => { setPhase(null); setTimedOut(false); openLogs('err'); } }, t('viewLogs'))
                    : null,
                  h(Btn, { onClick: () => { setPhase(null); setTimedOut(false); load(false); } }, timedOut ? t('refresh') : t('close')),
                ),
              ),
            )
          : null;

        return h(
          'div',
          { style: S.wrap },
          header,
          error ? h('div', { style: S.error }, error) : null,
          notice ? h('div', { style: S.error }, notice) : null,
          h(Card, null, pm2Body),
          h(Card, null, autostartRow),
          updateCard,
          trayCard,
          advancedCard,
          overlay,
        );
      };
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        const Page = makePage(ctx);
        ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            {
              name: 'settings.section',
              id: 'whaledock',
              order: 46,
              label: () => {
                let active = '';
                try {
                  active = ctx.locale.getLocale().active;
                } catch {
                  active = (typeof navigator !== 'undefined' && navigator.language) || 'en';
                }
                return zh(active) ? '鲸坞' : 'WhaleDock';
              },
            },
            Page,
          ),
        );
      },
    };
  },
});
