# Design

## Context

`llms-txt.js` already shows the shape this change follows: a `navigationBuilt` listener that reads each page's converted HTML (`page.contents`, chrome-free at that point), converts it with `html-to-markdown`, and adds files to `siteCatalog`. See proposal.md for motivation and the specs for the observable contract. Facts the approach relies on, checked against the repo and Antora 3.2:

- `siteCatalog` has `addFile` (no duplicate-path check), `removeFile` and `getFiles()` (a copy of the list). Files added at `navigationBuilt` are all present by `pagesComposed`.
- `duplicate-latest-version.js` runs at `pagesComposed`, clones only `contentCatalog` files, and already has the path surgery for swapping a version segment for `latest` (`withReplacedVersionSegment`). Its config key is read as `config.duplicateLatestVersion`, which only works when authored `duplicate_latest_version` (Antora camel-cases playbook keys). The starters enable it.
- `redirects.js` also adds files to `siteCatalog`, some under version prefixes, so "copy everything under the prefix" would copy redirect stubs.
- A page's `asciidoc.attributes` is `doc.getAttributes()`: every header attribute, `page-*` included. A bare `:page-deprecated:` is present with value `''`; `:!page-deprecated:` removes the key. Antora itself tests `'page-partial' in attributes`.
- Xrefs and images in `page.contents` are page-relative, produced by `computeRelativeUrlPath(currentPage.pub.url, target.pub.url, hash)`; they are not root-relative.
- The CLI resolves `@inditextech/docouture-antora-extensions/resources/kroki-compose.yml` by package name (`createRequire(...).resolve`), so an `exports` map that omits it breaks `docouture eject kroki` and `teardown kroki`.
- `publish-gh-pages` writes `.nojekyll` by default (`options.nojekyll !== false`), so an `_agent/` directory is served on GitHub Pages.
- Per-version config is already keyed `version@name` in `contentAggregated` listeners (`llms`, `footer`, `nav_modules`); `agent` follows suit.

## Goals / Non-Goals

**Goals:**
- One discoverable entry point (`llms.txt`) that leads an agent to version-matched Markdown, plus a machine-readable manifest and version list.
- Zero new authored files for existing sites; metadata and `agent.kinds` are opt-in content.
- One mechanism for the `latest/` alias, not two.
- Output reproducible byte for byte.

**Non-Goals:**
- Moving `search-index.js` onto the new section splitter (it keeps its own walk).
- A size-budgeted index, `llms-full.txt` link rewriting, a per-component opt-out.
- Rendering the metadata in the UI, or deriving `kind` from the navigation or file names.

## Decisions

- **A new extension on small shared modules, not a bigger `llms-txt.js`.** `llms-txt.js` stays a producer of two text files; the new `agent-docs.js` owns validation and the `_agent/` tree. Shared, pure helpers are extracted: `eligible-pages.js` (page filter, `llms.exclude` resolution and the `home` layout rule, moved out of `llms-txt.js`), `agent-layout.js` (version prefix, rendition path, page id, published URL), `page-metadata.js` (read and validate the five attributes) and `page-sections.js` (split page HTML into heading-delimited sections). Alternatives: copy `llms-txt.js` and diverge (a third near-identical page walk next to `search-index` and `llms-txt`), or fold everything into `llms-txt.js` (mixes two output contracts, and the file is already large). `llms-txt.js` needs from this only the rendition URL and the deprecation fields, which are pure functions of a page, so no shared run-time state and no registration-order coupling between the two.
- **Whole-page Markdown and chunks are produced differently.** A rendition is `htmlToMarkdown(page.contents, { rewriteHref })`. Chunks come from walking the parsed HTML the way `search-index.js` does (open every wrapper that contains a heading, start a new section at an `h1`-`h4` with an id, collect the other blocks' HTML), then converting each section's HTML with `htmlToMarkdown`. Splitting the generated Markdown by `#` lines was rejected: shell comments inside fences start with `#`, and heading ids are lost.
- **`rewriteHref` keeps the converter free of site knowledge.** `htmlToMarkdown` only offers a hook (called for `a[href]` and `img[src]`, with `{ tag }`); `agent-docs.js` supplies the policy. The policy: skip external, fragment-only and non-http(s) schemes; resolve everything else against the page's own `pub.url` to a site path; if that path is an eligible page of the same version, produce a relative path to its rendition (fragment kept); otherwise produce the absolute published URL. Chunks use the same policy except that renditions are linked by absolute URL, since a chunk is read away from its page. Exact-match lookup on `pub.url` works for every `html_extension_style` because both sides come from Antora.
- **Metadata semantics.** Presence of `page-deprecated` means deprecated (the value is the reason); this is why the reader checks the key, not truthiness. `replaced-by` resolves with the existing `resolveUrl` helper using the page's own component, version and module, the same way `llms.exclude` entries resolve. Reports use `logger.error`, so the starter's `failure_level: error` fails the build and lenient sites still publish with the invalid field unset. Only `agent-docs.js` reports; `llms-txt.js` reads the same fields silently.
- **Allowed kinds are the defaults plus every `agent.kinds` declared by any version of the component.** Older tags are immutable and built on every run, so validating them against only their own descriptor would fail the whole site as soon as a vocabulary grows. Alternative considered: a playbook-level list (covers old tags too, but splits per-component content config across two files, against the `llms:` precedent).
- **Opt-out removes the feature entirely, validation included.** `agent_docs: false` is read as `config.agentDocs === false`; absent, bare-string registration and any other value keep it on. A site already using `:page-kind:` for another purpose is only exposed while the feature is on.
- **`llms.txt` is the single entry point (no `_agent/index.md`).** With the feature on, entries link to renditions and deprecated entries get a note; `llms-full.txt` is untouched. The format of a deprecated entry is `(deprecated[: reason][; use [Title](url)])`; the reason is collapsed to one line and otherwise unescaped, which is a known limit (see Risks). `llms-txt.js` receives `config` so it can tell whether renditions exist.
- **The alias reuses `duplicate-latest-version`.** Its source selection gains the latest version's `siteCatalog` files whose path below the version prefix is `llms.txt`, `llms-full.txt` or starts with `_agent/` (an allow-list, because of the redirect stubs); the existing path surgery and `cloneFileUnderAlias` do the rest. A small exported predicate says which prefix the alias would use (or none), and `agent-docs.js` calls the same predicate to set `alias` in `versions.json`, so the two cannot disagree. Copies are byte-identical; manifests and chunks therefore keep canonical URLs and renditions keep relative links. Alternative rejected: have `agent-docs.js` write a second copy itself (two alias mechanisms to keep in step).
- **URLs.** One helper builds every new URL: base URL when `site.url` is a full URL, the site path prefix otherwise, then the published path. Existing `llms-full.txt` `Source:` lines and `llms.txt` HTML links keep the current base-URL-only rule (see Risks).
- **`exports` map.** `.`, `./html-to-markdown`, `./resources/*`, `./package.json`; `main` stays for resolvers that ignore `exports`. No alias for the old `lib/html-to-markdown` path: it was never public. A regression test resolves `resources/kroki-compose.yml` by package name and asserts that a `lib/` path is rejected.
- **Output order and shape.** Pages are ordered by id, keys are emitted in a fixed order, no timestamps; `schemaVersion: 1` on `manifest.json` and `versions.json` (as the search index envelope versions itself). `chunks.jsonl` has no header line.
- **Registration.** `registerAgentDocs(context, config)` is added after `registerLlmsTxt`, after `nav-modules` (it reads the same module titles for `hierarchy`). `index.js`'s ordering comment is updated. `registerLlmsTxt` now receives `config`.

## Risks / Trade-offs

- **The `exports` map seals imports** → Weave.js (and anyone else deep-importing `lib/*`) breaks on upgrade. Mitigation: keep `resources/*` and `main`, call it out as breaking in the PR and the release notes at release time; Weave can drop its local extension, which this change makes redundant.
- **A site already using `:page-kind:` and friends with its own vocabulary fails the build after upgrading** → Mitigation: declare `agent.kinds`, or `agent_docs: false`; flagged in the docs and release notes.
- **Output size and build time grow** (renditions plus chunks plus manifest per version, and three conversions per page) → measured on the `example` site (452 pages, one version): the `_agent/` set is 2.48 MB (renditions 0.76 MB, about the size of `llms-full.txt`; chunks 1.52 MB, because every record repeats its hierarchy and metadata; manifest 0.20 MB), about 3.2 times `llms-full.txt` and 1.8% of the 134 MB site, and the extensions' share of the build (the phase from `navigationBuilt` to `pagesComposed`) goes from about 1.4 s to 2.8 s in a build of about 40 s. GitHub Pages limits are far above the Weave.js worst case (about 15 versions at ~1 MB of `llms-full.txt` each, so about 37 MB).
- **A deprecation reason containing `)` or Markdown can break the one-line note** → reason is collapsed to a single line; further escaping is deferred.
- **A site whose `site.url` is only a path** gets the prefix in agent URLs but not in the existing `llms.txt` HTML links or `Source:` lines (a pre-existing gap) → noted, not fixed here.
- **Wrapper-heavy HTML splits oddly** (blocks that mix headings and content in an unexpected wrapper) → `page-sections.js` is tested on Asciidoctor's real section structure plus this project's block extensions (tabs, cards, accordion), as `search-index.js` already is.
- **A page-relative target that resolves outside the site** (`../../..`) → treated as unresolved and left as written.

## Migration Plan

1. Land everything in one PR on the existing branch; the packages release in lockstep, so the version bump and release notes happen at release time (a minor, with the `exports` change called out).
2. Downstream (Weave.js): upgrade, delete the local extension, declare `agent.kinds` for its own kinds, and point agents at `llms.txt` / `versions.json`.
3. Rollback for a site: set `agent_docs: false` (artifacts, validation and the `llms.txt` links all revert). Rollback for the package: revert the PR; no data migration.

## Open Questions

- Whether `search-index.js` should later adopt `page-sections.js` (follow-up issue, not needed for these specs).
- Whether `llms-full.txt` should link to renditions as well (it keeps HTML links today).
