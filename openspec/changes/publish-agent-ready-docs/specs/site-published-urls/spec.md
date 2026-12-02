# Spec Delta

## MODIFIED Requirements

### Requirement: llms.txt links are absolute when site URL is known
`llms.txt` entry links to HTML pages and the `Source:` line of each `llms-full.txt` entry SHALL be the base URL plus `pub.url` when a base URL exists, and the raw `pub.url` otherwise. Links to Markdown renditions follow the agent artifact rule below.

#### Scenario: Absolute links
- **WHEN** `site.url` is `https://inditextech.github.io/docouture`
- **THEN** a page entry links to `https://inditextech.github.io/docouture/prerelease/main/faq/`

#### Scenario: No site URL
- **WHEN** `site.url` is not set
- **THEN** links remain root-relative, as before

#### Scenario: Source line with agent documentation published
- **WHEN** agent documentation is published and `site.url` is `https://inditextech.github.io/docouture`
- **THEN** the `Source:` line of an `llms-full.txt` entry is still the page's HTML URL, `https://inditextech.github.io/docouture/prerelease/main/faq/`

## ADDED Requirements

### Requirement: Agent artifact URLs include the site path
Every URL written into an agent artifact SHALL be the published path of the target prefixed with the base URL when a base URL exists, and with the site path prefix otherwise. This covers the URLs in `manifest.json`, `chunks.jsonl` and `versions.json`, the `Source:` line and the absolute links and image sources of Markdown renditions, and `llms.txt` entry links to renditions.

#### Scenario: Full site URL
- **WHEN** `site.url` is `https://inditextech.github.io/docouture` and a page's `pub.url` is `/prerelease/main/faq/`
- **THEN** its manifest `url` is `https://inditextech.github.io/docouture/prerelease/main/faq/`, and the `markdown` URL of its rendition starts with `https://inditextech.github.io/docouture/prerelease/_agent/pages/`

#### Scenario: Site URL that is only a path
- **WHEN** `site.url` is `/docouture`
- **THEN** the same URLs are `/docouture/prerelease/main/faq/` and `/docouture/prerelease/_agent/pages/...`

#### Scenario: No site URL
- **WHEN** `site.url` is not set
- **THEN** the same URLs are the raw published paths, `/prerelease/main/faq/` and `/prerelease/_agent/pages/...`
