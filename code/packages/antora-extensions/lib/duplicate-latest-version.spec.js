// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

import { describe, expect, it, vi } from 'vitest'

const registerDuplicateLatestVersion = require('./duplicate-latest-version')
const { latestAliasPrefix } = registerDuplicateLatestVersion

function createContext(logger = { warn: vi.fn(), info: vi.fn() }) {
  const listeners = {}
  return {
    logger,
    getLogger: () => logger,
    on(event, fn) {
      ;(listeners[event] ||= []).push(fn)
    },
    async emit(event, payload) {
      for (const fn of listeners[event] || []) await fn(payload)
    },
  }
}

function createFile(component, version, module_, relative, outPath, pubUrl, contents = 'CONTENTS') {
  return {
    src: { component, version, module: module_, family: 'page', relative },
    out: { path: outPath },
    pub: { url: pubUrl },
    contents,
  }
}

async function run(config, { components, files, siteFiles = [], logger } = {}) {
  const context = createContext(logger)
  registerDuplicateLatestVersion(context, config)

  const contentCatalog = {
    getComponents: () => components,
    getFiles: () => files,
  }
  // Like Antora's SiteCatalog: `getFiles()` is a snapshot of what was added so far.
  const added = []
  const siteCatalog = {
    addFile: (f) => added.push(f),
    getFiles: () => [...siteFiles, ...added],
  }

  await context.emit('pagesComposed', { contentCatalog, siteCatalog })
  return { added, logger: context.logger }
}

describe('registerDuplicateLatestVersion', () => {
  it('does nothing when duplicateLatestVersion is not set', async () => {
    const { added } = await run(undefined, {
      components: [{ name: 'weavejs', latest: { version: 'stable', prerelease: false } }],
      files: [
        createFile(
          'weavejs',
          'stable',
          'main',
          'quickstart.adoc',
          'weavejs/stable/main/quickstart/index.html',
          '/weavejs/stable/main/quickstart/'
        ),
      ],
    })
    expect(added).toHaveLength(0)
  })

  it('duplicates every real file of the latest (non-prerelease) version under /latest/…', async () => {
    const { added } = await run(
      { duplicateLatestVersion: true },
      {
        components: [{ name: 'weavejs', latest: { version: 'stable', prerelease: false } }],
        files: [
          createFile(
            'weavejs',
            'stable',
            'main',
            'quickstart.adoc',
            'weavejs/stable/main/quickstart/index.html',
            '/weavejs/stable/main/quickstart/'
          ),
          createFile(
            'weavejs',
            'stable',
            'main',
            'index.adoc',
            'weavejs/stable/main/index.html',
            '/weavejs/stable/main/'
          ),
          // a different version's own file must never be touched
          createFile(
            'weavejs',
            'prerelease',
            'main',
            'quickstart.adoc',
            'weavejs/prerelease/main/quickstart/index.html',
            '/weavejs/prerelease/main/quickstart/'
          ),
        ],
      }
    )

    expect(added).toHaveLength(2)
    expect(added.map((f) => f.out.path)).toEqual(
      expect.arrayContaining(['weavejs/latest/main/quickstart/index.html', 'weavejs/latest/main/index.html'])
    )
    expect(added.map((f) => f.pub.url)).toEqual(
      expect.arrayContaining(['/weavejs/latest/main/quickstart/', '/weavejs/latest/main/'])
    )
    // contents are carried over verbatim — no HTML rewriting needed, since
    // the UI's relativize helper computes hrefs from directory depth alone.
    expect(added.every((f) => f.contents === 'CONTENTS')).toBe(true)
  })

  it('handles the ROOT component (no component URL segment)', async () => {
    const { added } = await run(
      { duplicateLatestVersion: true },
      {
        components: [{ name: 'ROOT', latest: { version: 'stable', prerelease: false } }],
        files: [createFile('ROOT', 'stable', 'ROOT', 'index.adoc', 'stable/index.html', '/stable/')],
      }
    )

    expect(added).toHaveLength(1)
    expect(added[0].out.path).toBe('latest/index.html')
    expect(added[0].pub.url).toBe('/latest/')
  })

  it('does nothing for a component with no non-prerelease version yet', async () => {
    const { added, logger } = await run(
      { duplicateLatestVersion: true },
      {
        components: [{ name: 'weavejs', latest: { version: 'prerelease', prerelease: true } }],
        files: [
          createFile(
            'weavejs',
            'prerelease',
            'main',
            'quickstart.adoc',
            'weavejs/prerelease/main/quickstart/index.html',
            '/weavejs/prerelease/main/quickstart/'
          ),
        ],
      }
    )

    expect(added).toHaveLength(0)
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it('does nothing when the latest version already IS the alias segment', async () => {
    const { added } = await run(
      { duplicateLatestVersion: true },
      {
        components: [{ name: 'weavejs', latest: { version: 'latest', prerelease: false } }],
        files: [
          createFile(
            'weavejs',
            'latest',
            'main',
            'quickstart.adoc',
            'weavejs/latest/main/quickstart/index.html',
            '/weavejs/latest/main/quickstart/'
          ),
        ],
      }
    )

    expect(added).toHaveLength(0)
  })

  it('duplicates each component independently across a multi-component catalog', async () => {
    const { added } = await run(
      { duplicateLatestVersion: true },
      {
        components: [
          { name: 'weavejs', latest: { version: 'stable', prerelease: false } },
          { name: 'other-lib', latest: { version: '2.0.0', prerelease: false } },
        ],
        files: [
          createFile(
            'weavejs',
            'stable',
            'main',
            'quickstart.adoc',
            'weavejs/stable/main/quickstart/index.html',
            '/weavejs/stable/main/quickstart/'
          ),
          createFile(
            'other-lib',
            '2.0.0',
            'main',
            'quickstart.adoc',
            'other-lib/2.0.0/main/quickstart/index.html',
            '/other-lib/2.0.0/main/quickstart/'
          ),
        ],
      }
    )

    expect(added).toHaveLength(2)
    expect(added.map((f) => f.out.path)).toEqual(
      expect.arrayContaining([
        'weavejs/latest/main/quickstart/index.html',
        'other-lib/latest/main/quickstart/index.html',
      ])
    )
  })

  it('does nothing, and does not warn, for a versionless latest (no version segment to swap)', async () => {
    const { added, logger } = await run(
      { duplicateLatestVersion: true },
      {
        components: [{ name: 'weavejs', latest: { version: '', prerelease: false } }],
        files: [
          createFile(
            'weavejs',
            '',
            'main',
            'quickstart.adoc',
            'weavejs/main/quickstart/index.html',
            '/weavejs/main/quickstart/'
          ),
        ],
      }
    )

    expect(added).toHaveLength(0)
    expect(logger.warn).not.toHaveBeenCalled()
  })
})

// What llms-txt.js and agent-docs.js publish straight into siteCatalog (no `src`).
function siteFile(outPath, contents = 'GENERATED ' + outPath) {
  return { out: { path: outPath }, pub: { url: '/' + outPath }, contents: Buffer.from(contents) }
}

describe('registerDuplicateLatestVersion generated files', () => {
  const ON = { duplicateLatestVersion: true }
  const rootRelease = { name: 'ROOT', latest: { version: '1.2.0', prerelease: false } }

  const generated = (prefix) => [
    siteFile(prefix + 'llms.txt'),
    siteFile(prefix + 'llms-full.txt'),
    siteFile(prefix + '_agent/manifest.json', '{"url":"https://docs.example.com/' + prefix + 'main/a/"}'),
    siteFile(prefix + '_agent/chunks.jsonl'),
    siteFile(prefix + '_agent/pages/main/a.md', '[B](b.md)'),
  ]
  const pathsOf = (added) => added.map((f) => f.out.path).sort()

  it('also copies the latest version llms pair and every _agent file under latest/, at the same relative path', async () => {
    const { added } = await run(ON, { components: [rootRelease], files: [], siteFiles: generated('1.2.0/') })
    expect(pathsOf(added)).toEqual([
      'latest/_agent/chunks.jsonl',
      'latest/_agent/manifest.json',
      'latest/_agent/pages/main/a.md',
      'latest/llms-full.txt',
      'latest/llms.txt',
    ])
    expect(added.every((f) => f.pub.url === '/' + f.out.path)).toBe(true)
  })

  it('copies byte for byte, without rewriting the URLs inside', async () => {
    const { added } = await run(ON, { components: [rootRelease], files: [], siteFiles: generated('1.2.0/') })
    const manifest = added.find((f) => f.out.path === 'latest/_agent/manifest.json')
    expect(manifest.contents.toString()).toBe('{"url":"https://docs.example.com/1.2.0/main/a/"}')
    const rendition = added.find((f) => f.out.path === 'latest/_agent/pages/main/a.md')
    expect(rendition.contents.toString()).toBe('[B](b.md)')
  })

  it('uses <component>/latest/ for a named component', async () => {
    const { added } = await run(ON, {
      components: [{ name: 'sdk', latest: { version: '2.0.0', prerelease: false } }],
      files: [],
      siteFiles: generated('sdk/2.0.0/'),
    })
    expect(pathsOf(added)).toContain('sdk/latest/llms.txt')
    expect(pathsOf(added)).toContain('sdk/latest/_agent/manifest.json')
    expect(added).toHaveLength(5)
  })

  it('copies the generated files along with the pages of the same version', async () => {
    const page = createFile('ROOT', '1.2.0', 'main', 'a.adoc', '1.2.0/main/a/index.html', '/1.2.0/main/a/')
    const { added } = await run(ON, { components: [rootRelease], files: [page], siteFiles: generated('1.2.0/') })
    expect(pathsOf(added)).toContain('latest/main/a/index.html')
    expect(added).toHaveLength(6)
  })

  it('copies only the llms pair when agent documentation is off (no _agent files exist)', async () => {
    const { added } = await run(ON, {
      components: [rootRelease],
      files: [],
      siteFiles: [siteFile('1.2.0/llms.txt'), siteFile('1.2.0/llms-full.txt')],
    })
    expect(pathsOf(added)).toEqual(['latest/llms-full.txt', 'latest/llms.txt'])
  })

  it('does not copy redirect stubs or other files under the version prefix', async () => {
    const { added } = await run(ON, {
      components: [rootRelease],
      files: [],
      siteFiles: [
        siteFile('1.2.0/old/page/index.html', '<meta http-equiv="refresh">'),
        siteFile('1.2.0/llms.txt.bak'),
        siteFile('1.2.0/_agentish/x.json'),
        siteFile('1.2.0/sub/llms.txt'),
        siteFile('1.2.0/llms.txt'),
      ],
    })
    expect(pathsOf(added)).toEqual(['latest/llms.txt'])
  })

  it('does not copy another version, the site root files or the site-wide versions.json', async () => {
    const { added } = await run(ON, {
      components: [rootRelease],
      files: [],
      siteFiles: [
        ...generated('1.1.0/'),
        ...generated('prerelease/'),
        siteFile('llms.txt'),
        siteFile('llms-full.txt'),
        siteFile('_agent/versions.json'),
        siteFile('sdk/1.2.0/llms.txt'),
      ],
    })
    expect(added).toHaveLength(0)
  })

  it('copies nothing for a prerelease-only component', async () => {
    const { added } = await run(ON, {
      components: [{ name: 'ROOT', latest: { version: 'prerelease', prerelease: true } }],
      files: [],
      siteFiles: generated('prerelease/'),
    })
    expect(added).toHaveLength(0)
  })

  it('copies nothing when the option is off', async () => {
    const { added } = await run(undefined, { components: [rootRelease], files: [], siteFiles: generated('1.2.0/') })
    expect(added).toHaveLength(0)
  })

  it('copies nothing when the latest version is already named latest', async () => {
    const { added } = await run(ON, {
      components: [{ name: 'ROOT', latest: { version: 'latest', prerelease: false } }],
      files: [],
      siteFiles: generated('latest/'),
    })
    expect(added).toHaveLength(0)
  })

  it('does not warn for generated files', async () => {
    const { logger } = await run(ON, { components: [rootRelease], files: [], siteFiles: generated('1.2.0/') })
    expect(logger.warn).not.toHaveBeenCalled()
  })
})

describe('latestAliasPrefix', () => {
  const on = { duplicateLatestVersion: true }
  const release = (name, version = '1.2.0') => ({ name, latest: { version, prerelease: false } })

  it('is `latest/` for the ROOT component and `<component>/latest/` otherwise', () => {
    expect(latestAliasPrefix(release('ROOT'), on)).toBe('latest/')
    expect(latestAliasPrefix(release('sdk', '2.0.0'), on)).toBe('sdk/latest/')
  })

  it('is undefined when the option is off or absent', () => {
    expect(latestAliasPrefix(release('ROOT'), undefined)).toBeUndefined()
    expect(latestAliasPrefix(release('ROOT'), {})).toBeUndefined()
    expect(latestAliasPrefix(release('ROOT'), { duplicateLatestVersion: false })).toBeUndefined()
  })

  it('is undefined when the latest version is a prerelease', () => {
    expect(latestAliasPrefix({ name: 'ROOT', latest: { version: 'prerelease', prerelease: true } }, on)).toBeUndefined()
  })

  it('is undefined when the latest version is already named `latest`', () => {
    expect(latestAliasPrefix(release('ROOT', 'latest'), on)).toBeUndefined()
  })

  it('is undefined for a versionless latest, or a component with no latest', () => {
    expect(latestAliasPrefix(release('ROOT', ''), on)).toBeUndefined()
    expect(latestAliasPrefix({ name: 'ROOT' }, on)).toBeUndefined()
  })
})

describe('latestAliasPrefix with the object form', () => {
  const release = { name: 'ROOT', latest: { version: '1.2.0', prerelease: false } }

  it('still publishes the alias for `{ sitemap: true }` and `{ sitemap: false }`', () => {
    expect(latestAliasPrefix(release, { duplicateLatestVersion: { sitemap: true } })).toBe('latest/')
    expect(latestAliasPrefix(release, { duplicateLatestVersion: { sitemap: false } })).toBe('latest/')
  })
})

describe('registerDuplicateLatestVersion sitemap entries', () => {
  const SITE_URL = 'https://docs.example.com'
  const url = (path, lastmod = '2026-01-01T00:00:00.000Z') =>
    `<url>\n<loc>${SITE_URL}${path}</loc>\n<lastmod>${lastmod}</lastmod>\n</url>`
  const urlset = (...entries) =>
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`
  const sitemapFile = (outPath, xml) => ({ out: { path: outPath }, contents: Buffer.from(xml) })
  const release = (name, version = '5.13') => ({ name, latest: { version, prerelease: false } })

  async function runSitemap(config, { components, sitemaps, siteUrl = SITE_URL, logger }) {
    const context = createContext(logger)
    registerDuplicateLatestVersion(context, config)
    const contentCatalog = { getComponents: () => components, getFiles: () => [] }
    const siteCatalog = { addFile: () => {}, getFiles: () => sitemaps }
    await context.emit('siteMapped', { playbook: { site: { url: siteUrl } }, contentCatalog, siteCatalog })
    return { logger: context.logger }
  }

  const text = (file) => String(file.contents)

  it('does not touch the sitemap with `true` or `{ sitemap: false }`', async () => {
    for (const duplicateLatestVersion of [true, { sitemap: false }]) {
      const sitemap = sitemapFile('sitemap.xml', urlset(url('/5.13/a/')))
      const before = text(sitemap)
      await runSitemap({ duplicateLatestVersion }, { components: [release('ROOT')], sitemaps: [sitemap] })
      expect(text(sitemap)).toBe(before)
    }
  })

  it('lists an alias entry per page of the latest version in a single-component sitemap.xml', async () => {
    const sitemap = sitemapFile(
      'sitemap.xml',
      urlset(url('/5.13/a/', '2026-02-02T00:00:00.000Z'), url('/5.13/b/'), url('/5.12/a/'))
    )
    await runSitemap(
      { duplicateLatestVersion: { sitemap: true } },
      { components: [release('ROOT')], sitemaps: [sitemap] }
    )

    const xml = text(sitemap)
    expect(xml).toContain(url('/latest/a/', '2026-02-02T00:00:00.000Z'))
    expect(xml).toContain(url('/latest/b/'))
    expect(xml).not.toContain('/latest/5.12')
    expect(xml.match(/<loc>/g)).toHaveLength(5)
    expect(xml.trimEnd().endsWith('</urlset>')).toBe(true)
  })

  it('uses the component segment for a non-ROOT component', async () => {
    const sitemap = sitemapFile('sitemap.xml', urlset(url('/weavejs/5.13/main/a/')))
    await runSitemap(
      { duplicateLatestVersion: { sitemap: true } },
      { components: [release('weavejs')], sitemaps: [sitemap] }
    )
    expect(text(sitemap)).toContain(`<loc>${SITE_URL}/weavejs/latest/main/a/</loc>`)
  })

  it('writes to each component sitemap and leaves the sitemap.xml index alone', async () => {
    const index = sitemapFile(
      'sitemap.xml',
      `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<sitemap>\n<loc>${SITE_URL}/sitemap-ROOT.xml</loc>\n</sitemap>\n</sitemapindex>\n`
    )
    const indexBefore = text(index)
    const root = sitemapFile('sitemap-ROOT.xml', urlset(url('/5.13/')))
    const weave = sitemapFile('sitemap-weavejs.xml', urlset(url('/weavejs/5.13/main/')))
    const sitemaps = [index, root, weave]
    await runSitemap(
      { duplicateLatestVersion: { sitemap: true } },
      { components: [release('ROOT'), release('weavejs')], sitemaps }
    )

    expect(text(root)).toContain(`<loc>${SITE_URL}/latest/</loc>`)
    expect(text(weave)).toContain(`<loc>${SITE_URL}/weavejs/latest/main/</loc>`)
    expect(text(index)).toBe(indexBefore)
    expect(sitemaps).toHaveLength(3)
  })

  it('does nothing for a prerelease-only component', async () => {
    const sitemap = sitemapFile('sitemap.xml', urlset(url('/prerelease/a/')))
    const before = text(sitemap)
    await runSitemap(
      { duplicateLatestVersion: { sitemap: true } },
      { components: [{ name: 'ROOT', latest: { version: 'prerelease', prerelease: true } }], sitemaps: [sitemap] }
    )
    expect(text(sitemap)).toBe(before)
  })

  it('does nothing without an absolute site URL or without a sitemap file', async () => {
    const sitemap = sitemapFile('sitemap.xml', urlset(url('/5.13/a/')))
    const before = text(sitemap)
    for (const siteUrl of [null, '/docs']) {
      await runSitemap(
        { duplicateLatestVersion: { sitemap: true } },
        { components: [release('ROOT')], sitemaps: [sitemap], siteUrl }
      )
    }
    expect(text(sitemap)).toBe(before)
    await expect(
      runSitemap({ duplicateLatestVersion: { sitemap: true } }, { components: [release('ROOT')], sitemaps: [] })
    ).resolves.toBeDefined()
  })

  it('warns and skips when the sitemap has no closing </urlset>', async () => {
    const sitemap = sitemapFile('sitemap.xml', '<urlset>' + url('/5.13/a/'))
    const { logger } = await runSitemap(
      { duplicateLatestVersion: { sitemap: true } },
      { components: [release('ROOT')], sitemaps: [sitemap] }
    )
    expect(logger.warn).toHaveBeenCalled()
    expect(text(sitemap)).not.toContain('/latest/')
  })
})
