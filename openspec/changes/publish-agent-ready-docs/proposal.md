# Proposal

## Why

GitHub issue #321: Weave.js built a local Antora extension that publishes agent-ready artifacts next to its HTML site, and measured the effect on ten graded coding tasks (5 repeats on Haiku 5.5, 3 on Sonnet 5.5): 52% / 57% with no docs, 92% / 100% with published Markdown plus an agent index. That extension reaches into docouture internals (a deep import of `lib/html-to-markdown`, which has no `exports` map and may break on any release) and reimplements work docouture is better placed to provide. docouture's own `llms.txt` / `llms-full.txt` (fixed per version in #319) is a single page-agnostic dump: it has no per-page Markdown, no sections an agent can retrieve, no page metadata, and no machine-readable list of versions. The previous change deferred exactly this ("per-page Markdown, chunked JSONL, manifest / `versions.json`" and a `/latest/llms.txt` alias).

## What Changes

- **Public `html-to-markdown`.** The antora-extensions package gains an `exports` map exposing `.`, `./html-to-markdown`, `./resources/*` and `./package.json` (`main` stays). `htmlToMarkdown(html, { rewriteHref })` can rewrite every link target and image source. **BREAKING**: every other deep import (any other `lib/*` file) stops resolving.
- **Page metadata attributes.** Optional `:page-kind:`, `:page-since:`, `:page-deprecated:` (presence = deprecated, value = free-text reason), `:page-replaced-by:` (a page ID) and `:page-symbols:` (comma-separated). Kinds come from a default set that a component descriptor extends through a new `agent.kinds` key. Invalid values are build errors; pages that declare none are unaffected.
- **Agent artifacts, on by default.** For every component version, under `<prefix>/_agent/`: `pages/<module>/<path>.md` (one Markdown rendition per page, fences keep their language, links rewritten to the same version's Markdown), `chunks.jsonl` (one record per heading-delimited section, code included) and `manifest.json` (per-page metadata). At the site root, `_agent/versions.json` lists every version, which is latest and which are prereleases. A playbook flag, `agent_docs: false`, turns all of it off, including the metadata validation.
- **`llms.txt` becomes the single entry point.** With agent artifacts published, `llms.txt` entries link to each page's Markdown rendition and mark deprecated pages with their reason and replacement. No separate `_agent/index.md` is produced. `llms-full.txt` is unchanged.
- **`/latest/` carries the new files.** `duplicate-latest-version` also publishes the latest version's `llms.txt`, `llms-full.txt` and `_agent/**` under `latest/` (they live in `siteCatalog`, which it does not clone today). `manifest.json` and `chunks.jsonl` inside keep the real-version URLs.
- Docs and skill references describing `llms.txt`, the playbook and descriptor keys, and the page attributes are updated.
- Ships as one change, one branch and one PR. Visible behavior change for existing sites: new files under `_agent/` and per-version `llms.txt` links pointing at `.md` pages; no failure risk unless a page already sets `:page-kind:` (or the other four) with values outside the rules above.

## Capabilities

### New Capabilities
- `antora-extensions-public-api`: the antora-extensions package's declared entry points and the public `htmlToMarkdown` contract, including `rewriteHref`.
- `site-page-metadata`: the five `:page-*:` attributes, the default and extensible kind vocabulary, and how each is validated.
- `site-agent-docs`: the per-version `_agent/` artifacts (Markdown pages, chunks, manifest), the site-root `versions.json`, link rewriting, eligibility, and the `agent_docs` opt-out.
- `site-latest-alias`: which generated files `duplicate-latest-version` also publishes under `latest/`, and that their contents are byte-identical copies.

### Modified Capabilities
- `site-llms-txt`: `llms.txt` links to Markdown renditions and marks deprecated pages when agent artifacts are published.
- `site-published-urls`: the llms link rule is narrowed to links to HTML pages, and a new rule covers the URLs inside agent artifacts.

## Impact

- `code/packages/antora-extensions/`: `package.json` (`exports`), `lib/html-to-markdown.js`, `lib/llms-txt.js`, `lib/duplicate-latest-version.js`, `index.js` (registration and ordering note), and new `lib/agent-docs.js`, `lib/page-metadata.js`, `lib/eligible-pages.js`, each with a spec; existing specs extended.
- Consumers of the package: `code/packages/cli/src/lib/kroki-compose.ts` resolves `resources/kroki-compose.yml` by package name, so `./resources/*` must stay exported. Weave.js has to switch its deep import (or drop its local extension) when it upgrades.
- Starter and example playbooks and descriptors (`code/packages/cli/templates/starter/**`, `code/packages/example/**`): commented documentation of `agent_docs` and `agent.kinds`; the starters already enable `duplicate_latest_version`.
- Docs: `reference-ai-first-approach.adoc`, `reference-integrations.adoc`, `reference-antora-playbook-configuration.adoc`, `reference-antora-descriptor-configuration.adoc`.
- Skills (with their `.agents/skills/` mirrors, per `skills-authoring`): `docouture-docs-internals/reference/antora-extensions.md` and `docouture-writing-docs-pages`.
- Issue hygiene: #321 needs a `[type]` title (suggested `[indexing]`, as #319 used) before the PR closes it; no `code/CHANGELOG.md` edit, since the entry is generated from the issue.
- Out of scope: refactoring `search-index.js` onto a shared section splitter, a size-budgeted `_agent/index.md`, deriving or pre-filling `:page-kind:` in the authoring-guide skeletons, UI rendering of the metadata (deprecated banner, "since" badge), typings for `html-to-markdown`.
