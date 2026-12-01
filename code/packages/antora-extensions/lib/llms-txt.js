// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

const htmlToMarkdown = require('./html-to-markdown')
const resolveUrl = require('./resolve-url')
const siteUrlParts = require('./site-url')

// Mirrors search-index.js's own constants and reasoning for both: a page
// opts out of `:page-layout: home` because the landing is marketing surface
// assembled from block extensions, not documentation prose, and everything
// else defaults to Antora/page-composer's own 'default' layout.
const DEFAULT_LAYOUT_NAME = 'default'
const HOME_LAYOUT_NAME = 'home'

/**
 * Generates `llms.txt` and `llms-full.txt` at Antora build time (GH-95) and
 * publishes both at the site root, alongside `sitemap.xml` — a Markdown
 * index and a full aggregated Markdown dump of the site, meant for LLM
 * ingestion (https://llmstxt.org) without scraping rendered HTML chrome.
 *
 * Which versions each file covers (GH-319): the root pair describes only
 * each component's LATEST version (Antora's `component.latest` — the newest
 * non-prerelease, or the prerelease when no release exists yet), and every
 * component version additionally publishes its own pair under its URL prefix
 * (`<version>/` for the `ROOT` component, `<component>/<version>/` otherwise;
 * llmstxt.org lets an `llms.txt` live at any subpath and cover the URLs under
 * it). The old single aggregate over every version grew without bound on a
 * versioned site and mixed versions under the same headings, so it is not
 * produced at all. Within the root pair a component's pages are grouped under
 * a heading named after their nav module (the title nav-modules.js stamps onto
 * `componentVersion.navigation`), falling back to the component's own title
 * for a site with no `nav_modules`; the component title is prefixed too, but
 * ONLY when the site has more than one component, so the common
 * single-component site doesn't get a redundant "Weave.js — Framework" when
 * "Framework" alone is unambiguous. A per-version pair is single-component by
 * construction, so it never prefixes.
 *
 * ORDERING DEPENDENCY, same one search-index.js documents at length: this
 * reads `tree.module` / `tree.title` off `componentVersion.navigation`,
 * stamped by nav-modules.js on the SAME `navigationBuilt` event, so index.js
 * must register nav-modules before this module or every section silently
 * falls back to the component title.
 *
 * Configuration is authored per component, under a new `llms` key in
 * `docs/antora.yml` — the same place `nav_modules` and `footer` live, and for
 * the same reason: `site.keys` in the playbook is a flat primitive map and
 * cannot hold a list. See nav-modules.js's own header for the full argument.
 *
 *     llms:
 *       summary: The visual collaborative apps framework, headless and store-agnostic.
 *       exclude:
 *         - main:some-internal-page.adoc
 *
 * `summary` becomes the blockquote under the site title in `llms.txt`. A
 * per-version file uses its own version's summary; the root file uses the
 * first one a latest version declares (there is only one site-wide summary
 * line, not one per component). `exclude` is a list of
 * page IDs — the same strings `xref:...[]` accepts — resolved against the
 * component the way footer.js resolves its own link targets; a page ID that
 * resolves to nothing is dropped with a warning rather than silently
 * matching everything or nothing.
 */
module.exports = function registerLlmsTxt(context) {
  const logger = context.getLogger('docouture-llms-txt')
  // Keyed the same way nav-modules.js and footer.js key their own copies of
  // the descriptor — see nav-modules.js's header for why this has to be a
  // two-phase (contentAggregated, then navigationBuilt) extension at all.
  const descriptors = new Map()

  context.on('contentAggregated', ({ contentAggregate }) => {
    for (const bucket of contentAggregate) {
      if (!bucket.llms) continue
      descriptors.set(bucket.version + '@' + bucket.name, bucket.llms)
    }
  })

  context.on('navigationBuilt', ({ contentCatalog, siteCatalog, playbook }) => {
    const defaultLayout = playbook.ui?.defaultLayout || DEFAULT_LAYOUT_NAME
    const { baseUrl } = siteUrlParts(playbook.site?.url)
    const siteTitle = playbook.site?.title
    const components = contentCatalog.getComponents()
    const ctx = { baseUrl, descriptors, contentCatalog, defaultLayout, logger }

    // `SiteCatalog#addFile` only pushes, so two files at one path would both be
    // published (last write wins). Remember what was added and never repeat a path.
    const published = new Set()
    const publishPair = (prefix, pair) => {
      for (const [name, text] of [
        ['llms.txt', pair.llmsTxt],
        ['llms-full.txt', pair.llmsFullTxt],
      ]) {
        const outPath = prefix + name
        if (published.has(outPath)) continue
        published.add(outPath)
        siteCatalog.addFile({ contents: Buffer.from(text), out: { path: outPath }, pub: { url: '/' + outPath } })
      }
    }

    const collected = []
    for (const component of components) {
      for (const componentVersion of component.versions) {
        collected.push({ component, componentVersion, ...collectComponentVersionLlms(componentVersion, ctx) })
      }
    }

    // Root first, so that a per-version pair whose path collides with it
    // (a versionless ROOT component) is the one dropped, never the root.
    const latest = collected.filter(({ component, componentVersion }) => componentVersion === component.latest)
    const rootSummary = latest.find(({ summary }) => summary)?.summary
    const rootItems = latest.flatMap(({ items }) => items)
    publishPair('', buildPair(siteTitle, rootSummary, rootItems, components.length > 1))

    for (const { componentVersion, summary, items } of collected) {
      const prefix = versionPrefix(componentVersion)
      const where = `${componentVersion.name}@${componentVersion.version || 'default'}`
      if (items.some((item) => !item.pubUrl.startsWith('/' + prefix))) {
        logger.warn('Skipping llms files for %s: its pages are not published under /%s', where, prefix)
        continue
      }
      publishPair(prefix, buildPair(siteTitle, summary, items, false))
    }
  })
}

// `<component>/<version>/`, mirroring duplicate-latest-version.js: `ROOT`
// contributes no component segment, and a versionless component no version
// segment. `versionSegment` is Antora's own override when a descriptor sets one.
function versionPrefix(componentVersion) {
  const componentSegment = componentVersion.name === 'ROOT' ? '' : componentVersion.name
  const versionSegment = componentVersion.versionSegment ?? componentVersion.version
  return [componentSegment, versionSegment]
    .filter(Boolean)
    .map((segment) => segment + '/')
    .join('')
}

// Mirrors @antora/page-composer's own resolution (see search-index.js's own
// note on why this reads `file.asciidoc.attributes` rather than the UI
// model's `page.layout`, which does not exist yet at `navigationBuilt`).
function resolveLayout(page, defaultLayout) {
  return page.asciidoc?.attributes?.['page-layout'] || defaultLayout
}

// `tree.module` -> `tree.title` for every module nav-modules.js stamped
// annotations onto — see this file's own header on the ordering dependency
// that makes those stamps already present by `navigationBuilt`.
function collectModuleTitles(componentVersion) {
  const moduleTitleByModule = new Map()
  for (const tree of componentVersion.navigation || []) {
    if (tree.module) moduleTitleByModule.set(tree.module, tree.title || tree.module)
  }
  return moduleTitleByModule
}

function getEligiblePages(componentVersion, contentCatalog, defaultLayout, excluded) {
  return contentCatalog.getPages(
    (page) =>
      page.out &&
      page.src.component === componentVersion.name &&
      page.src.version === componentVersion.version &&
      resolveLayout(page, defaultLayout) !== HOME_LAYOUT_NAME &&
      !excluded.has(page.pub.url)
  )
}

// One page's worth of output, kept structured so the same entry can feed both
// the root pair and the version's own pair: the grouping heading is only
// decided when a pair is built, since it depends on whether that pair spans
// several components. Returns undefined for a page with no AsciiDoc header at
// all — nothing to list or dump, same rule search-index.js applies.
function buildPageItem(page, moduleTitle, componentTitle, baseUrl) {
  const title = page.asciidoc?.doctitle
  if (!title) return undefined
  return {
    moduleTitle,
    componentTitle,
    title,
    pubUrl: page.pub.url,
    url: baseUrl + page.pub.url,
    description: page.asciidoc?.attributes?.description || '',
    full: buildFullEntry(title, page, baseUrl),
  }
}

// Everything one component version contributes: an item for every eligible
// page, plus its own declared `llms.summary`.
function collectComponentVersionLlms(componentVersion, ctx) {
  const { baseUrl, descriptors, contentCatalog, defaultLayout, logger } = ctx
  const where = `${componentVersion.name}@${componentVersion.version || 'default'}`
  const descriptor = descriptors.get(componentVersion.version + '@' + componentVersion.name) || {}

  const excluded = buildExcludedSet(descriptor.exclude, contentCatalog, componentVersion, logger, where)
  const moduleTitleByModule = collectModuleTitles(componentVersion)
  const pages = getEligiblePages(componentVersion, contentCatalog, defaultLayout, excluded)

  const items = []
  for (const page of pages) {
    const moduleTitle = moduleTitleByModule.get(page.src.module) || componentVersion.title
    const item = buildPageItem(page, moduleTitle, componentVersion.title, baseUrl)
    if (item) items.push(item)
  }

  return { summary: descriptor.summary, items }
}

// One `llms.txt` / `llms-full.txt` pair from a list of items. `qualify` prefixes
// each heading with its component title (a root pair spanning several components).
function buildPair(siteTitle, summary, items, qualify) {
  const sectionsByHeading = new Map()
  for (const item of items) {
    const heading = qualify ? `${item.componentTitle} — ${item.moduleTitle}` : item.moduleTitle
    if (!sectionsByHeading.has(heading)) sectionsByHeading.set(heading, [])
    sectionsByHeading.get(heading).push(item)
  }
  return {
    llmsTxt: buildLlmsTxt(siteTitle, summary, sectionsByHeading),
    llmsFullTxt: items.map((item) => item.full).join('\n\n---\n\n') + '\n',
  }
}

function buildExcludedSet(exclude, contentCatalog, componentVersion, logger, where) {
  const excluded = new Set()
  if (exclude === undefined) return excluded
  if (!Array.isArray(exclude)) {
    logger.error('Ignoring llms.exclude in %s: expected a list of page IDs, got %s', where, typeof exclude)
    return excluded
  }

  // Page IDs are resolved as if from the component's ROOT module, the same
  // default context footer.js uses for its own link targets, so a bare
  // `index.adoc` means what an author would expect and a module-qualified
  // `sdk:index.adoc` works without naming the component.
  const resolveContext = { component: componentVersion.name, version: componentVersion.version, module: 'ROOT' }
  for (const spec of exclude) {
    const url = resolveUrl(spec, contentCatalog, resolveContext)
    if (url) {
      excluded.add(url)
    } else {
      logger.error('llms.exclude entry %s in %s resolves to no page', spec, where)
    }
  }
  return excluded
}

function buildFullEntry(title, page, baseUrl) {
  const markdown = htmlToMarkdown(page.contents.toString())
  return `# ${title}\n\nSource: ${baseUrl}${page.pub.url}\n\n${markdown}`
}

function buildLlmsTxt(siteTitle, summary, sectionsByHeading) {
  let out = `# ${siteTitle || 'Documentation'}\n`
  if (summary) out += `\n> ${summary}\n`

  for (const [heading, entries] of sectionsByHeading) {
    if (!entries.length) continue
    out += `\n## ${heading}\n\n`
    for (const entry of entries) {
      const description = entry.description ? `: ${entry.description}` : ''
      out += `- [${entry.title}](${entry.url})${description}\n`
    }
  }

  return out.trim() + '\n'
}
