// Verification: Host catalog route + client search pipeline against the bundled directory.
// Usage: node scripts/verify.mjs [--refresh]
import { apply } from '../index.js'

let failures = 0
function check(label, condition) {
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${label}`)
  if (!condition) failures += 1
}

// --- Host half: register the route with a minimal Cordis-shaped context. ---
const routes = []
const scope = {
  effect(fn) { return fn() },
  connection: { fetch: { register(route) { routes.push(route); return async () => {} } } },
}
apply({ inject(_deps, callback) { callback(scope) } })
check('host registers one GET route', routes.length === 1 && routes[0].methods.join() === 'GET')
check('route path is absolute below /api', routes[0]?.path === '/api/plugin-finder/catalog.json')

const bundledResponse = await routes[0].fetch(new Request('http://127.0.0.1:1/api/plugin-finder/catalog.json'))
const bundled = JSON.parse(await bundledResponse.text())
check('bundled route answers 200 json', bundledResponse.status === 200 && bundledResponse.headers.get('content-type').startsWith('application/json'))
check('bundled payload has 7000+ plugins', Array.isArray(bundled.plugins) && bundled.plugins.length > 7000)
check('every bundled entry has name and version', bundled.plugins.every(p => typeof p.name === 'string' && p.name !== '' && typeof p.version === 'string' && p.version !== ''))
check('entries are sorted by downloads', bundled.plugins.every((p, i) => i === 0 || (bundled.plugins[i - 1].downloads ?? 0) >= (p.downloads ?? 0)))

if (process.argv.includes('--refresh')) {
  const refreshed = await routes[0].fetch(new Request('http://127.0.0.1:1/api/plugin-finder/catalog.json?refresh=1'))
  const text = await refreshed.text()
  let payload
  try { payload = JSON.parse(text) } catch { payload = undefined }
  check('refresh answers 200 with a catalog', refreshed.status === 200 && Array.isArray(payload?.plugins))
  if (refreshed.status !== 200) console.log('  refresh error:', text.slice(0, 300))
  else console.log('  refreshed plugins:', payload.plugins.length, 'source:', payload.source, 'at', payload.generatedAt)
}

// --- Client half: load the module with a stub window and React. ---
let captured
globalThis.window = { __ModuleLoader__: { load(definition) { captured = definition } } }
globalThis.document = { baseURI: 'http://127.0.0.1:63873/', documentElement: { lang: 'zh-CN' } }
const reactStub = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  useState: value => [value, () => {}],
  useMemo: factory => factory(),
  useEffect: () => {},
}
await import('../client.js')
check('client module registers itself', captured?.id === 'dsh-plugin-explorer')
const plugin = captured.factory(id => {
  if (id === 'react') return reactStub
  throw new Error(`unexpected require: ${id}`)
})
check('client exposes a tab registration', typeof plugin.apply === 'function' && plugin.inject.includes('slots'))
check('search helpers are exposed for verification', typeof plugin.__test?.searchEntries === 'function')

const entries = plugin.__test.prepare(bundled.plugins)
check('prepared entries keep the catalog size', entries.length === bundled.plugins.length)

const queries = [
  ['pet', ['dsh-pet', 'pet']],
  ['记忆', ['memory']],
  ['theme', ['theme']],
  ['memory', ['memory']],
  ['cyrene', ['cyrene']],
  ['wsl', ['wsl']],
]
for (const [query, expected] of queries) {
  const results = plugin.__test.searchEntries(entries, plugin.__test.tokenize(query))
  const names = results.slice(0, 8).map(entry => entry.name)
  const hit = expected.some(fragment => names.some(name => name.includes(fragment)))
  check(`"${query}" finds ${expected.join(' or ')} (top: ${names.slice(0, 3).join(', ') || 'none'})`, hit)
}

// A name hit outranks a description-only hit for the same token.
const exact = plugin.__test.searchEntries(entries, plugin.__test.tokenize('dsh-pet'))
check('exact name match ranks first for "dsh-pet"', exact.findIndex(entry => entry.name === 'dsh-pet') === 0)

// Every token must occur in the matched entry.
const chinese = plugin.__test.searchEntries(entries, plugin.__test.tokenize('主题'))
check('every "主题" result contains the token', chinese.length > 0 && chinese.every(entry => entry.haystack.includes('主题')))

// The category id also ranks results when the query names it.
const themed = plugin.__test.searchEntries(entries, plugin.__test.tokenize('theme'))
check('theme category results are ranked', themed.length > 0 && themed[0].categoryLower === 'theme')

// Empty query enumerates the catalog.
check('empty query enumerates every entry', plugin.__test.searchEntries(entries, []).length === entries.length)

// Descriptions are kept for both languages where the source has them.
const bilingual = bundled.plugins.filter(p => p.description && p.description.zh && p.description.en).length
check(`bilingual descriptions present (${bilingual})`, bilingual > 6000)

// Both components render through the stub React without throwing.
const translate = key => key
const tab = plugin.__test.FinderTab({ t: translate, install: () => {} })
check('tab renders its root', tab?.props?.className === 'pf-root')
const row = plugin.__test.FinderRow({ entry: entries[0], install: () => {}, language: 'zh', t: translate })
check('row renders its root', row?.props?.className === 'pf-row')

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`)
process.exit(failures === 0 ? 0 : 1)
