## 1. Config handling

- [x] 1.1 Add a normaliser in `code/packages/antora-extensions/lib/duplicate-latest-version.js` turning `config.duplicateLatestVersion` (`true` / `{ sitemap }` / falsy) into `{ enabled, sitemap }`
- [x] 1.2 Use it in `latestAliasPrefix` and the register function; confirm `agent-docs.js` still works with the object form

## 2. Sitemap patching

- [x] 2.1 Add a `siteMapped` handler that, per component with an alias, locates its sitemap file in `siteCatalog` (`sitemap.xml` urlset or `sitemap-<component>.xml`)
- [x] 2.2 Clone the latest version's `<url>` blocks with the version segment swapped to `latest` (via `withReplacedVersionSegment`), append before `</urlset>`, write back `contents`
- [x] 2.3 No-op when `sitemap` is off, no sitemap exists (no `site.url`), no alias, or the expected markers are missing (warn)

## 3. Tests (`duplicate-latest-version.spec.js`)

- [x] 3.1 Option off by default (`true`) and `{ sitemap: false }`: sitemap untouched
- [x] 3.2 Single component: `sitemap.xml` gains `/latest/` entries with source `lastmod`
- [x] 3.3 ROOT and non-ROOT component paths
- [x] 3.4 Multi-component: entries in `sitemap-<component>.xml`, index unchanged, no new files
- [x] 3.5 Prerelease-only / no site URL: no changes, no errors
- [x] 3.6 Object form still enables the alias duplication and `versions.json` alias

## 4. Documentation

- [x] 4.1 Update `docs/src/modules/main/pages/reference-integrations.adoc` ("URL routing: the `/latest/` alias"): the `sitemap` option, current default behaviour, and the canonical trade-off
- [x] 4.2 Update the header comment in `lib/duplicate-latest-version.js` and the event note in `index.js`

## 5. Verify

- [x] 5.1 Run the antora-extensions tests and lint via `pnpm nx` from `code/`
- [x] 5.2 Build an example site with `duplicate_latest_version: { sitemap: true }` and inspect `sitemap.xml`
- [ ] 5.3 PR uses `Closes #329`
