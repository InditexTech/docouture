# Tasks

## 1. Fence language

- [x] 1.1 In `code/packages/antora-extensions/lib/html-to-markdown.js` (`pre` case), read `code.getAttribute('data-lang')` first and fall back to the `language-*` class
- [x] 1.2 Add `html-to-markdown.spec.js` cases: `data-lang` only, class only, both (`data-lang` wins), neither (bare fence)

## 2. Per-version generation

- [x] 2.1 Refactor `llms-txt.js` so each component version is collected into its own `{ sectionsByHeading, fullParts, summary }` instead of shared accumulators
- [x] 2.2 Emit `llms.txt` / `llms-full.txt` per version at `[<component>/]<version>/` (no component segment for `ROOT`), using that version's own summary and exclusions
- [x] 2.3 Add the `pub.url` prefix guard: skip a version's files and `logger.warn` when its pages do not sit under the computed prefix
- [x] 2.4 Track emitted `out.path` values and never add two files at one path (versionless `ROOT` component)

## 3. Root files

- [x] 3.1 Build the root pair from each component's `component.latest` only; keep component-title heading prefixes for multi-component sites and first-declared summary wins
- [x] 3.2 Remove the all-versions aggregation path; no new config key

## 4. Tests

- [x] 4.1 Update `llms-txt.spec.js` helper so the fake component has `name` and `latest`, and support several versions and components
- [x] 4.2 Cases: root covers only latest (release + prerelease); prerelease-only root; multi-component root; per-version pair for `ROOT` and for a named component; per-version `exclude`/`summary`; versionless `ROOT` yields one `llms.txt`; guard skips with a warning; per-version links follow `site.url`
- [x] 4.3 Run `pnpm nx test @inditextech/docouture-antora-extensions` and `pnpm nx lint @inditextech/docouture-antora-extensions` from `code/`

## 5. Docs and skills

- [x] 5.1 Update `docs/src/modules/main/pages/reference-integrations.adoc` and `reference-ai-first-approach.adoc` (root = latest, per-version files, fence language)
- [x] 5.2 Note in `reference-antora-descriptor-configuration.adoc` that `llms.summary` / `exclude` apply per version
- [x] 5.3 Update the `llms.txt` row in `skills/docouture-docs-internals/reference/antora-extensions.md`; follow the `skills-authoring` skill for the tracked `.agents/skills/` copy
- [x] 5.4 Keep the AGENTS.md documentation-state ledger rows `current`

## 6. Verify

- [x] 6.1 Build the docs site with a multi-version fixture or local playbook and check root vs per-version `llms.txt` sizes and fence languages in `llms-full.txt` (local single-version build: root pair and `prerelease/` pair identical; the multi-version cases are covered by unit tests)
- [x] 6.2 Run `openspec validate fix-llms-txt-per-version --strict`
- [ ] 6.3 Open the PR with `Closes #319`
