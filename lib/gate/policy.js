/**
 * Risk policy for the plugin explorer scanner.
 *
 * The raw signature scan (lib/gate) flags *capabilities* such as network
 * access, process execution and environment reads. Those are normal for a DSH
 * plugin, so capability hits never decide the verdict on their own: they are
 * reported as a capability profile. The verdict is driven by rare, hostile
 * behaviour and by the combinations that malware needs at the same time
 * (download-and-run install scripts, encoded payloads executed at runtime,
 * read-secret-and-send, persistence, exfiltration sinks).
 *
 * Calibration data (data/calibration.json) records how often every rule fires
 * across the top community plugins; a rule that fires on most packages counts
 * far less than one that is almost never seen.
 */

/** Rules that are hostile on their own: a single hit blocks installation. */
export const CRITICAL_RULES = new Set([
  'reverse_shell',
  'encoded_pipe_sh',
  'ps_encoded',
  'ps_iex',
  'ps_download_exec',
  'wget_exec',
  'pipe_to_shell',
  'cloud_metadata',
  'webhook',
  'onion',
  'exfil_post',
  'rc_persistence',
  'cron_persistence',
  'startup_registry',
])

/** Rules that need review but are not hostile on their own. */
export const REVIEW_RULES = new Set([
  'write_system',
  'sk_key',
  'gh_token',
  'aws_key',
  'priv_key',
  'download_cmd',
  'symlink_escape',
])

/** Capability rule groups shown in the dialog. */
export const CAPABILITY_GROUPS = {
  network: ['http_url', 'ws_url', 'fetch_call', 'http_client', 'socket_api', 'dns_call', 'suspicious_tld', 'ipv4', 'ip_obfuscation'],
  exec: ['exec_sync', 'exec_api', 'spawn_call', 'shell_true', 'cmd_launch', 'env_in_cmd', 'node_eval'],
  env: ['env_any', 'env_secret_key'],
  secrets: ['read_secrets_paths', 'homedir', 'bearer', 'pwd_assign'],
  files: ['write_home', 'dotfile_write', 'chmod_suid', 'sandbox_escalation', 'path_traversal', 'rm_recursive'],
  obfuscation: ['eval_call', 'new_function', 'function_ctor', 'vm_run', 'atob_call', 'fromcharcode', 'hex_escapes', 'uni_escapes', 'base64_blob', 'char_array', 'dynamic_require'],
  scripts: ['lifecycle_script', 'risky_dependency'],
}

/** Hits that are plain noise or near-universal and should not add risk. */
const NOISE_RULES = new Set(['ipv4', 'ip_obfuscation', 'suspicious_tld', 'minified_line', 'binary_blob', 'bearer', 'pwd_assign', 'http_url', 'env_any'])

const SEVERITY_WEIGHT = { high: 3, medium: 2, low: 1 }
const MAX_PER_RULE = 3
const WARN_SCORE = 10
const UNKNOWN_PREVALENCE = 0.5

const PLACEHOLDER = /(?:example|placeholder|your[_-]?key|dummy|sample|test|xxxx|0000|redacted|fake)/i

/** Lines that define signatures themselves must never be scanned as evidence. */
const SIGNATURE_DEFINITION = /^\s*(?:re\s*:\s*\/|(?:name|hint|id|category|severity)\s*:\s*["'`]|\/\/)/
const REGEX_LITERAL = /(?:=|\(|\[|,)\s*\/(?:[^/\\\n]|\\.)+\/[gimsuy]*\s*[,;)]?\s*$/

/** Bundled or minified code puts a whole module on one line; single-line hits are unverifiable. */
function looksMinifiedLine(text) {
  if (text.length < 150) return false
  const symbols = (text.match(/[{}();,=<>]/g) || []).length
  const spaces = (text.match(/\s/g) || []).length
  return symbols >= 45 && spaces <= text.length * 0.16
}

/** Rules that are about runtime code execution from encoded material. */
const ENCODED_RULES = new Set(['hex_escapes', 'uni_escapes', 'base64_blob', 'char_array', 'atob_call', 'fromcharcode'])
const EVAL_RULES = new Set(['eval_call', 'new_function', 'function_ctor', 'vm_run'])
const DOWNLOAD_RULES = new Set(['download_cmd', 'pipe_to_shell', 'ps_download_exec', 'wget_exec', 'ps_encoded', 'ps_iex'])
const NETWORK_RULES = new Set(['fetch_call', 'http_client', 'socket_api', 'ws_url', 'dns_call', 'http_url'])

function rulePrevalence(calibration, rule) {
  const p = calibration && calibration.rules && calibration.rules[rule] && calibration.rules[rule].prevalence
  return typeof p === 'number' ? p : UNKNOWN_PREVALENCE
}

/** A signature pack (including our own gate rules) describes attacks, it does not perform them. */
export function isSignatureHit(hit) {
  const file = typeof hit.file === 'string' ? hit.file : ''
  if (/(?:^|\/)lib\/gate\//.test(file) || /(?:^|\/)resources\/gate\//.test(file)) return true
  const evidence = String(hit.evidence || '')
  return SIGNATURE_DEFINITION.test(evidence) || REGEX_LITERAL.test(evidence.trim()) || isRegexUse(hit)
}

/** Regex literals used with test/exec are matcher code, not attack payloads. */
function isRegexUse(hit) {
  return /[=,(]\s*\/(?:[^/\\\n]|\\.)+\/[gimsuy]*\s*\.(?:test|exec)\(/.test(String(hit.evidence || ''))
}

function hasCjk(text) {
  return /[\u4e00-\u9fff]/.test(text)
}

/**
 * Hits inside minified bundles, generated files, docs or prose strings cannot be
 * verified from a single line, so they must not decide the verdict alone.
 */
export function isTrustworthyHit(hit) {
  const evidence = String(hit.evidence || '')
  const file = typeof hit.file === 'string' ? hit.file : ''
  if (evidence.length > 400) return false
  if (hasCjk(evidence)) return false
  if (looksMinifiedLine(evidence)) return false
  if (/(?:^|\/)(?:vendor|third[_-]?party|node_modules)\//i.test(file)) return false
  if (/\.min\.(?:js|mjs|cjs)$/i.test(file)) return false
  if (/(?:^|\/)(?:test|tests|__tests__|docs?|examples?|samples?)\//i.test(file)) return false
  return !/\.(?:md|markdown|rst|txt)$/i.test(file)
}

function rareRulesBySeverity(hits) {
  const map = new Map()
  for (const hit of hits) {
    if (isSignatureHit(hit) || !isTrustworthyHit(hit)) continue
    if (hit.severity !== 'high' && hit.severity !== 'medium') continue
    if (!map.has(hit.rule)) map.set(hit.rule, hit.severity)
  }
  return map
}

function rarityWeight(prevalence) {
  return Math.min(1, Math.max(0.05, 1 - prevalence))
}

/** Group hits by rule, capped per rule, ignoring placeholders for secret rules. */
function collapseHits(hits) {
  const byRule = new Map()
  for (const hit of hits) {
    if (isSignatureHit(hit)) continue
    if (NOISE_RULES.has(hit.rule)) continue
    if ((hit.rule === 'sk_key' || hit.rule === 'gh_token' || hit.rule === 'aws_key' || hit.rule === 'bearer') && PLACEHOLDER.test(String(hit.evidence || ''))) continue
    const entry = byRule.get(hit.rule) || { hit, count: 0, files: new Set() }
    if (entry.count < MAX_PER_RULE) entry.count += 1
    entry.files.add(hit.file)
    byRule.set(hit.rule, entry)
  }
  return byRule
}

/** Per-file rule sets, used by the combination rules. */
function ruleSetsByFile(hits) {
  const byFile = new Map()
  for (const hit of hits) {
    if (isSignatureHit(hit)) continue
    if (!byFile.has(hit.file)) byFile.set(hit.file, new Set())
    byFile.get(hit.file).add(hit.rule)
  }
  return [...byFile.values()]
}

function anyOf(set, rules) {
  for (const r of rules) if (set.has(r)) return true
  return false
}

function capabilitiesOf(ruleSet, network) {
  const caps = []
  for (const [key, rules] of Object.entries(CAPABILITY_GROUPS)) {
    if (anyOf(ruleSet, rules)) caps.push(key)
  }
  if (network && network.hosts && network.hosts.length > 0) {
    if (!caps.includes('network')) caps.unshift('network')
  }
  return caps
}

const DOWNLOAD_COMMAND = /(?:curl|wget|iwr|Invoke-WebRequest|DownloadString|bitsadmin|certutil|mshta|regsvr32|rundll32)\b/i

/** Trusted hits of any severity, used by the combination rules. */
function minifiedFileSet(hits) {
  return new Set(hits.filter((hit) => hit.rule === 'minified_line').map((hit) => hit.file))
}

function trustedHits(hits) {
  const minified = minifiedFileSet(hits)
  const list = []
  for (const hit of hits) {
    if (isSignatureHit(hit) || !isTrustworthyHit(hit) || minified.has(hit.file)) continue
    if (hit.severity !== 'high' && hit.severity !== 'medium' && hit.severity !== 'low') continue
    list.push(hit)
  }
  return list
}

/** Same file, close lines: the two rules have to sit next to each other to form a flow. */
function nearbyPairs(hits, leftSet, rightSet, maxGap) {
  const pairs = []
  for (const a of hits) {
    if (!leftSet.has(a.rule)) continue
    for (const b of hits) {
      if (!rightSet.has(b.rule)) continue
      if (a.file !== b.file) continue
      if (Math.abs((a.line || 0) - (b.line || 0)) > maxGap) continue
      pairs.push({ a, b })
      if (pairs.length >= 3) return pairs
    }
  }
  return pairs
}

function comboEvidence(hits, network) {
  const combos = []
  const trusted = trustedHits(hits)
  const external = Boolean(network && network.hosts && network.hosts.length > 0)

  // An install script that downloads remote content and runs it.
  for (const hit of trusted) {
    if (hit.rule !== 'lifecycle_script') continue
    if (/(?:^|\/)node_modules\//.test(hit.file || '')) continue
    if (DOWNLOAD_COMMAND.test(String(hit.evidence || ''))) {
      combos.push({ id: 'install_download_run', severity: 'critical', detail: '安装脚本里下载并执行外部内容', file: hit.file })
      break
    }
  }

  // A payload that is decoded right before it is executed (and possibly sent).
  for (const pair of nearbyPairs(trusted, ENCODED_RULES, EVAL_RULES, 30)) {
    const networked = trusted.some((hit) => hit.file === pair.a.file && NETWORK_RULES.has(hit.rule))
    combos.push({
      id: networked ? 'encoded_eval_network' : 'encoded_eval',
      severity: networked ? 'critical' : 'review',
      detail: networked ? '同文件相近位置解码后执行并联网' : '同文件相近位置解码后动态执行',
      file: pair.a.file,
    })
    break
  }

  // Concrete credential material next to a network call. Reading an API-key
  // environment variable (env_secret_key) is normal for an LLM plugin, so it is
  // deliberately not part of this combination.
  const credential = new Set(['sk_key', 'gh_token', 'aws_key', 'priv_key'])
  for (const pair of nearbyPairs(trusted, credential, NETWORK_RULES, 40)) {
    combos.push({
      id: pair.a.rule === 'priv_key' ? 'privkey_plus_network' : 'secret_plus_network',
      severity: 'review',
      detail: pair.a.rule === 'priv_key' ? '包内含私钥且联网' : '读取密钥/凭证同时联网',
      file: pair.a.file,
    })
    break
  }
  if (external && trusted.some((hit) => hit.rule === 'priv_key')) {
    combos.push({ id: 'privkey_plus_network', severity: 'review', detail: '包内含私钥且联网' })
  }

  // Install steps that write outside the workspace or ask for escalation.
  for (const pair of nearbyPairs(trusted, new Set(['lifecycle_script']), new Set(['write_system', 'sandbox_escalation']), 20)) {
    combos.push({ id: 'install_write_system', severity: 'review', detail: '安装脚本写系统目录或请求提权', file: pair.a.file })
    break
  }
  return combos
}

/**
 * Apply the risk policy to a raw scan result.
 * @param {object} base result of buildResult (hits, summary, network...)
 * @param {{calibration?: object}} [opts]
 */
export function applyPolicy(base, opts = {}) {
  const calibration = opts.calibration || null
  const hits = Array.isArray(base.hits) ? base.hits : []
  const collapsed = collapseHits(hits)
  const ruleSet = new Set(collapsed.keys())
  const fileSets = ruleSetsByFile(hits)
  const network = base.network || { hosts: [] }
  // Hits inside a file that contains a multi-thousand-character line are bundle
  // noise; they cannot be attributed to the author's code and never decide the verdict.
  const minifiedFiles = minifiedFileSet(hits)

  const critical = []
  const review = []
  const common = []
  let score = 0
  for (const [rule, entry] of collapsed) {
    const prevalence = rulePrevalence(calibration, rule)
    const weight = rarityWeight(prevalence)
    const trustworthy = isTrustworthyHit(entry.hit) && !minifiedFiles.has(entry.hit.file)
    if (CRITICAL_RULES.has(rule) && trustworthy) critical.push(entry.hit)
    else if (REVIEW_RULES.has(rule) && trustworthy) review.push(entry.hit)
    else common.push(entry.hit)
    score += (SEVERITY_WEIGHT[entry.hit.severity] || 1) * entry.count * weight
  }
  const combos = comboEvidence(hits, network)
  const criticalCombo = combos.some((c) => c.severity === 'critical')
  const reviewCombo = combos.some((c) => c.severity === 'review')

  // A single hostile-looking string is not enough to block: BLOCK requires a
  // combination of behaviours that only makes sense for malware. Capability
  // density alone (score) never downgrades a plugin; it is exposed for the UI.
  let verdict = 'PASS'
  if (criticalCombo) verdict = 'BLOCK'
  else if (critical.length > 0 || review.length > 0 || reviewCombo) verdict = 'WARN'

  const capabilities = capabilitiesOf(ruleSet, network)
  const prevalence = {}
  for (const rule of collapsed.keys()) prevalence[rule] = Math.round(rulePrevalence(calibration, rule) * 100)
  const recommendations = []
  if (verdict === 'BLOCK') recommendations.push('BLOCK: 发现已知恶意行为或组合特征，建议不要安装。')
  if (verdict === 'WARN') recommendations.push('WARN: 有需要人工确认的信号，请结合能力和来源判断。')
  if (capabilities.length > 0) recommendations.push('能力：' + capabilities.join('、'))
  if (verdict === 'PASS') recommendations.push('未发现恶意特征组合；签名扫描是启发式结果，不构成安全保证。')

  return {
    ...base,
    verdict,
    riskLevel: verdict === 'BLOCK' ? 'danger' : verdict === 'WARN' ? 'review' : capabilities.length > 0 ? 'notice' : 'clean',
    score: Number(score.toFixed(2)),
    capabilities,
    combos,
    prevalence,
    criticalEvidence: critical,
    reviewEvidence: review,
    commonEvidence: common,
    ruleCount: collapsed.size,
    recommendations,
    calibration: calibration
      ? { sample: calibration.sample || 0, generatedAt: calibration.generatedAt || '' }
      : null,
  }
}
