// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

const resolveUrl = require('./resolve-url')

// Mirrors search-index.js's own constants and reasoning for both: a page
// opts out of `:page-layout: home` because the landing is marketing surface
// assembled from block extensions, not documentation prose, and everything
// else defaults to Antora/page-composer's own 'default' layout.
const DEFAULT_LAYOUT_NAME = 'default'
const HOME_LAYOUT_NAME = 'home'

// Mirrors @antora/page-composer's own resolution (see search-index.js's own
// note on why this reads `file.asciidoc.attributes` rather than the UI
// model's `page.layout`, which does not exist yet at `navigationBuilt`).
function resolveLayout(page, defaultLayout) {
  return page.asciidoc?.attributes?.['page-layout'] || defaultLayout
}

// `tree.module` -> `tree.title` for every module nav-modules.js stamped
// annotations onto — see llms-txt.js's own header on the ordering dependency
// that makes those stamps already present by `navigationBuilt`.
function collectModuleTitles(componentVersion) {
  const moduleTitleByModule = new Map()
  for (const tree of componentVersion.navigation || []) {
    if (tree.module) moduleTitleByModule.set(tree.module, tree.title || tree.module)
  }
  return moduleTitleByModule
}

// The pages of one component version that llms.txt and the agent artifacts
// (`_agent/`) both describe: published, not on the `home` layout, and not
// listed in the version's `llms.exclude` (`excluded` is a set of `pub.url`s,
// see buildExcludedSet).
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

module.exports = {
  DEFAULT_LAYOUT_NAME,
  HOME_LAYOUT_NAME,
  resolveLayout,
  getEligiblePages,
  buildExcludedSet,
  collectModuleTitles,
}
