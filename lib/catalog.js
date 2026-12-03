/**
 * Normalize a plugin catalog document into the compact directory this plugin serves.
 *
 * The catalog is the CC0 `dsh-plugin-catalog` dataset: one object per community plugin with its
 * GitHub source, npm package, version, localized description, stars and downloads. An entry is
 * kept when it has an install spec the Plugins page can take: an exact `name@version` for npm
 * entries, or the catalog's own `dsh plugin add <spec>` argument for Git-only entries.
 */

/** Longest description kept, per language. */
const DESCRIPTION_LIMIT = 420

/** Source identifier stored in the served document. */
export const CATALOG_SOURCE = 'dsh-plugin-catalog'

/** The install spec at the end of a `dsh plugin add <spec>` command. */
const INSTALL_COMMAND = /(?:^|\s)add\s+(\S+)(?:\s|$)/

/** `github:owner/repo` with an optional `#ref`. */
const GITHUB_SPEC = /^github:([\w.-]+)\/([\w.-]+)(?:#[\w./-]+)?$/i

/** Other Git transports that `dsh plugin add` accepts. */
const GIT_SPEC = /^(?:git\+https?:\/\/|git@|gitlab:|bitbucket:)/i

/** Registry package name with an optional exact version or range. */
const NPM_SPEC = /^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*(?:@[^\s@]+)?$/i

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

function installHint(entry) {
  const command = typeof entry.install === 'string' ? entry.install : ''
  const match = INSTALL_COMMAND.exec(command)
  if (match === null) return undefined
  const spec = match[1].replace(/^["']|["']$/g, '')
  if (spec.length === 0 || spec.startsWith('-')) return undefined
  if (GITHUB_SPEC.test(spec) || GIT_SPEC.test(spec)) return { spec, kind: 'git' }
  if (NPM_SPEC.test(spec)) return { spec, kind: 'npm' }
  return undefined
}

/**
 * Turn a catalog document into the served payload.
 * @param raw - a `dsh-plugin-catalog` document: an array, or an object with a `plugins` array.
 * @returns the compact payload with one entry per installable plugin, most downloaded first.
 */
export function normalizeCatalog(raw) {
  const list = Array.isArray(raw) ? raw : raw?.plugins
  if (!Array.isArray(list)) throw new Error('plugin catalog: the document has no plugin list')

  const bySpec = new Map()
  for (const entry of list) {
    if (entry === null || typeof entry !== 'object') continue
    const hint = installHint(entry)
    let name
    let version
    let spec
    let kind
    if (typeof entry.npm === 'string' && entry.npm.length > 0 && typeof entry.version === 'string' && entry.version.length > 0) {
      name = entry.npm
      version = entry.version
      spec = `${entry.npm}@${entry.version}`
      kind = 'npm'
    } else if (hint !== undefined) {
      // Git entries carry no trustworthy npm version; install exactly the catalog's spec.
      name = typeof entry.npm === 'string' && entry.npm.length > 0 ? entry.npm : (typeof entry.name === 'string' && entry.name.length > 0 ? entry.name : hint.spec)
      spec = hint.spec
      kind = hint.kind
    } else {
      continue
    }
    const downloads = finite(entry.downloads) ?? 0
    const current = bySpec.get(spec)
    if (current !== undefined && current.downloads >= downloads) continue
    bySpec.set(spec, {
      name,
      version,
      spec,
      kind,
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

  const plugins = [...bySpec.values()].sort((a, b) => (b.downloads ?? 0) - (a.downloads ?? 0))
  return {
    format: 1,
    source: CATALOG_SOURCE,
    generatedAt: new Date().toISOString(),
    plugins,
  }
}
