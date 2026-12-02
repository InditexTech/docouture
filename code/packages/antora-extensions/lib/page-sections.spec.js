// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

import { describe, expect, it } from 'vitest'

const htmlToMarkdown = require('./html-to-markdown')
const splitSections = require('./page-sections')

const summary = (sections) => sections.map(({ level, heading, id }) => [level, heading, id])

describe('splitSections', () => {
  it('returns one empty lead section for an empty page', () => {
    expect(splitSections('')).toEqual([{ level: 0, heading: null, id: null, html: '' }])
  })

  it('keeps a page with no headings as a single lead section', () => {
    const sections = splitSections('<p>Only prose.</p>')
    expect(sections).toHaveLength(1)
    expect(sections[0]).toMatchObject({ level: 0, heading: null, id: null, html: '<p>Only prose.</p>' })
  })

  it('splits flat headings into a lead section plus one section per heading, in order', () => {
    const sections = splitSections(
      '<p>Intro</p><h2 id="a">A</h2><p>a1</p><h3 id="b">B</h3><p>b1</p><h2 id="c">C</h2><p>c1</p>'
    )
    expect(summary(sections)).toEqual([
      [0, null, null],
      [2, 'A', 'a'],
      [3, 'B', 'b'],
      [2, 'C', 'c'],
    ])
    expect(sections.map((s) => s.html)).toEqual(['<p>Intro</p>', '<p>a1</p>', '<p>b1</p>', '<p>c1</p>'])
  })

  it('opens Asciidoctor sect1/sectionbody/sect2 wrappers so nested headings start their own sections', () => {
    const html =
      '<div class="sect1"><h2 id="install">Install</h2><div class="sectionbody">' +
      '<div class="paragraph"><p>Run it.</p></div>' +
      '<div class="sect2"><h3 id="opts">Options</h3><div class="paragraph"><p>Pass flags.</p></div></div>' +
      '<div class="paragraph"><p>After options.</p></div>' +
      '</div></div>'
    const sections = splitSections(html)
    expect(summary(sections)).toEqual([
      [0, null, null],
      [2, 'Install', 'install'],
      [3, 'Options', 'opts'],
    ])
    expect(sections[1].html).toBe('<div class="paragraph"><p>Run it.</p></div>')
    // Content after a nested section belongs to the nested (still-open) section, in document order.
    expect(sections[2].html).toBe(
      '<div class="paragraph"><p>Pass flags.</p></div><div class="paragraph"><p>After options.</p></div>'
    )
  })

  it("opens this project's block wrappers (cards, tabs) that contain a heading", () => {
    const html =
      '<p>Lead</p>' +
      '<div class="cards"><div class="card"><h3 id="c1">Card one</h3><p>Body one</p></div>' +
      '<div class="card"><h3 id="c2">Card two</h3><p>Body two</p></div></div>' +
      '<div class="tabs"><div class="tab-panel"><h4 id="t1">Tab</h4><p>Panel</p></div></div>'
    const sections = splitSections(html)
    expect(summary(sections)).toEqual([
      [0, null, null],
      [3, 'Card one', 'c1'],
      [3, 'Card two', 'c2'],
      [4, 'Tab', 't1'],
    ])
    expect(sections[0].html).toBe('<p>Lead</p>')
    expect(sections[1].html).toBe('<p>Body one</p>')
    expect(sections[3].html).toBe('<p>Panel</p>')
  })

  it('keeps a wrapper that holds no heading whole, in the section that is open', () => {
    const html =
      '<h2 id="a">A</h2><details class="accordion"><summary>More</summary><p>Hidden prose.</p></details>' +
      '<div class="listingblock"><pre><code data-lang="sh">$ run it</code></pre></div>'
    const [, a] = splitSections(html)
    expect(a.html).toContain('<details class="accordion">')
    expect(htmlToMarkdown(a.html)).toContain('```sh\n$ run it\n```')
  })

  it('leaves the first of two consecutive headings with no content', () => {
    const sections = splitSections('<h2 id="a">A</h2><h2 id="b">B</h2><p>b1</p>')
    expect(sections[1]).toMatchObject({ heading: 'A', html: '' })
    expect(sections[2]).toMatchObject({ heading: 'B', html: '<p>b1</p>' })
  })

  it('folds h5/h6 and headings with no id into the section that is open', () => {
    const html = '<h2 id="a">A</h2><h5 id="label">Label</h5><p>text</p><h3>No anchor</h3><p>more</p>'
    const sections = splitSections(html)
    expect(summary(sections)).toEqual([
      [0, null, null],
      [2, 'A', 'a'],
    ])
    expect(sections[1].html).toBe('<h5 id="label">Label</h5><p>text</p><h3>No anchor</h3><p>more</p>')
  })

  it('treats an h1 with an id as a section of level 1', () => {
    expect(summary(splitSections('<h1 id="t">Title</h1><p>x</p>'))).toEqual([
      [0, null, null],
      [1, 'Title', 't'],
    ])
  })

  it('reads the heading text without the sectanchors link, collapsing whitespace and keeping inline code text', () => {
    const [, section] = splitSections(
      '<h2 id="x"><a class="anchor" href="#x"></a>Some   <code>api()</code>\n title</h2>'
    )
    expect(section.heading).toBe('Some api() title')
  })

  it('keeps text between blocks and preserves entities for the converter', () => {
    const sections = splitSections('<h2 id="a">A</h2><p>1 &lt; 2</p>\n<p>&amp; more</p>')
    expect(sections[1].html).toBe('<p>1 &lt; 2</p>\n<p>&amp; more</p>')
    expect(htmlToMarkdown(sections[1].html)).toBe('1 < 2\n\n& more')
  })
})
