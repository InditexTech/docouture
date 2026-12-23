// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

import { describe, expect, it } from 'vitest'

const { DEFAULT_KINDS, collectAllowedKinds, readPageMetadata, validatePageMetadata } = require('./page-metadata')

function createPage({ module: mod = 'main', relative = 'guides/foo.adoc', attributes = {}, version = '1.0.0' } = {}) {
  return {
    out: true,
    src: { component: 'weavejs', version, module: mod, relative },
    pub: { url: `/weavejs/${version}/${mod}/${relative.replace(/\.adoc$/, '')}/` },
    asciidoc: { doctitle: 'Title', attributes },
  }
}

// Same resolution rules as Antora's resolvePage for a page ID: an optional
// `module:` prefix (defaulting to the caller's module), the rest the path.
function createContentCatalog(pages) {
  return {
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

describe('readPageMetadata', () => {
  it('reports nothing for a page that declares no metadata', () => {
    expect(readPageMetadata(createPage())).toEqual({
      kind: undefined,
      since: undefined,
      deprecated: false,
      deprecatedReason: null,
      replacedBy: undefined,
      symbols: [],
    })
  })

  it('reads kind, since and replaced-by as authored', () => {
    const page = createPage({
      attributes: { 'page-kind': 'guide', 'page-since': '5.2', 'page-replaced-by': 'main:guides/new.adoc' },
    })
    expect(readPageMetadata(page)).toMatchObject({
      kind: 'guide',
      since: '5.2',
      replacedBy: 'main:guides/new.adoc',
    })
  })

  it('treats a bare :page-deprecated: (empty value) as deprecated with no reason', () => {
    expect(readPageMetadata(createPage({ attributes: { 'page-deprecated': '' } }))).toMatchObject({
      deprecated: true,
      deprecatedReason: null,
    })
  })

  it('takes the value as the reason, collapsing runs of whitespace', () => {
    const page = createPage({ attributes: { 'page-deprecated': 'Superseded   by the\n streaming  API ' } })
    expect(readPageMetadata(page)).toMatchObject({
      deprecated: true,
      deprecatedReason: 'Superseded by the streaming API',
    })
  })

  it('does not treat an unset attribute as deprecated', () => {
    expect(readPageMetadata(createPage({ attributes: {} })).deprecated).toBe(false)
    expect(readPageMetadata(createPage({ attributes: { 'page-deprecated': false } })).deprecated).toBe(false)
    expect(readPageMetadata(createPage({ attributes: { 'page-deprecated': undefined } })).deprecated).toBe(false)
  })

  it('splits symbols on commas, trims them, keeps case, and de-duplicates in first-seen order', () => {
    const page = createPage({ attributes: { 'page-symbols': 'WeaveStore, createNode,  WeaveStore, , ,x' } })
    expect(readPageMetadata(page).symbols).toEqual(['WeaveStore', 'createNode', 'x'])
  })

  it('gives an empty list for an empty or absent :page-symbols:', () => {
    expect(readPageMetadata(createPage({ attributes: { 'page-symbols': '' } })).symbols).toEqual([])
    expect(readPageMetadata(createPage()).symbols).toEqual([])
  })

  it('tolerates a page with no AsciiDoc metadata at all', () => {
    expect(readPageMetadata({ src: {}, pub: {} }).symbols).toEqual([])
  })
})

describe('validatePageMetadata', () => {
  const run = (attributes, extraPages = []) => {
    const page = createPage({ attributes })
    return validatePageMetadata(page, {
      allowedKinds: DEFAULT_KINDS,
      contentCatalog: createContentCatalog([page, ...extraPages]),
    })
  }

  it('reports nothing and returns unset metadata for a page without attributes', () => {
    const { metadata, problems } = run({})
    expect(problems).toEqual([])
    expect(metadata).toEqual({
      kind: null,
      since: null,
      deprecated: false,
      deprecatedReason: null,
      replacedByPage: null,
      symbols: [],
    })
  })

  it('accepts every default kind', () => {
    for (const kind of DEFAULT_KINDS) {
      const { metadata, problems } = run({ 'page-kind': kind })
      expect(problems).toEqual([])
      expect(metadata.kind).toBe(kind)
    }
  })

  it('reports an unknown kind naming the page, the value and the allowed kinds, and unsets it', () => {
    const { metadata, problems } = run({ 'page-kind': 'howto' })
    expect(metadata.kind).toBeNull()
    expect(problems).toHaveLength(1)
    expect(problems[0].attribute).toBe('page-kind')
    expect(problems[0].value).toBe('howto')
    expect(problems[0].message).toContain('main:guides/foo.adoc')
    expect(problems[0].message).toContain("'howto'")
    expect(problems[0].message).toContain(DEFAULT_KINDS.join(', '))
  })

  it('matches kinds exactly, case included', () => {
    expect(run({ 'page-kind': 'Guide' }).problems).toHaveLength(1)
  })

  it('reports an empty kind', () => {
    const { metadata, problems } = run({ 'page-kind': '' })
    expect(metadata.kind).toBeNull()
    expect(problems).toHaveLength(1)
    expect(problems[0].message).toContain('empty')
  })

  it('accepts since as <major>.<minor> or <major>.<minor>.<patch>', () => {
    expect(run({ 'page-since': '5.2' })).toMatchObject({ problems: [], metadata: { since: '5.2' } })
    expect(run({ 'page-since': '5.2.1' })).toMatchObject({ problems: [], metadata: { since: '5.2.1' } })
  })

  it('does not compare since with the versions the site publishes', () => {
    expect(run({ 'page-since': '4.0' }).problems).toEqual([])
  })

  it.each(['latest', '5', '5.2.1.1', 'v5.2', '5.x', ''])('reports since %j and unsets it', (value) => {
    const { metadata, problems } = run({ 'page-since': value })
    expect(metadata.since).toBeNull()
    expect(problems).toHaveLength(1)
    expect(problems[0].attribute).toBe('page-since')
  })

  it('accepts a replacement that resolves to another page of the same version, from the page own module', () => {
    const target = createPage({ relative: 'guides/streaming.adoc' })
    const { metadata, problems } = run({ 'page-deprecated': '', 'page-replaced-by': 'main:guides/streaming.adoc' }, [
      target,
    ])
    expect(problems).toEqual([])
    expect(metadata.replacedByPage).toBe(target)
  })

  it('resolves a replacement with no module prefix against the page own module', () => {
    const target = createPage({ relative: 'guides/streaming.adoc' })
    const { metadata, problems } = run({ 'page-deprecated': '', 'page-replaced-by': 'guides/streaming.adoc' }, [target])
    expect(problems).toEqual([])
    expect(metadata.replacedByPage).toBe(target)
  })

  it('reports a replacement that resolves to no page, naming the page and the target, and unsets it', () => {
    const { metadata, problems } = run({ 'page-deprecated': '', 'page-replaced-by': 'main:guides/missing.adoc' })
    expect(metadata.replacedByPage).toBeNull()
    expect(problems).toHaveLength(1)
    expect(problems[0].message).toContain('main:guides/foo.adoc')
    expect(problems[0].message).toContain('main:guides/missing.adoc')
  })

  it('reports an empty replacement as resolving to no page', () => {
    const { problems } = run({ 'page-deprecated': '', 'page-replaced-by': '' })
    expect(problems).toHaveLength(1)
  })

  it('reports a replacement on a page that is not deprecated, and unsets it', () => {
    const target = createPage({ relative: 'guides/streaming.adoc' })
    const { metadata, problems } = run({ 'page-replaced-by': 'main:guides/streaming.adoc' }, [target])
    expect(metadata.replacedByPage).toBeNull()
    expect(problems).toHaveLength(1)
    expect(problems[0].message).toContain('not deprecated')
  })

  it('reports a page that names itself as its replacement', () => {
    const { metadata, problems } = run({ 'page-deprecated': '', 'page-replaced-by': 'main:guides/foo.adoc' })
    expect(metadata.replacedByPage).toBeNull()
    expect(problems).toHaveLength(1)
    expect(problems[0].message).toContain('itself')
  })

  it('treats a resolver that throws as an unresolvable replacement', () => {
    const page = createPage({ attributes: { 'page-deprecated': '', 'page-replaced-by': '???' } })
    const contentCatalog = {
      resolvePage() {
        throw new Error('bad id')
      },
    }
    const { problems } = validatePageMetadata(page, { allowedKinds: DEFAULT_KINDS, contentCatalog })
    expect(problems).toHaveLength(1)
  })

  it('carries deprecation and symbols through unchanged', () => {
    const { metadata } = run({ 'page-deprecated': 'Old', 'page-symbols': 'A, B' })
    expect(metadata).toMatchObject({ deprecated: true, deprecatedReason: 'Old', symbols: ['A', 'B'] })
  })
})

describe('collectAllowedKinds', () => {
  it('is the default set when nothing is declared', () => {
    expect(collectAllowedKinds([])).toEqual({ allowedKinds: DEFAULT_KINDS, problems: [] })
    expect(collectAllowedKinds([{ where: 'weavejs@1.0.0', agent: {} }])).toEqual({
      allowedKinds: DEFAULT_KINDS,
      problems: [],
    })
  })

  it('adds the kinds declared by any version of the component', () => {
    const { allowedKinds, problems } = collectAllowedKinds([
      { where: 'weavejs@2.0.0', agent: { kinds: ['api', ' sdk '] } },
      { where: 'weavejs@1.0.0', agent: undefined },
    ])
    expect(problems).toEqual([])
    expect(allowedKinds).toEqual([...DEFAULT_KINDS, 'api', 'sdk'])
  })

  it('lists a kind once even when several versions declare it, or it is a default', () => {
    const { allowedKinds } = collectAllowedKinds([
      { where: 'weavejs@2.0.0', agent: { kinds: ['api', 'guide'] } },
      { where: 'weavejs@1.0.0', agent: { kinds: ['api'] } },
    ])
    expect(allowedKinds).toEqual([...DEFAULT_KINDS, 'api'])
  })

  it.each([['api'], [['api', '']], [['api', 3]], [{ a: 1 }], [null]])(
    'ignores a malformed declaration (%j) and reports it naming the version',
    (kinds) => {
      const { allowedKinds, problems } = collectAllowedKinds([{ where: 'weavejs@1.0.0', agent: { kinds } }])
      expect(allowedKinds).toEqual(DEFAULT_KINDS)
      expect(problems).toHaveLength(1)
      expect(problems[0]).toContain('weavejs@1.0.0')
    }
  )

  it('keeps the well-formed declarations when another one is malformed', () => {
    const { allowedKinds, problems } = collectAllowedKinds([
      { where: 'weavejs@2.0.0', agent: { kinds: 'api' } },
      { where: 'weavejs@1.0.0', agent: { kinds: ['sdk'] } },
    ])
    expect(allowedKinds).toEqual([...DEFAULT_KINDS, 'sdk'])
    expect(problems).toHaveLength(1)
  })
})
