// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

const siteUrlParts = require('./site-url')

// Where agent-ready artifacts live, relative to a component version's URL
// prefix (see versionPrefix) — or to the site root for `versions.json`.
const AGENT_DIR = '_agent/'
const VERSIONS_OUT_PATH = AGENT_DIR + 'versions.json'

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

// A page's id inside its component version: `<module>:<path within the
// module's pages/ directory>`, e.g. `main:guides/foo.adoc`. Not version- or
// component-qualified because every manifest describes exactly one of each.
function pageId(page) {
  return `${page.src.module}:${page.src.relative}`
}

// `guides/foo.adoc` -> `guides/foo.md`
function markdownRelative(page) {
  return page.src.relative.replace(/\.adoc$/, '') + '.md'
}

// Out paths (no leading slash) of the artifacts one component version
// publishes under its prefix.
function renditionOutPath(prefix, page) {
  return `${prefix}${AGENT_DIR}pages/${page.src.module}/${markdownRelative(page)}`
}

function manifestOutPath(prefix) {
  return `${prefix}${AGENT_DIR}manifest.json`
}

function chunksOutPath(prefix) {
  return `${prefix}${AGENT_DIR}chunks.jsonl`
}

function llmsOutPath(prefix) {
  return `${prefix}llms.txt`
}

/**
 * The published-URL builder every agent artifact uses (site-published-urls):
 * the base URL when `site.url` is a full URL, the site path prefix when it is
 * only a path, nothing when it is absent — then the published path.
 *
 * @param {String} [siteUrl] - `playbook.site.url`
 * @returns {(publishedPath: String) => String} takes a root-relative path
 *   starting with `/` (a `pub.url`, or `'/' + out.path`)
 */
function createPublishedUrl(siteUrl) {
  const { baseUrl, pathPrefix } = siteUrlParts(siteUrl)
  const root = baseUrl || pathPrefix
  return (publishedPath) => root + publishedPath
}

module.exports = {
  AGENT_DIR,
  VERSIONS_OUT_PATH,
  versionPrefix,
  pageId,
  markdownRelative,
  renditionOutPath,
  manifestOutPath,
  chunksOutPath,
  llmsOutPath,
  createPublishedUrl,
}
