// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

import { describe, expect, it, vi } from 'vitest'

const registerLlmsTxt = require('./llms-txt')

function createContext(logger = { warn: () => {}, error: () => {}, info: () => {} }) {
  const listeners = {}
  return {
    getLogger: () => logger,
    on(event, fn) {
      ;(listeners[event] ||= []).push(fn)
    },
    async emit(event, payload) {
      for (const fn of listeners[event] || []) await fn(payload)
    },
  }
}

function createPage({
  component = 'weavejs',
  version = '',
  module: mod,
  relative,
  url,
  title,
  description,
  html,
  layout,
}) {
  return {
    out: true,
    src: { component, version, module: mod, relative },
    pub: { url },
    asciidoc: {
      doctitle: title,
      attributes: { description, ...(layout ? { 'page-layout': layout } : {}) },
    },
    contents: Buffer.from(html || '<p>Body</p>'),
  }
}

function createContentCatalog(components, pages) {
  return {
    getComponents: () => components,
    getPages: (filterFn) => pages.filter(filterFn),
    resolvePage(spec, context) {
      const parts = spec.split(':')
      const relative = parts.pop()
      const mod = parts.pop() || context.module
      const page = pages.find(
        (p) =>
          p.src.component === context.component &&
          p.src.version === context.version &&
          p.src.module === mod &&
          p.src.relative === relative
      )
      return page ? { pub: page.pub } : undefined
    },
  }
}

// Antora's own `component.latest`: the first non-prerelease version, else the
// first (newest) one. `versions` are listed newest first, as Antora keeps them.
function createComponent(name, versionDefs) {
  const versions = versionDefs.map(({ version, prerelease, navigation }) => ({
    name,
    version,
    title: name,
    navigation: navigation || [],
    ...(prerelease ? { prerelease: true } : {}),
  }))
  return { name, versions, latest: versions.find((v) => !v.prerelease) || versions[0] }
}

async function run({ llms, navigation, pages, logger, siteUrl, components, aggregate }) {
  const context = createContext(logger)
  registerLlmsTxt(context)

  const componentVersion = {
    name: 'weavejs',
    version: '',
    title: 'Weave.js',
    navigation: navigation || [],
  }
  const allComponents = components || [{ name: 'weavejs', latest: componentVersion, versions: [componentVersion] }]
  const contentCatalog = createContentCatalog(allComponents, pages)
  const files = []
  const siteCatalog = { addFile: (f) => files.push(f) }
  const playbook = { site: { title: 'Weave.js', url: siteUrl }, ui: {} }

  await context.emit('contentAggregated', {
    contentAggregate: aggregate || (llms ? [{ name: 'weavejs', version: '', llms }] : []),
  })
  await context.emit('navigationBuilt', { contentCatalog, siteCatalog, playbook })

  const read = (path) => files.find((f) => f.out.path === path)?.contents.toString()
  return { llmsTxt: read('llms.txt'), llmsFullTxt: read('llms-full.txt'), files, read }
}

describe('registerLlmsTxt', () => {
  it('builds an index grouped by nav module, with the summary as a blockquote', async () => {
    const pages = [
      createPage({
        module: 'main',
        relative: 'index.adoc',
        url: '/weavejs/main/index.html',
        title: 'Getting Started',
        description: 'How to start',
        html: '<h2 id="x">Sub</h2><p>Hello world</p>',
      }),
    ]
    const { llmsTxt, llmsFullTxt } = await run({
      llms: { summary: 'The visual collaborative apps framework.' },
      navigation: [{ module: 'main', title: 'Framework' }],
      pages,
    })

    expect(llmsTxt).toContain('# Weave.js')
    expect(llmsTxt).toContain('> The visual collaborative apps framework.')
    expect(llmsTxt).toContain('## Framework')
    expect(llmsTxt).toContain('- [Getting Started](/weavejs/main/index.html): How to start')

    expect(llmsFullTxt).toContain('# Getting Started')
    expect(llmsFullTxt).toContain('Source: /weavejs/main/index.html')
    expect(llmsFullTxt).toContain('## Sub')
    expect(llmsFullTxt).toContain('Hello world')
  })

  it('falls back to the component title when no nav_modules metadata is present', async () => {
    const pages = [createPage({ module: 'ROOT', relative: 'index.adoc', url: '/weavejs/index.html', title: 'Home' })]
    const { llmsTxt } = await run({ pages })

    expect(llmsTxt).toContain('## Weave.js')
    expect(llmsTxt).not.toContain('>') // no summary declared, no blockquote line
  })

  it('drops excluded pages from both files', async () => {
    const pages = [
      createPage({
        module: 'main',
        relative: 'index.adoc',
        url: '/weavejs/main/index.html',
        title: 'Getting Started',
      }),
      createPage({
        module: 'main',
        relative: 'secret.adoc',
        url: '/weavejs/main/secret.html',
        title: 'Secret',
      }),
    ]
    const { llmsTxt, llmsFullTxt } = await run({
      llms: { exclude: ['main:secret.adoc'] },
      navigation: [{ module: 'main', title: 'Framework' }],
      pages,
    })

    expect(llmsTxt).toContain('Getting Started')
    expect(llmsTxt).not.toContain('Secret')
    expect(llmsFullTxt).not.toContain('# Secret')
  })

  it('excludes pages using the home layout', async () => {
    const pages = [
      createPage({
        module: 'ROOT',
        relative: 'index.adoc',
        url: '/weavejs/index.html',
        title: 'Landing',
        layout: 'home',
      }),
      createPage({
        module: 'main',
        relative: 'index.adoc',
        url: '/weavejs/main/index.html',
        title: 'Getting Started',
      }),
    ]
    const { llmsTxt } = await run({ navigation: [{ module: 'main', title: 'Framework' }], pages })

    expect(llmsTxt).not.toContain('Landing')
    expect(llmsTxt).toContain('Getting Started')
  })

  it('skips pages with no AsciiDoc title', async () => {
    const pages = [
      createPage({ module: 'main', relative: 'index.adoc', url: '/weavejs/main/index.html', title: undefined }),
    ]
    const { llmsTxt, llmsFullTxt } = await run({ pages })

    expect(llmsTxt.trim()).toBe('# Weave.js')
    expect(llmsFullTxt.trim()).toBe('')
  })

  it('logs an error when llms.exclude is not a list', async () => {
    const logger = { warn: vi.fn(), error: vi.fn(), info: () => {} }
    await run({ llms: { exclude: 'secret.adoc' }, pages: [], logger })
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('expected a list of page IDs'),
      expect.anything(),
      'string'
    )
  })

  it('logs an error when an llms.exclude entry resolves to no page', async () => {
    const logger = { warn: vi.fn(), error: vi.fn(), info: () => {} }
    await run({ llms: { exclude: ['main:ghost.adoc'] }, pages: [], logger })
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('resolves to no page'),
      'main:ghost.adoc',
      expect.anything()
    )
  })
})

describe('registerLlmsTxt site.url', () => {
  const pages = () => [
    createPage({ module: 'main', relative: 'index.adoc', url: '/weavejs/main/', title: 'Start', html: '<p>Hi</p>' }),
  ]
  it('emits absolute links when site.url is set', async () => {
    const { llmsTxt, llmsFullTxt } = await run({ pages: pages(), siteUrl: 'https://o.github.io/repo/' })
    expect(llmsTxt).toContain('- [Start](https://o.github.io/repo/weavejs/main/)')
    expect(llmsFullTxt).toContain('Source: https://o.github.io/repo/weavejs/main/')
  })
  it('keeps root-relative links without site.url', async () => {
    const { llmsTxt, llmsFullTxt } = await run({ pages: pages() })
    expect(llmsTxt).toContain('- [Start](/weavejs/main/)')
    expect(llmsFullTxt).toContain('Source: /weavejs/main/')
  })
})

describe('registerLlmsTxt versions', () => {
  const page = (component, version, relative, title, urlPrefix) =>
    createPage({
      component,
      version,
      module: 'main',
      relative,
      url: `${urlPrefix}/main/${relative.replace('.adoc', '')}/`,
      title,
      html: `<p>${title} body</p>`,
    })

  const rootVersions = () => {
    const components = [
      createComponent('ROOT', [
        { version: 'prerelease', prerelease: true },
        { version: '1.2.0' },
        { version: '1.1.0' },
      ]),
    ]
    const pages = [
      page('ROOT', 'prerelease', 'a.adoc', 'Pre page', '/prerelease'),
      page('ROOT', '1.2.0', 'a.adoc', 'Latest page', '/1.2.0'),
      page('ROOT', '1.1.0', 'a.adoc', 'Old page', '/1.1.0'),
    ]
    return { components, pages }
  }

  it('limits the root files to the latest release', async () => {
    const { llmsTxt, llmsFullTxt } = await run(rootVersions())
    expect(llmsTxt).toContain('Latest page')
    expect(llmsTxt).not.toContain('Old page')
    expect(llmsTxt).not.toContain('Pre page')
    expect(llmsFullTxt).toContain('Latest page body')
    expect(llmsFullTxt).not.toContain('Old page body')
    expect(llmsFullTxt).not.toContain('Pre page body')
  })

  it('covers the prerelease at the root when it is the only version', async () => {
    const components = [createComponent('ROOT', [{ version: 'prerelease', prerelease: true }])]
    const pages = [page('ROOT', 'prerelease', 'a.adoc', 'Pre page', '/prerelease')]
    const { llmsTxt } = await run({ components, pages })
    expect(llmsTxt).toContain('Pre page')
  })

  it('covers the latest version of each component at the root', async () => {
    const components = [
      createComponent('sdk', [{ version: '2.0.0' }, { version: '1.0.0' }]),
      createComponent('react', [{ version: '3.0.0' }, { version: '2.0.0' }]),
    ]
    const pages = [
      page('sdk', '2.0.0', 'a.adoc', 'Sdk new', '/sdk/2.0.0'),
      page('sdk', '1.0.0', 'a.adoc', 'Sdk old', '/sdk/1.0.0'),
      page('react', '3.0.0', 'a.adoc', 'React new', '/react/3.0.0'),
      page('react', '2.0.0', 'a.adoc', 'React old', '/react/2.0.0'),
    ]
    const { llmsTxt } = await run({ components, pages })
    expect(llmsTxt).toContain('Sdk new')
    expect(llmsTxt).toContain('React new')
    expect(llmsTxt).not.toContain('Sdk old')
    expect(llmsTxt).not.toContain('React old')
    expect(llmsTxt).toContain('## sdk — sdk')
  })

  it('publishes a pair per version under its prefix for the ROOT component', async () => {
    const { read, files } = await run(rootVersions())
    expect(read('1.2.0/llms.txt')).toContain('Latest page')
    expect(read('1.2.0/llms.txt')).not.toContain('Old page')
    expect(read('1.1.0/llms.txt')).toContain('Old page')
    expect(read('1.1.0/llms.txt')).not.toContain('Latest page')
    expect(read('1.1.0/llms-full.txt')).toContain('Old page body')
    expect(read('prerelease/llms-full.txt')).toContain('Pre page body')
    expect(files.find((f) => f.out.path === '1.1.0/llms.txt').pub.url).toBe('/1.1.0/llms.txt')
  })

  it('prefixes a named component with its name and does not qualify headings', async () => {
    const components = [
      createComponent('sdk', [{ version: '2.0.0' }]),
      createComponent('react', [{ version: '3.0.0' }]),
    ]
    const pages = [
      page('sdk', '2.0.0', 'a.adoc', 'Sdk page', '/sdk/2.0.0'),
      page('react', '3.0.0', 'a.adoc', 'React page', '/react/3.0.0'),
    ]
    const { read } = await run({ components, pages })
    expect(read('sdk/2.0.0/llms.txt')).toContain('Sdk page')
    expect(read('sdk/2.0.0/llms.txt')).not.toContain('React page')
    expect(read('sdk/2.0.0/llms.txt')).toContain('## sdk\n')
    expect(read('sdk/2.0.0/llms-full.txt')).toBeDefined()
  })

  it('applies each version its own summary and exclusions', async () => {
    const aggregate = [
      { name: 'ROOT', version: '1.2.0', llms: { summary: 'Newest summary.' } },
      { name: 'ROOT', version: '1.1.0', llms: { summary: 'Older summary.', exclude: ['main:a.adoc'] } },
    ]
    const { read } = await run({ ...rootVersions(), aggregate })
    expect(read('1.2.0/llms.txt')).toContain('> Newest summary.')
    expect(read('1.2.0/llms.txt')).toContain('Latest page')
    expect(read('1.1.0/llms.txt')).toContain('> Older summary.')
    expect(read('1.1.0/llms.txt')).not.toContain('Old page')
    expect(read('llms.txt')).toContain('> Newest summary.')
  })

  it('publishes a single root pair for a versionless ROOT component', async () => {
    const components = [createComponent('ROOT', [{ version: '' }])]
    const pages = [page('ROOT', '', 'a.adoc', 'Only page', '')]
    const { files, llmsTxt } = await run({ components, pages })
    expect(files.filter((f) => f.out.path === 'llms.txt')).toHaveLength(1)
    expect(files.filter((f) => f.out.path === 'llms-full.txt')).toHaveLength(1)
    expect(llmsTxt).toContain('Only page')
  })

  it('skips a version whose pages are not under its prefix and warns', async () => {
    const logger = { warn: vi.fn(), error: vi.fn(), info: () => {} }
    const components = [createComponent('ROOT', [{ version: '1.2.0' }])]
    const pages = [page('ROOT', '1.2.0', 'a.adoc', 'Aliased page', '/latest')]
    const { files, llmsTxt } = await run({ components, pages, logger })
    expect(files.map((f) => f.out.path)).toEqual(['llms.txt', 'llms-full.txt'])
    expect(llmsTxt).toContain('Aliased page')
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('Skipping llms files'), 'ROOT@1.2.0', '1.2.0/')
  })

  it('keeps per-version links absolute when site.url is set', async () => {
    const { read } = await run({ ...rootVersions(), siteUrl: 'https://o.github.io/repo/' })
    expect(read('1.1.0/llms.txt')).toContain('(https://o.github.io/repo/1.1.0/main/a/)')
    expect(read('1.1.0/llms-full.txt')).toContain('Source: https://o.github.io/repo/1.1.0/main/a/')
  })
})
