/**
 * Installed-plugin inventory for the running profile.
 *
 * The Host half lives at `<profile>/node_modules/<plugin>/` (or a link there),
 * so the profile directory is three levels above this file. Only dependencies
 * that declare a `dsh` manifest field are reported; built-in plugins live in
 * the application bundle, not in the profile.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { latestVersion } from './npm.js'

const PROFILE_DIR = process.env.DSH_PROFILE_DIR !== undefined && process.env.DSH_PROFILE_DIR !== ''
  ? path.resolve(process.env.DSH_PROFILE_DIR)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

function parseSemver(text) {
  if (typeof text !== 'string') return undefined
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(text.trim())
  if (match === null) return undefined
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), pre: match[4] ?? null }
}

/** Is `candidate` a strictly newer version than `current`? */
export function isNewer(candidate, current) {
  if (candidate === undefined || current === undefined) return false
  if (candidate === current) return false
  const left = parseSemver(candidate)
  const right = parseSemver(current)
  if (left === undefined || right === undefined) return candidate !== current
  if (left.major !== right.major) return left.major > right.major
  if (left.minor !== right.minor) return left.minor > right.minor
  if (left.patch !== right.patch) return left.patch > right.patch
  if (left.pre === null) return right.pre !== null
  if (right.pre === null) return false
  return left.pre > right.pre
}

/**
 * Read the profile dependency list and the installed version of each bundle.
 * @returns {{profile: string, plugins: Array<{name: string, version?: string}>}}
 */
export function listInstalled() {
  let document
  try {
    document = JSON.parse(readFileSync(path.join(PROFILE_DIR, 'package.json'), 'utf8'))
  } catch {
    return { profile: PROFILE_DIR, plugins: [] }
  }
  const dependencies = document !== null && typeof document === 'object' && document.dependencies !== null && typeof document.dependencies === 'object'
    ? document.dependencies
    : {}
  const plugins = []
  for (const name of Object.keys(dependencies)) {
    let manifest
    try {
      manifest = JSON.parse(readFileSync(path.join(PROFILE_DIR, 'node_modules', name, 'package.json'), 'utf8'))
    } catch {
      continue
    }
    const dsh = manifest !== null && typeof manifest === 'object' ? manifest.dsh : undefined
    const isBundle = dsh !== null && typeof dsh === 'object' && (dsh.bundle !== undefined || dsh.client !== undefined)
    if (!isBundle) continue
    plugins.push({ name, version: typeof manifest.version === 'string' ? manifest.version : undefined })
  }
  plugins.sort((left, right) => left.name.localeCompare(right.name))
  return { profile: PROFILE_DIR, plugins }
}

/**
 * Installed bundles with their registry latest version.
 * @returns {Promise<{profile: string, generatedAt: string, plugins: Array<{name: string, version?: string, latest?: string, hasUpdate: boolean}>}>}
 */
export async function installedWithLatest() {
  const base = listInstalled()
  const plugins = await Promise.all(base.plugins.map(async (plugin) => {
    const latest = await latestVersion(plugin.name)
    return {
      ...plugin,
      latest,
      hasUpdate: isNewer(latest, plugin.version),
    }
  }))
  return { profile: base.profile, generatedAt: new Date().toISOString(), plugins }
}
