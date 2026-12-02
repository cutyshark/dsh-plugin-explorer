/**
 * Small npm registry client shared by the scanner and the installed-plugin checks.
 *
 * The Chinese mirror answers first because the Web GUI mostly runs in mainland
 * China; npmjs.com is the fallback. Both return the same packument shape.
 */

/** Mirrors tried in order when no explicit registry is given. */
export const REGISTRIES = ['https://registry.npmmirror.com', 'https://registry.npmjs.org']

const PACKUMENT_TIMEOUT_MS = 12_000
const TARBALL_TIMEOUT_MS = 30_000

/** Hard ceiling for one downloaded tarball. */
export const MAX_TARBALL_BYTES = 32 * 1024 * 1024

/**
 * Fetch one package document.
 * @param {string} name - package name.
 * @param {{registry?: string, timeoutMs?: number}} [options] - optional registry override.
 * @returns {Promise<object>} packument.
 */
export async function fetchPackument(name, options = {}) {
  const { registry, timeoutMs = PACKUMENT_TIMEOUT_MS } = options
  const bases = registry === undefined ? REGISTRIES : [registry]
  let lastError
  for (const base of bases) {
    try {
      const response = await fetch(`${base}/${encodeURIComponent(name)}`, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!response.ok) {
        lastError = new Error(`${base} answered HTTP ${String(response.status)} for ${name}`)
        continue
      }
      const document = await response.json()
      if (document === null || typeof document !== 'object') {
        lastError = new Error(`${base} returned a non-object document for ${name}`)
        continue
      }
      return document
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error))
    }
  }
  throw lastError ?? new Error(`cannot resolve ${name}`)
}

/**
 * Pick one version record out of a packument.
 * @param {object} document - packument.
 * @param {string} [version] - requested version; defaults to dist-tags.latest.
 * @returns {{version: string, tarball: string, scripts: object|undefined, name: string}}
 */
export function selectVersion(document, version) {
  const wanted = version ?? document['dist-tags']?.latest
  if (typeof wanted !== 'string' || wanted === '') {
    throw new Error(`no version to scan for ${String(document.name)}`)
  }
  const meta = document.versions?.[wanted]
  if (meta === undefined || meta === null) {
    throw new Error(`version ${wanted} not found for ${String(document.name)}`)
  }
  const tarball = meta.dist?.tarball
  if (typeof tarball !== 'string' || tarball === '') {
    throw new Error(`no tarball for ${String(document.name)}@${wanted}`)
  }
  return { version: wanted, tarball, scripts: meta.scripts, name: document.name }
}

/**
 * Download a tarball into memory, bounded by {@link MAX_TARBALL_BYTES}.
 * @param {string} url - tarball URL.
 * @param {{timeoutMs?: number}} [options] - optional timeout.
 * @returns {Promise<Buffer>} compressed bytes.
 */
export async function downloadTarball(url, options = {}) {
  const { timeoutMs = TARBALL_TIMEOUT_MS } = options
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), redirect: 'follow' })
  if (!response.ok) throw new Error(`tarball answered HTTP ${String(response.status)}`)
  const buffer = Buffer.from(await response.arrayBuffer())
  if (buffer.byteLength > MAX_TARBALL_BYTES) {
    throw new Error(`tarball too large (${String(buffer.byteLength)} bytes)`)
  }
  return buffer
}

const latestCache = new Map()
const LATEST_TTL_MS = 10 * 60 * 1000

/**
 * Latest published version, cached briefly; resolves to undefined on failure.
 * @param {string} name - package name.
 * @returns {Promise<string|undefined>} latest version.
 */
export async function latestVersion(name) {
  const hit = latestCache.get(name)
  if (hit !== undefined && Date.now() - hit.at < LATEST_TTL_MS) return hit.version
  try {
    const document = await fetchPackument(name)
    const latest = document['dist-tags']?.latest
    const version = typeof latest === 'string' && latest !== '' ? latest : undefined
    latestCache.set(name, { version, at: Date.now() })
    return version
  } catch {
    return undefined
  }
}
