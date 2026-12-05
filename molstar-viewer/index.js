/**
 * Host half of the Mol* viewer bundle.
 *
 * Serves one read-only scene document at `/molstar-scene/scene.mvsj`, read from
 * `scenes/scene.mvsj` in this package, so the browser can hand the scene to the
 * Mol* Viewer. The file is edited by the user or the agent; the Client compares
 * its ETag and reloads the viewer when it changes.
 *
 * The document is normally inlined by the Client, so a browser page served by
 * this Host needs no CORS at all. CORS is granted to the Mol* Viewer origin (for
 * the `mvs-url` fallback a scene too large to inline uses) and to the Desktop
 * shell's `dsh-app://` origin, whose page fetches the scene text from this Host.
 * Every other origin can load the response but cannot read it. The route
 * exposes exactly one fixed file, takes no user input in its path, and never
 * reads outside this package.
 */
import { readFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

/** Prefix the route owns; every other path below it is 404. */
const ROUTE_PREFIX = '/molstar-scene'
/** The one scene document the route serves. */
const SCENE_ROUTE = '/molstar-scene/scene.mvsj'
/** Inclusive cap on the served scene bytes. */
const MAX_SCENE_BYTES = 4 * 1024 * 1024
/** The Mol* Viewer origin, and the Desktop application's own scheme. */
const VIEWER_ORIGIN = 'https://molstar.org'
/**
 * The Desktop shell serves the Web shell from its privileged `dsh-app://app/`
 * scheme (standard, secure, CORS-enabled), so its fetches to this Host carry
 * that origin; a browser page served by the Host needs no CORS at all.
 */
const APP_ORIGIN_PREFIX = 'dsh-app://'

const BASE_HEADERS = {
  'cross-origin-resource-policy': 'cross-origin',
  'x-content-type-options': 'nosniff',
}

/** Whether one request origin may read the scene document. */
function isAllowedOrigin(origin) {
  if (origin === undefined) return false
  return origin === VIEWER_ORIGIN || origin === 'null' || origin.startsWith(APP_ORIGIN_PREFIX)
}

/**
 * CORS for the viewer (the `mvs-url` fallback) and for the Desktop shell, which
 * reads the scene text from this Host across origins.
 */
function corsHeaders(req) {
  const origin = req.headers.origin
  if (!isAllowedOrigin(origin)) return {}
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, HEAD, OPTIONS',
    'access-control-allow-headers': 'if-none-match, content-type',
    // The Client polls the ETag to detect scene edits; ETag is not a
    // CORS-safelisted response header, so a cross-origin page cannot read it
    // without this.
    'access-control-expose-headers': 'etag',
    'access-control-allow-private-network': 'true',
    vary: 'origin',
  }
}

/** Headers every response carries for this request. */
function baseHeaders(req) {
  return { ...BASE_HEADERS, ...corsHeaders(req) }
}

/** Write one JSON response, honoring HEAD. */
function sendJson(req, res, status, body) {
  const payload = body === undefined ? undefined : JSON.stringify(body)
  const headers = { ...baseHeaders(req), 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  if (payload !== undefined) headers['content-length'] = Buffer.byteLength(payload)
  res.writeHead(status, headers)
  if (payload === undefined || (req.method ?? 'GET') === 'HEAD') res.end()
  else res.end(payload)
}

/** Answer one request for the scene document. */
async function respond(req, res, sceneFile) {
  const method = req.method ?? 'GET'
  // A cross-origin viewer may preflight (Private Network Access) before a GET.
  if (method === 'OPTIONS') {
    res.writeHead(204, baseHeaders(req))
    res.end()
    return
  }
  let pathname
  try {
    pathname = new URL(req.url ?? '/', 'http://x').pathname
  } catch {
    pathname = ''
  }
  if (pathname !== SCENE_ROUTE) {
    sendJson(req, res, 404, { error: 'not-found' })
    return
  }
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { ...baseHeaders(req), allow: 'GET, HEAD, OPTIONS' })
    res.end()
    return
  }
  try {
    const info = await stat(sceneFile)
    if (!info.isFile()) {
      sendJson(req, res, 404, { error: 'scene-file-missing' })
      return
    }
    const etag = `W/"${String(Math.trunc(info.mtimeMs))}-${String(info.size)}"`
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ...baseHeaders(req), etag })
      res.end()
      return
    }
    if (info.size > MAX_SCENE_BYTES) {
      sendJson(req, res, 413, { error: 'too-large' })
      return
    }
    const body = await readFile(sceneFile)
    res.writeHead(200, {
      ...baseHeaders(req),
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      etag,
      'content-length': body.length,
    })
    res.end(method === 'HEAD' ? undefined : body)
  } catch (error) {
    const code = error !== null && typeof error === 'object' ? error.code : undefined
    if (code === 'ENOENT') sendJson(req, res, 404, { error: 'scene-file-missing' })
    else sendJson(req, res, 500, { error: 'scene-read-failed' })
  }
}

/** Host half: serve the scene document when this profile has a Web server. */
export function apply(ctx) {
  const sceneFile = fileURLToPath(new URL('./scenes/scene.mvsj', import.meta.url))
  ctx.inject(['webServer'], injected => {
    injected.effect(
      () => injected.webServer.register({
        kind: 'prefix',
        path: ROUTE_PREFIX,
        handler: (req, res) => { void respond(req, res, sceneFile) },
      }),
      'molstar-viewer: scene route',
    )
  })
}
