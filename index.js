/**
 * Host half of the plugin finder: serves the community plugin directory to the Web page.
 *
 * The directory is bundled with the package and needs no network. `?refresh=1` re-reads the
 * upstream CC0 catalog (`dsh-plugin-catalog` on jsDelivr) and replaces the served copy for the
 * rest of this session; a failed refresh leaves the loaded copy in place.
 */
import { readFileSync } from 'node:fs'
import { normalizeCatalog } from './lib/catalog.js'

/** Exact Fetch route below `/api` the browser reads. */
const ROUTE = '/api/plugin-finder/catalog.json'

/** Upstream catalog document; jsDelivr resolves the tag to the newest published version. */
const SOURCE_URL = 'https://cdn.jsdelivr.net/npm/dsh-plugin-catalog@latest/plugins.json'

/** Deadline for one upstream read, including the body. */
const REFRESH_TIMEOUT_MS = 90_000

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

/** The catalog bundled with this package. */
function readBundled() {
  return readFileSync(new URL('./data/plugins.json', import.meta.url), 'utf8')
}

/**
 * Contribute the catalog route.
 * @param ctx - the Host plugin context.
 */
export function apply(ctx) {
  let bundled
  let refreshed
  let pending

  function current() {
    return refreshed?.json ?? (bundled ??= readBundled())
  }

  function refresh() {
    pending ??= (async () => {
      const response = await fetch(SOURCE_URL, { signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS), redirect: 'follow' })
      if (!response.ok) throw new Error(`upstream answered HTTP ${String(response.status)}`)
      const payload = normalizeCatalog(await response.json())
      payload.source = SOURCE_URL
      refreshed = { json: JSON.stringify(payload) }
    })().finally(() => {
      pending = undefined
    })
    return pending
  }

  ctx.inject(['connection'], (scope) => {
    scope.effect(() => scope.connection.fetch.register({
      path: ROUTE,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => {
        if (new URL(request.url).searchParams.get('refresh') === '1') {
          try {
            await refresh()
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return respond(JSON.stringify({ error: message }), 502)
          }
        }
        return respond(current())
      },
    }), `plugin-finder: ${ROUTE}`)
  })
}
