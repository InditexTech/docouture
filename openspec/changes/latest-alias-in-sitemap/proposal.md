# Proposal

## Why

With `duplicate_latest_version: true`, the `/latest/…` copy of a component's latest version is served, but none of its URLs appear in `sitemap.xml`. Antora's sitemap generator only walks pages in `contentCatalog`, while the clones are plain files added straight to `siteCatalog`. Sitemap-driven indexers and AI ingestion pipelines therefore cannot discover the stable `/latest/…` URLs (GH #329).

## What Changes

- Add an opt-in `sitemap` sub-option to `duplicate_latest_version`: `duplicate_latest_version: { sitemap: true }`. `duplicate_latest_version: true` keeps its current behaviour (no sitemap entries).
- When enabled, after Antora generates the sitemaps (`siteMapped`), append a `<url>` entry for the `/latest/<page>/` alias of every page of each component's latest version to that component's sitemap file (`sitemap.xml` for a single component, `sitemap-<component>.xml` for several).
- The cloned pages keep `<link rel="canonical">` pointing at the real version (unchanged; no HTML rewriting).
- Document the option, the current behaviour and the canonical trade-off in `reference-integrations.adoc` ("URL routing: the `/latest/` alias").

## Capabilities

### New Capabilities
- `site-latest-alias-sitemap`: opt-in listing of the `/latest/` alias pages in the generated sitemap files.

### Modified Capabilities
<!-- none: no existing spec covers the /latest/ alias -->

## Impact

- `code/packages/antora-extensions/lib/duplicate-latest-version.js` (+ spec) and a possible config-normalising helper shared with `agent-docs.js`.
- `docs/src/modules/main/pages/reference-integrations.adoc`.
- No new dependencies; no change when the option is off. Requires `site.url` (Antora emits no sitemap otherwise).
