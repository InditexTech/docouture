// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

const htmlToMarkdown = require('./html-to-markdown')
const siteUrlParts = require('./site-url')
const { createPublishedUrl, pageId, renditionOutPath, versionPrefix } = require('./agent-layout')
const { DEFAULT_LAYOUT_NAME, buildExcludedSet, collectModuleTitles, getEligiblePages } = require('./eligible-pages')
const { DEFAULT_KINDS, validatePageMetadata } = require('./page-metadata')

/**
 * Generates `llms.txt` and `llms-full.txt` at Antora build time (GH-95) and
 * publishes both at the site root, alongside `sitemap.xml` — a Markdown
 * index and a full Markdown dump of the site, meant for LLM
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
 *
 * Agent artifacts (agent-docs.js): unless the extension entry sets
 * `agent_docs: false`, every `llms.txt` entry links to its page's Markdown
 * rendition in the version it belongs to (the root file to the latest version's
 * own renditions, never to a `latest/` copy) instead of to the HTML page, and
 * the entry of a deprecated page ends with `(deprecated[: reason][; use
 * [Title](url)])`. `llms-full.txt` is untouched. A version whose pages are not
 * published under its URL prefix gets no renditions (agent-docs.js skips it
 * too), so its entries keep linking to HTML. Everything needed — the rendition
 * path, the deprecation fields — is a pure function of the page, so this shares
 * no run-time state with agent-docs.js and their order does not matter.
 */
module.exports = function registerLlmsTxt(context, config) {
  const logger = context.getLogger('docouture-llms-txt')
  const agentDocs = config?.agentDocs !== false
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
    const ctx = {
      baseUrl,
      descriptors,
      contentCatalog,
      defaultLayout,
      logger,
      agentDocs,
      publishedUrl: createPublishedUrl(playbook.site?.url),
    }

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

// One page's worth of output, kept structured so the same entry can feed both
// the root pair and the version's own pair: the grouping heading is only
// decided when a pair is built, since it depends on whether that pair spans
// several components. Returns undefined for a page with no AsciiDoc header at
// all — nothing to list or dump, same rule search-index.js applies.
function buildPageItem(page, moduleTitle, componentTitle, baseUrl) {
  const title = page.asciidoc?.doctitle
  if (!title) return undefined
  const url = baseUrl + page.pub.url
  return {
    page,
    moduleTitle,
    componentTitle,
    title,
    pubUrl: page.pub.url,
    url,
    // What `llms.txt` links to and appends: the HTML page unless
    // linkToRenditions swaps in the Markdown rendition and a deprecation note.
    entryUrl: url,
    note: '',
    description: page.asciidoc?.attributes?.description || '',
    full: buildFullEntry(title, page, baseUrl),
  }
}

// Points every item at its page's Markdown rendition (agent-docs.js) and adds
// the deprecation note. The caller has already checked the renditions exist.
function linkToRenditions(items, prefix, ctx) {
  const { contentCatalog, publishedUrl } = ctx
  const rendered = new Set(items.map((item) => item.page))
  const renditionUrl = (page) => publishedUrl('/' + renditionOutPath(prefix, page))
  for (const item of items) {
    item.entryUrl = renditionUrl(item.page)
    item.note = deprecationNote(item.page, { contentCatalog, rendered, renditionUrl, publishedUrl })
  }
}

// ` (deprecated[: reason][; use [Title](url)])`, or '' for a page that is not
// deprecated. The replacement links to its rendition when it has one (it is in
// the same published set) and to its page otherwise. Metadata problems are
// agent-docs.js's to report; here an invalid replacement is simply left out.
function deprecationNote(page, { contentCatalog, rendered, renditionUrl, publishedUrl }) {
  const { metadata } = validatePageMetadata(page, { allowedKinds: DEFAULT_KINDS, contentCatalog })
  if (!metadata.deprecated) return ''
  let note = 'deprecated'
  if (metadata.deprecatedReason) note += `: ${metadata.deprecatedReason}`
  const replacement = metadata.replacedByPage
  if (replacement) {
    const url = rendered.has(replacement) ? renditionUrl(replacement) : publishedUrl(replacement.pub.url)
    note += `; use [${replacement.asciidoc?.doctitle || pageId(replacement)}](${url})`
  }
  return ` (${note})`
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

  // agent-docs.js publishes renditions for a version exactly when it has pages
  // and all of them sit under the version's prefix — the same guard it applies.
  const prefix = versionPrefix(componentVersion)
  if (ctx.agentDocs && items.length && items.every((item) => item.pubUrl.startsWith('/' + prefix))) {
    linkToRenditions(items, prefix, ctx)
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
      out += `- [${entry.title}](${entry.entryUrl})${description}${entry.note}\n`
    }
  }

  return out.trim() + '\n'
}
