// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

const { parse, NodeType } = require('node-html-parser')

// h1-h4 with an anchor are the destinations worth a section of their own,
// the same cut search-index.js makes. h5/h6 are a label inside a section, and a
// heading with no id has nothing to link to, so both fold into whichever
// section is open.
const SECTION_HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4'])
const SECTION_HEADING_SELECTOR = 'h1[id],h2[id],h3[id],h4[id]'

function collapseWhitespace(text) {
  return text.replace(/\s+/g, ' ').trim()
}

function isSectionHeading(node) {
  return SECTION_HEADING_TAGS.has(node.rawTagName?.toLowerCase()) && Boolean(node.getAttribute('id'))
}

// Depth-first, document-order walk. A wrapper that holds a section heading
// (Asciidoctor's own `sect1`/`sectionbody` nesting, or one of this project's
// card/tabs block extensions) is opened up so its heading can start a section;
// anything else is kept whole as one block of the section that is open, so
// lists, tables and code blocks reach the Markdown converter intact.
function walk(node, sections) {
  for (const child of node.childNodes) {
    const current = sections[sections.length - 1]
    if (child.nodeType === NodeType.TEXT_NODE) {
      current.html += child.toString()
      continue
    }
    if (child.nodeType !== NodeType.ELEMENT_NODE) continue

    if (isSectionHeading(child)) {
      sections.push({
        level: Number(child.rawTagName[1]),
        heading: collapseWhitespace(child.text),
        id: child.getAttribute('id'),
        html: '',
      })
    } else if (child.querySelector(SECTION_HEADING_SELECTOR)) {
      walk(child, sections)
    } else {
      current.html += child.toString()
    }
  }
}

/**
 * Splits one page's converted HTML (`page.contents`) into heading-delimited
 * sections, in document order. The first section is always the content before
 * the first section heading (`level` 0, `heading` and `id` null, possibly
 * empty); each `h1`-`h4` with an id then starts one more, whose `html` holds
 * everything up to the next such heading — nested sub-headings are siblings,
 * never contained in their parent's `html`.
 *
 * @param {String} html
 * @returns {Array<{ level: Number, heading: String|null, id: String|null, html: String }>}
 */
module.exports = function splitSections(html) {
  // `pre` is left out of the block-text elements so its `<code>` child stays a
  // real element — see html-to-markdown.js for why that matters.
  const root = parse(html, { blockTextElements: { script: true, style: true } })
  const sections = [{ level: 0, heading: null, id: null, html: '' }]
  walk(root, sections)
  return sections
}
