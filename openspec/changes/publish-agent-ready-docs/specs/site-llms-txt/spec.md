# Spec Delta

## ADDED Requirements

### Requirement: Entries link to Markdown renditions when agent documentation is published
When agent documentation is published (see `site-agent-docs`), every `llms.txt` entry, in the root file and in each per-version file, SHALL link to the Markdown rendition of its page in the version the entry belongs to, instead of to the HTML page. The root file SHALL link to the latest version's own renditions, not to a `latest/` copy. `llms-full.txt` SHALL be unchanged, including its `Source:` lines. When agent documentation is not published, entries SHALL link to HTML pages as before.

#### Scenario: Per-version file
- **WHEN** version `1.2.0` publishes agent documentation and has page `guides/foo.adoc` in module `main`
- **THEN** `1.2.0/llms.txt` lists it with a link to `1.2.0/_agent/pages/main/guides/foo.md`

#### Scenario: Root file
- **WHEN** `1.2.0` is the latest version and the `latest/` alias is published
- **THEN** the root `llms.txt` links to `1.2.0/_agent/pages/...`, not to `latest/_agent/pages/...`

#### Scenario: Full dump unchanged
- **WHEN** agent documentation is published
- **THEN** `llms-full.txt` has the same content as it has with agent documentation turned off

#### Scenario: Opted out
- **WHEN** the site sets `agent_docs: false`
- **THEN** `llms.txt` entries link to HTML pages

### Requirement: Deprecated pages are marked in llms.txt
When agent documentation is published, the `llms.txt` entry of a deprecated page SHALL end with a parenthesised note that starts with `deprecated`, followed by `: ` and the reason when there is one, followed by `; use [<title>](<url>)` when there is a replacement (a note with only a replacement reads `(deprecated; use [<title>](<url>))`). The replacement link SHALL point at the replacement's Markdown rendition when it has one, and at its page URL otherwise. The entry of a page that is not deprecated SHALL NOT have such a note.

#### Scenario: Reason and replacement
- **WHEN** a page is deprecated with reason `Superseded` and replacement `Streaming`
- **THEN** its entry ends with `(deprecated: Superseded; use [Streaming](<url of the Streaming rendition>))`

#### Scenario: Bare deprecation
- **WHEN** a page is deprecated with no reason and no replacement
- **THEN** its entry ends with `(deprecated)`

#### Scenario: Replacement without a rendition
- **WHEN** a page is deprecated and its replacement is a page excluded from agent documentation
- **THEN** the note links to the replacement's page URL

#### Scenario: Page that is not deprecated
- **WHEN** a page is not deprecated
- **THEN** its entry has no deprecation note
