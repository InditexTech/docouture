// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

import { describe, expect, it, vi } from 'vitest'

const htmlToMarkdown = require('./html-to-markdown')

describe('htmlToMarkdown', () => {
  it('converts headings', () => {
    expect(htmlToMarkdown('<h1 id="a">Title</h1><h2 id="b">Sub</h2>')).toBe('# Title\n\n## Sub')
  })

  it('converts paragraphs and inline emphasis', () => {
    const html = '<p>Some <strong>bold</strong> and <em>italic</em> text.</p>'
    expect(htmlToMarkdown(html)).toBe('Some **bold** and *italic* text.')
  })

  it('converts links', () => {
    expect(htmlToMarkdown('<p><a href="https://example.com">Example</a></p>')).toBe('[Example](https://example.com)')
  })

  it('converts inline code and fenced code blocks with a language', () => {
    const html = '<p>Run <code>npm install</code></p><pre><code class="language-js">const x = 1;</code></pre>'
    expect(htmlToMarkdown(html)).toBe('Run `npm install`\n\n```js\nconst x = 1;\n```')
  })

  it('reads the fence language from data-lang', () => {
    const html = '<pre class="shiki highlight"><code data-lang="ts">const x = 1</code></pre>'
    expect(htmlToMarkdown(html)).toBe('```ts\nconst x = 1\n```')
  })

  it('prefers data-lang over a language class', () => {
    const html = '<pre><code class="language-js" data-lang="ts">x</code></pre>'
    expect(htmlToMarkdown(html)).toBe('```ts\nx\n```')
  })

  it('emits a bare fence when no language is declared', () => {
    expect(htmlToMarkdown('<pre><code>x</code></pre>')).toBe('```\nx\n```')
  })

  it('converts unordered and ordered lists, including nesting', () => {
    const html = '<ul><li>One</li><li>Two<ul><li>Nested</li></ul></li></ul>'
    expect(htmlToMarkdown(html)).toBe('- One\n- Two\n  - Nested')

    expect(htmlToMarkdown('<ol><li>First</li><li>Second</li></ol>')).toBe('1. First\n2. Second')
  })

  it('converts tables to GitHub-flavoured Markdown tables', () => {
    const html = '<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>'
    expect(htmlToMarkdown(html)).toBe('| A | B |\n| --- | --- |\n| 1 | 2 |')
  })

  // Regression test for the escaping order: a cell containing a literal
  // backslash must come out doubled, and a cell containing a literal pipe
  // must come out backslash-escaped, without either interfering with the
  // other — see escapeCell's own comment in html-to-markdown.js.
  it('escapes backslashes and pipes in table cells', () => {
    const html = '<table><tr><th>A</th><th>B</th></tr><tr><td>back\\slash</td><td>pipe|char</td></tr></table>'
    expect(htmlToMarkdown(html)).toBe('| A | B |\n| --- | --- |\n| back\\\\slash | pipe\\|char |')
  })

  it('drops table-of-contents and icon elements', () => {
    const html = '<div class="toc"><a href="#a">A</a></div><p>Body</p><svg><path/></svg>'
    expect(htmlToMarkdown(html)).toBe('Body')
  })

  it('opens up unrecognised wrapper elements rather than dropping their text', () => {
    const html = '<div class="card"><h3 id="c">Card title</h3><p>Card body</p></div>'
    expect(htmlToMarkdown(html)).toBe('### Card title\n\nCard body')
  })

  it("drops sectanchors' empty anchor links ahead of headings", () => {
    const html = '<h2 id="x"><a class="anchor" href="#x"></a>Section</h2>'
    expect(htmlToMarkdown(html)).toBe('## Section')
  })

  it('renders an admonition block as a labelled blockquote, dropping the icon cell', () => {
    const html =
      '<div class="admonitionblock warning"><table><tr>' +
      '<td class="icon"><i class="fa icon-warning" title="Warning"></i></td>' +
      '<td class="content"><div class="paragraph"><p>Careful here.</p></div></td>' +
      '</tr></table></div>'
    expect(htmlToMarkdown(html)).toBe('> **Warning**\n> Careful here.')
  })

  it('collapses the blank-line gap between an admonition title and its body', () => {
    const html =
      '<div class="admonitionblock note"><table><tr>' +
      '<td class="icon"><i class="fa icon-note" title="Note"></i></td>' +
      '<td class="content">' +
      '<div class="title">Example</div>' +
      '<div class="paragraph"><p>See the docs.</p></div>' +
      '</td>' +
      '</tr></table></div>'
    expect(htmlToMarkdown(html)).toBe('> **Note**\n> Example\n>\n> See the docs.')
  })
})

describe('htmlToMarkdown rewriteHref', () => {
  it('rewrites a link target and reports the anchor tag', () => {
    const calls = []
    const rewriteHref = (value, info) => {
      calls.push([value, info])
      return 'foo.md'
    }
    expect(htmlToMarkdown('<p><a href="../guides/foo/">Foo</a></p>', { rewriteHref })).toBe('[Foo](foo.md)')
    expect(calls).toEqual([['../guides/foo/', { tag: 'a' }]])
  })

  it('rewrites an image source and reports the img tag', () => {
    const calls = []
    const rewriteHref = (value, info) => {
      calls.push([value, info])
      return 'https://docs.example.com/_images/a.png'
    }
    const html = '<p><img src="../_images/a.png" alt="A"></p>'
    expect(htmlToMarkdown(html, { rewriteHref })).toBe('![A](https://docs.example.com/_images/a.png)')
    expect(calls).toEqual([['../_images/a.png', { tag: 'img' }]])
  })

  it('keeps the original target when the callback returns anything but a string', () => {
    for (const result of [undefined, null, 42, false]) {
      const out = htmlToMarkdown('<p><a href="../x/">X</a> <img src="a.png" alt="A"></p>', {
        rewriteHref: () => result,
      })
      expect(out).toBe('[X](../x/) ![A](a.png)')
    }
  })

  it('does not call the callback for an anchor that produces no link', () => {
    const rewriteHref = vi.fn(() => 'nope')
    const html = '<h2 id="x"><a class="anchor" href="#x"></a>Section</h2>'
    expect(htmlToMarkdown(html, { rewriteHref })).toBe('## Section')
    expect(rewriteHref).not.toHaveBeenCalled()
  })

  it('does not call the callback for an anchor without an href or an image without a src', () => {
    const rewriteHref = vi.fn(() => 'nope')
    expect(htmlToMarkdown('<p><a>Plain</a></p>', { rewriteHref })).toBe('Plain')
    expect(rewriteHref).not.toHaveBeenCalled()
  })

  it('gives the same output with no options or an empty options object', () => {
    const html = '<p><a href="https://example.com">Example</a></p>'
    expect(htmlToMarkdown(html, {})).toBe(htmlToMarkdown(html))
    expect(htmlToMarkdown(html, { rewriteHref: 'not a function' })).toBe('[Example](https://example.com)')
  })

  it('does not leak a callback into a later call without one', () => {
    htmlToMarkdown('<p><a href="a">A</a></p>', { rewriteHref: () => 'rewritten' })
    expect(htmlToMarkdown('<p><a href="a">A</a></p>')).toBe('[A](a)')
  })

  it('restores the previous state when the callback throws', () => {
    const boom = () => {
      throw new Error('boom')
    }
    expect(() => htmlToMarkdown('<p><a href="a">A</a></p>', { rewriteHref: boom })).toThrow('boom')
    expect(htmlToMarkdown('<p><a href="a">A</a></p>')).toBe('[A](a)')
  })
})
