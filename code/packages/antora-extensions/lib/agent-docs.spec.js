// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

import { describe, expect, it, vi } from 'vitest'

const registerAgentDocs = require('./agent-docs')

function createContext(logger) {
  const listeners = {}
  return {
    getLogger: () => logger,
    on(event, fn) {
      ;(listeners[event] ||= []).push(fn)
    },
    async emit(event, payload) {
      for (const fn of listeners[event] || []) await fn(payload)
    },
    listeners,
  }
}

const createLogger = () => ({ warn: vi.fn(), error: vi.fn(), info: vi.fn() })

// The URL prefix Antora gives a component version's pages.
function prefixOf(component, version) {
  return [component === 'ROOT' ? '' : component, version].filter(Boolean).join('/')
}

function createPage({
  component = 'weavejs',
  version = '1.0.0',
  module: mod = 'main',
  relative,
  title,
  html = '<p>Body</p>',
  attributes = {},
  url,
}) {
  const prefix = prefixOf(component, version)
  return {
    out: true,
    src: { component, version, module: mod, relative },
    pub: { url: url || `/${prefix ? prefix + '/' : ''}${mod}/${relative.replace(/\.adoc$/, '')}/` },
    asciidoc: { doctitle: title === undefined ? relative : title, attributes },
    contents: Buffer.from(html),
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

// Antora's `component.latest`: the first non-prerelease version, else the first
// (newest) one. `versions` are listed newest first, as Antora keeps them.
function createComponent(name, versionDefs, title = name) {
  const versions = versionDefs.map(({ version, prerelease, navigation }) => ({
    name,
    version,
    title,
    navigation: navigation || [],
    ...(prerelease ? { prerelease: true } : {}),
  }))
  return { name, title, versions, latest: versions.find((v) => !v.prerelease) || versions[0] }
}

async function run({
  components = [createComponent('weavejs', [{ version: '1.0.0' }])],
  pages = [],
  config,
  siteUrl,
  aggregate = [],
  logger = createLogger(),
} = {}) {
  const context = createContext(logger)
  registerAgentDocs(context, config)
  await context.emit('contentAggregated', { contentAggregate: aggregate })

  const added = []
  const siteCatalog = { addFile: (file) => added.push(file) }
  const playbook = { site: siteUrl === undefined ? {} : { url: siteUrl }, ui: {} }
  await context.emit('navigationBuilt', {
    contentCatalog: createContentCatalog(components, pages),
    siteCatalog,
    playbook,
  })

  const files = new Map(added.map((file) => [file.out.path, file.contents.toString()]))
  return { added, files, logger, context }
}

const json = (files, path) => JSON.parse(files.get(path))
const jsonl = (files, path) =>
  files
    .get(path)
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))

const guide = (relative, extra = {}) => createPage({ relative, title: relative, ...extra })

describe('registerAgentDocs: switching it on and off', () => {
  const pages = () => [guide('guides/foo.adoc')]

  it('publishes by default, with no config at all or with an empty one', async () => {
    for (const config of [undefined, {}, { agentDocs: true }, { somethingElse: 1 }]) {
      const { files } = await run({ pages: pages(), config })
      expect(files.has('weavejs/1.0.0/_agent/manifest.json')).toBe(true)
    }
  })

  it('registers nothing and publishes nothing when agent_docs is false', async () => {
    const { files, context, logger } = await run({
      pages: [guide('guides/foo.adoc', { attributes: { 'page-kind': 'whatever' } })],
      config: { agentDocs: false },
    })
    expect(files.size).toBe(0)
    expect(context.listeners).toEqual({})
    expect(logger.error).not.toHaveBeenCalled()
  })
})

describe('registerAgentDocs: where each version publishes', () => {
  it('publishes manifest, chunks and one rendition per page under the version prefix of the ROOT component', async () => {
    const components = [createComponent('ROOT', [{ version: '1.2.0' }, { version: '1.1.0' }])]
    const pages = [
      guide('guides/foo.adoc', { component: 'ROOT', version: '1.2.0' }),
      guide('guides/bar.adoc', { component: 'ROOT', version: '1.1.0' }),
    ]
    const { files } = await run({ components, pages })
    expect([...files.keys()].sort()).toEqual([
      '1.1.0/_agent/chunks.jsonl',
      '1.1.0/_agent/manifest.json',
      '1.1.0/_agent/pages/main/guides/bar.md',
      '1.2.0/_agent/chunks.jsonl',
      '1.2.0/_agent/manifest.json',
      '1.2.0/_agent/pages/main/guides/foo.md',
      '_agent/versions.json',
    ])
    // each set describes only its own version's pages
    expect(json(files, '1.2.0/_agent/manifest.json').pages.map((p) => p.id)).toEqual(['main:guides/foo.adoc'])
    expect(json(files, '1.1.0/_agent/manifest.json').pages.map((p) => p.id)).toEqual(['main:guides/bar.adoc'])
  })

  it('prefixes a named component with its name', async () => {
    const components = [createComponent('sdk', [{ version: '2.0.0' }])]
    const { files } = await run({ components, pages: [guide('a.adoc', { component: 'sdk', version: '2.0.0' })] })
    expect(files.has('sdk/2.0.0/_agent/manifest.json')).toBe(true)
    expect(files.has('sdk/2.0.0/_agent/pages/main/a.md')).toBe(true)
  })

  it('publishes a versionless ROOT component under _agent/ at the site root, with no second file at a path', async () => {
    const components = [createComponent('ROOT', [{ version: '' }])]
    const { added, files } = await run({
      components,
      pages: [guide('a.adoc', { component: 'ROOT', version: '', url: '/main/a/' })],
    })
    expect(files.has('_agent/manifest.json')).toBe(true)
    expect(files.has('_agent/chunks.jsonl')).toBe(true)
    expect(files.has('_agent/pages/main/a.md')).toBe(true)
    const paths = added.map((file) => file.out.path)
    expect(new Set(paths).size).toBe(paths.length)
  })

  it('publishes nothing for a version with no eligible page, and warns naming it', async () => {
    const components = [createComponent('weavejs', [{ version: '2.0.0' }, { version: '1.0.0' }])]
    const { files, logger } = await run({
      components,
      pages: [guide('a.adoc', { version: '2.0.0' })],
    })
    expect([...files.keys()].some((path) => path.startsWith('weavejs/1.0.0/'))).toBe(false)
    expect(logger.warn).toHaveBeenCalledWith(expect.any(String), 'weavejs@1.0.0')
    const versions = json(files, '_agent/versions.json').components.weavejs.versions
    expect(versions.map((v) => v.version)).toEqual(['2.0.0'])
  })

  it('publishes nothing for a version whose pages are not under its prefix, and warns', async () => {
    const { files, logger } = await run({
      pages: [guide('a.adoc', { url: '/elsewhere/a/' })],
    })
    expect(files.size).toBe(0)
    expect(logger.warn).toHaveBeenCalledWith(expect.any(String), 'weavejs@1.0.0', 'weavejs/1.0.0/')
  })

  it('publishes no versions.json when no version published anything', async () => {
    const { files } = await run({ pages: [] })
    expect(files.size).toBe(0)
  })
})

describe('registerAgentDocs: which pages take part', () => {
  it('leaves out home-layout pages, llms.exclude pages and pages with no document title', async () => {
    const pages = [
      guide('guides/keep.adoc'),
      guide('index.adoc', { attributes: { 'page-layout': 'home' } }),
      guide('internal.adoc'),
      createPage({ relative: 'untitled.adoc', title: '' }),
    ]
    const { files } = await run({
      pages,
      aggregate: [{ name: 'weavejs', version: '1.0.0', llms: { exclude: ['main:internal.adoc'] } }],
    })
    expect(json(files, 'weavejs/1.0.0/_agent/manifest.json').pages.map((p) => p.id)).toEqual(['main:guides/keep.adoc'])
    expect([...files.keys()].filter((path) => path.endsWith('.md'))).toEqual([
      'weavejs/1.0.0/_agent/pages/main/guides/keep.md',
    ])
    expect(files.get('weavejs/1.0.0/_agent/chunks.jsonl')).not.toContain('internal')
  })

  it('does not report llms.exclude problems itself (llms.txt does)', async () => {
    const { logger } = await run({
      pages: [guide('a.adoc')],
      aggregate: [{ name: 'weavejs', version: '1.0.0', llms: { exclude: ['main:missing.adoc'] } }],
    })
    expect(logger.error).not.toHaveBeenCalled()
  })
})

describe('registerAgentDocs: renditions', () => {
  const rendition = async (page, extra = {}) => {
    const { files } = await run({ pages: [page], siteUrl: 'https://docs.example.com', ...extra })
    return files.get('weavejs/1.0.0/_agent/pages/main/' + page.src.relative.replace(/\.adoc$/, '.md'))
  }

  it('starts with the title and the Source line, then the body', async () => {
    const md = await rendition(createPage({ relative: 'guides/foo.adoc', title: 'Foo', html: '<p>Hello there.</p>' }))
    expect(md).toBe('# Foo\n\nSource: https://docs.example.com/weavejs/1.0.0/main/guides/foo/\n\nHello there.\n')
  })

  it('fences code with the language the page declared', async () => {
    const html = '<div class="listingblock"><pre class="shiki"><code data-lang="shell">$ run</code></pre></div>'
    const md = await rendition(createPage({ relative: 'foo.adoc', title: 'Foo', html }))
    expect(md).toContain('```shell\n$ run\n```')
  })

  it('carries a Deprecated quotation with the reason and a link to the replacement', async () => {
    const streaming = createPage({ relative: 'guides/streaming.adoc', title: 'Streaming' })
    const old = createPage({
      relative: 'guides/old.adoc',
      title: 'Old',
      attributes: { 'page-deprecated': 'Superseded by streaming.', 'page-replaced-by': 'main:guides/streaming.adoc' },
    })
    const { files } = await run({ pages: [old, streaming], siteUrl: 'https://docs.example.com' })
    const md = files.get('weavejs/1.0.0/_agent/pages/main/guides/old.md')
    expect(md).toContain('> **Deprecated**: Superseded by streaming. Use [Streaming](streaming.md) instead.')
    // before the body, after Source
    expect(md.indexOf('Source:')).toBeLessThan(md.indexOf('> **Deprecated**'))
  })

  it('says only Deprecated for a bare deprecation, and with just a reason or just a replacement', async () => {
    const target = createPage({ relative: 'new.adoc', title: 'New' })
    const bare = await rendition(createPage({ relative: 'a.adoc', title: 'A', attributes: { 'page-deprecated': '' } }))
    expect(bare).toContain('\n> **Deprecated**\n')
    const reasonOnly = await rendition(
      createPage({ relative: 'b.adoc', title: 'B', attributes: { 'page-deprecated': 'Gone' } })
    )
    expect(reasonOnly).toContain('> **Deprecated**: Gone.\n')
    const { files } = await run({
      pages: [
        createPage({
          relative: 'c.adoc',
          title: 'C',
          attributes: { 'page-deprecated': '', 'page-replaced-by': 'main:new.adoc' },
        }),
        target,
      ],
    })
    expect(files.get('weavejs/1.0.0/_agent/pages/main/c.md')).toContain('> **Deprecated**: Use [New](new.md) instead.')
  })

  it('links a replacement that has no rendition to its HTML page', async () => {
    const home = createPage({ relative: 'start.adoc', title: 'Start', attributes: { 'page-layout': 'home' } })
    const old = createPage({
      relative: 'old.adoc',
      title: 'Old',
      attributes: { 'page-deprecated': '', 'page-replaced-by': 'main:start.adoc' },
    })
    const { files } = await run({ pages: [old, home], siteUrl: 'https://docs.example.com' })
    expect(files.get('weavejs/1.0.0/_agent/pages/main/old.md')).toContain(
      'Use [Start](https://docs.example.com/weavejs/1.0.0/main/start/) instead.'
    )
  })

  it('has no Deprecated quotation for a page that is not deprecated', async () => {
    const md = await rendition(createPage({ relative: 'foo.adoc', title: 'Foo' }))
    expect(md).not.toContain('Deprecated')
  })

  it('rewrites links: a sibling rendition (relative, fragment kept), an excluded page, an image, and untouched targets', async () => {
    const html =
      '<p><a href="../bar/#install">Bar</a> <a href="../../intro/">Intro</a> ' +
      '<a href="https://example.com">Ext</a> <a href="mailto:team@example.com">Mail</a> <a href="#details">Here</a></p>' +
      '<p><img src="../../_images/a.png" alt="A"></p>'
    const foo = createPage({ relative: 'guides/foo.adoc', title: 'Foo', html })
    const bar = createPage({ relative: 'guides/bar.adoc', title: 'Bar' })
    const intro = createPage({ relative: 'intro.adoc', title: 'Intro', attributes: { 'page-layout': 'home' } })
    const { files } = await run({ pages: [foo, bar, intro], siteUrl: 'https://docs.example.com' })
    const md = files.get('weavejs/1.0.0/_agent/pages/main/guides/foo.md')
    expect(md).toContain('[Bar](bar.md#install)')
    expect(md).toContain('[Intro](https://docs.example.com/weavejs/1.0.0/main/intro/)')
    expect(md).toContain('[Ext](https://example.com)')
    expect(md).toContain('[Mail](mailto:team@example.com)')
    expect(md).toContain('[Here](#details)')
    expect(md).toContain('![A](https://docs.example.com/weavejs/1.0.0/main/_images/a.png)')
  })

  it('resolves links for .html page URLs too', async () => {
    const foo = createPage({
      relative: 'guides/foo.adoc',
      title: 'Foo',
      html: '<p><a href="bar.html#x">Bar</a></p>',
      url: '/weavejs/1.0.0/main/guides/foo.html',
    })
    const bar = createPage({ relative: 'guides/bar.adoc', title: 'Bar', url: '/weavejs/1.0.0/main/guides/bar.html' })
    const { files } = await run({ pages: [foo, bar] })
    expect(files.get('weavejs/1.0.0/_agent/pages/main/guides/foo.md')).toContain('[Bar](bar.md#x)')
  })
})

describe('registerAgentDocs: chunks.jsonl', () => {
  const html =
    '<div class="paragraph"><p>Intro prose.</p></div>\n' +
    '<div class="sect1"><h2 id="install">Install</h2><div class="sectionbody">\n' +
    '<div class="listingblock"><pre><code data-lang="shell">npm i weave</code></pre></div>\n' +
    '<div class="sect2"><h3 id="options">Options</h3><div class="paragraph"><p>Pass flags. See <a href="../other/">Other</a>.</p></div></div>\n' +
    '</div></div>\n' +
    '<div class="sect1"><h2 id="configure">Configure</h2><div class="sectionbody"><div class="paragraph"><p>Set it.</p></div></div></div>'

  const chunks = async (page, extra = {}) => {
    const { files } = await run({ pages: [page, ...(extra.more || [])], siteUrl: 'https://docs.example.com', ...extra })
    return jsonl(files, 'weavejs/1.0.0/_agent/chunks.jsonl')
  }

  it('has one record per section with content, in document order, code included', async () => {
    const records = await chunks(createPage({ relative: 'setup.adoc', title: 'Setup', html }))
    expect(records.map((r) => r.id)).toEqual([
      'main:setup.adoc',
      'main:setup.adoc#install',
      'main:setup.adoc#options',
      'main:setup.adoc#configure',
    ])
    const install = records.find((r) => r.heading === 'Install')
    expect(install).toMatchObject({
      page: 'main:setup.adoc',
      title: 'Setup',
      module: 'main',
      level: 2,
      url: 'https://docs.example.com/weavejs/1.0.0/main/setup/#install',
    })
    expect(install.content).toBe('```shell\nnpm i weave\n```')
  })

  it('has a lead record with a null heading and level 0, pointing at the page URL', async () => {
    const [lead] = await chunks(createPage({ relative: 'setup.adoc', title: 'Setup', html }))
    expect(lead).toMatchObject({
      id: 'main:setup.adoc',
      heading: null,
      level: 0,
      url: 'https://docs.example.com/weavejs/1.0.0/main/setup/',
      content: 'Intro prose.',
    })
  })

  it('builds the hierarchy from the module title, the page title and the open headings', async () => {
    const components = [
      createComponent('weavejs', [{ version: '1.0.0', navigation: [{ module: 'main', title: 'Documentation' }] }]),
    ]
    const { files } = await run({
      components,
      pages: [createPage({ relative: 'setup.adoc', title: 'Setup', html })],
    })
    const records = jsonl(files, 'weavejs/1.0.0/_agent/chunks.jsonl')
    expect(records.find((r) => r.heading === 'Options').hierarchy).toEqual([
      'Documentation',
      'Setup',
      'Install',
      'Options',
    ])
    // a sibling after a nested section closes it
    expect(records.find((r) => r.heading === 'Configure').hierarchy).toEqual(['Documentation', 'Setup', 'Configure'])
    expect(records[0].hierarchy).toEqual(['Documentation', 'Setup'])
  })

  it('falls back to the component title when the site declares no navigation modules, without repeating it', async () => {
    const components = [createComponent('weavejs', [{ version: '1.0.0' }], 'Setup')]
    const { files } = await run({ components, pages: [createPage({ relative: 'setup.adoc', title: 'Setup', html })] })
    expect(jsonl(files, 'weavejs/1.0.0/_agent/chunks.jsonl')[0].hierarchy).toEqual(['Setup'])
  })

  it('carries the page metadata on every record', async () => {
    const page = createPage({
      relative: 'setup.adoc',
      title: 'Setup',
      html,
      attributes: { 'page-kind': 'guide', 'page-since': '5.2', 'page-deprecated': '' },
    })
    const records = await chunks(page)
    expect(records.length).toBeGreaterThan(1)
    for (const record of records) {
      expect(record).toMatchObject({ kind: 'guide', since: '5.2', deprecated: true })
    }
  })

  it('has null kind and since, and deprecated false, when the page declares nothing', async () => {
    const [record] = await chunks(createPage({ relative: 'setup.adoc', title: 'Setup', html }))
    expect(record).toMatchObject({ kind: null, since: null, deprecated: false })
  })

  it('skips a heading that is directly followed by another heading', async () => {
    const page = createPage({
      relative: 'a.adoc',
      title: 'A',
      html: '<h2 id="empty">Empty</h2><h2 id="full">Full</h2><p>Text</p>',
    })
    expect((await chunks(page)).map((r) => r.heading)).toEqual(['Full'])
  })

  it('links to another page of the version by its absolute rendition URL, never a relative path', async () => {
    const other = createPage({ relative: 'other.adoc', title: 'Other' })
    const records = await chunks(createPage({ relative: 'setup.adoc', title: 'Setup', html }), { more: [other] })
    const options = records.find((r) => r.heading === 'Options')
    expect(options.content).toContain('[Other](https://docs.example.com/weavejs/1.0.0/_agent/pages/main/other.md)')
  })

  it('has no lines at all when no page has content', async () => {
    const { files } = await run({ pages: [createPage({ relative: 'a.adoc', title: 'A', html: '' })] })
    expect(files.get('weavejs/1.0.0/_agent/chunks.jsonl')).toBe('')
  })

  it('ends every line with a newline and parses as JSON', async () => {
    const { files } = await run({ pages: [createPage({ relative: 'setup.adoc', title: 'Setup', html })] })
    const text = files.get('weavejs/1.0.0/_agent/chunks.jsonl')
    expect(text.endsWith('\n')).toBe(true)
    for (const line of text.trimEnd().split('\n')) expect(() => JSON.parse(line)).not.toThrow()
  })
})

describe('registerAgentDocs: manifest.json', () => {
  const manifest = async (pages, extra = {}) => {
    const { files } = await run({ pages, ...extra })
    return json(files, 'weavejs/1.0.0/_agent/manifest.json')
  }

  it('describes a fully described page', async () => {
    const page = createPage({
      relative: 'guides/foo.adoc',
      title: 'Foo',
      attributes: {
        'page-kind': 'guide',
        'page-since': '5.2',
        'page-symbols': 'Foo, bar',
        description: 'Explains Foo.',
      },
    })
    const result = await manifest([page], { siteUrl: 'https://docs.example.com' })
    expect(result).toMatchObject({ schemaVersion: 1, component: 'weavejs', version: '1.0.0', prerelease: false })
    expect(result.pages).toEqual([
      {
        id: 'main:guides/foo.adoc',
        title: 'Foo',
        module: 'main',
        kind: 'guide',
        since: '5.2',
        deprecated: false,
        deprecatedReason: null,
        replacedBy: null,
        symbols: ['Foo', 'bar'],
        description: 'Explains Foo.',
        url: 'https://docs.example.com/weavejs/1.0.0/main/guides/foo/',
        markdown: 'https://docs.example.com/weavejs/1.0.0/_agent/pages/main/guides/foo.md',
      },
    ])
  })

  it('uses null, false and [] for everything a page leaves unset', async () => {
    const [entry] = (await manifest([createPage({ relative: 'a.adoc', title: 'A' })])).pages
    expect(entry).toMatchObject({
      kind: null,
      since: null,
      deprecated: false,
      deprecatedReason: null,
      replacedBy: null,
      symbols: [],
      description: null,
    })
  })

  it('describes a deprecated page with its reason and the URL of its replacement', async () => {
    const streaming = createPage({ relative: 'guides/streaming.adoc', title: 'Streaming' })
    const old = createPage({
      relative: 'guides/old.adoc',
      title: 'Old',
      attributes: { 'page-deprecated': 'Superseded', 'page-replaced-by': 'main:guides/streaming.adoc' },
    })
    const entry = (await manifest([old, streaming], { siteUrl: 'https://docs.example.com' })).pages.find(
      (p) => p.id === 'main:guides/old.adoc'
    )
    expect(entry).toMatchObject({
      deprecated: true,
      deprecatedReason: 'Superseded',
      replacedBy: 'https://docs.example.com/weavejs/1.0.0/main/guides/streaming/',
    })
  })

  it('orders entries by id whatever order the pages are discovered in', async () => {
    const pages = ['z.adoc', 'guides/b.adoc', 'a.adoc', 'guides/a.adoc'].map((relative) => guide(relative))
    expect((await manifest(pages)).pages.map((p) => p.id)).toEqual([
      'main:a.adoc',
      'main:guides/a.adoc',
      'main:guides/b.adoc',
      'main:z.adoc',
    ])
    expect((await manifest([...pages].reverse())).pages.map((p) => p.id)).toEqual([
      'main:a.adoc',
      'main:guides/a.adoc',
      'main:guides/b.adoc',
      'main:z.adoc',
    ])
  })

  it('reports prerelease for a prerelease version', async () => {
    const components = [createComponent('weavejs', [{ version: 'prerelease', prerelease: true }])]
    const { files } = await run({ components, pages: [guide('a.adoc', { version: 'prerelease' })] })
    expect(json(files, 'weavejs/prerelease/_agent/manifest.json').prerelease).toBe(true)
  })

  it('writes URLs with the site path when site.url is only a path, and raw paths without a site URL', async () => {
    const page = createPage({ relative: 'a.adoc', title: 'A' })
    const withPath = (await manifest([page], { siteUrl: '/docouture' })).pages[0]
    expect(withPath.url).toBe('/docouture/weavejs/1.0.0/main/a/')
    expect(withPath.markdown).toBe('/docouture/weavejs/1.0.0/_agent/pages/main/a.md')
    const bare = (await manifest([page])).pages[0]
    expect(bare.url).toBe('/weavejs/1.0.0/main/a/')
    expect(bare.markdown).toBe('/weavejs/1.0.0/_agent/pages/main/a.md')
  })
})

describe('registerAgentDocs: versions.json', () => {
  const versions = async (opts) => json((await run(opts)).files, '_agent/versions.json')

  const releaseAndPrerelease = () => ({
    components: [
      createComponent(
        'weavejs',
        [{ version: '1.2.0' }, { version: '1.1.0' }, { version: 'prerelease', prerelease: true }],
        'Weave.js'
      ),
    ],
    pages: [
      guide('a.adoc', { version: '1.2.0' }),
      guide('a.adoc', { version: '1.1.0' }),
      guide('a.adoc', { version: 'prerelease' }),
    ],
    siteUrl: 'https://docs.example.com',
  })

  it('lists every version newest first with the latest release flagged', async () => {
    const { components } = await versions(releaseAndPrerelease())
    expect(components.weavejs.title).toBe('Weave.js')
    expect(components.weavejs.latest).toBe('1.2.0')
    expect(components.weavejs.versions).toEqual([
      {
        version: '1.2.0',
        prerelease: false,
        latest: true,
        url: 'https://docs.example.com/weavejs/1.2.0/',
        llms: 'https://docs.example.com/weavejs/1.2.0/llms.txt',
        manifest: 'https://docs.example.com/weavejs/1.2.0/_agent/manifest.json',
      },
      {
        version: '1.1.0',
        prerelease: false,
        latest: false,
        url: 'https://docs.example.com/weavejs/1.1.0/',
        llms: 'https://docs.example.com/weavejs/1.1.0/llms.txt',
        manifest: 'https://docs.example.com/weavejs/1.1.0/_agent/manifest.json',
      },
      {
        version: 'prerelease',
        prerelease: true,
        latest: false,
        url: 'https://docs.example.com/weavejs/prerelease/',
        llms: 'https://docs.example.com/weavejs/prerelease/llms.txt',
        manifest: 'https://docs.example.com/weavejs/prerelease/_agent/manifest.json',
      },
    ])
    expect(await versions(releaseAndPrerelease())).toMatchObject({ schemaVersion: 1 })
  })

  it('flags a prerelease-only component as its own latest', async () => {
    const { components } = await versions({
      components: [createComponent('weavejs', [{ version: 'prerelease', prerelease: true }])],
      pages: [guide('a.adoc', { version: 'prerelease' })],
    })
    expect(components.weavejs.latest).toBe('prerelease')
    expect(components.weavejs.versions).toHaveLength(1)
    expect(components.weavejs.versions[0]).toMatchObject({ latest: true, prerelease: true })
  })

  it('adds the alias URL to the latest entry only, when the latest copy is published', async () => {
    const { components } = await versions({
      ...releaseAndPrerelease(),
      config: { duplicateLatestVersion: true },
    })
    const [latest, ...rest] = components.weavejs.versions
    expect(latest.alias).toBe('https://docs.example.com/weavejs/latest/')
    expect(rest.some((entry) => 'alias' in entry)).toBe(false)
  })

  it('uses /latest/ for the ROOT component alias', async () => {
    const { components } = await versions({
      components: [createComponent('ROOT', [{ version: '1.2.0' }])],
      pages: [guide('a.adoc', { component: 'ROOT', version: '1.2.0' })],
      config: { duplicateLatestVersion: true },
    })
    expect(components.ROOT.versions[0].alias).toBe('/latest/')
  })

  it('has no alias when the option is off or the latest is a prerelease', async () => {
    const off = await versions(releaseAndPrerelease())
    expect(off.components.weavejs.versions.some((entry) => 'alias' in entry)).toBe(false)
    const prerelease = await versions({
      components: [createComponent('weavejs', [{ version: 'prerelease', prerelease: true }])],
      pages: [guide('a.adoc', { version: 'prerelease' })],
      config: { duplicateLatestVersion: true },
    })
    expect(prerelease.components.weavejs.versions[0]).not.toHaveProperty('alias')
  })

  it('leaves out a version that published nothing, and names a null latest when it was the latest', async () => {
    const { components } = await versions({
      components: [createComponent('weavejs', [{ version: '2.0.0' }, { version: '1.0.0' }])],
      pages: [guide('a.adoc', { version: '1.0.0' })],
    })
    expect(components.weavejs.latest).toBeNull()
    expect(components.weavejs.versions.map((v) => v.version)).toEqual(['1.0.0'])
  })

  it('has one entry per component, and omits a component that published nothing', async () => {
    const { components } = await versions({
      components: [
        createComponent('weavejs', [{ version: '1.0.0' }]),
        createComponent('sdk', [{ version: '2.0.0' }]),
        createComponent('empty', [{ version: '3.0.0' }]),
      ],
      pages: [guide('a.adoc'), guide('b.adoc', { component: 'sdk', version: '2.0.0' })],
    })
    expect(Object.keys(components)).toEqual(['weavejs', 'sdk'])
  })

  it('writes an empty version string for a versionless component', async () => {
    const { components } = await versions({
      components: [createComponent('ROOT', [{ version: '' }])],
      pages: [guide('a.adoc', { component: 'ROOT', version: '', url: '/main/a/' })],
    })
    expect(components.ROOT.versions[0]).toMatchObject({ version: '', url: '/', manifest: '/_agent/manifest.json' })
  })
})

describe('registerAgentDocs: metadata validation', () => {
  const unknownKind = () => guide('foo.adoc', { attributes: { 'page-kind': 'howto' } })

  it('logs an error for an unknown kind naming the version and the page, and publishes the kind as unset', async () => {
    const { files, logger } = await run({ pages: [unknownKind()] })
    expect(logger.error).toHaveBeenCalledTimes(1)
    const [format, where, message] = logger.error.mock.calls[0]
    expect(format).toContain('%s')
    expect(where).toBe('weavejs@1.0.0')
    expect(message).toContain('main:foo.adoc')
    expect(message).toContain("'howto'")
    expect(json(files, 'weavejs/1.0.0/_agent/manifest.json').pages[0].kind).toBeNull()
    expect(jsonl(files, 'weavejs/1.0.0/_agent/chunks.jsonl')[0].kind).toBeNull()
  })

  it('reports nothing for a page that declares no metadata', async () => {
    const { logger } = await run({ pages: [guide('a.adoc')] })
    expect(logger.error).not.toHaveBeenCalled()
  })

  it('accepts a kind that only another version of the component declared', async () => {
    const components = [createComponent('weavejs', [{ version: '2.0.0' }, { version: '1.0.0' }])]
    const { logger, files } = await run({
      components,
      pages: [
        guide('a.adoc', { version: '1.0.0', attributes: { 'page-kind': 'api' } }),
        guide('a.adoc', { version: '2.0.0' }),
      ],
      aggregate: [{ name: 'weavejs', version: '2.0.0', agent: { kinds: ['api'] } }],
    })
    expect(logger.error).not.toHaveBeenCalled()
    expect(json(files, 'weavejs/1.0.0/_agent/manifest.json').pages[0].kind).toBe('api')
  })

  it('logs an error for a malformed agent.kinds declaration and keeps the default kinds', async () => {
    const { logger } = await run({
      pages: [guide('a.adoc', { attributes: { 'page-kind': 'guide' } })],
      aggregate: [{ name: 'weavejs', version: '1.0.0', agent: { kinds: 'api' } }],
    })
    expect(logger.error).toHaveBeenCalledTimes(1)
    expect(logger.error.mock.calls[0][0]).toContain('agent.kinds')
    expect(logger.error.mock.calls[0][0]).toContain('weavejs@1.0.0')
  })

  it('reports an unresolvable replacement and publishes it as unset', async () => {
    const { logger, files } = await run({
      pages: [guide('old.adoc', { attributes: { 'page-deprecated': '', 'page-replaced-by': 'main:missing.adoc' } })],
    })
    expect(logger.error).toHaveBeenCalledTimes(1)
    expect(json(files, 'weavejs/1.0.0/_agent/manifest.json').pages[0]).toMatchObject({
      deprecated: true,
      replacedBy: null,
    })
  })

  it('still builds every artifact when metadata is invalid (a lenient site)', async () => {
    const { files } = await run({ pages: [unknownKind()] })
    expect(files.has('weavejs/1.0.0/_agent/pages/main/foo.md')).toBe(true)
  })
})

describe('registerAgentDocs: reproducible output', () => {
  const catalog = () => {
    const streaming = createPage({
      relative: 'guides/streaming.adoc',
      title: 'Streaming',
      html: '<h2 id="a">A</h2><p>x</p>',
    })
    const old = createPage({
      relative: 'guides/old.adoc',
      title: 'Old',
      html: '<p><a href="../streaming/">S</a></p><h2 id="b">B</h2><p>y</p>',
      attributes: {
        'page-kind': 'guide',
        'page-since': '1.0',
        'page-deprecated': 'Old',
        'page-replaced-by': 'main:guides/streaming.adoc',
        'page-symbols': 'a, b',
      },
    })
    return {
      components: [createComponent('weavejs', [{ version: '1.2.0' }, { version: 'prerelease', prerelease: true }])],
      pages: [streaming, old, guide('z.adoc', { version: 'prerelease' })].map((page) =>
        page.src.version === 'prerelease'
          ? page
          : { ...page, src: { ...page.src, version: '1.2.0' }, pub: { url: page.pub.url.replace('1.0.0', '1.2.0') } }
      ),
      siteUrl: 'https://docs.example.com',
      config: { duplicateLatestVersion: true },
    }
  }

  it('publishes byte-identical files across two builds of the same content', async () => {
    const first = (await run(catalog())).files
    const second = (await run(catalog())).files
    expect([...first.keys()]).toEqual([...second.keys()])
    for (const [path, text] of first) expect(second.get(path)).toBe(text)
  })

  it('contains no timestamp-like or machine-specific value', async () => {
    const { files } = await run(catalog())
    for (const text of files.values()) {
      expect(text).not.toMatch(/\b20\d\d-\d\d-\d\dT\d\d:\d\d/)
      expect(text).not.toContain(process.cwd())
    }
  })

  it('emits object keys in a fixed order', async () => {
    const { files } = await run(catalog())
    const entry = json(files, 'weavejs/1.2.0/_agent/manifest.json').pages[0]
    expect(Object.keys(entry)).toEqual([
      'id',
      'title',
      'module',
      'kind',
      'since',
      'deprecated',
      'deprecatedReason',
      'replacedBy',
      'symbols',
      'description',
      'url',
      'markdown',
    ])
    expect(Object.keys(jsonl(files, 'weavejs/1.2.0/_agent/chunks.jsonl')[0])).toEqual([
      'id',
      'page',
      'title',
      'module',
      'kind',
      'since',
      'deprecated',
      'hierarchy',
      'heading',
      'level',
      'url',
      'content',
    ])
  })
})
