// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

const { posix } = require('node:path')

// `https:`, `mailto:`, `tel:`, … — anything with a scheme is not ours to move.
const SCHEME = /^[a-z][a-z0-9+.-]*:/i

// `path?query#hash`, each part optional.
function splitTarget(value) {
  const hashAt = value.indexOf('#')
  const hash = hashAt === -1 ? '' : value.slice(hashAt)
  const rest = hashAt === -1 ? value : value.slice(0, hashAt)
  const queryAt = rest.indexOf('?')
  return {
    path: queryAt === -1 ? rest : rest.slice(0, queryAt),
    query: queryAt === -1 ? '' : rest.slice(queryAt),
    hash,
  }
}

/**
 * Resolves a link target found in a page's HTML to a root-relative site path.
 * Antora writes xrefs and images page-relative
 * (`computeRelativeUrlPath(currentPage.pub.url, target.pub.url)`), so the
 * base is the page's own URL: its directory for a `.html` style URL, the URL
 * itself for an `indexify` one (ends in `/`).
 *
 * @param {String} pageUrl - the page's `pub.url`
 * @param {String} path - the target without query or fragment
 * @returns {String|undefined} undefined when `..` climbs out of the site root
 */
function resolveSitePath(pageUrl, path) {
  const directory = pageUrl.endsWith('/') ? pageUrl : pageUrl.slice(0, pageUrl.lastIndexOf('/') + 1)
  const parts = (path.startsWith('/') ? path : directory + path).split('/')
  const segments = []
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i]
    if (part === '..') {
      if (!segments.length) return undefined
      segments.pop()
    } else if (part === '.') {
      // stays in place
    } else if (part !== '' || i === parts.length - 1) {
      segments.push(part) // the empty last part is the trailing slash
    }
  }
  return '/' + segments.join('/')
}

/**
 * The link policy of the agent artifacts, handed to `htmlToMarkdown` as
 * `rewriteHref` — the converter knows nothing about the site; this does.
 *
 * - External targets, fragment-only targets and any other scheme: unchanged.
 * - A link to another eligible page of the same version: to that page's
 *   Markdown rendition — a relative path when `fromRendition` is given (so the
 *   link also works in a copy of the set published elsewhere), the rendition's
 *   absolute URL otherwise (a chunk is read away from its page). The fragment
 *   is kept.
 * - Every other internal link, and every image: the absolute published URL of
 *   the resource.
 * - A target that climbs out of the site root: left as written.
 *
 * @param {Object} options
 * @param {String} options.pageUrl - the page the HTML belongs to (`pub.url`)
 * @param {Map<String, Object>} options.pagesByUrl - eligible pages of the same version, by `pub.url`
 * @param {(page: Object) => String} options.renditionPath - a page's rendition `out.path`
 * @param {(publishedPath: String) => String} options.publishedUrl
 * @param {String} [options.fromRendition] - `out.path` of the rendition holding the link; omit for absolute links
 * @returns {{ rewriteHref: Function, linkTo: (page: Object) => String }} `linkTo` is the link
 *   target for a whole page (a replacement), by the same rules
 */
function createLinks({ pageUrl, pagesByUrl, renditionPath, publishedUrl, fromRendition }) {
  const toRendition = (page, hash = '') => {
    const out = renditionPath(page)
    if (fromRendition) return posix.relative(posix.dirname(fromRendition), out) + hash
    return publishedUrl('/' + out) + hash
  }

  function rewriteHref(value, { tag }) {
    if (!value || value.startsWith('#') || value.startsWith('//') || SCHEME.test(value)) return undefined
    const { path, query, hash } = splitTarget(value)
    if (!path) return undefined
    const sitePath = resolveSitePath(pageUrl, path)
    if (sitePath === undefined) return undefined
    const target = tag === 'a' ? pagesByUrl.get(sitePath) : undefined
    return target ? toRendition(target, hash) : publishedUrl(sitePath) + query + hash
  }

  function linkTo(page) {
    return pagesByUrl.get(page.pub.url) === page ? toRendition(page) : publishedUrl(page.pub.url)
  }

  return { rewriteHref, linkTo }
}

module.exports = { createLinks, resolveSitePath }
