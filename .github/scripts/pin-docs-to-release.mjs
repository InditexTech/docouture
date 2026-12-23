#!/usr/bin/env node

// SPDX-FileCopyrightText: 2026 INDUSTRIA DE DISEÑO TEXTIL S.A. (INDITEX S.A.)
//
// SPDX-License-Identifier: Apache-2.0

// Pins the docouture packages that docs/package.json depends on to the version
// the code release job is publishing, so the docs job the GitHub Release
// triggers builds with the release it documents instead of the previous one.
//
// Which packages: every publishable package under code/packages (same rule as
// code/scripts/publishable-packages.mjs: `private` is not true). A dependency
// of docs/package.json that is not one of them is left alone.
//
// The file is rewritten only when a pin changes, and only if it is already in
// the canonical `JSON.stringify(_, null, 2)` shape, so the diff is the pins.
// The lockfile is not touched here: the workflow refreshes it with pnpm once
// the registry serves the new version.
//
// Usage:
//   node .github/scripts/pin-docs-to-release.mjs <version> \
//     [--docs docs/package.json] [--packages code/packages]

import { readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

const VERSION_PATTERN = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies'];

export function publishableNames(packagesDir) {
  const names = [];
  for (const entry of readdirSync(packagesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const pkg = JSON.parse(readFileSync(join(packagesDir, entry.name, 'package.json'), 'utf8'));
    if (pkg.private !== true && pkg.name) names.push(pkg.name);
  }
  return names.sort();
}

/**
 * @param {string} text - the contents of docs/package.json
 * @param {string[]} names - package names to pin
 * @param {string} version - the release version
 * @returns {{ text: string, pinned: Array<{ name: string, field: string, from: string }> }}
 */
export function pinPackages(text, names, version) {
  if (!VERSION_PATTERN.test(version)) {
    throw new Error(`'${version}' is not a release version (expected x.y.z)`);
  }
  const json = JSON.parse(text);
  if (`${JSON.stringify(json, null, 2)}\n` !== text) {
    throw new Error('package.json is not in the canonical two-space JSON shape; refusing to reformat it');
  }

  const pinned = [];
  for (const field of DEPENDENCY_FIELDS) {
    for (const name of names) {
      const current = json[field]?.[name];
      if (current === undefined || current === version) continue;
      json[field][name] = version;
      pinned.push({ name, field, from: current });
    }
  }
  return { text: pinned.length > 0 ? `${JSON.stringify(json, null, 2)}\n` : text, pinned };
}

function annotate(level, message) {
  if (process.env.GITHUB_ACTIONS === 'true') {
    console.log(`::${level}::${message.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`);
  }
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      docs: { type: 'string', default: 'docs/package.json' },
      packages: { type: 'string', default: 'code/packages' },
    },
  });
  const [version] = positionals;
  if (!version) throw new Error('usage: pin-docs-to-release.mjs <version> [--docs <package.json>] [--packages <dir>]');

  const names = publishableNames(values.packages);
  const { text, pinned } = pinPackages(readFileSync(values.docs, 'utf8'), names, version);
  if (pinned.length === 0) {
    annotate('warning', `${values.docs} has no publishable package pinned to a version other than ${version}; nothing to change`);
    console.log(`No pins to update in ${values.docs}.`);
    return;
  }
  writeFileSync(values.docs, text);
  for (const { name, field, from } of pinned) {
    console.log(`${field}: ${name} ${from} -> ${version}`);
  }
}

// Compared as resolved file URLs so spaces, non-ASCII characters or a
// symlink in the path cannot make the CLI silently do nothing.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    annotate('error', error.message);
    console.error(error.message);
    process.exit(1);
  }
}
