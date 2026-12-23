/**
 * dsh-file-share · Client half (hand-written __ModuleLoader__ bundle, no build step).
 *
 * Adds one row, 「分享」 (Share), to DSH's shared file context menu via the public `contextMenus` service.
 * The row opens a plugin-owned dialog in `shell.overlay`. Choosing a channel asks the Host half
 * (same-origin local route) to put the file on the clipboard as CF_HDROP and open that client.
 * Nothing is uploaded, pasted, or sent automatically.
 */
window.__ModuleLoader__.load({
  id: '@mwk719/dsh-file-share',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement

    const NS = 'dsh-file-share'
    const ICON_KEY = 'dsh-file-share.share'
    const OVERLAY_ID = 'dsh-file-share.overlay'
    const TITLE_ID = 'dshfs-title'

    const zh = {
      menuShare: '分享',
      menuFailed: '无法打开分享面板',
      title: '分享文件',
      close: '关闭',
      loading: '正在读取文件信息…',
      loadFailed: '无法读取这个文件的信息。它可能已被移动或删除。',
      fileKind: '本地文件',
      intro: '先把文件复制到系统剪贴板，再打开应用。请在应用里选择联系人或群，粘贴后手动发送。',
      channelsLabel: '选择分享渠道',
      openApp: '复制文件并打开{app}',
      opening: '正在打开{app}…',
      hint: '打开{app}，由你选择联系人并粘贴发送',
      busy: '正在复制文件并打开{app}…',
      successTitle: '文件已复制，已打开{app}',
      successBody: '请在{app}里选择联系人或群，按 Ctrl+V 粘贴，然后手动发送。',
      noAutoSend: 'DSH 不会自动选择联系人或发送消息。',
      privacy: '只把本地文件放入剪贴板，不上传文件、不读取聊天内容。',
      appWechat: '微信',
      appFeishu: '飞书',
      appDingtalk: '钉钉',
      unavailable: '未检测到客户端',
      appNotFound: '未检测到{app}客户端。',
      clipboardFailed: '无法写入系统剪贴板，请稍后重试。',
      launchFailed: '文件已复制到剪贴板，但无法打开{app}。请手动打开{app}后粘贴。',
      appRunningNoWindow: '检测到{app}正在运行，但没有找到可用的主窗口。文件已复制到剪贴板，请从托盘或任务栏打开{app}后重试。',
      windowNotFound: '已启动{app}，但等待主窗口超时。文件已复制到剪贴板，请手动打开{app}后粘贴发送。',
      activationUnavailable: '无法检测或恢复{app}窗口。文件已复制到剪贴板，请手动打开{app}后粘贴发送。',
      needsUserOpen: '文件已复制到剪贴板。{app}当前在系统托盘或已最小化，请从托盘或任务栏手动打开{app}，再选择联系人或群按 Ctrl+V 粘贴并发送。',
      focusWarning: '窗口已恢复；如果没有出现在最前面，请点任务栏里的{app}。',
      fileMissing: '找不到这个文件，它可能已被移动或删除。',
      unsupportedPlatform: '此功能仅在 Windows 桌面版 DSH 可用。',
      unsupportedChannel: '不支持的分享渠道。',
      forbidden: '请求来源校验未通过，已拒绝本次分享。请刷新页面后重试。',
      networkError: '无法连接 DSH 本地服务，请刷新页面后重试。',
      genericError: '分享失败，请重试。',
      errorTitle: '未能完成分享',
    }
    const en = {
      menuShare: 'Share',
      menuFailed: 'Could not open the share dialog',
      title: 'Share file',
      close: 'Close',
      loading: 'Reading file details…',
      loadFailed: 'Could not read this file. It may have been moved or deleted.',
      fileKind: 'Local file',
      intro: 'Copy the file to the system clipboard, then open an app. Choose a chat or group in the app, paste, and send manually.',
      channelsLabel: 'Choose a sharing channel',
      openApp: 'Copy file and open {app}',
      opening: 'Opening {app}…',
      hint: 'Open {app}; you choose the chat and paste',
      busy: 'Copying the file and opening {app}…',
      successTitle: 'File copied. {app} is open.',
      successBody: 'In {app}, choose a chat or group, press Ctrl+V to paste, then send manually.',
      noAutoSend: 'DSH never chooses a recipient or sends the message for you.',
      privacy: 'Only places the local file on the clipboard. No uploads, no chat access.',
      appWechat: 'WeChat',
      appFeishu: 'Feishu',
      appDingtalk: 'DingTalk',
      unavailable: 'App not detected',
      appNotFound: '{app} was not found on this computer.',
      clipboardFailed: 'Could not write to the system clipboard. Try again.',
      launchFailed: 'The file is on the clipboard, but {app} could not be opened. Open {app} yourself and paste.',
      appRunningNoWindow: '{app} is running, but no usable main window was found. The file is on the clipboard. Open {app} from the tray or taskbar and try again.',
      windowNotFound: '{app} was started, but its main window did not appear in time. The file is on the clipboard; open {app} and paste manually.',
      activationUnavailable: 'Could not find or restore the {app} window. The file is on the clipboard; open {app} and paste manually.',
      needsUserOpen: 'The file is on the clipboard. {app} is in the system tray or minimized. Open {app} from the tray or taskbar, then choose a chat and paste with Ctrl+V.',
      focusWarning: 'The window was restored. If it is not in front, click {app} on the taskbar.',
      fileMissing: 'The file could not be found. It may have been moved or deleted.',
      unsupportedPlatform: 'This feature is available in DSH Desktop on Windows only.',
      unsupportedChannel: 'This sharing channel is not supported.',
      forbidden: 'The request source could not be verified, so sharing was refused. Refresh the page and try again.',
      networkError: 'Could not reach the local DSH service. Refresh the page and try again.',
      genericError: 'Sharing did not complete. Try again.',
      errorTitle: 'Sharing did not complete',
    }

    const FALLBACK_CHANNELS = [
      { id: 'wechat', tile: '微', tint: '#07c160', available: true },
      { id: 'feishu', tile: '飞', tint: '#3370ff', available: true },
      { id: 'dingtalk', tile: '钉', tint: '#1677ff', available: true },
    ]
    const APP_KEY = { wechat: 'appWechat', feishu: 'appFeishu', dingtalk: 'appDingtalk' }

    const CSS = [
      '.dshfs-backdrop{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;background:rgba(15,23,42,.30);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);pointer-events:auto;font-family:inherit;line-height:1.5;}',
      '.dshfs-dialog{width:min(420px,100%);max-height:calc(100vh - 48px);overflow:auto;box-sizing:border-box;padding:20px;border-radius:16px;background:var(--dsw-alias-bg-overlay,#ffffff);color:var(--dsw-alias-label-primary,#1f2329);border:1px solid var(--dsw-alias-border-l1,rgba(15,23,42,.10));box-shadow:0 24px 64px rgba(15,23,42,.24),0 4px 14px rgba(15,23,42,.10);outline:none;text-align:left;animation:dshfs-in .14s ease-out;}',
      '@keyframes dshfs-spin{to{transform:rotate(360deg)}}',
      '@keyframes dshfs-in{from{opacity:0;transform:translateY(6px) scale(.985)}to{opacity:1;transform:none}}',
      '@media (prefers-reduced-motion:reduce){.dshfs-dialog{animation:none}.dshfs-spin{animation:none!important}}',
      '.dshfs-head{display:flex;align-items:center;gap:10px;margin-bottom:16px;}',
      '.dshfs-badge{width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex:none;color:var(--dsw-alias-brand-primary,#4d6bfe);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#4d6bfe) 12%,transparent);}',
      '.dshfs-title{margin:0;font-size:16px;font-weight:600;letter-spacing:.01em;flex:1;min-width:0;color:inherit;}',
      '.dshfs-close{width:28px;height:28px;border-radius:8px;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#64707d);display:flex;align-items:center;justify-content:center;cursor:pointer;flex:none;padding:0;transition:background .12s,color .12s;}',
      '.dshfs-close:hover{background:var(--dsw-alias-bg-layer-2,rgba(15,23,42,.06));color:var(--dsw-alias-label-primary,#1f2329);}',
      '.dshfs-close:focus-visible,.dshfs-channel:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#4d6bfe);outline-offset:2px;}',
      '.dshfs-file{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;background:var(--dsw-alias-bg-layer-2,#f4f6f8);border:1px solid var(--dsw-alias-border-l1,rgba(15,23,42,.07));min-width:0;}',
      '.dshfs-file-icon{width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center;flex:none;background:var(--dsw-alias-bg-layer-1,#ffffff);color:var(--dsw-alias-label-secondary,#64707d);border:1px solid var(--dsw-alias-border-l1,rgba(15,23,42,.07));}',
      '.dshfs-file-main{min-width:0;flex:1;}',
      '.dshfs-file-name{font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:inherit;}',
      '.dshfs-file-kind{font-size:11px;color:var(--dsw-alias-label-secondary,#64707d);margin-top:1px;}',
      '.dshfs-intro{margin:14px 0 10px;font-size:13px;line-height:1.65;color:var(--dsw-alias-label-secondary,#64707d);}',
      '.dshfs-channels{display:flex;flex-direction:column;gap:8px;}',
      '.dshfs-channel{display:flex;align-items:center;gap:12px;width:100%;padding:10px 12px;box-sizing:border-box;border-radius:12px;border:1px solid var(--dsw-alias-border-l1,rgba(15,23,42,.10));background:var(--dsw-alias-bg-layer-1,#ffffff);color:var(--dsw-alias-label-primary,#1f2329);font:inherit;text-align:left;cursor:pointer;transition:background .12s,border-color .12s,transform .08s;}',
      '.dshfs-channel:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2,#f4f6f8);border-color:var(--dsw-alias-border-l2,rgba(15,23,42,.18));}',
      '.dshfs-channel:active:not(:disabled){transform:scale(.993);}',
      '.dshfs-channel:disabled{opacity:.55;cursor:not-allowed;}',
      '.dshfs-channel[data-busy="true"]:disabled{opacity:1;border-color:var(--dsw-alias-brand-primary,#4d6bfe);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#4d6bfe) 6%,var(--dsw-alias-bg-layer-1,#ffffff));}',
      '.dshfs-tile{width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex:none;color:#ffffff;font-size:15px;font-weight:700;line-height:1;letter-spacing:0;}',
      '.dshfs-channel-text{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1;}',
      '.dshfs-channel-label{font-size:14px;font-weight:600;line-height:1.4;}',
      '.dshfs-channel-hint{font-size:12px;line-height:1.45;color:var(--dsw-alias-label-secondary,#64707d);}',
      '.dshfs-channel-end{flex:none;display:flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-secondary,#64707d);width:18px;height:18px;}',
      '.dshfs-banner{display:flex;align-items:flex-start;gap:9px;padding:11px 12px;border-radius:12px;margin-top:12px;font-size:13px;line-height:1.55;}',
      '.dshfs-banner-ok{color:var(--dsw-alias-label-primary,#1f2329);background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#12b76a) 10%,transparent);border:1px solid color-mix(in srgb,var(--dsw-alias-state-success-primary,#12b76a) 28%,transparent);}',
      '.dshfs-banner-error{color:var(--dsw-alias-state-error-primary,#d92d20);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#d92d20) 8%,transparent);border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary,#d92d20) 26%,transparent);}',
      '.dshfs-banner-icon{flex:none;margin-top:2px;display:flex;align-items:center;justify-content:center;}',
      '.dshfs-banner-ok .dshfs-banner-icon{color:var(--dsw-alias-state-success-primary,#12b76a);}',
      '.dshfs-banner-text{min-width:0;flex:1;}',
      '.dshfs-banner-title{font-weight:600;font-size:13px;}',
      '.dshfs-banner-body{font-size:12.5px;line-height:1.6;color:var(--dsw-alias-label-secondary,#475467);margin-top:2px;}',
      '.dshfs-banner-ok .dshfs-banner-body{color:var(--dsw-alias-label-primary,#1f2329);}',
      '.dshfs-banner-note{font-size:11.5px;color:var(--dsw-alias-label-secondary,#64707d);margin-top:4px;}',
      '.dshfs-status{font-size:12px;color:var(--dsw-alias-label-secondary,#64707d);margin-top:10px;display:flex;align-items:center;gap:6px;}',
      '.dshfs-loading{display:flex;align-items:center;gap:10px;font-size:13px;color:var(--dsw-alias-label-secondary,#64707d);padding:18px 4px 10px;}',
      '.dshfs-foot{display:flex;align-items:flex-start;gap:6px;margin-top:14px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l1,rgba(15,23,42,.08));font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary,#64707d);}',
      '.dshfs-foot svg{flex:none;margin-top:1px;}',
      '.dshfs-spin{animation:dshfs-spin .8s linear infinite;display:block;}',
    ].join('\n')

    function fill(template, values) {
      return String(template).replace(/\{(\w+)\}/g, (match, key) => Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match)
    }

    function isAbsoluteLocalPath(value) {
      return typeof value === 'string' && (/^[A-Za-z]:[\\/]/.test(value) || /^\\\\[^\\]/.test(value))
    }

    function fileNameOf(path) {
      const parts = String(path).split(/[\\/]/)
      return parts[parts.length - 1] || String(path)
    }

    // ---------------------------------------------------------------------
    // Icons (inline SVG; inherit currentColor except the channel tiles)
    // ---------------------------------------------------------------------
    function ShareIcon(size) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true', focusable: 'false', style: { display: 'block' } },
        h('circle', { cx: 18, cy: 5, r: 3, stroke: 'currentColor', strokeWidth: 1.8 }),
        h('circle', { cx: 6, cy: 12, r: 3, stroke: 'currentColor', strokeWidth: 1.8 }),
        h('circle', { cx: 18, cy: 19, r: 3, stroke: 'currentColor', strokeWidth: 1.8 }),
        h('path', { d: 'M8.6 10.5l6.8-4.1M8.6 13.5l6.8 4.1', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }),
      )
    }

    function ShareGlyph() {
      return ShareIcon(16)
    }

    function FileIcon() {
      return h('svg', { width: 17, height: 17, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true', focusable: 'false', style: { display: 'block' } },
        h('path', { d: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z', stroke: 'currentColor', strokeWidth: 1.7, strokeLinejoin: 'round' }),
        h('path', { d: 'M14 3v5h5', stroke: 'currentColor', strokeWidth: 1.7, strokeLinejoin: 'round' }),
      )
    }

    function CloseIcon() {
      return h('svg', { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true', focusable: 'false', style: { display: 'block' } },
        h('path', { d: 'M3.5 3.5l9 9M12.5 3.5l-9 9', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
      )
    }

    function CheckIcon() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true', focusable: 'false', style: { display: 'block' } },
        h('circle', { cx: 8, cy: 8, r: 6.2, stroke: 'currentColor', strokeWidth: 1.4, opacity: 0.4 }),
        h('path', { d: 'M5 8.2l2.1 2.1 4-4.5', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      )
    }

    function AlertIcon() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true', focusable: 'false', style: { display: 'block' } },
        h('circle', { cx: 8, cy: 8, r: 6.2, stroke: 'currentColor', strokeWidth: 1.4 }),
        h('path', { d: 'M8 4.7v4', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' }),
        h('circle', { cx: 8, cy: 11.1, r: 0.9, fill: 'currentColor' }),
      )
    }

    function ChevronIcon() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true', focusable: 'false', style: { display: 'block' } },
        h('path', { d: 'M6 3.5L10.5 8 6 12.5', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      )
    }

    function LockIcon() {
      return h('svg', { width: 12, height: 12, viewBox: '0 0 12 12', fill: 'none', 'aria-hidden': 'true', focusable: 'false', style: { display: 'block' } },
        h('rect', { x: 2.4, y: 5.4, width: 7.2, height: 5, rx: 1.3, stroke: 'currentColor', strokeWidth: 1.1 }),
        h('path', { d: 'M4.1 5.4V4a1.9 1.9 0 0 1 3.8 0v1.4', stroke: 'currentColor', strokeWidth: 1.1, strokeLinecap: 'round' }),
      )
    }

    function Spinner() {
      return h('svg', { className: 'dshfs-spin', width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
        h('circle', { cx: 8, cy: 8, r: 6, stroke: 'currentColor', strokeWidth: 1.8, opacity: 0.22 }),
        h('path', { d: 'M14 8a6 6 0 0 0-6-6', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }),
      )
    }

    // ---------------------------------------------------------------------
    // Plugin body
    // ---------------------------------------------------------------------
    const inject = ['slots', 'contextMenus', 'remote', 'locale']

    function apply(ctx) {
      const t = ctx.locale.bind(NS)

      ctx.effect(() => {
        const disposers = [
          ctx.locale.register(NS, 'zh', zh),
          ctx.locale.register(NS, 'en', en),
        ]
        return () => {
          for (const dispose of disposers) {
            if (typeof dispose === 'function') dispose()
          }
        }
      }, 'dsh-file-share.locale')

      const appLabel = (channelId) => {
        const key = APP_KEY[channelId]
        return key === undefined ? String(channelId || '') : t(key)
      }

      const localizeFailure = (code, channelId, fallback) => {
        const app = appLabel(channelId)
        if (code === 'app_not_found') return fill(t('appNotFound'), { app })
        if (code === 'clipboard_failed') return t('clipboardFailed')
        if (code === 'launch_failed') return fill(t('launchFailed'), { app })
        if (code === 'app_running_no_window') return fill(t('appRunningNoWindow'), { app })
        if (code === 'window_not_found') return fill(t('windowNotFound'), { app })
   if (code === 'activation_unavailable') return fill(t('activationUnavailable'), { app })
   if (code === 'needs_user_open') return fill(t('needsUserOpen'), { app })
        if (code === 'file_not_found' || code === 'bad_path') return t('fileMissing')
        if (code === 'unsupported_platform') return t('unsupportedPlatform')
        if (code === 'unsupported_channel') return t('unsupportedChannel')
        if (code === 'forbidden') return t('forbidden')
        return fallback || t('genericError')
      }

      // ---- dialog store (window-local state; nothing persisted or sent to the model) ----
      const listeners = new Set()
      let sequence = 0
      let resolveController = null
      const closedState = () => ({ open: false, id: 0, phase: 'closed', file: null, channels: FALLBACK_CHANNELS.map(c => ({ ...c })), busy: null, result: null, error: null })
      let state = closedState()

      const emit = () => {
        for (const listener of Array.from(listeners)) {
          try { listener() } catch (error) { /* a listener must not break the others */ }
        }
      }
      const set = (patch) => {
        state = { ...state, ...patch }
        emit()
      }

      const loadChannels = async () => {
        try {
          const url = new URL('api/dsh-file-share/channels', document.baseURI).toString()
          const response = await fetch(url, { method: 'GET', credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } })
          if (!response.ok) return null
          const data = await response.json()
          if (!data || data.ok !== true || !Array.isArray(data.channels)) return null
          const reported = new Map(data.channels.map(item => [item && item.id, item]))
          return FALLBACK_CHANNELS.map(base => {
            const found = reported.get(base.id)
            return { ...base, available: found ? found.available === true : true }
          })
        } catch (_error) {
          // Availability labels are a nicety; the share request still reports precise errors.
          return null
        }
      }

      const open = (target) => {
        if (!target || typeof target.sessionId !== 'string' || typeof target.path !== 'string') return
        sequence += 1
        const id = sequence
        if (resolveController !== null) { try { resolveController.abort() } catch (_error) { /* already settled */ } }
        const controller = typeof AbortController === 'function' ? new AbortController() : null
        resolveController = controller
        state = { open: true, id, phase: 'loading', file: null, channels: FALLBACK_CHANNELS.map(c => ({ ...c })), busy: null, result: null, error: null }
        emit()

        loadChannels().then((channels) => {
          if (state.open && state.id === id && channels !== null) set({ channels })
        })

        const alive = () => state.open && state.id === id
        ;(async () => {
          let absolutePath
          let failure
          try {
            const remote = ctx.remote && ctx.remote.workspaceFiles
            if (remote && typeof remote.stat === 'function') {
              const stat = await remote.stat(target.sessionId, target.path, controller ? controller.signal : undefined)
              if (!alive()) return
              if (stat && stat.ok === true && stat.value && typeof stat.value.absolutePath === 'string') {
                absolutePath = stat.value.absolutePath
              } else if (!isAbsoluteLocalPath(target.path)) {
                failure = true
              }
            } else if (!isAbsoluteLocalPath(target.path)) {
              failure = true
            }
          } catch (_error) {
            if (!alive()) return
            if (controller && controller.signal.aborted) return
            if (!isAbsoluteLocalPath(target.path)) failure = true
          }
          if (!alive()) return
          if (!absolutePath && isAbsoluteLocalPath(target.path)) absolutePath = target.path
          if (!absolutePath || failure === true) {
            set({ phase: 'error', error: t('loadFailed') })
            return
          }
          set({ phase: 'ready', file: { absolutePath, name: fileNameOf(absolutePath), relativePath: target.path } })
        })()
      }

      const close = () => {
        if (!state.open) return
        sequence += 1
        if (resolveController !== null) { try { resolveController.abort() } catch (_error) { /* already settled */ } resolveController = null }
        state = closedState()
        emit()
      }

      const choose = async (channelId) => {
        if (!state.open || state.phase !== 'ready' || state.busy !== null) return
        const channel = state.channels.find(item => item.id === channelId)
        if (!channel) return
        if (channel.available === false) {
          set({ error: fill(t('appNotFound'), { app: appLabel(channelId) }), result: null })
          return
        }
        const id = state.id
        const file = state.file
        set({ busy: channelId, result: null, error: null })
        let payload
        try {
          const url = new URL('api/dsh-file-share/share', document.baseURI).toString()
          const response = await fetch(url, {
            method: 'POST', credentials: 'same-origin', cache: 'no-store',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ channel: channelId, path: file.absolutePath }),
          })
          let data = null
          try { data = await response.json() } catch (_error) { data = null }
          if (!data || typeof data !== 'object') throw new Error('HTTP ' + response.status)
          payload = data
        } catch (_error) {
          if (!state.open || state.id !== id) return
          set({ busy: null, error: t('networkError'), result: null })
          return
        }
        if (!state.open || state.id !== id) return
        if (payload.ok === true) set({ busy: null, result: { ok: true, channel: channelId }, error: null })
        else set({ busy: null, result: { ok: false, channel: channelId, code: typeof payload.code === 'string' ? payload.code : 'failed', message: typeof payload.message === 'string' ? payload.message : '' }, error: null })
      }

      const store = {
        open, close, choose,
        subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener) } },
        getSnapshot: () => state,
      }

      // ---- overlay component ----
      function ShareOverlay() {
        const snap = React.useSyncExternalStore(store.subscribe, store.getSnapshot)
        const dialogRef = React.useRef(null)
        const isOpen = snap.open

        React.useEffect(() => {
          if (!isOpen) return undefined
          const onKeyDown = (event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              store.close()
              return
            }
            if (event.key === 'Tab') {
              const root = dialogRef.current
              if (!root) return
              const focusable = Array.prototype.slice.call(root.querySelectorAll('button:not([disabled]),[href],input:not([disabled]),[tabindex]:not([tabindex="-1"])'))
              if (focusable.length === 0) { event.preventDefault(); root.focus(); return }
              const first = focusable[0]
              const last = focusable[focusable.length - 1]
              if (event.shiftKey && (document.activeElement === first || document.activeElement === root)) { event.preventDefault(); last.focus() }
              else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
            }
          }
          document.addEventListener('keydown', onKeyDown, true)
          return () => document.removeEventListener('keydown', onKeyDown, true)
        }, [isOpen])

        React.useEffect(() => {
          if (!isOpen) return undefined
          const previous = document.activeElement
          const timer = setTimeout(() => {
            try { if (dialogRef.current) dialogRef.current.focus() } catch (_error) { /* focus is best effort */ }
          }, 0)
          return () => {
            clearTimeout(timer)
            if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
              try { previous.focus() } catch (_error) { /* focus is best effort */ }
            }
          }
        }, [isOpen])

        if (!isOpen) return null

        const file = snap.file
        const busy = snap.busy

        const header = h('div', { className: 'dshfs-head' },
          h('div', { className: 'dshfs-badge' }, ShareIcon(18)),
          h('h2', { id: TITLE_ID, className: 'dshfs-title' }, t('title')),
          h('button', { type: 'button', className: 'dshfs-close', 'aria-label': t('close'), title: t('close'), onClick: store.close }, CloseIcon()),
        )

        let body
        if (snap.phase === 'loading') {
          body = h('div', { className: 'dshfs-loading', role: 'status', 'aria-live': 'polite' }, Spinner(), h('span', null, t('loading')))
        } else if (snap.phase === 'error') {
          body = h('div', { className: 'dshfs-banner dshfs-banner-error', role: 'alert' },
            h('span', { className: 'dshfs-banner-icon' }, AlertIcon()),
            h('div', { className: 'dshfs-banner-text' },
              h('div', { className: 'dshfs-banner-title' }, t('errorTitle')),
              h('div', { className: 'dshfs-banner-body' }, snap.error || t('loadFailed')),
            ),
          )
        } else {
          const channelButtons = snap.channels.map((channel) => {
            const label = appLabel(channel.id)
            const unavailable = channel.available === false
            const active = busy === channel.id
            const disabled = unavailable || busy !== null
            return h('button', {
              key: channel.id, type: 'button', className: 'dshfs-channel', disabled,
              'data-busy': active ? 'true' : undefined,
              'aria-busy': active ? 'true' : undefined,
              'aria-label': unavailable ? label + '：' + t('unavailable') : fill(t('openApp'), { app: label }),
              onClick: () => { void store.choose(channel.id) },
            },
              h('span', { className: 'dshfs-tile', style: { background: channel.tint || '#4d6bfe' }, 'aria-hidden': 'true' }, channel.tile || ''),
              h('span', { className: 'dshfs-channel-text' },
                h('span', { className: 'dshfs-channel-label' }, label),
                h('span', { className: 'dshfs-channel-hint' }, unavailable ? t('unavailable') : active ? fill(t('opening'), { app: label }) : fill(t('hint'), { app: label })),
              ),
              h('span', { className: 'dshfs-channel-end', 'aria-hidden': 'true' }, active ? Spinner() : (unavailable ? null : ChevronIcon())),
            )
          })

          let feedback = null
          if (busy !== null) {
            feedback = h('div', { className: 'dshfs-status', role: 'status', 'aria-live': 'polite' }, Spinner(), h('span', null, fill(t('busy'), { app: appLabel(busy) })))
          } else if (snap.result && snap.result.ok === true) {
            const app = appLabel(snap.result.channel)
            feedback = h('div', { className: 'dshfs-banner dshfs-banner-ok', role: 'status', 'aria-live': 'polite' },
              h('span', { className: 'dshfs-banner-icon' }, CheckIcon()),
              h('div', { className: 'dshfs-banner-text' },
                h('div', { className: 'dshfs-banner-title' }, fill(t('successTitle'), { app })),
                h('div', { className: 'dshfs-banner-body' }, fill(t('successBody'), { app })),
                snap.result.foreground === false ? h('div', { className: 'dshfs-banner-note' }, fill(t('focusWarning'), { app })) : null,
                h('div', { className: 'dshfs-banner-note' }, t('noAutoSend')),
              ),
            )
          } else if (snap.result && snap.result.ok === false) {
            feedback = h('div', { className: 'dshfs-banner dshfs-banner-error', role: 'alert' },
              h('span', { className: 'dshfs-banner-icon' }, AlertIcon()),
              h('div', { className: 'dshfs-banner-text' },
                h('div', { className: 'dshfs-banner-title' }, t('errorTitle')),
                h('div', { className: 'dshfs-banner-body' }, localizeFailure(snap.result.code, snap.result.channel, snap.result.message)),
              ),
            )
          } else if (snap.error) {
            feedback = h('div', { className: 'dshfs-banner dshfs-banner-error', role: 'alert' },
              h('span', { className: 'dshfs-banner-icon' }, AlertIcon()),
              h('div', { className: 'dshfs-banner-text' },
                h('div', { className: 'dshfs-banner-title' }, t('errorTitle')),
                h('div', { className: 'dshfs-banner-body' }, snap.error),
              ),
            )
          }

          body = h(React.Fragment, null,
            h('div', { className: 'dshfs-file' },
              h('span', { className: 'dshfs-file-icon' }, FileIcon()),
              h('div', { className: 'dshfs-file-main' },
                h('div', { className: 'dshfs-file-name', title: file ? file.absolutePath : undefined }, file ? file.name : ''),
                h('div', { className: 'dshfs-file-kind' }, t('fileKind')),
              ),
            ),
            h('p', { className: 'dshfs-intro' }, t('intro')),
            h('div', { className: 'dshfs-channels', role: 'group', 'aria-label': t('channelsLabel') }, channelButtons),
            feedback,
          )
        }

        const dialog = h('div', { className: 'dshfs-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': TITLE_ID, tabIndex: -1, ref: dialogRef },
          h('style', null, CSS),
          header,
          body,
          h('div', { className: 'dshfs-foot' }, LockIcon(), h('span', null, t('privacy'))),
        )
        const backdrop = h('div', { className: 'dshfs-backdrop', onMouseDown: (event) => { if (event.target === event.currentTarget) store.close() } }, dialog)
        return ReactDOM && typeof ReactDOM.createPortal === 'function' ? ReactDOM.createPortal(backdrop, document.body) : backdrop
      }

      // ---- public extensions ----
      ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: OVERLAY_ID, order: 200 }, ShareOverlay))
      ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({ name: 'contextMenu.icon', key: ICON_KEY }, ShareGlyph))

      ctx.effect(() => ctx.contextMenus.register({
        id: 'dsh-file-share.file',
        target: 'file',
        order: 400,
        observe: () => [ctx.locale],
        resolve: (target) => [{
          id: 'share',
          label: t('menuShare'),
          icon: { key: ICON_KEY },
          separatorBefore: true,
          failureLabel: t('menuFailed'),
          run: () => { store.open(target) },
        }],
      }), 'dsh-file-share: file context menu')
    }

    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
})
