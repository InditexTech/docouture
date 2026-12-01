# Proposal

## Why

GitHub issue #319: on a Versioned (Full History) site, `llms.txt` / `llms-full.txt` are unusable. `llms-txt.js` aggregates every component version into one site-wide pair, so Weave.js (14 release tags + `prerelease`) publishes a 446,005-byte `llms.txt` with 15 versions concatenated under the same eight headings, and a ~17 MB `llms-full.txt`. No LLM can ingest either, and a consumer cannot tell which version a link belongs to without parsing its URL. It goes unnoticed in dev and PR builds because `antora-playbook.local.yml` builds `HEAD` only.

Separately, `html-to-markdown.js` takes a fence's language only from a `language-*` class, but the Shiki highlighter emits `<code data-lang="ts">` with no such class, so almost every fence in `llms-full.txt` has no language (about 3 labelled against ~2,660 bare fences in a sample of the live file).

## What Changes

- Root `llms.txt` / `llms-full.txt` cover only each component's latest version (Antora's `component.latest`: the newest non-prerelease, falling back to the prerelease when no release exists). Every URL in them points at that version.
- Every component version additionally publishes its own `llms.txt` / `llms-full.txt` under its URL prefix (`/<version>/` for the `ROOT` component, `/<component>/<version>/` otherwise), listing only that version's pages and using that version's own `llms.summary` / `exclude`.
- The old all-versions aggregate is dropped, with no opt-in and no new config key.
- `html-to-markdown` reads the fence language from `data-lang` first and falls back to the `language-*` class.
- Docs and skill reference text that describe "one aggregate at the site root" are updated.
- Visible behavior change: sites with several versions get a much smaller root pair and new per-version files; anyone consuming the merged root file loses the older versions there (still reachable via the per-version files). Whether to flag this as **BREAKING** in release notes is left to release time.

## Capabilities

### New Capabilities
- `site-llms-txt`: which versions the root and per-version `llms.txt` / `llms-full.txt` cover, where per-version files are published, and that fenced code in `llms-full.txt` carries the page's declared language.

### Modified Capabilities

None. `site-published-urls` already requires every `llms.txt` link and `Source:` line to be base URL + `pub.url`, which covers the new per-version files unchanged. No existing spec promised a single aggregate.

## Impact

- `code/packages/antora-extensions/lib/llms-txt.js` and `llms-txt.spec.js` (per-version accumulators, latest-only root, prefix derivation, multi-version cases; the spec helper's fake component needs `latest`).
- `code/packages/antora-extensions/lib/html-to-markdown.js` and `html-to-markdown.spec.js` (`data-lang` case).
- Docs: `docs/src/modules/main/pages/reference-integrations.adoc`, `reference-ai-first-approach.adoc`, `reference-antora-descriptor-configuration.adoc` (`summary` / `exclude` now apply per version).
- Skill reference: `skills/docouture-docs-internals/reference/antora-extensions.md` (its tracked `.agents/skills/` copy follows the `skills-authoring` skill).
- No `code/CHANGELOG.md` edit: the entry is generated from the issue (`kind/bug`).
- Out of scope: per-page Markdown, chunked JSONL, manifest / `versions.json` (a separate enhancement), a `/latest/llms.txt` alias, a "Versions" index section in root `llms.txt`.
