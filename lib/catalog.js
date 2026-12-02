/**
 * Normalize a plugin catalog document into the compact directory this plugin serves.
 *
 * The catalog is the CC0 `dsh-plugin-catalog` dataset: one object per community plugin with its
 * GitHub source, npm package, version, localized description, stars and downloads. Only entries
 * published to npm with an exact version are kept, because the Plugins page install dialog takes
 * an exact `name@version` spec.
 */

/** Longest description kept, per language. */
const DESCRIPTION_LIMIT = 420

/** Source identifier stored in the served document. */
export const CATALOG_SOURCE = 'dsh-plugin-catalog'

function finite(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function text(value) {
  if (typeof value === 'string') return value.length === 0 ? undefined : value.slice(0, DESCRIPTION_LIMIT)
  if (value === null || typeof value !== 'object') return undefined
  const picked = {}
  for (const language of ['en', 'zh']) {
    if (typeof value[language] === 'string' && value[language].length > 0) {
      picked[language] = value[language].slice(0, DESCRIPTION_LIMIT)
    }
  }
  return Object.keys(picked).length === 0 ? undefined : picked
}

/**
 * Turn a catalog document into the served payload.
 * @param raw - a `dsh-plugin-catalog` document: an array, or an object with a `plugins` array.
 * @returns the compact payload with one entry per installable npm package, most downloaded first.
 */
export function normalizeCatalog(raw) {
  const list = Array.isArray(raw) ? raw : raw?.plugins
  if (!Array.isArray(list)) throw new Error('plugin catalog: the document has no plugin list')

  const byNpm = new Map()
  for (const entry of list) {
    if (entry === null || typeof entry !== 'object') continue
    if (typeof entry.npm !== 'string' || entry.npm.length === 0) continue
    if (typeof entry.version !== 'string' || entry.version.length === 0) continue
    const downloads = finite(entry.downloads) ?? 0
    const current = byNpm.get(entry.npm)
    if (current !== undefined && current.downloads >= downloads) continue
    byNpm.set(entry.npm, {
      name: entry.npm,
      version: entry.version,
      owner: typeof entry.owner === 'string' && entry.owner.length > 0 ? entry.owner : undefined,
      category: typeof entry.category === 'string' && entry.category.length > 0 ? entry.category : undefined,
      description: text(entry.description),
      url: typeof entry.url === 'string' && entry.url.startsWith('https://') ? entry.url : undefined,
      page: typeof entry.page === 'string' && entry.page.startsWith('https://') ? entry.page : undefined,
      stars: finite(entry.stars),
      downloads: finite(entry.downloads),
      added: typeof entry.added === 'string' ? entry.added : undefined,
      icon: typeof entry.icon === 'string' && entry.icon.startsWith('https://') ? entry.icon : undefined,
    })
  }

  const plugins = [...byNpm.values()].sort((a, b) => (b.downloads ?? 0) - (a.downloads ?? 0))
  return {
    format: 1,
    source: CATALOG_SOURCE,
    generatedAt: new Date().toISOString(),
    plugins,
  }
}
