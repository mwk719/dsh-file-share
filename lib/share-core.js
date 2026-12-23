/**
 * dsh-file-share · Host-side native operations (Windows only).
 *
 * Two explicit, local steps:
 *   1. Put ONE local file on the clipboard as CF_HDROP (+ Preferred DropEffect = copy).
 *   2. If the chosen client is already running, restore and foreground its EXISTING main window.
 *      Only when no process of that client exists do we launch its installed executable and wait for its main window.
 *      Re-launching Weixin.exe while it is already running can open the multi-open / login entry window instead
 *      of the logged-in main window, so spawning is the last resort, never the default.
 *
 * This module never uploads bytes, reads chat content, sends messages, simulates keystrokes,
 * or pastes into another application. The user picks the conversation and presses paste.
 * Only Node built-ins and the sibling PowerShell helper are used.
 */
import { spawn } from 'node:child_process'
import { existsSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, isAbsolute, join, win32 as winPath } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const HELPER = join(HERE, 'clipboard-hdrop.ps1')
const WINDOW_HELPER = join(HERE, 'window-activate.ps1')
const WECHAT_TRAY_HELPER = join(HERE, 'wechat-tray-reveal.ps1')
const HOME = homedir()
const env = process.env
/** Marker exported from the native logic module so /health can prove which share-core revision the live Host imported. */
export const NATIVE_REVISION = '0.1.9-trusted-publish'
// A tiny, harmless, non-user file used only to ask a running Feishu to reveal its real main window.
// Feishu's own --open-file handler shows the normal (maximized) main window and exits; no preview window is created.
const FEISHU_REVEAL_FILE = join(tmpdir(), 'dsh-file-share-feishu-reveal.txt')

/** Executable candidates, most specific first. Missing entries are ignored. */
const CHANNEL_DEFINITIONS = Object.freeze([
  {
    id: 'wechat',
    label: '微信',
    tile: '微',
    tint: '#07c160',
    executables: [
      'E:\\soft\\Weixin\\Weixin.exe',
      env.ProgramFiles ? join(env.ProgramFiles, 'Tencent', 'WeChat', 'WeChat.exe') : undefined,
      env['ProgramFiles(x86)'] ? join(env['ProgramFiles(x86)'], 'Tencent', 'WeChat', 'WeChat.exe') : undefined,
      env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'Tencent', 'WeChat', 'WeChat.exe') : undefined,
    ],
  },
  {
    id: 'feishu',
    label: '飞书',
    tile: '飞',
    tint: '#3370ff',
    executables: [
      join(HOME, 'AppData', 'Local', 'Feishu', 'app', 'Feishu.exe'),
      env.ProgramFiles ? join(env.ProgramFiles, 'Lark', 'Lark.exe') : undefined,
      env.ProgramFiles ? join(env.ProgramFiles, 'Feishu', 'Feishu.exe') : undefined,
      env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'Lark', 'app', 'Lark.exe') : undefined,
    ],
  },
  {
    id: 'dingtalk',
    label: '钉钉',
    tile: '钉',
    tint: '#1677ff',
    executables: [
      'E:\\soft\\DingDing\\main\\current\\DingTalk.exe',
      env.ProgramFiles ? join(env.ProgramFiles, 'DingDing', 'main', 'current', 'DingTalk.exe') : undefined,
      env.ProgramFiles ? join(env.ProgramFiles, 'DingDing', 'DingtalkLauncher.exe') : undefined,
      env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'DingTalk', 'main', 'current', 'DingTalk.exe') : undefined,
    ],
  },
])

export const CHANNEL_IDS = Object.freeze(CHANNEL_DEFINITIONS.map(c => c.id))

function isRegularFile(candidate) {
  try {
    return typeof candidate === 'string' && candidate.length > 0 && statSync(candidate).isFile()
  } catch {
    return false
  }
}

/**
 * @param {string} id - channel id.
 * @returns {{ id: string, tile: string, tint: string, executable: string } | undefined}
 */
export function resolveChannel(id) {
  if (typeof id !== 'string') return undefined
  const definition = CHANNEL_DEFINITIONS.find(candidate => candidate.id === id)
  if (definition === undefined) return undefined
  const executable = definition.executables.find(candidate => typeof candidate === 'string' && existsSync(candidate) && isRegularFile(candidate))
  if (executable === undefined) return undefined
  return { id: definition.id, tile: definition.tile, tint: definition.tint, executable }
}

function windowsPowerShell() {
  const systemRoot = env.SystemRoot || env.windir || 'C:\\Windows'
  const powershell = join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  return existsSync(powershell) ? powershell : 'powershell.exe'
}

/** Channel availability for the dialog. Never exposes local paths to the page. */
export function listChannels() {
  return CHANNEL_DEFINITIONS.map((definition) => {
    const resolved = resolveChannel(definition.id)
    return { id: definition.id, tile: definition.tile, tint: definition.tint, available: resolved !== undefined }
  })
}

/**
 * Validate the absolute path sent by our own dialog. It must name one existing regular file.
 * @param {unknown} value - candidate absolute path.
 * @returns {{ ok: true, path: string } | { ok: false, code: string, message: string }}
 */
export function validateFilePath(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 32767 || value.includes('\0')) {
    return { ok: false, code: 'bad_path', message: '文件路径无效' }
  }
  if (process.platform !== 'win32' || !isAbsolute(value) || !winPath.isAbsolute(value)) {
    return { ok: false, code: 'bad_path', message: '文件路径无效' }
  }
  let stat
  try { stat = statSync(value) } catch { stat = undefined }
  if (stat === undefined || !stat.isFile()) {
    return { ok: false, code: 'file_not_found', message: '找不到这个文件，它可能已被移动或删除' }
  }
  return { ok: true, path: value }
}

/**
 * Write the file to the Windows clipboard as CF_HDROP using the STA PowerShell helper.
 * @param {string} absolutePath - an existing local file.
 * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
 */
export function copyFileToClipboard(absolutePath) {
  if (process.platform !== 'win32') return Promise.resolve({ ok: false, error: 'UNSUPPORTED_PLATFORM' })
  if (!isRegularFile(HELPER)) return Promise.resolve({ ok: false, error: 'CLIPBOARD_HELPER_MISSING' })
  const executable = windowsPowerShell()
  return new Promise((resolve) => {
    let settled = false
    let stdout = ''
    let stderr = ''
    let child
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    try {
      child = spawn(executable, ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File', HELPER], {
        env: { ...env, DSH_SHARE_PATH_B64: Buffer.from(absolutePath, 'utf8').toString('base64') },
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      })
    } catch (error) {
      resolve({ ok: false, error: error instanceof Error ? error.message : String(error) })
      return
    }
    const timer = setTimeout(() => {
      try { child.kill() } catch { /* already gone */ }
      finish({ ok: false, error: 'CLIPBOARD_TIMEOUT' })
    }, 15000)
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => { if (stdout.length < 4096) stdout += chunk })
    child.stderr.on('data', (chunk) => { if (stderr.length < 4096) stderr += chunk })
    child.on('error', (error) => { finish({ ok: false, error: error.message }) })
    child.on('close', (code) => {
      if (code === 0 && stdout.trim() === 'OK') finish({ ok: true })
      else finish({ ok: false, error: stderr.trim() || stdout.trim() || `CLIPBOARD_EXIT_${code}` })
    })
  })
}

/**
 * Ask the already-installed client to come to the foreground by launching it without arguments.
 * Single-instance clients normally hand off to their running window. No keystrokes are sent.
 * @param {string} executable - resolved installed client executable.
 * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
 */
export function launchClient(executable) {
  return new Promise((resolve) => {
    let settled = false
    let child
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    try {
      child = spawn(executable, [], { detached: true, stdio: 'ignore', windowsHide: false })
    } catch (error) {
      resolve({ ok: false, error: error instanceof Error ? error.message : String(error) })
      return
    }
    // Report success only after Node confirms the child was spawned; a timeout is a failure, not an acknowledgement.
    const timer = setTimeout(() => { finish({ ok: false, error: 'LAUNCH_TIMEOUT' }) }, 8000)
    child.once('error', (error) => { finish({ ok: false, error: error.message }) })
    child.once('spawn', () => {
      finish({ ok: true })
      try { child.unref() } catch { /* already unref'd */ }
    })
  })
}

/**
 * Ask an already-running, tray-hidden/minimized Feishu to show its REAL main window using Feishu's own handler.
 * Verified on this machine: `Feishu.exe -- --open-file="<harmless txt>"` turns the existing main window visible
 * (maximized), the auxiliary process exits, and no preview/new window is created. We only pass our own tiny
 * sentinel text file, never the user's file. This function does not use raw ShowWindow or simulate input.
 * @param {string} executable resolved Feishu/Lark executable.
 * @returns {Promise<{ ok: true, sentinel: string } | { ok: false, error: string }>}
 */
export function launchFeishuReveal(executable) {
  const sentinelText = 'DeepSeek Harness (DSH) file-share plugin\r\nHarmless window-reveal sentinel for Feishu. This file contains no user data.\r\n'
  try {
    writeFileSync(FEISHU_REVEAL_FILE, sentinelText, { encoding: 'utf8', flag: 'w' })
  } catch (error) {
    return Promise.resolve({ ok: false, error: error instanceof Error ? error.message : String(error) })
  }
  return new Promise((resolve) => {
    let settled = false
    let child
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    try {
      child = spawn(executable, ['--', '--open-file=' + FEISHU_REVEAL_FILE], { detached: true, stdio: 'ignore', windowsHide: false })
    } catch (error) {
      resolve({ ok: false, error: error instanceof Error ? error.message : String(error) })
      return
    }
    const timer = setTimeout(() => { finish({ ok: false, error: 'FEISHU_REVEAL_TIMEOUT' }) }, 8000)
    child.once('error', (error) => { finish({ ok: false, error: error.message }) })
    child.once('spawn', () => {
      finish({ ok: true, sentinel: FEISHU_REVEAL_FILE })
      try { child.unref() } catch { /* already unref'd */ }
    })
  })
}

/**
 * Reveal an already-running tray-hidden WeChat by a real left click on its VISIBLE notification-area icon.
 * The PowerShell helper performs all safety gates before injecting at most one SendInput left down/up:
 * exactly one visible non-hidden ToolbarWindow32 button whose text is exactly 微信 (or Weixin/WeChat), a valid
 * TB_GETITEMRECT screen rectangle, and WindowFromPoint(center) belonging to that same explorer toolbar.
 * It never clicks other tray icons, never uses the keyboard/right mouse button, and never raw-shows the main window.
 * Returns ok:true only when the click was actually injected; the caller must still wait for/confirm the real main win.
 * @returns {Promise<{ok:true,clicked:true,[key:string]:unknown}|{ok:false,reason:string}>}
 */
export function revealWeChatFromTray() {
  if (process.platform !== 'win32' || !isRegularFile(WECHAT_TRAY_HELPER)) return Promise.resolve({ ok: false, reason: 'tray_helper_missing' })
  return new Promise((resolve) => {
    let settled = false
    let child
    let stdout = ''
    let stderr = ''
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    try {
      child = spawn(windowsPowerShell(), ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File', WECHAT_TRAY_HELPER], {
        stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
      })
    } catch (error) {
      resolve({ ok: false, reason: 'tray_helper_spawn_error', detail: error instanceof Error ? error.message : String(error) })
      return
    }
    const timer = setTimeout(() => {
      try { child.kill() } catch { /* already gone */ }
      finish({ ok: false, reason: 'tray_helper_timeout' })
    }, 9000)
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', chunk => { if (stdout.length < 8192) stdout += chunk })
    child.stderr.on('data', chunk => { if (stderr.length < 4096) stderr += chunk })
    child.once('error', error => finish({ ok: false, reason: 'tray_helper_error', detail: error.message }))
    child.once('close', code => {
      const lines = stdout.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
      try {
        const parsed = JSON.parse(lines[lines.length - 1] || '')
        if (parsed && parsed.ok === true && parsed.clicked === true) finish(parsed)
        else finish({ ok: false, reason: parsed && typeof parsed.reason === 'string' ? parsed.reason : ('tray_helper_exit_' + code), detail: parsed && parsed.message ? String(parsed.message).slice(0, 200) : stderr.trim().slice(0, 200) })
      } catch {
        finish({ ok: false, reason: 'tray_helper_bad_result', detail: (stderr.trim() || stdout.trim() || ('exit ' + code)).slice(0, 200) })
      }
    })
  })
}

/**
 * Read-only probe (dryRun) or foreground the existing main window of one channel.
 * This helper never spawns an executable and never sends input. For an already visible, non-minimized window it
 * only calls SetForegroundWindow (with AttachThreadInput / SwitchToThisWindow fallbacks). For WeChat/Feishu it
 * NEVER raw-shows a tray-hidden or minimized window; those return activation_failed with error window_hidden or
 * window_minimized so the Node host can ask the application itself to reveal the window. DingTalk keeps its
 * previously verified raw-restore behavior (dingtalk only).
 *
 * Returned statuses:
 *   not_running       no process with the channel's process name exists within the wait budget
 *   no_main_window    a process exists (maybe only tray helpers) but no eligible main window was found
 *   found             dryRun only: an existing main window was identified, nothing was changed
 *   activated         existing main window is now visible; `foreground` says whether it is the foreground window
 *   activation_failed the window was found but was not safely foregroundable (see `error`: window_hidden,
 *                     window_minimized, window_not_shown, ...)
 *
 * @param {'wechat'|'feishu'|'dingtalk'} target - fixed channel id.
 * @param {{ waitMs?: number, dryRun?: boolean }} [options] - wait budget for a window to appear.
 * @returns {Promise<Record<string, unknown>>}
 */
export function ensureChannelWindow(target, options = {}) {
  if (process.platform !== 'win32') return Promise.resolve({ status: 'unsupported_platform' })
  if (!CHANNEL_IDS.includes(target)) return Promise.reject(new Error('UNSUPPORTED_WINDOW_TARGET'))
  if (!isRegularFile(WINDOW_HELPER)) return Promise.reject(new Error('WINDOW_HELPER_MISSING'))
  const requestedWait = Number(options?.waitMs)
  const waitMs = Number.isFinite(requestedWait) ? Math.max(0, Math.min(30000, Math.trunc(requestedWait))) : 0
  const dryRun = options?.dryRun === true
  return new Promise((resolve, reject) => {
    let settled = false
    let stdout = ''
    let stderr = ''
    let child
    const finish = (error, result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (error) reject(error)
      else resolve(result)
    }
    try {
      child = spawn(windowsPowerShell(), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', WINDOW_HELPER], {
        env: { ...env, DSH_SHARE_TARGET: target, DSH_SHARE_WAIT_MS: String(waitMs), DSH_SHARE_DRY_RUN: dryRun ? '1' : '0' },
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      })
    } catch (error) {
      reject(error)
      return
    }
    const timer = setTimeout(() => {
      try { child.kill() } catch { /* already gone */ }
      finish(new Error('WINDOW_HELPER_TIMEOUT'))
    }, waitMs + 15000)
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => { if (stdout.length < 8192) stdout += chunk })
    child.stderr.on('data', (chunk) => { if (stderr.length < 4096) stderr += chunk })
    child.on('error', (error) => { finish(error) })
    child.on('close', (code) => {
      if (code !== 0) {
        finish(new Error((stderr.trim() || stdout.trim() || 'WINDOW_HELPER_EXIT_' + code).slice(0, 500)))
        return
      }
      const lines = stdout.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
      try {
        const parsed = JSON.parse(lines[lines.length - 1] || '')
        if (!parsed || typeof parsed !== 'object' || typeof parsed.status !== 'string') throw new Error('bad window helper result')
        finish(null, parsed)
      } catch (error) {
        finish(error)
      }
    })
  })
}

/**
 * Perform one explicit share gesture: clipboard first, then reuse an existing main window or (only when the
 * client is not running at all) launch it once and wait for its main window.
 * @param {{ channel: unknown, path: unknown }} input - untrusted page payload.
 * @param {Record<string, Function>} [deps] - test seams only; production passes nothing.
 * @returns {Promise<Record<string, unknown>>} structured result for the dialog.
 */
export async function shareFile(input, deps = {}) {
  if (process.platform !== 'win32') {
    return { ok: false, code: 'unsupported_platform', message: '此功能仅在 Windows 桌面版 DSH 可用' }
  }
  const channelId = typeof input?.channel === 'string' ? input.channel : ''
  const definition = CHANNEL_DEFINITIONS.find(candidate => candidate.id === channelId)
  if (definition === undefined) {
    return { ok: false, code: 'unsupported_channel', message: '不支持的分享渠道' }
  }
  const checked = validateFilePath(input?.path)
  if (!checked.ok) return checked
  const channel = resolveChannel(definition.id)
  if (channel === undefined) {
    return { ok: false, code: 'app_not_found', message: `未检测到${definition.label}客户端` }
  }
  const copyFile = typeof deps.copyFileToClipboard === 'function' ? deps.copyFileToClipboard : copyFileToClipboard
  const activate = typeof deps.ensureChannelWindow === 'function' ? deps.ensureChannelWindow : ensureChannelWindow
  const launch = typeof deps.launchClient === 'function' ? deps.launchClient : launchClient
  const app = definition.label
  const copied = await copyFile(checked.path)
  if (!copied.ok) {
    return { ok: false, code: 'clipboard_failed', message: '无法写入系统剪贴板，请稍后重试', detail: copied.error }
  }

  // 1) Existing instance: restore/foreground its own main window. Never spawn here.
  let existing
  try {
    existing = await activate(definition.id, { waitMs: 0, dryRun: false })
  } catch (error) {
    return { ok: false, code: 'activation_unavailable', clipboardSet: true, message: `无法检测或恢复${app}窗口，请手动打开${app}后粘贴`, detail: error instanceof Error ? error.message : String(error) }
  }
  if (existing && existing.status === 'activated') {
    return { ok: true, code: 'ok', channel: definition.id, clipboardSet: true, appLaunched: false, appActivated: true, appState: 'restored', foreground: existing.foreground === true, manualSendRequired: true }
  }
  const hiddenOrMinimized = existing && existing.status === 'activation_failed' && (existing.error === 'window_hidden' || existing.error === 'window_minimized')
  if (hiddenOrMinimized) {
    // Never raw-show a tray-hidden/minimized WeChat or Feishu: that creates an unusable ghost window.
    //   Feishu: verified app-level --open-file with our own harmless sentinel text file (never the user's file).
    //   WeChat: real left click on its visible notification-area tray icon, injected at most once by the helper
    //           after text/rect/owner/hit-test gates. The app itself then shows its existing logged-in main window;
    //           no protocol, no second Weixin.exe, no entry/login window, no keyboard. We require the real main window
    //           to stay visible across a confirmation delay; otherwise return the safe prompt (file is on clipboard).
    let revealResult
    if (definition.id === 'feishu') {
      const reveal = typeof deps.launchFeishuReveal === 'function' ? deps.launchFeishuReveal : launchFeishuReveal
      try { revealResult = await reveal(channel.executable) } catch (error) { revealResult = { ok: false, error: error instanceof Error ? error.message : String(error) } }
    } else if (definition.id === 'wechat') {
      const reveal = typeof deps.revealWeChatFromTray === 'function' ? deps.revealWeChatFromTray : revealWeChatFromTray
      try { revealResult = await reveal() } catch (error) { revealResult = { ok: false, reason: error instanceof Error ? error.message : String(error) } }
    }
    if (revealResult && revealResult.ok) {
      let shown
      try { shown = await activate(definition.id, { waitMs: 8000, dryRun: false }) } catch (error) { shown = undefined }
      if (shown && shown.status === 'activated') {
        if (definition.id === 'wechat') {
          // Tray click success must not be a transient flash or the small entry window. The helper only accepts
          // the real main window by class/size; re-checking after a delay rejects a window that vanished again.
          await new Promise(resolve => setTimeout(resolve, 1800))
          let confirmed
          try { confirmed = await activate(definition.id, { waitMs: 0, dryRun: false }) } catch (error) { confirmed = undefined }
          if (confirmed && confirmed.status === 'activated') {
            return { ok: true, code: 'ok', channel: definition.id, clipboardSet: true, appLaunched: false, appActivated: true, appState: 'revealed', foreground: confirmed.foreground === true, manualSendRequired: true }
          }
        } else {
          return { ok: true, code: 'ok', channel: definition.id, clipboardSet: true, appLaunched: false, appActivated: true, appState: 'revealed', foreground: shown.foreground === true, manualSendRequired: true }
        }
      }
    }
    const revealKind = definition.id === 'feishu' ? 'app-level reveal' : 'tray reveal'
    const revealOutcome = revealResult && revealResult.ok
      ? 'did not make the main window stay visible'
      : 'was unavailable' + (revealResult && revealResult.reason ? ': ' + String(revealResult.reason).slice(0, 80) : '')
    return {
      ok: false, code: 'needs_user_open', clipboardSet: true,
      message: `文件已复制到剪贴板。${app}当前在系统托盘或已最小化；请从托盘（或任务栏）手动打开${app}，再选择联系人或群按 Ctrl+V 粘贴并发送。`,
      detail: `${existing.error}; ${revealKind} ${revealOutcome}`,
    }
  }
  if (existing && existing.status === 'no_main_window') {
    // A process exists, so launching again could create the unwanted multi-open / login entry window. Refuse to spawn.
    return { ok: false, code: 'app_running_no_window', clipboardSet: true, message: `检测到${app}正在运行，但没有找到可用的主窗口；请从托盘或任务栏打开${app}后重试` }
  }
  if (!existing || existing.status !== 'not_running') {
    return { ok: false, code: 'activation_unavailable', clipboardSet: true, message: `无法检测或恢复${app}窗口，请手动打开${app}后粘贴`, detail: existing && existing.status ? String(existing.status) : 'no result' }
  }

  // 2) Truly not running: launch once, then wait for its main window and foreground it.
  const launched = await launch(channel.executable)
  if (!launched.ok) {
    return { ok: false, code: 'launch_failed', clipboardSet: true, message: `文件已复制到剪贴板，但无法打开${app}，请手动打开后粘贴`, detail: launched.error }
  }
  let after
  try {
    after = await activate(definition.id, { waitMs: 20000, dryRun: false })
  } catch (error) {
    return { ok: false, code: 'activation_unavailable', clipboardSet: true, appStarted: true, message: `已启动${app}，但无法确认主窗口；文件已复制到剪贴板，请手动打开${app}后粘贴`, detail: error instanceof Error ? error.message : String(error) }
  }
  if (after && after.status === 'activated') {
    return { ok: true, code: 'ok', channel: definition.id, clipboardSet: true, appLaunched: true, appActivated: true, appState: 'launched', foreground: after.foreground === true, manualSendRequired: true }
  }
  if (after && after.status === 'activation_failed' && (after.error === 'window_hidden' || after.error === 'window_minimized')) {
    return { ok: false, code: 'needs_user_open', clipboardSet: true, appStarted: true, message: `文件已复制到剪贴板。${app}当前在系统托盘或已最小化；请从托盘（或任务栏）手动打开${app}，再选择联系人或群按 Ctrl+V 粘贴并发送。`, detail: String(after.error) }
  }
  return { ok: false, code: 'window_not_found', clipboardSet: true, appStarted: true, message: `已启动${app}，但未能找到它的主窗口；文件已复制到剪贴板，请手动打开${app}后粘贴`, detail: after && after.status ? String(after.status) : 'no result' }
}
