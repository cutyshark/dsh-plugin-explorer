/**
 * Host half of the plugin explorer: serves the community plugin directory to
 * the Web page, plus the pre-install scanner and the installed-plugin inventory.
 *
 * The directory is bundled with the package and needs no network. `?refresh=1` re-reads the
 * upstream CC0 catalog (`dsh-plugin-catalog` on jsDelivr) and replaces the served copy for the
 * rest of this session; a failed refresh leaves the loaded copy in place.
 */
import { readFileSync } from 'node:fs'
import { normalizeCatalog } from './lib/catalog.js'
import { scanGit, scanPackage } from './lib/gate-scan.js'
import { installedWithLatest } from './lib/installed.js'

/** Exact Fetch routes below `/api` the browser reads. */
const CATALOG_ROUTE = '/api/plugin-finder/catalog.json'
const SCAN_ROUTE = '/api/plugin-finder/scan.json'
const INSTALLED_ROUTE = '/api/plugin-finder/installed.json'

/** Upstream catalog document; jsDelivr resolves the tag to the newest published version. */
const SOURCE_URL = 'https://cdn.jsdelivr.net/npm/dsh-plugin-catalog@latest/plugins.json'

/** Deadline for one upstream read, including the body. */
const REFRESH_TIMEOUT_MS = 90_000

/** npm names we are willing to look up (scoped and unscoped). */
const PACKAGE_NAME = /^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]{0,213}$/i
const VERSION = /^[0-9A-Za-z][0-9A-Za-z.+_-]{0,63}$/

/** Git install specs the scanner accepts (GitHub works; other transports are rejected). */
const GITHUB_SPEC = /^github:[\w.-]+\/[\w.-]+(?:#[\w./-]+)?$/i
const GIT_SPEC = /^(?:git\+https?:|git@)/i
const SCAN_TIMEOUT_MS = 60_000
const SCAN_TIMEOUT = new Error('scan timed out (package too large or an abnormal file blocked the scan)')
SCAN_TIMEOUT.code = 'ETIMEOUT'

/** Never let a pathological package keep the scanner request open forever. */
function withTimeout(promise, ms) {
  let timer
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(SCAN_TIMEOUT), ms)
    }),
  ])
}

function respond(body, status = 200) {
  return new Response(body, {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  })
}

function fail(message, status) {
  return respond(JSON.stringify({ error: message }), status)
}

/** The catalog bundled with this package. */
function readBundled() {
  return readFileSync(new URL('./data/plugins.json', import.meta.url), 'utf8')
}

/** This package's own manifest, used to make the explorer findable in its own search. */
const SELF_MANIFEST = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

const SELF_ENTRY = {
  name: SELF_MANIFEST.name,
  version: SELF_MANIFEST.version,
  spec: `${SELF_MANIFEST.name}@${SELF_MANIFEST.version}`,
  kind: 'npm',
  owner: 'cutyshark',
  category: '工具',
  description: {
    en: SELF_MANIFEST.description,
    zh: '在插件页搜索社区插件目录、安装前做安全扫描、按分类筛选并更新已安装插件。',
  },
  url: SELF_MANIFEST.homepage ?? 'https://github.com/cutyshark/dsh-plugin-explorer',
  page: 'https://github.com/cutyshark/dsh-plugin-explorer',
  stars: 0,
  downloads: 0,
  added: '',
}

/**
 * The community catalog does not list this package, so search would never find the
 * explorer itself. Prepend a self entry that tracks this package's manifest.
 */
function withSelf(payload) {
  const plugins = Array.isArray(payload.plugins) ? payload.plugins : []
  if (plugins.some((plugin) => plugin.name === SELF_ENTRY.name)) return payload
  return { ...payload, plugins: [...plugins, SELF_ENTRY] }
}

/**
 * Contribute the catalog, scan, and installed-plugin routes.
 * @param ctx - the Host plugin context.
 */
export function apply(ctx) {
  let bundled
  let refreshed
  let pending

  function current() {
    if (refreshed) return refreshed.json
    bundled ??= JSON.stringify(withSelf(JSON.parse(readBundled())))
    return bundled
  }

  function refresh() {
    pending ??= (async () => {
      const response = await fetch(SOURCE_URL, { signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS), redirect: 'follow' })
      if (!response.ok) throw new Error(`upstream answered HTTP ${String(response.status)}`)
      const payload = normalizeCatalog(await response.json())
      payload.source = SOURCE_URL
      refreshed = { json: JSON.stringify(withSelf(payload)) }
    })().finally(() => {
      pending = undefined
    })
    return pending
  }

  const routes = [
    {
      path: CATALOG_ROUTE,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => {
        if (new URL(request.url).searchParams.get('refresh') === '1') {
          try {
            await refresh()
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return fail(message, 502)
          }
        }
        return respond(current())
      },
    },
    {
      path: SCAN_ROUTE,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => {
        const url = new URL(request.url)
        const spec = (url.searchParams.get('spec') ?? '').trim()
        const name = (url.searchParams.get('name') ?? '').trim()
        const version = (url.searchParams.get('version') ?? '').trim()
        if (spec !== '') {
          if (!GITHUB_SPEC.test(spec) && !GIT_SPEC.test(spec) && !spec.startsWith('git+https://github.com/')) {
            return fail('invalid install spec', 400)
          }
          try {
            const result = await withTimeout(scanGit(spec), SCAN_TIMEOUT_MS)
            return respond(JSON.stringify(result))
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return fail(message, error === SCAN_TIMEOUT ? 504 : 502)
          }
        }
        if (!PACKAGE_NAME.test(name) || name.includes('..')) {
          return fail('invalid package name', 400)
        }
        if (version !== '' && !VERSION.test(version)) {
          return fail('invalid version', 400)
        }
        try {
          const result = await withTimeout(scanPackage(name, version === '' ? undefined : version), SCAN_TIMEOUT_MS)
          return respond(JSON.stringify(result))
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          return fail(message, error === SCAN_TIMEOUT ? 504 : 502)
        }
      },
    },
    {
      path: INSTALLED_ROUTE,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async () => {
        try {
          return respond(JSON.stringify(await installedWithLatest()))
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          return fail(message, 502)
        }
      },
    },
  ]

  ctx.inject(['connection'], (scope) => {
    for (const route of routes) {
      scope.effect(() => scope.connection.fetch.register(route), `plugin-finder: ${route.path}`)
    }
  })
}
