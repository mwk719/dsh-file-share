/**
 * dsh-file-share · Host half.
 *
 * Registers local routes on the DSH web server (whose listener is loopback by default):
 *   GET  api/dsh-file-share/health    -> public-safe revision marker (anonymous, still behind Connection's source fence)
 *   GET  api/dsh-file-share/channels  -> which of the three local clients are installed
 *   POST api/dsh-file-share/share     -> copy one existing local file to the clipboard and open the chosen client
 *
 * Both routes register with auth: 'required'. Before our handler runs, DSH's WebServer asks Connection's
 * `webserver/authorize` trust fence: the Host must be loopback/trusted, `Sec-Fetch-Site: cross-site` is refused,
 * and an attached Origin must name the same authority. Credentials are verified after that fence.
 *
 * The POST route is also deliberately narrow: JSON only, a fixed channel allowlist, one existing regular file,
 * no arbitrary commands or arguments, no network access, no message sending.
 */
import { listChannels, shareFile, NATIVE_REVISION } from './share-core.js'

export const name = 'dsh-file-share'
export const inject = ['webServer']

const SHARE_PATH = '/api/dsh-file-share/share'
const CHANNELS_PATH = '/api/dsh-file-share/channels'
const HEALTH_PATH = '/api/dsh-file-share/health'
/** Public-safe revision marker so a local check can tell which Host code is live (no paths, peers, or secrets). */
export const SHARE_REVISION = '0.1.9-trusted-publish'
const MAX_BODY_BYTES = 16 * 1024

function sendJson(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(text),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(text)
}

/**
 * Defense in depth for browser markers that reach this handler. The authoritative source/CSRF check is
 * Connection's `webserver/authorize` fence, which DSH WebServer applies before every registered route.
 *
 * In Windows Desktop the page origin is `dsh-app://app`. Electron's protocol handler checks the browser's
 * Origin, then forwards the request to the Host after stripping `host`, `origin`, `cookie` and
 * `sec-fetch-site`, injecting its own desktop cookie and the target Host header. A genuine same-origin POST
 * from the desktop page therefore arrives here WITHOUT an Origin header. Requiring Origin on the Host side
 * rejected every real click. Absent Origin is allowed only because the central fence has already bound the
 * request's Host to this listener and credentials have been verified; we still refuse explicit cross-site
 * metadata and any attached Origin that is not the same http(s) authority (mirrors api-request-trust.ts).
 */
function isBrowserSourceRejected(req) {
  const site = req.headers['sec-fetch-site']
  if (typeof site === 'string' && site.toLowerCase() === 'cross-site') return true
  if (site !== undefined && typeof site !== 'string') return true

  const origin = req.headers.origin
  if (origin === undefined) return false
  if (typeof origin !== 'string' || origin.length === 0) return true
  const host = req.headers.host
  if (typeof host !== 'string' || host.length === 0) return true
  let originUrl
  try { originUrl = new URL(origin) } catch { return true }
  const scheme = originUrl.protocol === 'https:' ? 'https:' : originUrl.protocol === 'http:' ? 'http:' : undefined
  // `null` (sandboxed/file origins) and custom schemes such as dsh-app: never pass this attached-Origin check.
  if (scheme === undefined) return true
  let hostUrl
  try { hostUrl = new URL(`${scheme}//${host}`) } catch { return true }
  return originUrl.host !== hostUrl.host
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let tooLarge = false
    req.on('data', (chunk) => {
      if (tooLarge) return
      size += chunk.length
      if (size > MAX_BODY_BYTES) { tooLarge = true; chunks.length = 0; return }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (tooLarge) { reject(Object.assign(new Error('payload too large'), { code: 'too_large' })); return }
      try {
        const value = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
        if (value === null || typeof value !== 'object' || Array.isArray(value)) {
          reject(Object.assign(new Error('object expected'), { code: 'bad_json' }))
          return
        }
        resolve(value)
      } catch {
        reject(Object.assign(new Error('invalid JSON'), { code: 'bad_json' }))
      }
    })
    req.on('error', () => { reject(Object.assign(new Error('request stream error'), { code: 'bad_request' })) })
  })
}

async function handleHealth(req, res) {
  try {
    if (req.method !== 'GET') {
      sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Method not allowed' })
      return
    }
    sendJson(res, 200, { ok: true, revision: SHARE_REVISION, nativeRevision: NATIVE_REVISION })
  } catch {
    sendJson(res, 500, { ok: false, code: 'internal_error', message: '无法读取版本信息' })
  }
}

async function handleChannels(req, res) {
  try {
    if (req.method !== 'GET') {
      sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Method not allowed' })
      return
    }
    sendJson(res, 200, { ok: true, channels: listChannels() })
  } catch {
    sendJson(res, 500, { ok: false, code: 'internal_error', message: '无法读取渠道状态' })
  }
}

async function handleShare(req, res) {
  try {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'Method not allowed' })
      return
    }
    if (isBrowserSourceRejected(req)) {
      sendJson(res, 403, { ok: false, code: 'forbidden', message: '请求来源不可信，已拒绝本次分享' })
      return
    }
    const contentType = String(req.headers['content-type'] || '').toLowerCase()
    if (!contentType.startsWith('application/json')) {
      sendJson(res, 415, { ok: false, code: 'unsupported_media_type', message: 'Expected application/json' })
      return
    }
    const declaredLength = Number(req.headers['content-length'])
    if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
      sendJson(res, 413, { ok: false, code: 'too_large', message: '请求过大' })
      return
    }
    let body
    try { body = await readJsonBody(req) } catch (error) {
      const code = error && error.code === 'too_large' ? 'too_large' : 'bad_request'
      sendJson(res, code === 'too_large' ? 413 : 400, { ok: false, code, message: code === 'too_large' ? '请求过大' : '请求格式无效' })
      return
    }
    const result = await shareFile({ channel: body.channel, path: body.path })
    const publicResult = { ...result }
    if (typeof publicResult.detail === 'string' && publicResult.detail.length > 0) {
      // Keep diagnostics on the host; the page only needs a stable code and a user-facing message.
      console.warn('[dsh-file-share] native step failed:', result.code, publicResult.detail.slice(0, 300))
      delete publicResult.detail
    }
    sendJson(res, 200, publicResult)
  } catch (error) {
    console.error('[dsh-file-share] unexpected host error:', error instanceof Error ? error.message : String(error))
    try { sendJson(res, 500, { ok: false, code: 'internal_error', message: '分享失败，请重试' }) } catch { /* response already gone */ }
  }
}

export function apply(ctx) {
  ctx.effect(() => {
    const disposers = [
      // auth: 'required' is also WebServer's default; spell it out so the protection is explicit and reviewable.
      ctx.webServer.register({ kind: 'exact', path: SHARE_PATH, handler: handleShare, auth: 'required' }),
      ctx.webServer.register({ kind: 'exact', path: CHANNELS_PATH, handler: handleChannels, auth: 'required' }),
      // Read-only revision probe; anonymous only skips credential verification. Connection's source fence still runs.
      ctx.webServer.register({ kind: 'exact', path: HEALTH_PATH, handler: handleHealth, auth: 'anonymous' }),
    ]
    return () => {
      for (const dispose of disposers) {
        if (typeof dispose === 'function') dispose()
      }
    }
  }, 'dsh-file-share.routes')
}
