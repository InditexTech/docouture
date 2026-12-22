# Design

## Context

`duplicate-latest-version.js` hooks `pagesComposed` and adds rendered clones directly to `siteCatalog`. Antora's `mapSite` runs afterwards (before `siteMapped`) and only reads `contentCatalog.getPages()`, so clones are never listed. Antora emits sitemaps only when `site.url` is an absolute URL: one `sitemap.xml` urlset for a single component, or a `sitemap.xml` index plus `sitemap-<component>.xml` per component.

## Goals / Non-Goals

**Goals:** opt-in listing of `/latest/…` pages in the sitemap; default unchanged; reuse existing alias helpers.
**Non-Goals:** rewriting canonical links; new sitemap files; changing the `sitemap.xml` index structure; listing non-page files.

## Decisions

1. **Patch after `siteMapped`, don't register pages in `contentCatalog`.** Clones lack `src`/Vinyl wrapping and `contentCatalog` bookkeeping would break; patching the generated XML needs neither. Alternative (emit our own sitemap) rejected: would duplicate Antora's ordering/escaping and risk drift.
2. **Derive entries from the generated sitemap.** For each component with `latestAliasPrefix(component, config)` defined, find its sitemap file in `siteCatalog` (`sitemap.xml` if it holds a `<urlset>`, else `sitemap-<component>.xml`), select `<url>` blocks whose `<loc>` starts with `<siteUrl>/<componentSegment>/<latestVersion>/`, clone them with the version segment replaced via `withReplacedVersionSegment`, and splice them before `</urlset>`. This reuses `lastmod` and escaping and only lists published pages.
3. **Config normaliser.** Add a helper returning `{ enabled, sitemap }` from `config.duplicateLatestVersion` (`true` / object / falsy). `latestAliasPrefix` and the register function use it, so object form works wherever the option is read today (including `agent-docs.js`'s `versions.json`). Playbook key casing: `sitemap` is a single word, so lowercasing by the playbook builder is harmless.
4. **Canonical: option A.** Keep the real-version canonical (clones remain byte-identical). Trade-off: crawlers see a sitemap URL whose canonical points elsewhere; this is why the feature is opt-in and documented.
5. **Ordering.** Alias entries are appended after the real-version entries (the real version is already first/sorted by Antora); no re-sort needed. If `site.url` is missing or no sitemap file is found, do nothing (debug log only).

## Risks / Trade-offs

- Mixed signals to crawlers (canonical vs sitemap) -> opt-in, documented.
- String-based XML patching is brittle if Antora's sitemap format changes -> constrained to the `<url>…</url>` blocks Antora emits; unit tests pin the format; skip with a warning if the expected `</urlset>` marker is missing.
- Sitemap file lookup by `out.path` -> match `sitemap.xml` / `sitemap-<component>.xml` exactly.

## Migration

Additive and opt-in; no migration.
