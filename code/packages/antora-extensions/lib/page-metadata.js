// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

const { pageId } = require('./agent-layout')

// The kinds every site gets without declaring anything — one for each section
// of docouture's standard documentation structure (see the
// docouture-authoring-guides skill). A site adds its own with `agent.kinds` in
// `docs/antora.yml`; see collectAllowedKinds.
const DEFAULT_KINDS = ['concept', 'tutorial', 'guide', 'reference', 'migration', 'release-notes', 'faq', 'contributing']

const SINCE_PATTERN = /^\d+\.\d+(\.\d+)?$/

// Antora's `file.asciidoc.attributes` is Asciidoctor's own `doc.getAttributes()`:
// a bare `:page-deprecated:` is present with the value '', and `:!name:`
// removes the key outright. So "declared" is key presence, never truthiness —
// the same test Antora applies itself (`'page-partial' in attributes`).
// `false`/`null` are what an attribute unset through a config object looks like.
function declared(attributes, name) {
  const value = attributes[name]
  return value !== undefined && value !== null && value !== false
}

function collapseWhitespace(text) {
  return String(text).replace(/\s+/g, ' ').trim()
}

function parseSymbols(raw) {
  const symbols = []
  for (const entry of String(raw ?? '').split(',')) {
    const symbol = entry.trim()
    if (symbol && !symbols.includes(symbol)) symbols.push(symbol)
  }
  return symbols
}

/**
 * Reads the five agent-facing page attributes exactly as authored, without
 * validating anything: `kind`, `since` and `replacedBy` are the raw strings
 * (or `undefined` when not declared), `deprecated` is whether the attribute is
 * present at all, `deprecatedReason` is its value with whitespace collapsed
 * (`null` when empty), and `symbols` is the parsed list (empty when absent).
 *
 * @param {Object} page - an Antora page (`asciidoc.attributes`)
 */
function readPageMetadata(page) {
  const attributes = page.asciidoc?.attributes || {}
  const read = (name) => (declared(attributes, name) ? String(attributes[name]).trim() : undefined)
  const deprecated = declared(attributes, 'page-deprecated')
  return {
    kind: read('page-kind'),
    since: read('page-since'),
    deprecated,
    deprecatedReason: deprecated ? collapseWhitespace(attributes['page-deprecated']) || null : null,
    replacedBy: read('page-replaced-by'),
    symbols: declared(attributes, 'page-symbols') ? parseSymbols(attributes['page-symbols']) : [],
  }
}

function isSamePage(a, b) {
  if (a === b) return true
  if (a.src && b.src) {
    return (
      a.src.component === b.src.component &&
      a.src.version === b.src.version &&
      a.src.module === b.src.module &&
      a.src.relative === b.src.relative
    )
  }
  return Boolean(a.pub?.url) && a.pub.url === b.pub?.url
}

// Resolved the way an `xref:` from the page resolves a page ID: the page's own
// component, version and module are the defaults.
function resolveReplacement(spec, page, contentCatalog) {
  try {
    return contentCatalog.resolvePage(spec, {
      component: page.src.component,
      version: page.src.version,
      module: page.src.module,
    })
  } catch {
    return undefined
  }
}

/**
 * Validates one page's metadata and returns it normalised. Never logs: the
 * caller decides what to do with `problems` (agent-docs.js reports them at
 * error level; llms-txt.js reads the same fields and ignores them).
 *
 * An attribute that fails validation comes back unset (`kind`/`since` null,
 * `replacedByPage` null), so artifacts never carry a value that was reported.
 *
 * @param {Object} page
 * @param {Object} options
 * @param {String[]} options.allowedKinds
 * @param {Object} options.contentCatalog - for resolving `page-replaced-by`
 * @returns {{ metadata: Object, problems: Array<{ attribute: String, value: String, message: String }> }}
 *   `metadata`: `{ kind, since, deprecated, deprecatedReason, replacedByPage, symbols }`
 */
function validatePageMetadata(page, { allowedKinds, contentCatalog }) {
  const raw = readPageMetadata(page)
  const id = pageId(page)
  const problems = []
  const report = (attribute, value, message) => problems.push({ attribute, value, message: `${id}: ${message}` })

  let kind = null
  if (raw.kind !== undefined) {
    if (raw.kind === '') {
      report('page-kind', raw.kind, `page-kind is empty (allowed kinds: ${allowedKinds.join(', ')})`)
    } else if (!allowedKinds.includes(raw.kind)) {
      report(
        'page-kind',
        raw.kind,
        `page-kind '${raw.kind}' is not an allowed kind (allowed kinds: ${allowedKinds.join(', ')})`
      )
    } else {
      kind = raw.kind
    }
  }

  let since = null
  if (raw.since !== undefined) {
    if (SINCE_PATTERN.test(raw.since)) {
      since = raw.since
    } else {
      report(
        'page-since',
        raw.since,
        `page-since '${raw.since}' is not a version (expected <major>.<minor> or <major>.<minor>.<patch>)`
      )
    }
  }

  let replacedByPage = null
  if (raw.replacedBy !== undefined) {
    let valid = true
    if (!raw.deprecated) {
      report(
        'page-replaced-by',
        raw.replacedBy,
        'page-replaced-by is set but the page is not deprecated (add a page-deprecated attribute)'
      )
      valid = false
    }
    const target = raw.replacedBy === '' ? undefined : resolveReplacement(raw.replacedBy, page, contentCatalog)
    if (!target) {
      report('page-replaced-by', raw.replacedBy, `page-replaced-by '${raw.replacedBy}' resolves to no page`)
      valid = false
    } else if (isSamePage(target, page)) {
      report('page-replaced-by', raw.replacedBy, 'page-replaced-by names the page itself')
      valid = false
    }
    if (valid) replacedByPage = target
  }

  return {
    metadata: {
      kind,
      since,
      deprecated: raw.deprecated,
      deprecatedReason: raw.deprecatedReason,
      replacedByPage,
      symbols: raw.symbols,
    },
    problems,
  }
}

/**
 * The kinds a component's pages may declare: DEFAULT_KINDS plus every
 * `agent.kinds` declared by ANY version of the component. Older release tags
 * are immutable yet built on every run, so judging them by their own
 * descriptor alone would fail the whole site the moment a vocabulary grows.
 *
 * @param {Array<{ where: String, agent: * }>} declarations - one per version of
 *   the component that has an `agent` key (`where` is `<component>@<version>`)
 * @returns {{ allowedKinds: String[], problems: String[] }}
 */
function collectAllowedKinds(declarations) {
  const allowedKinds = [...DEFAULT_KINDS]
  const problems = []
  for (const { where, agent } of declarations) {
    const kinds = agent?.kinds
    if (kinds === undefined) continue
    const wellFormed = Array.isArray(kinds) && kinds.every((kind) => typeof kind === 'string' && kind.trim() !== '')
    if (!wellFormed) {
      problems.push(`Ignoring agent.kinds in ${where}: expected a list of non-empty strings`)
      continue
    }
    for (const kind of kinds) {
      if (!allowedKinds.includes(kind.trim())) allowedKinds.push(kind.trim())
    }
  }
  return { allowedKinds, problems }
}

module.exports = { DEFAULT_KINDS, readPageMetadata, validatePageMetadata, collectAllowedKinds }
