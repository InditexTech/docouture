# Spec Delta

## Purpose

Defines the agent-ready artifacts every documentation site publishes next to its HTML: a Markdown rendition of each page, section-level chunks, a per-page manifest and a list of published versions, so a coding agent can read documentation that matches the version a project installed.

## ADDED Requirements

### Requirement: Agent documentation is published by default and can be turned off
Every build SHALL publish the artifacts of this capability unless the Antora extension entry for `@inditextech/docouture-antora-extensions` sets `agent_docs` to `false`. When it does, no agent file SHALL be produced, `llms.txt` SHALL link to HTML pages as before, and page metadata SHALL NOT be validated. Any other value, or no value, SHALL keep agent documentation on.

#### Scenario: Default
- **WHEN** a playbook registers the extension with no `agent_docs` key
- **THEN** agent artifacts are published

#### Scenario: Registered as a bare string
- **WHEN** a playbook lists the extension as a plain string with no options
- **THEN** agent artifacts are published

#### Scenario: Opt-out
- **WHEN** the extension entry sets `agent_docs: false`
- **THEN** no file named `_agent` or under an `_agent` directory is published, `llms.txt` entries link to HTML pages, and no page metadata report is produced

### Requirement: Each component version publishes its own artifact set
Every component version that has at least one eligible page SHALL publish, under its URL prefix (`<version>/` for the `ROOT` component and `<component>/<version>/` for any other, the same prefix `site-llms-txt` uses), a directory `_agent/` containing `pages/`, `chunks.jsonl` and `manifest.json`. Each set SHALL describe only that version's pages. A version with no eligible page SHALL publish nothing and a warning SHALL be logged. A version whose pages are not published under its prefix SHALL publish nothing and a warning SHALL be logged. No two files SHALL be published at one path.

#### Scenario: Two versions of the ROOT component
- **WHEN** the `ROOT` component has versions `1.2.0` and `1.1.0`
- **THEN** `1.2.0/_agent/manifest.json`, `1.2.0/_agent/chunks.jsonl`, `1.1.0/_agent/manifest.json` and `1.1.0/_agent/chunks.jsonl` are published, each listing only its own version's pages

#### Scenario: Named component
- **WHEN** a component named `sdk` has version `2.0.0`
- **THEN** its artifacts are published under `sdk/2.0.0/_agent/`

#### Scenario: Version without a published prefix
- **WHEN** the `ROOT` component has no version segment in its URLs
- **THEN** its artifacts are published under `_agent/` at the site root, with no second file at the same path

#### Scenario: Version with no eligible pages
- **WHEN** a version has no page that is eligible
- **THEN** no `_agent` file is published for it, and a warning names the version

#### Scenario: Pages not under the version's prefix
- **WHEN** a version's pages are published at URLs that do not start with its prefix
- **THEN** no `_agent` file is published for it, and a warning names the version

### Requirement: The same pages are eligible as for llms.txt
A page SHALL be eligible when it is published and not excluded. Pages using the `home` layout, pages listed in the component's `llms.exclude`, and pages with no AsciiDoc document title SHALL NOT be eligible, and SHALL NOT appear in any agent artifact.

#### Scenario: Home page
- **WHEN** a page uses the `home` layout
- **THEN** it has no Markdown rendition, no chunk and no manifest entry

#### Scenario: Excluded page
- **WHEN** a version's `llms.exclude` lists a page
- **THEN** the page is absent from that version's `llms.txt` and from its agent artifacts

#### Scenario: Page without a title
- **WHEN** a published page has no AsciiDoc document title
- **THEN** it is absent from every agent artifact

### Requirement: Each eligible page has a Markdown rendition
Every eligible page SHALL have a Markdown file at `_agent/pages/<module>/<path>.md`, where `<path>` is the page's path inside its module's `pages` directory with the `.adoc` extension replaced by `.md`. The file SHALL start with a level-one heading holding the page title, then a `Source:` line holding the page's published URL, then the page body as Markdown. Code blocks SHALL be fenced with the language the page declared. A deprecated page SHALL carry, before its body, a quotation starting with `**Deprecated**` that includes the reason when there is one and a link to the replacement when there is one.

#### Scenario: Nested page
- **WHEN** module `main` has `guides/foo.adoc` titled `Foo`
- **THEN** `_agent/pages/main/guides/foo.md` starts with `# Foo` and a `Source:` line with the page's URL

#### Scenario: Code language
- **WHEN** a page contains a source block in `shell`
- **THEN** its rendition fences that block as ` ```shell `

#### Scenario: Deprecated page
- **WHEN** a page is deprecated with reason `Superseded` and a replacement
- **THEN** its rendition has a quotation starting with `**Deprecated**` containing `Superseded` and a link to the replacement

#### Scenario: Not deprecated
- **WHEN** a page is not deprecated
- **THEN** its rendition has no such quotation

### Requirement: Links in a rendition keep working
Within a Markdown rendition, a link to another eligible page of the same version SHALL become a relative link to that page's rendition, keeping any fragment, so the link also works in a copy of the set published elsewhere. Every other link to a page or resource of the site, and every image source, SHALL become the absolute URL of the published resource, following `site-published-urls`. External links, fragment-only links and links using a scheme other than `http` or `https` SHALL be left unchanged.

#### Scenario: Link to another page
- **WHEN** `guides/foo.adoc` links to `guides/bar.adoc` with the fragment `#install`, and both are eligible
- **THEN** the rendition of `foo` links to `bar.md#install` by a relative path

#### Scenario: Link to a page without a rendition
- **WHEN** a page links to a page that is excluded
- **THEN** the link becomes that page's absolute HTML URL

#### Scenario: Image
- **WHEN** a page contains an image published by the site
- **THEN** its image source becomes the image's absolute URL

#### Scenario: External and fragment links
- **WHEN** a page contains `https://example.com`, `mailto:team@example.com` and `#details`
- **THEN** all three are unchanged

### Requirement: chunks.jsonl holds one record per section, code included
`chunks.jsonl` SHALL hold one JSON object per line, UTF-8 with a trailing newline, one for each section of each eligible page that has content. A section SHALL be delimited by the page's headings down to level 4 that have an anchor; content before the first such heading SHALL be a section of its own, and deeper headings SHALL stay inside their section's content. Each record SHALL have `id`, `page`, `title`, `module`, `kind`, `since`, `deprecated`, `hierarchy`, `heading`, `level`, `url` and `content`:

- `page` is the page's manifest `id`; `id` is `page` for the section before the first heading and `page#<anchor>` otherwise.
- `title` is the page title and `module` the module name; `kind` and `since` are the page's metadata, `null` when unset, and `deprecated` is a boolean.
- `hierarchy` starts with the navigation module's title (the component title when the site declares no navigation modules), then the page title, then the enclosing headings down to the section's own heading, with adjacent duplicates dropped.
- `heading` is the section's heading text, `null` for the section before the first heading; `level` is its heading level, `0` for that section.
- `url` is the page's published URL, followed by `#<anchor>` for a section with a heading.
- `content` is the section's body as Markdown, with code fences carrying their language and without the heading itself. Because a record is read away from its page, every internal link and image source in `content` SHALL be absolute: a link to another eligible page of the same version points at that page's rendition, and any other internal link or image source at the published URL of the resource. External links, fragment-only links and links using a scheme other than `http` or `https` are unchanged.

#### Scenario: Page with two sections and code
- **WHEN** a page has an introductory paragraph, a section `Install` with a `shell` code block, and a section `Configure`
- **THEN** `chunks.jsonl` has three records for it; the `Install` record has `heading` `Install`, `level` `2`, a `url` ending in `#install` and `content` containing a ` ```shell ` fence

#### Scenario: Nested headings
- **WHEN** a level-3 heading `Options` sits under the level-2 section `Configure` of page `Setup`
- **THEN** the `Options` record's `hierarchy` ends with `Setup`, `Configure`, `Options`

#### Scenario: Metadata carried by every record
- **WHEN** a page has kind `guide`, since `5.2` and is deprecated
- **THEN** every record of that page has `kind` `guide`, `since` `5.2` and `deprecated` `true`

#### Scenario: Section with no content
- **WHEN** a heading is followed directly by another heading
- **THEN** no record is produced for the first heading

#### Scenario: Link inside a chunk
- **WHEN** a section links to another eligible page of the same version
- **THEN** the record's `content` links to that page's rendition by its absolute URL, not by a relative path

### Requirement: manifest.json lists every eligible page with its metadata
`manifest.json` SHALL be one JSON object with `schemaVersion` `1`, `component`, `version`, `prerelease` and `pages`. `pages` SHALL hold one entry per eligible page, ordered by `id`, each with `id`, `title`, `module`, `kind`, `since`, `deprecated`, `deprecatedReason`, `replacedBy`, `symbols`, `description`, `url` and `markdown`:

- `id` is `<module>:<path>.adoc` where `<path>` is the page's path inside its module's `pages` directory, for example `main:guides/foo.adoc`.
- `kind`, `since`, `deprecatedReason`, `replacedBy` and `description` are `null` when unset; `deprecated` is a boolean; `symbols` is a list, empty when unset.
- `url` is the page's published URL, `markdown` the published URL of its rendition and `replacedBy` the published URL of the replacement page.

#### Scenario: Fully described page
- **WHEN** page `guides/foo.adoc` of module `main` declares kind `guide`, since `5.2`, symbols `Foo, bar` and a description
- **THEN** its entry has `id` `main:guides/foo.adoc`, `kind` `guide`, `since` `5.2`, `symbols` `["Foo", "bar"]`, that description, and `url` and `markdown` URLs

#### Scenario: Page without metadata
- **WHEN** a page declares no metadata
- **THEN** its entry has `kind`, `since`, `deprecatedReason`, `replacedBy` and `description` `null`, `deprecated` `false` and `symbols` `[]`

#### Scenario: Deprecated page with a replacement
- **WHEN** a page is deprecated with reason `Superseded` and replaced by `main:guides/streaming.adoc`
- **THEN** its entry has `deprecated` `true`, `deprecatedReason` `Superseded` and `replacedBy` equal to the replacement's published URL

#### Scenario: Stable order
- **WHEN** pages are discovered in any order
- **THEN** the entries are ordered by `id`

### Requirement: versions.json lists every published version
The site root SHALL publish `_agent/versions.json`, one JSON object with `schemaVersion` `1` and `components`, a map from component name to an object with `title`, `latest` and `versions`. `versions` SHALL list, newest first, every version of that component that published an artifact set, each with `version`, `prerelease`, `latest`, `url`, `llms` and `manifest`:

- `version` is the version string, empty for a component without versions; `latest` is a boolean and is `true` for the component's latest version only; the component's `latest` is that version string, or `null` when the latest version published no artifact set.
- `url` is the version's root URL, `llms` the URL of its `llms.txt` and `manifest` the URL of its `manifest.json`.
- The latest version's entry SHALL also have `alias`, the URL of its `latest` copy, only when that copy is published (see `site-latest-alias`).

#### Scenario: Release and prerelease
- **WHEN** a component has versions `1.2.0`, `1.1.0` and `prerelease`, with `1.2.0` the latest release
- **THEN** its `versions` list holds the three in that order, with `latest` `true` only on `1.2.0` and `prerelease` `true` only on `prerelease`

#### Scenario: Prerelease only
- **WHEN** a component has only a `prerelease` version
- **THEN** its `latest` is `prerelease` and its single entry has `latest` `true`

#### Scenario: Alias published
- **WHEN** the latest version's `latest` copy is published
- **THEN** its entry has an `alias` URL ending in `/latest/`

#### Scenario: No alias
- **WHEN** the latest copy is not published
- **THEN** no entry has an `alias`

#### Scenario: Skipped version
- **WHEN** a version published no artifact set
- **THEN** it is absent from `versions`

#### Scenario: Several components
- **WHEN** a site has two components
- **THEN** `components` has one entry for each

### Requirement: Output is reproducible
Agent artifacts SHALL contain no timestamp and no value that depends on the machine or the build time. Building the same content twice SHALL produce byte-identical files.

#### Scenario: Two builds
- **WHEN** the same content is built twice
- **THEN** every agent file is byte-identical across the two builds
