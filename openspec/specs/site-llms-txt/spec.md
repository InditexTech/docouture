# site-llms-txt Specification

## Purpose
Defines which component versions the generated `llms.txt` / `llms-full.txt` files cover and where they are published, and how code fences in `llms-full.txt` are labelled, so an agent can ingest either the latest docs or one chosen version without reading every release.

## Requirements

### Requirement: Root files cover each component's latest version only
The site-root `llms.txt` and `llms-full.txt` SHALL list and contain only the pages of each component's latest version, as Antora computes it: the newest non-prerelease version, or the prerelease version when the component has no release. Pages of every other version SHALL NOT appear in the root files. No option to restore an all-versions aggregate SHALL exist.

#### Scenario: Several releases and a prerelease
- **WHEN** a component has versions `prerelease`, `1.2.0` and `1.1.0`, where `1.2.0` is the latest release
- **THEN** the root `llms.txt` links only to `1.2.0` pages and the root `llms-full.txt` contains only `1.2.0` pages

#### Scenario: Prerelease only
- **WHEN** a component has only a `prerelease` version
- **THEN** the root files cover the `prerelease` pages

#### Scenario: Several components
- **WHEN** a site has two components, each with several versions
- **THEN** the root files cover the latest version of each component and no other version

### Requirement: Each component version publishes its own files
Every component version SHALL publish its own `llms.txt` and `llms-full.txt` under its URL prefix: `<version>/` for the `ROOT` component and `<component>/<version>/` for any other. Each pair SHALL cover only that version's pages and SHALL apply that version's own `llms.summary` and `llms.exclude`. Links and `Source:` lines SHALL follow the site URL rules of `site-published-urls`.

#### Scenario: Two versions of the ROOT component
- **WHEN** the `ROOT` component has versions `1.2.0` and `1.1.0`
- **THEN** `1.2.0/llms.txt`, `1.2.0/llms-full.txt`, `1.1.0/llms.txt` and `1.1.0/llms-full.txt` are published, and each lists only its own version's pages

#### Scenario: Named component
- **WHEN** a component named `sdk` has version `2.0.0`
- **THEN** `sdk/2.0.0/llms.txt` and `sdk/2.0.0/llms-full.txt` are published

#### Scenario: Per-version summary and exclusions
- **WHEN** version `1.1.0` declares `llms.exclude` for a page and version `1.2.0` does not
- **THEN** that page is absent from `1.1.0`'s files and present in `1.2.0`'s

#### Scenario: Version without a published prefix
- **WHEN** the `ROOT` component has a version with no version path segment, so its prefix would equal the site root
- **THEN** only the single root pair is published, with no second file at the same path

### Requirement: Fenced code carries the page's declared language
A code block in `llms-full.txt` SHALL be fenced with the source language the page declared. The language SHALL be read from the code element's `data-lang` attribute first, then from a `language-*` class. A block with neither SHALL be fenced without a language.

#### Scenario: Highlighted block with data-lang
- **WHEN** a page contains a source block in `ts` rendered as `<code data-lang="ts">`
- **THEN** its fence in `llms-full.txt` opens with ` ```ts `

#### Scenario: Block with only a language class
- **WHEN** a code element has class `language-js` and no `data-lang`
- **THEN** its fence opens with ` ```js `

#### Scenario: Block with no declared language
- **WHEN** a code element has neither `data-lang` nor a `language-*` class
- **THEN** its fence opens with ` ``` ` and no language
