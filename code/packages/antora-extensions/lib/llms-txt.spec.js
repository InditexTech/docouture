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
  attributes = {},
}) {
  return {
    out: true,
    src: { component, version, module: mod, relative },
    pub: { url },
    asciidoc: {
      doctitle: title,
      attributes: { description, ...(layout ? { 'page-layout': layout } : {}), ...attributes },
    },
    contents: Buffer.from(html || '<p>Body</p>'),
  }
}

// `resolvePage` returns the page itself, as Antora's does (a file with `src`,
// `pub` and `asciidoc`), which `page-replaced-by` lookups rely on.
function createContentCatalog(components, pages) {
  return {
    getComponents: () => components,
    getPages: (filterFn) => pages.filter(filterFn),
    resolvePage(spec, context) {
      const parts = spec.split(':')
      const relative = parts.pop()
      const mod = parts.pop() || context.module
      return pages.find(
        (p) =>
          p.src.component === context.component &&
          p.src.version === context.version &&
          p.src.module === mod &&
          p.src.relative === relative
      )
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

// `config` is the extension entry's playbook config. It defaults to opting out
// of agent artifacts so that every case written before they existed keeps
// asserting the HTML links it always did; cases about the renditions pass
// `config: {}` — what a default site has.
async function run({ llms, navigation, pages, logger, siteUrl, components, aggregate, config = { agentDocs: false } }) {
  const context = createContext(logger)
  registerLlmsTxt(context, config)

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

describe('registerLlmsTxt agent renditions', () => {
  // `config: {}` is what a default site has: agent documentation on.
  const ON = {}
  const OFF = { agentDocs: false }

  const mk = (version, relative, title, extra = {}) =>
    createPage({
      component: 'ROOT',
      version,
      module: 'main',
      relative,
      url: `/${version}/main/${relative.replace('.adoc', '')}/`,
      title,
      ...extra,
    })

  const releases = (extraPages = []) => ({
    components: [createComponent('ROOT', [{ version: '1.2.0' }, { version: '1.1.0' }])],
    pages: [mk('1.2.0', 'a.adoc', 'Latest page'), mk('1.1.0', 'a.adoc', 'Old page'), ...extraPages],
  })

  it("links each per-version entry to its page's rendition in that version", async () => {
    const { read } = await run({ ...releases(), config: ON })
    expect(read('1.2.0/llms.txt')).toContain('- [Latest page](/1.2.0/_agent/pages/main/a.md)')
    expect(read('1.1.0/llms.txt')).toContain('- [Old page](/1.1.0/_agent/pages/main/a.md)')
  })

  it('links the root file to the latest version own renditions, never to a latest/ copy', async () => {
    const { llmsTxt } = await run({ ...releases(), config: { duplicateLatestVersion: true } })
    expect(llmsTxt).toContain('- [Latest page](/1.2.0/_agent/pages/main/a.md)')
    expect(llmsTxt).not.toContain('/latest/')
    expect(llmsTxt).not.toContain('Old page')
  })

  it('names the rendition by module and path, with .adoc replaced by .md', async () => {
    const pages = [
      createPage({
        component: 'ROOT',
        version: '1.2.0',
        module: 'sdk',
        relative: 'guides/deep/page.adoc',
        url: '/1.2.0/sdk/guides/deep/page/',
        title: 'Deep',
        description: 'A deep page',
      }),
    ]
    const { read } = await run({ components: [createComponent('ROOT', [{ version: '1.2.0' }])], pages, config: ON })
    expect(read('1.2.0/llms.txt')).toContain('- [Deep](/1.2.0/_agent/pages/sdk/guides/deep/page.md): A deep page')
  })

  it('leaves llms-full.txt exactly as it is with agent documentation off', async () => {
    const on = await run({ ...releases(), config: ON, siteUrl: 'https://o.github.io/repo/' })
    const off = await run({ ...releases(), config: OFF, siteUrl: 'https://o.github.io/repo/' })
    expect(on.llmsFullTxt).toBe(off.llmsFullTxt)
    expect(on.read('1.2.0/llms-full.txt')).toBe(off.read('1.2.0/llms-full.txt'))
    expect(on.llmsFullTxt).toContain('Source: https://o.github.io/repo/1.2.0/main/a/')
  })

  it('links entries to HTML pages when the site opts out', async () => {
    const { llmsTxt, read } = await run({ ...releases(), config: OFF })
    expect(llmsTxt).toContain('- [Latest page](/1.2.0/main/a/)')
    expect(read('1.1.0/llms.txt')).toContain('- [Old page](/1.1.0/main/a/)')
    expect(llmsTxt).not.toContain('_agent')
  })

  it('treats a null config, an empty one and any other value as on', async () => {
    // `undefined` would pick the helper's opt-out default, so `null` stands for "no config".
    for (const config of [null, {}, { agentDocs: true }, { something: 1 }]) {
      const { read } = await run({ ...releases(), config })
      expect(read('1.2.0/llms.txt')).toContain('_agent/pages/main/a.md')
    }
  })

  it('writes rendition URLs with the site URL, or the site path when it is only a path', async () => {
    const full = await run({ ...releases(), config: ON, siteUrl: 'https://o.github.io/repo/' })
    expect(full.read('1.2.0/llms.txt')).toContain('(https://o.github.io/repo/1.2.0/_agent/pages/main/a.md)')
    const pathOnly = await run({ ...releases(), config: ON, siteUrl: '/repo' })
    expect(pathOnly.read('1.2.0/llms.txt')).toContain('(/repo/1.2.0/_agent/pages/main/a.md)')
  })

  it('keeps linking to HTML for a version whose pages are not under its prefix (no renditions are published for it)', async () => {
    const components = [createComponent('ROOT', [{ version: '1.2.0' }])]
    const pages = [mk('1.2.0', 'a.adoc', 'Aliased page', { url: '/stable/main/a/' })]
    const { llmsTxt } = await run({ components, pages, config: ON })
    expect(llmsTxt).toContain('- [Aliased page](/stable/main/a/)')
    expect(llmsTxt).not.toContain('_agent')
  })

  describe('deprecation notes', () => {
    const deprecated = (attributes, extra = []) => ({
      components: [createComponent('ROOT', [{ version: '1.2.0' }])],
      pages: [mk('1.2.0', 'old.adoc', 'Old API', { description: 'The old way', attributes }), ...extra],
      config: ON,
    })
    const streaming = () => mk('1.2.0', 'streaming.adoc', 'Streaming')

    it('ends the entry with the reason and a link to the replacement rendition', async () => {
      const { read } = await run(
        deprecated({ 'page-deprecated': 'Superseded', 'page-replaced-by': 'main:streaming.adoc' }, [streaming()])
      )
      expect(read('1.2.0/llms.txt')).toContain(
        '- [Old API](/1.2.0/_agent/pages/main/old.md): The old way (deprecated: Superseded; use [Streaming](/1.2.0/_agent/pages/main/streaming.md))\n'
      )
    })

    it('reads (deprecated) for a bare deprecation', async () => {
      const { read } = await run(deprecated({ 'page-deprecated': '' }))
      expect(read('1.2.0/llms.txt')).toContain('The old way (deprecated)\n')
    })

    it('reads (deprecated: reason) with a reason and no replacement', async () => {
      const { read } = await run(deprecated({ 'page-deprecated': 'Gone in 2.0' }))
      expect(read('1.2.0/llms.txt')).toContain('The old way (deprecated: Gone in 2.0)\n')
    })

    it('reads (deprecated; use [Title](url)) with a replacement and no reason', async () => {
      const { read } = await run(
        deprecated({ 'page-deprecated': '', 'page-replaced-by': 'main:streaming.adoc' }, [streaming()])
      )
      expect(read('1.2.0/llms.txt')).toContain('(deprecated; use [Streaming](/1.2.0/_agent/pages/main/streaming.md))\n')
    })

    it('puts the note after a missing description too', async () => {
      const opts = deprecated({ 'page-deprecated': 'Gone' })
      opts.pages[0] = mk('1.2.0', 'old.adoc', 'Old API', { attributes: { 'page-deprecated': 'Gone' } })
      const { read } = await run(opts)
      expect(read('1.2.0/llms.txt')).toContain('- [Old API](/1.2.0/_agent/pages/main/old.md) (deprecated: Gone)\n')
    })

    it('links a replacement that has no rendition to its page URL', async () => {
      const home = mk('1.2.0', 'start.adoc', 'Start', { layout: 'home' })
      const { read } = await run(deprecated({ 'page-deprecated': '', 'page-replaced-by': 'main:start.adoc' }, [home]))
      expect(read('1.2.0/llms.txt')).toContain('(deprecated; use [Start](/1.2.0/main/start/))\n')
    })

    it('leaves a replacement that does not resolve out of the note, without failing', async () => {
      const { read } = await run(deprecated({ 'page-deprecated': 'Gone', 'page-replaced-by': 'main:missing.adoc' }))
      expect(read('1.2.0/llms.txt')).toContain('The old way (deprecated: Gone)\n')
    })

    it('has no note on a page that is not deprecated', async () => {
      const { read } = await run(deprecated({ 'page-kind': 'guide' }))
      expect(read('1.2.0/llms.txt')).toContain('- [Old API](/1.2.0/_agent/pages/main/old.md): The old way\n')
      expect(read('1.2.0/llms.txt')).not.toContain('deprecated')
    })

    it('adds no note when the site opts out', async () => {
      const { read } = await run({ ...deprecated({ 'page-deprecated': 'Gone' }), config: OFF })
      expect(read('1.2.0/llms.txt')).toContain('- [Old API](/1.2.0/main/old/): The old way\n')
    })
  })
})
