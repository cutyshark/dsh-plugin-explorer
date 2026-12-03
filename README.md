# dsh-plugin-explorer

Search the community plugin catalog from the DSH Plugins page, run a pre-install safety scan, and
install a matching bundle in one click. Installed bundles are detected and get an update button
when a newer version exists.

The plugin adds a **Search** tab next to **Installed**. Typing a name, an author, a category, or a
keyword filters a bundled directory of installable community bundles; category chips (collapsed to
one row, with a **More** toggle) and a sort selector narrow the list further. **Install** shows the
static safety scan first, then opens the normal DSH install confirmation for that exact
`name@version` (npm entries) or `github:owner/repo` spec (Git-only entries), so compatibility
checks and the source review stay in the standard flow.

## Use it

1. Open **Plugins** in the sidebar.
2. Select the **Search** tab.
3. Type a keyword such as `pet`, `memory`, or `theme`, optionally pick a category or sort order,
   then select **Install**.
4. Review the scan verdict and the rule hits, then confirm. `PASS` installs directly, `WARN` and
   `BLOCK` require an explicit extra click.

The catalog ships with the package, so searching works offline. **Refresh catalog** re-reads the
upstream community index (`dsh-plugin-catalog` on jsDelivr) for the rest of the session.

## Pre-install safety scan

Every install is scanned before the confirmation dialog opens. The scanner ports
[dsh-plugin-gate](https://www.npmjs.com/package/dsh-plugin-gate) 1.3.2 (MIT) under `lib/gate/`,
then applies an evidence policy of its own in `lib/gate/policy.js`:

- Reads the published npm tarball in memory (npmmirror first, npmjs.com as fallback), or the
  repository archive from `codeload.github.com` for Git-only entries, decompresses it with
  `lib/gate/targz.js`, and runs 60 static signature rules from `lib/gate/rules.js`.
- Splits hits into evidence tiers: `hard` (reverse shell, encoded download-and-run, persistence),
  `review` (secret access combined with network, writes outside the workspace, downloads), and
  `common` capabilities (HTTP clients, child processes, environment reads, TLS/network references).
- Explains capabilities in plain language ("uses the network", "runs child processes") and how often
  that rule appears across the 300 most downloaded catalog plugins (`data/calibration.json`).
- Verdicts:
  - `PASS` — no malicious evidence was found. Capabilities are still listed, and this is a heuristic,
    not a safety guarantee.
  - `WARN` — a rare review signal, or a combination worth checking (for example secret access plus
    outbound network). The dialog shows the evidence; confirm only after reading it.
  - `BLOCK` — a combination that only makes sense for malware, such as a lifecycle script that
    downloads remote content and executes it, or decoded code run together with network access.
- Never executes scanned code and never writes to disk. Results are cached in memory for ten
  minutes; **Refresh catalog** does not clear that cache.

The bundled rules, tiers, and calibration data are heuristics tuned against the community catalog.
They can miss novel malware and can still warn on legitimate build tooling.

## Installed bundles and updates

The Search tab asks the Host for the profile's installed bundles (`GET
/api/plugin-finder/installed.json`) and compares each one with the registry's `latest` tag. A
bundle that is already installed shows `Installed vX.Y.Z`; when a newer version exists the row also
shows `Update to vA.B.C`, which opens the same scan dialog and then the standard install flow.

## Data

- The bundled directory holds 12,000+ community entries: npm entries that publish an exact
  version, plus Git-only entries installed through their `github:owner/repo` spec. Generated from
  [dsh-plugin-catalog](https://www.npmjs.com/package/dsh-plugin-catalog) (CC0 1.0).
- The Explorer appends its own manifest entry, so it can be found in its own search before the
  community catalog indexes it.
- Each entry carries its package name, version, owner, category, localized description, download
  and star counts, add date, and an icon URL when the index provides one.
- Regenerate `data/plugins.json` after the upstream index changes:

  ```sh
  node scripts/build-data.mjs <catalog-plugins.json>
  ```

  Download `plugins.json` from the upstream package (for example
  `https://cdn.jsdelivr.net/npm/dsh-plugin-catalog@latest/plugins.json`) and pass its path.

## Limitations

- Git-only entries are installed from their `github:owner/repo` spec, so they track the default
  branch instead of a pinned commit; the scan covers that same archive snapshot.
- Git scans only support GitHub archive downloads (`codeload.github.com`). Other Git transports are
  rejected before the install dialog opens.
- The catalog is third-party content. DSH validates the list format, not the listed projects, and
  the scan plus the install confirmation show the source before anything is installed.
- The scan reads npm tarballs; Git and local-directory installs through the normal dialog are not
  scanned by this plugin.
- A bundled version can lag behind npm; the install check reports a missing or newer version.
- **Refresh catalog** keeps the new copy in this Host session only; restarting DSH returns to the
  bundled snapshot until the package is updated and republished.
- Icons are loaded from their original hosts; an unavailable icon falls back to a letter tile.

## Development

- `client.js` is a prebuilt Web module in the deployment's module-loader format; it uses only the
  browser's `react` module.
- `index.js` serves `data/plugins.json` on `GET /api/plugin-finder/catalog.json` (refresh with
  `?refresh=1`), scans `GET /api/plugin-finder/scan.json?name=&version=`, and lists the profile's
  bundles on `GET /api/plugin-finder/installed.json`.
- `lib/catalog.js` normalizes both the bundled snapshot and a refreshed upstream document.
- `lib/npm.js` resolves packuments through npmmirror then npmjs.com.
- `lib/gate-scan.js` ports the upstream `scanNpmPackage` flow, trims results for the Web page, and
  applies `lib/gate/policy.js`.
- `lib/gate/policy.js` holds the evidence tiers, combination rules, and prevalence weighting;
  `data/calibration.json` records how often each rule appears in the 300 most downloaded plugins.
- Regenerate calibration data with `_pkg_research/build-calibration.mjs` (outside this package)
  after a new catalog snapshot.
- `lib/installed.js` reads the running profile's `package.json` and `node_modules`.
- `node scripts/verify.mjs` checks the routes, bundled directory, search/filter pipeline, and
  renders; add `--refresh` to exercise the live upstream catalog, `--scan` to scan this package's
  published tarball.

## Releases

Publishing runs from GitHub Actions. Prefer npm trusted publishing (OIDC), which stores no npm
token in the repository or in CI:

1. Bump `version` in `package.json` (for example `0.2.0`) and commit it.
2. Push a matching tag: `git tag v0.2.0 && git push origin v0.2.0`.
3. `.github/workflows/publish.yml` checks the tag against `package.json`, requests an OIDC token,
   and runs `npm publish --provenance --access public`.

Configure the trusted publisher once on npm: **dsh-plugin-explorer → Settings → Trusted
publishing → GitHub Actions**, with the repository owner, repository name, and workflow filename
`publish.yml`. The job needs the `id-token: write` permission declared in the workflow.

While trusted publishing cannot be configured, the workflow falls back to an **`NPM_TOKEN`**
repository secret: create a granular npm token with publish access, add it under **Settings →
Secrets and variables → Actions**, and keep the `NODE_AUTH_TOKEN` env block on the Publish step.
Remove that block once the trusted publisher is configured.

## License

Code: MIT. The vendored scanner under `lib/gate/` is MIT-licensed code from `dsh-plugin-gate`
1.3.2; see `lib/gate/LICENSE`. Bundled catalog data: CC0 1.0 (from `dsh-plugin-catalog`).
