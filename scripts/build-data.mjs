// Build the bundled plugin directory from a dsh-plugin-catalog plugins.json.
// Usage: node scripts/build-data.mjs <catalog-plugins.json> [out-file]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { normalizeCatalog } from '../lib/catalog.js'

const here = dirname(fileURLToPath(import.meta.url))
const input = resolve(process.argv[2] ?? '')
const out = resolve(process.argv[3] ?? resolve(here, '..', 'data', 'plugins.json'))

const raw = JSON.parse(readFileSync(input, 'utf8'))
const payload = normalizeCatalog(raw)
const json = JSON.stringify(payload)
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, json)
console.log(`wrote ${payload.plugins.length} plugins to ${out} (${(json.length / 1048576).toFixed(1)} MB)`)
