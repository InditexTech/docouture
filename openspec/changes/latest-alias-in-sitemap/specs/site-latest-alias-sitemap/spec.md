## ADDED Requirements

### Requirement: Opt-in sitemap entries for the /latest/ alias
The `duplicate_latest_version` option SHALL accept an object form with a boolean `sitemap` key. Only when `duplicate_latest_version.sitemap` is `true` SHALL the generated sitemap list the `/latest/` alias pages. With `duplicate_latest_version: true`, or `{ sitemap: false }`, the sitemap SHALL be unchanged from what Antora generates, and the alias duplication itself SHALL behave exactly as before.

#### Scenario: Option off by default
- **WHEN** `duplicate_latest_version: true` is configured
- **THEN** no `/latest/` URL appears in any sitemap file

#### Scenario: Object form enables the alias and the sitemap entries
- **WHEN** `duplicate_latest_version: { sitemap: true }` is configured and a component's latest version is a release
- **THEN** the `/latest/` copy is published and its page URLs are listed in the sitemap

#### Scenario: Option disabled entirely
- **WHEN** `duplicate_latest_version` is absent or `false`
- **THEN** no alias is published and no sitemap entry is added

### Requirement: One alias entry per page of the latest version
For each component that has a `/latest/` alias, the sitemap SHALL contain, for every page entry of that component's latest version, an additional entry whose `<loc>` is that page's URL with the version segment replaced by `latest`. Each added entry SHALL reuse the source entry's `<lastmod>` and URL escaping. Entries for other versions, redirect stubs, and non-page files (images, attachments, `llms.txt`, `_agent/`) SHALL NOT produce alias entries.

#### Scenario: Single component
- **WHEN** a site has one component whose latest version `5.13` has pages `a/` and `b/`
- **THEN** `sitemap.xml` lists `<site-url>/5.13/a/`, `<site-url>/5.13/b/`, `<site-url>/latest/a/` and `<site-url>/latest/b/`

#### Scenario: ROOT component
- **WHEN** the component is `ROOT`
- **THEN** alias entries use the `<site-url>/latest/<page>/` form without a component segment

### Requirement: Entries land in the sitemap file that lists the component
When the site has several components, alias entries SHALL be added to each component's own `sitemap-<component>.xml`; the `sitemap.xml` index SHALL remain a `<sitemapindex>` and no new sitemap file SHALL be created.

#### Scenario: Multiple components
- **WHEN** a site has components `ROOT` and `weavejs`, both with an alias
- **THEN** each component's sitemap file contains its own `/latest/` entries and `sitemap.xml` lists the same sitemap files as before

### Requirement: No alias entries when there is no alias or no sitemap
No entries SHALL be added for a component without an alias (its latest version is a prerelease, is versionless, or already is `latest`), and none when Antora produced no sitemap (no absolute `site.url`).

#### Scenario: Prerelease only
- **WHEN** a component's latest version is a prerelease
- **THEN** its sitemap is unchanged

#### Scenario: No site URL
- **WHEN** the playbook has no absolute `site.url`
- **THEN** the build succeeds and no sitemap is created or modified

### Requirement: Canonical link of the alias pages is unchanged
The alias pages SHALL keep `<link rel="canonical">` pointing at the real version, whether or not the sitemap option is on. Listing them in the sitemap SHALL NOT rewrite their HTML.

#### Scenario: Sitemap option on
- **WHEN** the alias pages are listed in the sitemap
- **THEN** their content is byte-identical to the source version's pages, canonical included
