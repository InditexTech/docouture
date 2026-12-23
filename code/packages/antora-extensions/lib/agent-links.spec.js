// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

import { describe, expect, it } from 'vitest'

const { createLinks, resolveSitePath } = require('./agent-links')
const { createPublishedUrl, renditionOutPath } = require('./agent-layout')

describe('resolveSitePath', () => {
  it('resolves against the directory of an indexify page URL', () => {
    expect(resolveSitePath('/1.2.0/main/guides/foo/', '../bar/')).toBe('/1.2.0/main/guides/bar/')
    expect(resolveSitePath('/1.2.0/main/guides/foo/', './')).toBe('/1.2.0/main/guides/foo/')
    expect(resolveSitePath('/1.2.0/main/guides/foo/', '../../index/')).toBe('/1.2.0/main/index/')
  })

  it('resolves against the directory of a .html page URL', () => {
    expect(resolveSitePath('/1.2.0/main/guides/foo.html', 'bar.html')).toBe('/1.2.0/main/guides/bar.html')
    expect(resolveSitePath('/1.2.0/main/guides/foo.html', '../index.html')).toBe('/1.2.0/main/index.html')
  })

  it('keeps a root-relative target as is, normalised', () => {
    expect(resolveSitePath('/1.2.0/main/guides/foo/', '/1.2.0/main/x/')).toBe('/1.2.0/main/x/')
    expect(resolveSitePath('/a/b/', '/c/../d/')).toBe('/d/')
  })

  it('keeps the trailing slash of a directory target and drops interior empties', () => {
    expect(resolveSitePath('/a/b/', '../c//d/')).toBe('/a/c/d/')
  })

  it('is undefined when `..` climbs out of the site root', () => {
    expect(resolveSitePath('/a/b/', '../../../x/')).toBeUndefined()
  })
})

describe('createLinks', () => {
  const PAGE_URL = '/1.2.0/main/guides/foo/'
  const page = (relative, url) => ({ src: { module: 'main', relative }, pub: { url } })
  const foo = page('guides/foo.adoc', PAGE_URL)
  const bar = page('guides/bar.adoc', '/1.2.0/main/guides/bar/')
  const other = page('intro.adoc', '/1.2.0/main/intro/')
  const pagesByUrl = new Map([foo, bar, other].map((p) => [p.pub.url, p]))
  const renditionPath = (p) => renditionOutPath('1.2.0/', p)
  const publishedUrl = createPublishedUrl('https://docs.example.com/site')

  const relativeLinks = createLinks({
    pageUrl: PAGE_URL,
    pagesByUrl,
    renditionPath,
    publishedUrl,
    fromRendition: renditionPath(foo),
  })
  const absoluteLinks = createLinks({ pageUrl: PAGE_URL, pagesByUrl, renditionPath, publishedUrl })
  const A = { tag: 'a' }

  it('links an eligible page of the same version to its rendition by a relative path, keeping the fragment', () => {
    expect(relativeLinks.rewriteHref('../bar/#install', A)).toBe('bar.md#install')
    expect(relativeLinks.rewriteHref('../../intro/', A)).toBe('../intro.md')
  })

  it('links an eligible page to its rendition by absolute URL when there is no rendition to be relative to', () => {
    expect(absoluteLinks.rewriteHref('../bar/#install', A)).toBe(
      'https://docs.example.com/site/1.2.0/_agent/pages/main/guides/bar.md#install'
    )
  })

  it('links a page with no rendition (not eligible) to its absolute HTML URL, keeping query and fragment', () => {
    expect(relativeLinks.rewriteHref('../../../other-module/page/?v=1#x', A)).toBe(
      'https://docs.example.com/site/1.2.0/other-module/page/?v=1#x'
    )
  })

  it('never links an image to a rendition, even when its path equals a page URL', () => {
    expect(relativeLinks.rewriteHref('../bar/', { tag: 'img' })).toBe(
      'https://docs.example.com/site/1.2.0/main/guides/bar/'
    )
    expect(relativeLinks.rewriteHref('../../_images/a.png', { tag: 'img' })).toBe(
      'https://docs.example.com/site/1.2.0/main/_images/a.png'
    )
  })

  it.each([
    'https://example.com/x',
    'http://example.com',
    'mailto:team@example.com',
    'tel:+34123',
    '//cdn.example.com/x.js',
  ])('leaves %s unchanged', (value) => {
    expect(relativeLinks.rewriteHref(value, A)).toBeUndefined()
  })

  it('leaves fragment-only and empty targets unchanged', () => {
    expect(relativeLinks.rewriteHref('#details', A)).toBeUndefined()
    expect(relativeLinks.rewriteHref('', A)).toBeUndefined()
    expect(relativeLinks.rewriteHref('?x=1', A)).toBeUndefined()
  })

  it('leaves a target that climbs out of the site as written', () => {
    expect(relativeLinks.rewriteHref('../../../../../x/', A)).toBeUndefined()
  })

  it('works with .html page URLs', () => {
    const htmlFoo = page('guides/foo.adoc', '/1.2.0/main/guides/foo.html')
    const htmlBar = page('guides/bar.adoc', '/1.2.0/main/guides/bar.html')
    const links = createLinks({
      pageUrl: htmlFoo.pub.url,
      pagesByUrl: new Map([htmlFoo, htmlBar].map((p) => [p.pub.url, p])),
      renditionPath,
      publishedUrl,
      fromRendition: renditionPath(htmlFoo),
    })
    expect(links.rewriteHref('bar.html#x', A)).toBe('bar.md#x')
    expect(links.rewriteHref('../missing.html', A)).toBe('https://docs.example.com/site/1.2.0/main/missing.html')
  })

  it('without a site URL, absolute links are root-relative paths', () => {
    const links = createLinks({
      pageUrl: PAGE_URL,
      pagesByUrl,
      renditionPath,
      publishedUrl: createPublishedUrl(undefined),
    })
    expect(links.rewriteHref('../../../x/', A)).toBe('/1.2.0/x/')
    expect(links.rewriteHref('../bar/', A)).toBe('/1.2.0/_agent/pages/main/guides/bar.md')
  })

  describe('linkTo', () => {
    it('is the relative rendition path for an eligible page', () => {
      expect(relativeLinks.linkTo(bar)).toBe('bar.md')
    })

    it('is the absolute rendition URL when there is no rendition to be relative to', () => {
      expect(absoluteLinks.linkTo(bar)).toBe('https://docs.example.com/site/1.2.0/_agent/pages/main/guides/bar.md')
    })

    it('is the absolute page URL for a page that has no rendition', () => {
      const elsewhere = page('x.adoc', '/2.0.0/main/x/')
      expect(relativeLinks.linkTo(elsewhere)).toBe('https://docs.example.com/site/2.0.0/main/x/')
    })
  })
})
