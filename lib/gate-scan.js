/**
 * Pre-install scanner for dsh-plugin-explorer.
 *
 * Port of the scan flow from dsh-plugin-gate 1.3.2 (MIT, vendored under
 * ./gate/). Differences from upstream `scanNpmPackage`:
 * - registry resolution tries registry.npmmirror.com before registry.npmjs.org;
 * - results are trimmed before they cross the Web boundary;
 * - successful scans are cached in memory for ten minutes.
 *
 * Reads only: the tarball is decompressed in memory, nothing is executed and
 * nothing is written to disk.
 */
import { CATEGORY } from './gate/rules.js'
import { buildResult, scanTarballFiles } from './gate/scan.js'
import { extractTarball } from './gate/targz.js'
import { applyPolicy } from './gate/policy.js'
import { downloadTarball, fetchPackument, selectVersion } from './npm.js'
import fs from 'node:fs'

const MAX_TARBALL_BYTES = 32 * 1024 * 1024
const MAX_EXTRACT_BYTES = 64 * 1024 * 1024
const MAX_FILE_BYTES = 512 * 1024
const MAX_FILES = 2000
const MAX_HITS = 80
const MAX_HOSTS = 30
const GIT_TIMEOUT_MS = 60_000
const CACHE_TTL_MS = 10 * 60 * 1000
const CACHE_MAX = 40

/** name@version -> { result, at }. */
const cache = new Map()

/** `github:owner/repo` and `git+https://github.com/owner/repo` specs. */
const GITHUB_SPEC = /^github:([\w.-]+)\/([\w.-]+)(?:#([\w./-]+))?$/i
const GIT_URL_SPEC = /^git\+https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:#([\w./-]+))?$/i

function parseGitSpec(spec) {
  const shorthand = GITHUB_SPEC.exec(spec)
  if (shorthand !== null) return { owner: shorthand[1], repo: shorthand[2], ref: shorthand[3] }
  const url = GIT_URL_SPEC.exec(spec)
  if (url !== null) return { owner: url[1], repo: url[2], ref: url[3] }
  return undefined
}

/** The repo-root package.json of a GitHub archive (paths are prefixed with `repo-ref/`). */
function gitPackage(files) {
  let best
  for (const file of files) {
    if (!/(^|\/)package\.json$/.test(file.path)) continue
    const depth = file.path.split('/').length
    if (best === undefined || depth < best.depth) best = { depth, file }
  }
  if (best === undefined) return undefined
  try {
    const parsed = JSON.parse(Buffer.from(best.file.data).toString('utf8'))
    return parsed !== null && typeof parsed === 'object' ? parsed : undefined
  } catch {
    return undefined
  }
}

let calibration = null
let calibrationLoaded = false

/** Load data/calibration.json (rule prevalence across top community plugins). */
function loadCalibration() {
  if (!calibrationLoaded) {
    calibrationLoaded = true
    try {
      calibration = JSON.parse(fs.readFileSync(new URL('../data/calibration.json', import.meta.url), 'utf8'))
    } catch {
      calibration = null
    }
  }
  return calibration
}

function cacheGet(key) {
  const hit = cache.get(key)
  if (hit === undefined) return undefined
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(key)
    return undefined
  }
  return hit.result
}

function cacheSet(key, result) {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
  cache.set(key, { result, at: Date.now() })
}

function lifecycleHits(scripts) {
  const hits = []
  const entries = scripts === null || typeof scripts !== 'object' ? {} : scripts
  for (const script of Object.keys(entries)) {
    if (!/^(pre|post)?(install|uninstall|prepare|prepublish|publish|link)\b/.test(script)) continue
    const body = String(entries[script]).slice(0, 500)
    const high = /(curl|wget|download|powershell|cmd|exec|eval|http)/i.test(body)
    hits.push({
      rule: 'lifecycle_script',
      category: CATEGORY.SCRIPTS,
      severity: high ? 'high' : 'medium',
      file: 'package.json',
      line: 1,
      count: 1,
      evidence: `${script}: ${body.slice(0, 180)}`,
      hint: 'npm runs lifecycle scripts during install; execute only what you have audited.',
    })
  }
  return hits
}

function trimHit(hit) {
  return {
    rule: hit.rule,
    category: hit.category,
    severity: hit.severity,
    file: hit.file,
    line: hit.line,
    evidence: String(hit.evidence ?? '').slice(0, 240),
    hint: hit.hint,
  }
}

function publicResult(result, extra) {
  return {
    verdict: result.verdict,
    score: result.score,
    capabilities: (result.capabilities ?? []).slice(0, 12),
    combos: (result.combos ?? []).slice(0, 12),
    criticalEvidence: (result.criticalEvidence ?? []).slice(0, 20).map(trimHit),
    reviewEvidence: (result.reviewEvidence ?? []).slice(0, 40).map(trimHit),
    commonEvidence: (result.commonEvidence ?? []).slice(0, 60).map(trimHit),
    ruleCount: result.ruleCount ?? 0,
    calibration: result.calibration ?? null,
    filesScanned: result.filesScanned,
    filesTotal: result.filesTotal,
    summary: result.summary,
    network: {
      hosts: (result.network?.hosts ?? []).slice(0, MAX_HOSTS),
      unallowlisted: (result.network?.unallowlisted ?? []).slice(0, MAX_HOSTS),
      readAndSendFiles: (result.network?.readAndSendFiles ?? []).slice(0, 10),
    },
    notes: Array.isArray(result.notes) ? result.notes.length : 0,
    hits: (result.hits ?? []).slice(0, MAX_HITS).map(trimHit),
    recommendations: (result.recommendations ?? []).slice(0, 8),
    package: result.package,
    ...extra,
  }
}

/**
 * Scan the published tarball of one npm package.
 * @param {string} name - package name.
 * @param {string} [version] - requested version; defaults to the latest tag.
 * @returns {Promise<object>} trimmed gate result plus `name`, `version`, `cached`, `scannedAt`, `tookMs`.
 */
export async function scanPackage(name, version) {
  const key = `${name}@${version ?? 'latest'}`
  const cached = cacheGet(key)
  if (cached !== undefined) return { ...cached, cached: true }

  const started = Date.now()
  const document = await fetchPackument(name)
  const selected = selectVersion(document, version)
  const tarball = await downloadTarball(selected.tarball)
  if (tarball.byteLength > MAX_TARBALL_BYTES) {
    throw new Error(`tarball too large (${String(tarball.byteLength)} bytes)`)
  }
  const { files, truncated } = extractTarball(tarball, { maxBytes: MAX_EXTRACT_BYTES, maxFiles: MAX_FILES })

  const scanned = scanTarballFiles(files, { maxFileBytes: MAX_FILE_BYTES, allowlistHosts: [] })
  scanned.target = `${name}@${selected.version}`
  if (truncated.files > 0 || truncated.traversal > 0 || truncated.pax > 0) {
    scanned.notes.push({ file: 'tarball', kind: 'truncated', detail: JSON.stringify(truncated) })
  }
  scanned.hits.push(...lifecycleHits(selected.scripts))
  scanned.package = {
    name,
    version: selected.version,
    lifecycleCount: lifecycleHits(selected.scripts).length,
    fileCount: files.length,
  }
  const baseResult = buildResult({ ...scanned, hosts: scanned.network?.hosts ?? [] }, { allowlistHosts: [] })
  const result = applyPolicy(baseResult, { calibration: loadCalibration() })

  const payload = publicResult(result, {
    name,
    version: selected.version,
    cached: false,
    scannedAt: new Date().toISOString(),
    tookMs: Date.now() - started,
  })
  cacheSet(key, payload)
  return payload
}

/**
 * Scan a GitHub-only plugin that has no npm release.
 * Downloads the repository archive through codeload.github.com and runs the same static pipeline.
 * @param {string} spec - `github:owner/repo[#ref]` or a `git+https://github.com/...` spec.
 * @returns {Promise<object>} trimmed gate result plus `name`, `version`, `kind`, `cached`, `scannedAt`, `tookMs`.
 */
export async function scanGit(spec) {
  const parsed = parseGitSpec(spec)
  if (parsed === undefined) throw new Error(`unsupported git spec: ${spec}`)
  const ref = parsed.ref ?? 'HEAD'
  const key = `git:${parsed.owner}/${parsed.repo}#${ref}`
  const cached = cacheGet(key)
  if (cached !== undefined) return { ...cached, cached: true }

  const started = Date.now()
  const url = `https://codeload.github.com/${parsed.owner}/${parsed.repo}/tar.gz/${encodeURIComponent(ref)}`
  const response = await fetch(url, { signal: AbortSignal.timeout(GIT_TIMEOUT_MS), redirect: 'error' })
  if (!response.ok) throw new Error(`github archive answered HTTP ${String(response.status)}`)
  const tarball = new Uint8Array(await response.arrayBuffer())
  if (tarball.byteLength > MAX_TARBALL_BYTES) {
    throw new Error(`tarball too large (${String(tarball.byteLength)} bytes)`)
  }
  const { files, truncated } = extractTarball(tarball, { maxBytes: MAX_EXTRACT_BYTES, maxFiles: MAX_FILES })

  const scanned = scanTarballFiles(files, { maxFileBytes: MAX_FILE_BYTES, allowlistHosts: [] })
  scanned.target = `${parsed.owner}/${parsed.repo}#${ref}`
  if (truncated.files > 0 || truncated.traversal > 0 || truncated.pax > 0) {
    scanned.notes.push({ file: 'tarball', kind: 'truncated', detail: JSON.stringify(truncated) })
  }
  const pkg = gitPackage(files)
  scanned.hits.push(...lifecycleHits(pkg?.scripts))
  scanned.package = {
    name: typeof pkg?.name === 'string' && pkg.name.length > 0 ? pkg.name : `${parsed.owner}/${parsed.repo}`,
    version: ref,
    lifecycleCount: lifecycleHits(pkg?.scripts).length,
    fileCount: files.length,
  }
  const baseResult = buildResult({ ...scanned, hosts: scanned.network?.hosts ?? [] }, { allowlistHosts: [] })
  const result = applyPolicy(baseResult, { calibration: loadCalibration() })

  const payload = publicResult(result, {
    name: spec,
    version: ref,
    kind: 'git',
    cached: false,
    scannedAt: new Date().toISOString(),
    tookMs: Date.now() - started,
  })
  cacheSet(key, payload)
  return payload
}
