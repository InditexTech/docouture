// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

const htmlToMarkdown = require('./html-to-markdown')
const splitSections = require('./page-sections')
const { createLinks } = require('./agent-links')
const {
  VERSIONS_OUT_PATH,
  chunksOutPath,
  createPublishedUrl,
  llmsOutPath,
  manifestOutPath,
  pageId,
  renditionOutPath,
  versionPrefix,
} = require('./agent-layout')
const { DEFAULT_LAYOUT_NAME, buildExcludedSet, collectModuleTitles, getEligiblePages } = require('./eligible-pages')
const { collectAllowedKinds, validatePageMetadata } = require('./page-metadata')
const { latestAliasPrefix } = require('./duplicate-latest-version')

const SCHEMA_VERSION = 1

// llms-txt.js already reports bad `llms.exclude` entries; this extension only
// needs the resulting set of excluded pages, so it must not report them twice.
const SILENT_LOGGER = { error() {}, warn() {}, info() {} }

/**
 * Publishes the agent-ready artifacts of every component version, next to the
 * HTML site, so a coding agent can read documentation that matches the version
 * a project installed:
 *
 *   <prefix>_agent/pages/<module>/<path>.md   one Markdown rendition per page
 *   <prefix>_agent/chunks.jsonl               one record per heading-delimited section
 *   <prefix>_agent/manifest.json              per-page metadata
 *   _agent/versions.json                      every published version, site root
 *
 * `<prefix>` is the version's URL prefix (`<version>/` for ROOT,
 * `<component>/<version>/` otherwise — the one llms.txt files use). Which pages
 * take part is llms.txt's own rule (eligible-pages.js). Output goes to
 * `siteCatalog` like llms.txt's, so duplicate-latest-version.js copies it under
 * `latest/` (that is also why `versions.json` asks it whether an alias exists).
 *
 * On by default; the extension's playbook entry opts out with `agent_docs:
 * false` — authored snake_case like `duplicate_latest_version` (see that file's
 * header for why a camelCase key silently does nothing). Opting out registers
 * nothing at all, page metadata validation included.
 *
 * Page metadata (`:page-kind:` and friends, page-metadata.js) is validated here
 * and only here: every problem is logged at error level, so the starter's
 * `failure_level: error` fails the build, and a lenient site publishes the
 * invalid field as unset.
 *
 * Per-component config is authored in `docs/antora.yml` under `agent`:
 *
 *     agent:
 *       kinds: [api]   # page kinds beyond the defaults
 *
 * ORDERING DEPENDENCY, the same one llms-txt.js documents: `hierarchy` in
 * chunks reads the module titles nav-modules.js stamps on the same
 * `navigationBuilt` event, so index.js must register nav-modules first.
 */
module.exports = function registerAgentDocs(context, config) {
  const logger = context.getLogger('docouture-agent-docs')
  if (config?.agentDocs === false) return

  // Keyed like nav-modules.js, footer.js and llms-txt.js key their copies of
  // the descriptor, and for the same reason (see nav-modules.js's header).
  const descriptors = new Map()

  context.on('contentAggregated', ({ contentAggregate }) => {
    for (const bucket of contentAggregate) {
      if (!bucket.agent && !bucket.llms) continue
      descriptors.set(descriptorKey(bucket), { agent: bucket.agent, llms: bucket.llms })
    }
  })

  context.on('navigationBuilt', ({ contentCatalog, siteCatalog, playbook }) => {
    const build = {
      logger,
      config,
      descriptors,
      contentCatalog,
      defaultLayout: playbook.ui?.defaultLayout || DEFAULT_LAYOUT_NAME,
      publishedUrl: createPublishedUrl(playbook.site?.url),
    }

    // `SiteCatalog#addFile` only pushes, so remember what was added and never
    // publish two files at one path.
    const published = new Set()
    const publish = (outPath, text) => {
      if (published.has(outPath)) return
      published.add(outPath)
      siteCatalog.addFile({ contents: Buffer.from(text), out: { path: outPath }, pub: { url: '/' + outPath } })
    }

    const components = {}
    for (const component of contentCatalog.getComponents()) {
      const entry = publishComponent(component, build, publish)
      if (entry) components[component.name] = entry
    }
    if (Object.keys(components).length) {
      publish(VERSIONS_OUT_PATH, JSON.stringify({ schemaVersion: SCHEMA_VERSION, components }, null, 2) + '\n')
    }
  })
}

function descriptorKey({ version, name }) {
  return version + '@' + name
}

function whereOf(componentVersion) {
  return `${componentVersion.name}@${componentVersion.version || 'default'}`
}

// One component: its `versions.json` entry, or undefined when none of its
// versions published an artifact set.
function publishComponent(component, build, publish) {
  const { logger, descriptors, publishedUrl } = build

  const { allowedKinds, problems } = collectAllowedKinds(
    component.versions.map((componentVersion) => ({
      where: whereOf(componentVersion),
      agent: descriptors.get(descriptorKey(componentVersion))?.agent,
    }))
  )
  for (const problem of problems) logger.error(problem)

  const versions = []
  for (const componentVersion of component.versions) {
    const prefix = publishVersion(componentVersion, allowedKinds, build, publish)
    if (prefix === undefined) continue
    versions.push({
      version: componentVersion.version || '',
      prerelease: Boolean(componentVersion.prerelease),
      latest: componentVersion === component.latest,
      url: publishedUrl('/' + prefix),
      llms: publishedUrl('/' + llmsOutPath(prefix)),
      manifest: publishedUrl('/' + manifestOutPath(prefix)),
    })
  }
  if (!versions.length) return undefined

  const latest = versions.find((entry) => entry.latest)
  const aliasPrefix = latestAliasPrefix(component, build.config)
  if (latest && aliasPrefix) latest.alias = publishedUrl('/' + aliasPrefix)

  return { title: component.title, latest: latest ? latest.version : null, versions }
}

// One component version's artifact set. Returns its URL prefix, or undefined
// when nothing was published for it.
function publishVersion(componentVersion, allowedKinds, build, publish) {
  const { logger, descriptors, contentCatalog, defaultLayout, publishedUrl } = build
  const where = whereOf(componentVersion)
  const descriptor = descriptors.get(descriptorKey(componentVersion)) || {}

  const excluded = buildExcludedSet(descriptor.llms?.exclude, contentCatalog, componentVersion, SILENT_LOGGER, where)
  const pages = getEligiblePages(componentVersion, contentCatalog, defaultLayout, excluded)
    .filter((page) => page.asciidoc?.doctitle)
    .sort((a, b) => compare(pageId(a), pageId(b)))
  if (!pages.length) {
    logger.warn('%s has no eligible pages; no agent artifacts written', where)
    return undefined
  }

  const prefix = versionPrefix(componentVersion)
  if (pages.some((page) => !page.pub.url.startsWith('/' + prefix))) {
    logger.warn('Skipping agent artifacts for %s: its pages are not published under /%s', where, prefix)
    return undefined
  }

  const moduleTitles = collectModuleTitles(componentVersion)
  const pagesByUrl = new Map(pages.map((page) => [page.pub.url, page]))
  const links = (page, fromRendition) =>
    createLinks({
      pageUrl: page.pub.url,
      pagesByUrl,
      renditionPath: (target) => renditionOutPath(prefix, target),
      publishedUrl,
      fromRendition,
    })

  const records = []
  const manifestPages = []
  for (const page of pages) {
    const { metadata, problems } = validatePageMetadata(page, { allowedKinds, contentCatalog })
    for (const problem of problems) logger.error('%s: %s', where, problem.message)

    const id = pageId(page)
    const title = page.asciidoc.doctitle
    const html = page.contents.toString()
    const sourceUrl = publishedUrl(page.pub.url)
    const renditionOut = renditionOutPath(prefix, page)

    const renditionLinks = links(page, renditionOut)
    publish(
      renditionOut,
      buildRendition(
        title,
        sourceUrl,
        metadata,
        renditionLinks,
        htmlToMarkdown(html, { rewriteHref: renditionLinks.rewriteHref })
      )
    )

    const moduleTitle = moduleTitles.get(page.src.module) || componentVersion.title
    records.push(...buildChunks({ page, id, title, moduleTitle, sourceUrl, html, metadata, links: links(page) }))

    manifestPages.push({
      id,
      title,
      module: page.src.module,
      kind: metadata.kind,
      since: metadata.since,
      deprecated: metadata.deprecated,
      deprecatedReason: metadata.deprecatedReason,
      replacedBy: metadata.replacedByPage ? publishedUrl(metadata.replacedByPage.pub.url) : null,
      symbols: metadata.symbols,
      description: page.asciidoc.attributes?.description || null,
      url: sourceUrl,
      markdown: publishedUrl('/' + renditionOut),
    })
  }

  publish(chunksOutPath(prefix), records.map((record) => JSON.stringify(record) + '\n').join(''))
  publish(
    manifestOutPath(prefix),
    JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      component: componentVersion.name,
      version: componentVersion.version || '',
      prerelease: Boolean(componentVersion.prerelease),
      pages: manifestPages,
    }) + '\n'
  )

  logger.info('%s: %s pages, %s chunks -> %s_agent/', where, pages.length, records.length, prefix)
  return prefix
}

function compare(a, b) {
  if (a < b) return -1
  return a > b ? 1 : 0
}

function buildRendition(title, sourceUrl, metadata, links, body) {
  const parts = [`# ${title}`, `Source: ${sourceUrl}`]
  if (metadata.deprecated) parts.push(deprecationNotice(metadata, links))
  if (body) parts.push(body)
  return parts.join('\n\n') + '\n'
}

// A deprecated page says so before anything else, because an agent may read a
// rendition on its own, without the manifest that carries the same facts.
function deprecationNotice({ deprecatedReason, replacedByPage }, links) {
  let notice = '**Deprecated**'
  if (deprecatedReason) notice += `: ${deprecatedReason.replace(/\.+$/, '')}.`
  if (replacedByPage) {
    const replacement = replacedByPage.asciidoc?.doctitle || pageId(replacedByPage)
    notice += `${deprecatedReason ? ' ' : ': '}Use [${replacement}](${links.linkTo(replacedByPage)}) instead.`
  }
  return '> ' + notice
}

// One record per heading-delimited section that has content. `stack` holds the
// headings still open (a new heading closes every open one at its own level or
// deeper), which is what `hierarchy` is made of.
function buildChunks({ page, id, title, moduleTitle, sourceUrl, html, metadata, links }) {
  const records = []
  const stack = []
  for (const section of splitSections(html)) {
    if (section.level > 0) {
      while (stack.length && stack[stack.length - 1].level >= section.level) stack.pop()
      stack.push(section)
    }
    const content = htmlToMarkdown(section.html, { rewriteHref: links.rewriteHref })
    if (!content) continue
    records.push({
      id: section.id ? `${id}#${section.id}` : id,
      page: id,
      title,
      module: page.src.module,
      kind: metadata.kind,
      since: metadata.since,
      deprecated: metadata.deprecated,
      hierarchy: dedupeAdjacent([moduleTitle, title, ...stack.map((open) => open.heading)]),
      heading: section.heading,
      level: section.level,
      url: section.id ? `${sourceUrl}#${section.id}` : sourceUrl,
      content,
    })
  }
  return records
}

function dedupeAdjacent(parts) {
  const out = []
  for (const part of parts) {
    if (part && part !== out[out.length - 1]) out.push(part)
  }
  return out
}
