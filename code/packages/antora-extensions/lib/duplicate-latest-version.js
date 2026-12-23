// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

const { AGENT_DIR } = require('./agent-layout')

/**
 * Duplicates a component's LATEST version's already-rendered pages, images
 * and attachments — plus the `llms.txt`/`llms-full.txt` pair and the `_agent/`
 * files llms-txt.js and agent-docs.js published for it (see
 * isGeneratedFile) — as a second, fully independent copy published under a
 * fixed `latest` URL segment — so `/…/<real-version>/…` (`stable` in
 * standalone mode, whichever release tag Antora computed as latest in
 * versioned mode) AND `/…/latest/…` both serve real, non-redirect content.
 *
 * Why this exists instead of `urls.latest_version_segment`: every one of
 * Antora's own `latest_version_segment_strategy` values (`replace` — the
 * default — `redirect:to`, `redirect:from`) treats one of the two segments
 * as a symbolic alias and reduces the OTHER one to a single root-page
 * redirect stub; every other page under the aliased-away segment stops
 * being real at all. For a standalone (stable/prerelease) site that meant
 * `/…/stable/…` — the URL its own feature name promises — silently stopped
 * resolving to real content the moment a release existed. See GH #137 and
 * this repo's `docs-site-package` skill (`reference/versioning-modes.md`,
 * "URL routing") for the full story.
 *
 * Hooked on `pagesComposed` — after Antora has rendered every page's final
 * HTML (`file.contents`) but before redirects/sitemap/publish — so what
 * this does is add plain, already-rendered files straight to `siteCatalog`
 * (the same catalog redirects.js and not-found-page.js add their own
 * site-level files to), not `contentCatalog`: nothing here needs
 * `contentCatalog`'s key-based duplicate bookkeeping or Vinyl wrapping,
 * since Antora's own file-publisher only ever looks at two fields on a
 * published file — `out.path` and `contents` — regardless of which catalog
 * it came from.
 *
 * No HTML rewriting is needed to make this correct. This UI bundle's own
 * `relativize` helper (see `packages/ui-bundle/src/helpers/relativize.ts`)
 * computes every internal href as a PATH-RELATIVE offset from the current
 * page's own directory — a pure function of directory DEPTH, never of the
 * literal version string. Swapping one version segment for another
 * (`stable` → `latest`) never changes how many segments a path has, so
 * every href already baked into a real page's rendered `contents` — nav,
 * breadcrumbs, pagination, even the version switcher's links to sibling
 * versions — resolves exactly as correctly from the `/latest/…` clone as it
 * did from the source version's own tree. This also means
 * `<link rel="canonical">` (computed off the SOURCE page's own `pub.url`
 * and already baked into `contents` before this extension ever sees it)
 * keeps pointing at the source version by construction — the desired
 * default, since it avoids duplicate-content SEO issues while both URLs
 * still return full, real, 200-status content.
 *
 * Mode-agnostic on purpose: this always duplicates `component.latest` (the
 * ComponentVersion Antora itself computes as latest, excluding
 * prereleases by default) to the `latest` segment, for every component.
 * That happens to be `stable` in standalone mode and whichever release tag
 * is newest in versioned mode — no mode branching needed here at all. A
 * versioned-mode site's `/latest/…` duplicate therefore moves to a new tag
 * automatically the next time a newer one ships; nothing here has to know
 * that happened.
 *
 * Deliberately does nothing when:
 *   - `config.duplicateLatestVersion` is not truthy (opt-in, like
 *     `redirects.js`'s own `rules` config). It is either `true` or an object
 *     (`{ sitemap: true }`, see below).
 *   - a component has no non-prerelease version yet (`component.latest` is
 *     itself the prerelease — no real release exists to duplicate; a fresh
 *     standalone site with no `stable` tag yet, or a fresh versioned site
 *     with no release tag yet, should show only `/…/prerelease/…`, not a
 *     `/latest/…` alias for content that was never actually released).
 *   - `component.latest.version` already equals the `latest` segment
 *     itself (nothing to duplicate onto itself).
 *
 * Configured on the extension's own registration entry in the playbook —
 * same place `redirects.js`'s rules live, for the same reason (this is
 * build behaviour, not per-ref content). MUST be authored snake_case, like
 * every other playbook key (`html_extension_style`, `latest_version_segment`,
 * ...): `@antora/playbook-builder` lowercases every playbook key and only
 * re-cases `_`/`-` boundaries back to camelCase (`build-playbook.js`'s own
 * `camelCaseKeys`) — a camelCase-authored `duplicateLatestVersion: true`
 * survives as `duplicatelatestversion`, which `config?.duplicateLatestVersion`
 * below then reads as `undefined` and silently no-ops (GH #137 follow-up;
 * this is exactly what happened the first time this shipped):
 *
 *     antora:
 *       extensions:
 *         - require: '@inditextech/docouture-antora-extensions'
 *           duplicate_latest_version: true
 *
 * Opt-in sitemap entries (GH #329): Antora's sitemap generator only walks
 * `contentCatalog` pages, so the clones above — plain `siteCatalog` files —
 * are never listed. With the object form `duplicate_latest_version: { sitemap:
 * true }`, a `siteMapped` listener appends, to the sitemap file that lists each
 * component (`sitemap.xml` for a single component, `sitemap-<component>.xml`
 * otherwise), a `<url>` copy of every latest-version page entry with the
 * version segment swapped for `latest` (same `<lastmod>`, same escaping). The
 * clones' `<link rel="canonical">` is NOT rewritten: it keeps pointing at the
 * real version, so a crawler sees a sitemap URL whose canonical is elsewhere —
 * the reason this is opt-in. Nothing is added when Antora produced no sitemap
 * (no absolute `site.url`).
 */
// The fixed URL segment every component's latest real release is duplicated
// under — see this file's own header for why this is always `latest`
// regardless of standalone/versioned mode.
const ALIAS_SEGMENT = 'latest'

// A version's generated files that sit directly under its prefix, besides
// everything under AGENT_DIR (see isGeneratedFile).
const GENERATED_FILES = new Set(['llms.txt', 'llms-full.txt'])

/**
 * Normalises `duplicate_latest_version`, which is either a boolean or an
 * object (`{ sitemap: true }`), into `{ enabled, sitemap }`.
 *
 * @param {Object} [config] - this extension entry's playbook config
 * @returns {{ enabled: Boolean, sitemap: Boolean }}
 */
function resolveOptions(config) {
  const raw = config?.duplicateLatestVersion
  if (!raw) return { enabled: false, sitemap: false }
  return { enabled: true, sitemap: typeof raw === 'object' && raw.sitemap === true }
}

/**
 * The URL prefix a component's `latest` alias is published under — `latest/`
 * for the ROOT component, `<component>/latest/` otherwise — or `undefined`
 * when no alias is published for it. Single source of truth for "is there an
 * alias": the cloning below and agent-docs.js's `versions.json` both ask it,
 * so they cannot disagree.
 *
 * No alias when: the option is off, no real release exists yet (`latest` is
 * the prerelease), the latest version has no version segment to swap (a
 * versionless component), or it already IS the alias segment.
 *
 * @param {Object} component - an Antora component (`name`, `latest`)
 * @param {Object} [config] - this extension entry's playbook config
 * @returns {String|undefined}
 */
function latestAliasPrefix(component, config) {
  if (!resolveOptions(config).enabled) return undefined
  const latest = component.latest
  if (!latest || latest.prerelease) return undefined
  if (!latest.version || latest.version === ALIAS_SEGMENT) return undefined
  return (component.name === 'ROOT' ? '' : component.name + '/') + ALIAS_SEGMENT + '/'
}

module.exports = function registerDuplicateLatestVersion(context, config) {
  const logger = context.getLogger('docouture-duplicate-latest-version')
  const options = resolveOptions(config)
  if (!options.enabled) return

  context.on('pagesComposed', ({ contentCatalog, siteCatalog }) => {
    for (const component of contentCatalog.getComponents()) {
      if (latestAliasPrefix(component, config) === undefined) continue
      duplicateComponentLatestVersion(component, contentCatalog, siteCatalog, logger)
    }
  })

  if (!options.sitemap) return

  context.on('siteMapped', ({ playbook, contentCatalog, siteCatalog }) => {
    const siteUrl = playbook?.site?.url
    if (typeof siteUrl !== 'string' || siteUrl.charAt(0) === '/') return
    for (const component of contentCatalog.getComponents()) {
      if (latestAliasPrefix(component, config) === undefined) continue
      addAliasToSitemap(component, siteUrl.replace(/\/+$/, ''), siteCatalog, logger)
    }
  })
}
module.exports.latestAliasPrefix = latestAliasPrefix
module.exports.resolveOptions = resolveOptions

// Appends the alias `<url>` entries of one component to the sitemap file that
// lists it: `sitemap-<component>.xml` when the site has several components, or
// `sitemap.xml` itself (a `<urlset>`) when it has one. The `sitemap.xml` index
// of a multi-component site is left alone.
function addAliasToSitemap(component, siteUrl, siteCatalog, logger) {
  const componentSegment = component.name === 'ROOT' ? '' : component.name
  const sourceVersion = component.latest.version
  const files = siteCatalog.getFiles()
  const sitemap = [`sitemap-${component.name}.xml`, 'sitemap.xml']
    .map((outPath) => files.find((file) => file.out?.path === outPath))
    .find((file) => file?.contents && String(file.contents).includes('<urlset'))
  if (!sitemap) return

  const xml = String(sitemap.contents)
  const closing = xml.lastIndexOf('</urlset>')
  if (closing === -1) {
    logger.warn(
      "Could not add '%s' alias entries to %s: no </urlset> found — skipping",
      ALIAS_SEGMENT,
      sitemap.out.path
    )
    return
  }

  const sourcePrefix = siteUrl + '/' + (componentSegment ? componentSegment + '/' : '') + sourceVersion + '/'
  const aliasPrefix = siteUrl + '/' + (componentSegment ? componentSegment + '/' : '') + ALIAS_SEGMENT + '/'
  const aliasEntries = (xml.match(/<url>[\s\S]*?<\/url>/g) || [])
    .filter((entry) => /<loc>([^<]*)<\/loc>/.exec(entry)?.[1].startsWith(sourcePrefix))
    .map((entry) => entry.replace('<loc>' + sourcePrefix, '<loc>' + aliasPrefix))
  if (!aliasEntries.length) return

  sitemap.contents = Buffer.from(xml.slice(0, closing) + aliasEntries.join('\n') + '\n' + xml.slice(closing))
  logger.info(
    "Listed %s '%s' alias page(s) of %s in %s",
    aliasEntries.length,
    ALIAS_SEGMENT,
    component.name,
    sitemap.out.path
  )
}

// Clones one already-rendered file's `out.path`/`pub.url` under the alias
// segment, adding it straight to `siteCatalog` — returns whether the clone
// actually happened (an unparseable path is skipped with a warning instead
// of failing the whole component).
function cloneFileUnderAlias(file, componentSegment, sourceVersion, siteCatalog, logger, componentName) {
  const outPath = withReplacedVersionSegment(file.out.path, componentSegment, sourceVersion, ALIAS_SEGMENT)
  if (outPath === undefined) {
    logger.warn(
      "Could not compute a '%s' alias path for %s (component '%s', version '%s') — skipping",
      ALIAS_SEGMENT,
      file.out.path,
      componentName,
      sourceVersion
    )
    return false
  }
  const clone = { out: { path: outPath }, contents: file.contents }
  if (file.pub?.url) {
    const pubUrl = withReplacedVersionSegment(file.pub.url, componentSegment, sourceVersion, ALIAS_SEGMENT, true)
    if (pubUrl !== undefined) clone.pub = { url: pubUrl }
  }
  siteCatalog.addFile(clone)
  return true
}

// One component's worth of duplication: every already-rendered file of its
// `latest` (real, non-prerelease) version, cloned under the alias segment —
// see this file's own header for exactly when this is a no-op.
function duplicateComponentLatestVersion(component, contentCatalog, siteCatalog, logger) {
  const sourceVersion = component.latest.version

  const componentSegment = component.name === 'ROOT' ? '' : component.name
  const contentFiles = contentCatalog
    .getFiles()
    .filter((file) => file.out && file.src.component === component.name && file.src.version === sourceVersion)
  // Snapshot before cloning anything: what the other extensions published at
  // `navigationBuilt` (llms.txt, `_agent/`), not the copies made just below.
  const generatedFiles = siteCatalog.getFiles().filter((file) => isGeneratedFile(file, componentSegment, sourceVersion))

  let cloned = 0
  for (const file of [...contentFiles, ...generatedFiles]) {
    if (cloneFileUnderAlias(file, componentSegment, sourceVersion, siteCatalog, logger, component.name)) cloned++
  }

  if (cloned) {
    logger.info(
      "Duplicated %s file(s) of %s's '%s' version under '/%s/' as a second, independent copy",
      cloned,
      component.name,
      sourceVersion,
      ALIAS_SEGMENT
    )
  }
}

// The files other extensions publish for a version straight into
// `siteCatalog` — its `llms.txt` pair and everything under `_agent/` — as
// opposed to pages, images and attachments, which live in `contentCatalog`. An
// explicit allow-list, not "everything under the prefix": redirects.js also
// publishes stubs into `siteCatalog` under version prefixes, and a stub copied
// under `latest/` would redirect from a URL that was never the old one.
function isGeneratedFile(file, componentSegment, sourceVersion) {
  const prefix = (componentSegment ? componentSegment + '/' : '') + sourceVersion + '/'
  const outPath = file.out?.path
  if (!outPath?.startsWith(prefix)) return false
  const relative = outPath.slice(prefix.length)
  return GENERATED_FILES.has(relative) || relative.startsWith(AGENT_DIR)
}

// Replaces the `<version>` path segment in a real file's already-computed
// `out.path` (no leading slash) or `pub.url` (leading slash) with the alias
// segment — anchored to the exact `<component>/<version>/` (or `<version>/`
// for the ROOT component) prefix Antora's own computeOut/computePub always
// produce, so this never touches anything past that prefix even if the
// version string happens to reappear later in the path (e.g. inside a page
// name).
function withReplacedVersionSegment(str, componentSegment, oldVersion, newVersion, leadingSlash = false) {
  const prefix = (leadingSlash ? '/' : '') + (componentSegment ? componentSegment + '/' : '')
  const oldSegment = prefix + oldVersion + '/'
  if (!str.startsWith(oldSegment)) return undefined
  return prefix + newVersion + '/' + str.slice(oldSegment.length)
}
