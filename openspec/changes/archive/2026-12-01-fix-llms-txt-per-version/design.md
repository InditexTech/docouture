# Design

## Context

`llms-txt.js` runs on `navigationBuilt` and loops `component.versions`, pushing every eligible page into one shared `sectionsByHeading` map and one `fullParts` list, then writes a single `llms.txt` / `llms-full.txt` into `siteCatalog`. Per-version config is already keyed `version@name` (`descriptors`), so `summary` / `exclude` are version-aware today; only the accumulation is site-wide. Output lives in `siteCatalog`, not `contentCatalog`, so `duplicate-latest-version` (which clones only `contentCatalog` files) does not copy it.

Antora facts relied on (`@antora/content-classifier` 3.2): `component.latest` is the first non-prerelease version, else `versions[0]`; `siteCatalog.addFile` only pushes, with no duplicate-path check. `@antora/content-classifier` is only a devDependency of `antora-extensions`, so its path helpers are not available at runtime. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Root pair = latest version per component; one pair per component version under its URL prefix.
- No new config; behavior identical for single-version sites apart from the extra per-version files.
- Fence language from `data-lang`, then `language-*`.

**Non-Goals:**
- All-versions aggregate or opt-in flag (dropped).
- `/latest/llms.txt` alias, "Versions" index in root, summary fallback for tags without `llms:`.
- Per-page Markdown, manifest, `versions.json`.

## Decisions

- **Per-version collection, then compose.** Refactor `collectComponentVersionLlms` to return its own `{ sectionsByHeading, fullParts, summary }` instead of mutating shared accumulators. Write each version's pair from that result; the root pair is built from the results of each component's `component.latest`. Alternative (filter the shared accumulators afterwards) rejected: it keeps the interleaving bug one step away and makes per-version summaries awkward.
- **Root = `component.latest`.** It already excludes prereleases when a release exists and falls back to the prerelease otherwise, so a fresh site keeps a non-empty root file. Deliberately not copying `duplicate-latest-version`'s "do nothing when latest is a prerelease" policy: that avoids aliasing unreleased content under `/latest/`, whereas an empty root `llms.txt` would regress today's output. The root summary is the latest version's `llms.summary`, first component to declare one wins, as today.
- **Prefix by string, guarded by `pub.url`.** The per-version prefix is `[<component>/]<version>/` (`ROOT` contributes no component segment), the same construction `duplicate-latest-version` uses. `componentVersion.url` is rejected (it is the start page, equal to the version root only when `start_page` is `ROOT:index.adoc`) and Antora's `computeOut` is unavailable at runtime. Guard: if any eligible page's `pub.url` does not start with `/<prefix>` (for example `latest_version_segment` replaced the segment, which the starter deliberately does not set), skip that version's files and log a warning rather than publish them at a wrong path.
- **Dedupe by output path.** A versionless `ROOT` component yields prefix `''`, so its per-version path equals the root path. Track emitted `out.path` values and never add a second file at the same path.
- **Per-version heading logic.** `multiComponent` prefixing of headings applies to the root pair only; a per-version pair is single-component, so its headings are the module titles alone. Each per-version file's H1 stays the site title (no version suffix) to keep the format identical to the root file.
- **Fence language.** In the `pre` case, read `code.getAttribute('data-lang')` first, then the existing `language-*` class lookup. Unlabelled blocks stay bare; nothing can recover a language the page never declared.
- **Spec home.** New `site-llms-txt` capability; `site-published-urls` is unchanged because its llms link rule already covers every `llms.txt`.

## Risks / Trade-offs

- Root consumers lose the merged older-version view → older versions stay reachable via per-version files; call it out in release notes.
- Output size: total published llms bytes stay about the same (the same pages, now split and the latest written twice), but per-version `llms-full.txt` is still ~1 MB on a large site → accepted; richer artifacts are a separate enhancement.
- Prefix construction can drift from Antora's real URL layout under unusual `urls` config → the `pub.url` guard turns a wrong path into a skipped file plus a warning.
- Existing spec helper builds components without `latest` → give the fake component `latest` (and `name`) rather than adding a `versions[0]` fallback to production code.
