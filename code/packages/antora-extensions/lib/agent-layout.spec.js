// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

import { describe, expect, it } from 'vitest'

const {
  AGENT_DIR,
  VERSIONS_OUT_PATH,
  chunksOutPath,
  createPublishedUrl,
  llmsOutPath,
  manifestOutPath,
  markdownRelative,
  pageId,
  renditionOutPath,
  versionPrefix,
} = require('./agent-layout')

const page = (module_, relative) => ({ src: { module: module_, relative } })

describe('versionPrefix', () => {
  it('has no component segment for ROOT', () => {
    expect(versionPrefix({ name: 'ROOT', version: '1.2.0' })).toBe('1.2.0/')
  })

  it('prefixes a named component with its name', () => {
    expect(versionPrefix({ name: 'sdk', version: '2.0.0' })).toBe('sdk/2.0.0/')
  })

  it('prefers the descriptor-declared version segment', () => {
    expect(versionPrefix({ name: 'sdk', version: '2.0.0', versionSegment: 'stable' })).toBe('sdk/stable/')
  })

  it('has no version segment for a versionless component', () => {
    expect(versionPrefix({ name: 'sdk', version: '' })).toBe('sdk/')
    expect(versionPrefix({ name: 'ROOT', version: '' })).toBe('')
  })
})

describe('page ids and rendition paths', () => {
  it('builds the id as <module>:<path inside pages/>', () => {
    expect(pageId(page('main', 'guides/foo.adoc'))).toBe('main:guides/foo.adoc')
  })

  it('replaces only the trailing .adoc extension with .md', () => {
    expect(markdownRelative(page('main', 'guides/foo.adoc'))).toBe('guides/foo.md')
    expect(markdownRelative(page('main', 'a.adoc.adoc'))).toBe('a.adoc.md')
  })

  it('places a nested page under _agent/pages/<module>/', () => {
    expect(renditionOutPath('1.2.0/', page('main', 'guides/foo.adoc'))).toBe('1.2.0/_agent/pages/main/guides/foo.md')
  })

  it('places a page of a versionless ROOT component under the site-root _agent/', () => {
    expect(renditionOutPath('', page('ROOT', 'index.adoc'))).toBe('_agent/pages/ROOT/index.md')
  })

  it('names the other per-version artifacts under the prefix', () => {
    expect(manifestOutPath('sdk/2.0.0/')).toBe('sdk/2.0.0/_agent/manifest.json')
    expect(chunksOutPath('sdk/2.0.0/')).toBe('sdk/2.0.0/_agent/chunks.jsonl')
    expect(llmsOutPath('sdk/2.0.0/')).toBe('sdk/2.0.0/llms.txt')
    expect(AGENT_DIR).toBe('_agent/')
    expect(VERSIONS_OUT_PATH).toBe('_agent/versions.json')
  })
})

describe('createPublishedUrl', () => {
  it('prefixes the base URL for a full site URL', () => {
    const url = createPublishedUrl('https://inditextech.github.io/docouture')
    expect(url('/prerelease/main/faq/')).toBe('https://inditextech.github.io/docouture/prerelease/main/faq/')
  })

  it('prefixes only the site path for a path-only site URL', () => {
    expect(createPublishedUrl('/docouture')('/prerelease/main/faq/')).toBe('/docouture/prerelease/main/faq/')
  })

  it('returns the raw published path when there is no site URL, or it is the root', () => {
    expect(createPublishedUrl(undefined)('/prerelease/main/faq/')).toBe('/prerelease/main/faq/')
    expect(createPublishedUrl('/')('/prerelease/main/faq/')).toBe('/prerelease/main/faq/')
    expect(createPublishedUrl('https://docs.example.com/')('/a/')).toBe('https://docs.example.com/a/')
  })
})
