# dsh-plugin-explorer

Search the community plugin catalog from the DSH Plugins page and install a matching bundle in
one click.

The plugin adds a **Search** tab next to **Installed**. Typing a name, an author, a category, or a
keyword filters a bundled directory of installable community bundles; **Install** opens the normal
DSH install confirmation for that exact `name@version`, so compatibility checks and the source
review stay in the standard flow.

## Use it

1. Open **Plugins** in the sidebar.
2. Select the **Search** tab.
3. Type a keyword such as `pet`, `memory`, or `theme`, then select **Install** on a result.

The catalog ships with the package, so searching works offline. **Refresh catalog** re-reads the
upstream community index (`dsh-plugin-catalog` on jsDelivr) for the rest of the session.

## Data

- Bundled directory: 7,400+ community entries that publish an exact npm version, generated from
  [dsh-plugin-catalog](https://www.npmjs.com/package/dsh-plugin-catalog) (CC0 1.0).
- Each entry carries its package name, version, owner, category, localized description, download
  and star counts, and an icon URL when the index provides one.
- Regenerate `data/plugins.json` after the upstream index changes:

  ```sh
  node scripts/build-data.mjs <catalog-plugins.json>
  ```

  Download `plugins.json` from the upstream package (for example
  `https://cdn.jsdelivr.net/npm/dsh-plugin-catalog@latest/plugins.json`) and pass its path.

## Limitations

- Only npm installs are listed: the Plugins page install dialog takes an exact `name@version`, and
  the upstream catalog's Git-only entries have no pinned commit to install from here.
- The catalog is third-party content. DSH validates the list format, not the listed projects, and
  the install confirmation shows the source before anything is installed.
- A bundled version can lag behind npm; the install check reports a missing or newer version.
- **Refresh catalog** keeps the new copy in this Host session only; restarting DSH returns to the
  bundled snapshot until the package is updated and republished.
- Icons are loaded from their original hosts; an unavailable icon falls back to a letter tile.

## Development

- `client.js` is a prebuilt Web module in the deployment's module-loader format; it uses only the
  browser's `react` module.
- `index.js` serves `data/plugins.json` on `GET /api/plugin-finder/catalog.json`, and refreshes it
  on `?refresh=1`.
- `lib/catalog.js` normalizes both the bundled snapshot and a refreshed upstream document.
- `node scripts/verify.mjs` checks the route, the bundled directory, and the search pipeline; add
  `--refresh` to exercise the live upstream read.

## Releases

Publishing runs from GitHub Actions. Prefer npm trusted publishing (OIDC), which stores no npm
token in the repository or in CI:

1. Bump `version` in `package.json` (for example `0.1.2`) and commit it.
2. Push a matching tag: `git tag v0.1.2 && git push origin v0.1.2`.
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

Code: MIT. Bundled catalog data: CC0 1.0 (from `dsh-plugin-catalog`).
