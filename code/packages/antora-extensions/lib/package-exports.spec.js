// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

'use strict'

import { createRequire } from 'node:module'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

// Resolves by package name from inside the package (Node's self-reference,
// which only works because package.json declares `exports`), the same way a
// consumer's `require('@inditextech/docouture-antora-extensions/...')` does.
const PACKAGE = '@inditextech/docouture-antora-extensions'
const packageJsonFile = join(__dirname, '..', 'package.json')
const pkgRequire = createRequire(packageJsonFile)

describe('package exports', () => {
  it('still resolves the package root to the extension entry point, and keeps `main`', () => {
    const entry = pkgRequire.resolve(PACKAGE)
    expect(entry).toBe(join(__dirname, '..', 'index.js'))
    expect(typeof pkgRequire(PACKAGE).register).toBe('function')
    expect(pkgRequire('./package.json').main).toBe('index.js')
  })

  it('exposes html-to-markdown as the converter function', () => {
    const htmlToMarkdown = pkgRequire(`${PACKAGE}/html-to-markdown`)
    expect(typeof htmlToMarkdown).toBe('function')
    expect(htmlToMarkdown('<p>Hi</p>')).toBe('Hi')
  })

  it('keeps bundled resources resolvable (docouture eject/teardown kroki rely on it)', () => {
    expect(pkgRequire.resolve(`${PACKAGE}/resources/kroki-compose.yml`)).toBe(
      join(__dirname, '..', 'resources', 'kroki-compose.yml')
    )
  })

  it('exposes package.json', () => {
    expect(pkgRequire(`${PACKAGE}/package.json`).name).toBe(PACKAGE)
  })

  it.each(['lib/llms-txt', 'lib/html-to-markdown', 'lib/search-index.js', 'index.js'])(
    'does not export %s',
    (subpath) => {
      expect(() => pkgRequire.resolve(`${PACKAGE}/${subpath}`)).toThrowError(
        expect.objectContaining({ code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' })
      )
    }
  )
})
