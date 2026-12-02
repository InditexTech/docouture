// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

// Run with: node --test .github/scripts/pin-docs-to-release.test.mjs

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { pinPackages, publishableNames } from './pin-docs-to-release.mjs';

const NAMES = ['@inditextech/docouture-cli', '@inditextech/docouture-ui-bundle'];

function docsPackage(devDependencies, extra = {}) {
  return `${JSON.stringify({ name: 'docouture', devDependencies, ...extra }, null, 2)}\n`;
}

describe('pinPackages', () => {
  it('pins every listed package to the release version', () => {
    const before = docsPackage({
      '@inditextech/docouture-cli': '1.4.1',
      '@inditextech/docouture-ui-bundle': '1.4.1',
      antora: '3.2.0',
    });
    const { text, pinned } = pinPackages(before, NAMES, '1.5.0');
    assert.deepEqual(JSON.parse(text).devDependencies, {
      '@inditextech/docouture-cli': '1.5.0',
      '@inditextech/docouture-ui-bundle': '1.5.0',
      antora: '3.2.0',
    });
    assert.deepEqual(
      pinned.map((p) => [p.name, p.from]),
      [
        ['@inditextech/docouture-cli', '1.4.1'],
        ['@inditextech/docouture-ui-bundle', '1.4.1'],
      ]
    );
  });

  it('leaves dependencies that are not publishable packages alone', () => {
    const before = docsPackage({ '@inditextech/docouture-other': '1.4.1', '@inditextech/docouture-cli': '1.4.1' });
    const { text } = pinPackages(before, NAMES, '1.5.0');
    assert.equal(JSON.parse(text).devDependencies['@inditextech/docouture-other'], '1.4.1');
  });

  it('keeps the file byte-for-byte when nothing changes', () => {
    const before = docsPackage({ '@inditextech/docouture-cli': '1.5.0' });
    const result = pinPackages(before, NAMES, '1.5.0');
    assert.equal(result.text, before);
    assert.deepEqual(result.pinned, []);
  });

  it('pins dependencies as well as devDependencies', () => {
    const before = docsPackage({}, { dependencies: { '@inditextech/docouture-cli': '1.4.1' } });
    const { text, pinned } = pinPackages(before, NAMES, '1.5.0');
    assert.equal(JSON.parse(text).dependencies['@inditextech/docouture-cli'], '1.5.0');
    assert.equal(pinned[0].field, 'dependencies');
  });

  it('only changes the pins in the diff', () => {
    const before = docsPackage({ '@inditextech/docouture-cli': '1.4.1', antora: '3.2.0' });
    const { text } = pinPackages(before, NAMES, '1.5.0');
    assert.equal(text, before.replace('"@inditextech/docouture-cli": "1.4.1"', '"@inditextech/docouture-cli": "1.5.0"'));
  });

  it('rejects a version that is not a release version', () => {
    const before = docsPackage({ '@inditextech/docouture-cli': '1.4.1' });
    for (const version of ['', 'latest', '1.5', '^1.5.0', 'v1.5.0']) {
      assert.throws(() => pinPackages(before, NAMES, version), /not a release version/);
    }
  });

  it('refuses to reformat a package.json that is not in canonical shape', () => {
    const before = '{ "devDependencies": { "@inditextech/docouture-cli": "1.4.1" } }\n';
    assert.throws(() => pinPackages(before, NAMES, '1.5.0'), /canonical/);
  });
});

describe('publishableNames', () => {
  it('lists the non-private packages, sorted', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pin-docs-'));
    for (const [folder, pkg] of Object.entries({
      cli: { name: '@inditextech/docouture-cli' },
      example: { name: 'example', private: true },
      'ui-bundle': { name: '@inditextech/docouture-ui-bundle', private: false },
    })) {
      mkdirSync(join(dir, folder));
      writeFileSync(join(dir, folder, 'package.json'), JSON.stringify(pkg));
    }
    assert.deepEqual(publishableNames(dir), ['@inditextech/docouture-cli', '@inditextech/docouture-ui-bundle']);
  });
});
