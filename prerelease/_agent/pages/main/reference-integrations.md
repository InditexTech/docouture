# Integrations

Source: https://inditextech.github.io/docouture/prerelease/main/reference-integrations/

Build-time and content capabilities that ship with every scaffolded site — as opposed to [UI Bundle](reference-ui-bundle.md)'s site chrome, or [Custom AsciiDoc components](reference-custom-asciidoc-components.md)'s authoring blocks. Grouped by what they’re for.

## Authoring & content

### Diagrams — Kroki

`[mermaid]`, `[plantuml]`, `[graphviz]`, `[bpmn]`, `[excalidraw]` and over a dozen more diagram languages (see `@inditextech/docouture-asciidoc-extensions’ `lib/kroki-config.js` for the full, live-verified list) render as real diagrams via a self-hosted [Kroki](https://kroki.io) service, enabled by default (`kroki-enabled: true`, `kroki-diagram-types` in `antora-playbook.yml` — see [Antora Playbook](reference-antora-playbook-configuration.md)). The service starts itself automatically the first time a build needs it ([Docker](https://www.docker.com) required); `docouture teardown kroki` stops it, `docouture eject kroki` copies its compose definition out for customization. Mermaid diagrams get this site’s own theming baked in server-side.

The classic asciidoctor-diagram/asciidoctor-kroki positional shorthand works — `[plantuml,architecture,png]` resolves `target`/`format` from position, same as `[plantuml,format=png]` — alongside `jpeg`/`pdf`/`base64` raster formats and a `txt`/`atxt`/`utxt` text-rendering family (Kroki’s own ASCII-art-style output, no image at all), each gated per diagram type against what Kroki’s own server actually accepts. Any named attribute beyond the built-in set is forwarded to Kroki as a diagram-specific option (e.g. `[structurizr,view-key=SystemContext]`). Without Docker, or with the feature disabled, a diagram block renders as its own literal source text rather than failing the build. `role=zoom-in` (also honored on a plain `image::` block) adds a click-to-zoom fullscreen overlay. Full syntax: [Custom AsciiDoc components](reference-custom-asciidoc-components.md).

### Syntax highlighting — Shiki

`source-highlighter: shiki` in `antora-playbook.yml` switches every code block from [Antora](https://antora.org)'s own client-side default ([highlight.js](https://highlightjs.org)) to build-time, static highlighting. `@inditextech/docouture-antora-extensions’ [Shiki](https://shiki.style) prewarm step builds the highlighter once up front rather than per-block.

### Changelog pages

[Changelog](changelog/index.md)'s per-version sections are generated at build time from
`code/CHANGELOG.md`, not hand-copied: `@inditextech/docouture-antora-extensions` parses
every cut  [x.y.z] section, converts its `# Section` headings and `- [#PR](url)
text` bullets to AsciiDoc, and appends each one as a `== vX.Y.Z` section directly onto
whatever page already lives at `changelog/index.adoc` — only on a site that has one; a
site with no changelog page is left untouched.

`## [Unreleased]` is handled differently from a real cut release: it never becomes a `== vX.Y.Z` section (Keep a Changelog doesn’t consider "unreleased" a version either), but its content still renders as a plain `== Unreleased` section — and only on the component version Antora resolved as `prerelease` (the version built from `main`, never itself tagged). Any real, tagged release’s own changelog page never shows it: a tag is an immutable snapshot, and `[Unreleased]` is by definition whatever has landed on `main` since. An empty `[Unreleased]` heading (nothing merged since the last cut) renders no section at all rather than an empty one.

The file is read once per build, off disk, applied identically to every component version being built — not resolved per-ref through git, so a real release tag’s own changelog page reflects whatever `code/CHANGELOG.md` says on disk right now, not that tag’s own historical copy of the file. In practice this only matters for the cut releases: a tagged version’s page shows every `## [x.y.z]` section on disk, no more and no less, regardless of which ref cut it. Override the default `code/CHANGELOG.md` location (resolved relative to the playbook’s own directory) with `changelog_path` on the extension’s registration entry:

```yaml
antora:
  extensions:
    - require: '@inditextech/docouture-antora-extensions'
      changelog_path: ../code/CHANGELOG.md
```

## Discovery & search

### Full-text search

`@inditextech/docouture-antora-extensions` builds a search index at build time, published per component version, that the UI bundle’s search dialog reads directly ([UI Bundle](reference-ui-bundle.md)). No manual wiring — registering the extension is enough. Result links include the path of the playbook’s `site.url` (for example `/<repo>` on GitHub Pages).

### AI ingestion — `llms.txt`

Every build publishes `llms.txt` (a Markdown index) and `llms-full.txt` (a full Markdown dump) at the site root, alongside `sitemap.xml` — the [llms.txt convention](https://llmstxt.org), letting an agent read the site without scraping rendered HTML. On a versioned site the root pair covers only each component’s latest version (the newest release, or the prerelease while no release exists yet), so it stays small however many versions are published. Every version also publishes its own pair under its URL prefix — for example `/<version>/llms.txt` and `/<version>/llms-full.txt`, or `/<component>/<version>/…` for a named component — for an agent that needs a specific release. Code blocks in `llms-full.txt` keep the language the page declared. Links are absolute (built from `site.url`) when it is set, and root-relative otherwise. With the agent-ready artifacts below (on by default), each `llms.txt` entry links to the page’s Markdown rendition instead of its HTML page, and the entry of a deprecated page ends with `(deprecated: <reason>; use [<title>](<url>))` (reason and replacement only when the page declares them); `llms-full.txt` is unchanged. Configured under `docs/src/antora.yml’s `llms` key (see [Antora Descriptor](reference-antora-descriptor-configuration.md)) — `summary` becomes the blockquote under the site title; `exclude` leaves specific pages out of both files and out of the `_agent/` artifacts. See also [AI-First approach](reference-ai-first-approach.md) for the broader philosophy this feeds into.

### Agent-ready artifacts — `_agent/`

Next to the HTML, every build publishes what a coding agent needs to read documentation that matches the version a project installed. Under each version’s URL prefix (`/<version>/` for the `ROOT` component, `/<component>/<version>/` otherwise):

| File | What it is |
| --- | --- |
| `_agent/pages/<module>/<path>.md` | One Markdown rendition per page: its title, a `Source:` line with its URL, then the body. Code fences keep their language. A link to another page of the same version is a relative link to that page’s rendition; every other link and every image is an absolute URL. A deprecated page opens with a `Deprecated` quotation. |
| `_agent/chunks.jsonl` | One JSON record per heading-delimited section, code included: `id`, `page`, `title`, `module`, `kind`, `since`, `deprecated`, `hierarchy`, `heading`, `level`, an anchored `url` and the section’s Markdown `content`. |
| `_agent/manifest.json` | One entry per page: `id`, `title`, `module`, `kind`, `since`, `deprecated`, `deprecatedReason`, `replacedBy`, `symbols`, `description`, `url` and the `markdown` URL of its rendition. |

At the site root, `_agent/versions.json` lists every published version of every component: which is the latest, which are prereleases, where each version’s `llms.txt` and `manifest.json` are, and the `/latest/` URL of the latest version when that alias is published. `llms.txt` stays the single entry point: it links to each page’s rendition and marks deprecated pages.

The pages in a set are the ones `llms.txt` lists: pages on the `home` layout, pages in the `llms` key’s `exclude` list and pages with no document title are left out. The `kind`, `since`, deprecation and `symbols` values come from the page attributes described in [AI-First approach](reference-ai-first-approach.md). Output is reproducible byte for byte (no timestamps). `_agent/` is on by default; set `agent_docs: false` on the extension’s playbook entry to turn it off (see [Antora Playbook](reference-antora-playbook-configuration.md)).

### Reusing the Markdown converter

The HTML-to-Markdown converter behind `llms-full.txt` is public API. It is the export of `@inditextech/docouture-antora-extensions/html-to-markdown`:

```js
const htmlToMarkdown = require('@inditextech/docouture-antora-extensions/html-to-markdown')

const markdown = htmlToMarkdown(page.contents.toString(), {
  // Called with every link target (tag 'a') and image source (tag 'img') in the
  // output. Return a string to replace the target; anything else keeps it.
  rewriteHref: (value, { tag }) => (tag === 'a' && value.endsWith('/') ? `${value}index.md` : undefined),
})
```

It converts the article body Antora has already rendered for one page (what `page.contents` holds when an extension runs on `navigationBuilt`), keeps each code fence’s language, and never calls `rewriteHref` for an anchor that has no text.

> **Important**
> The package now declares an `exports` map, so only its root (the Antora extension), `./html-to-markdown`, `./resources/*` and `./package.json` resolve by package name. A deep import of any other file, such as `@inditextech/docouture-antora-extensions/lib/html-to-markdown`, fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`: switch to the `./html-to-markdown` specifier.

## Site reliability & URLs

### External link checking

Docouture no longer ships an external link checker: crawling live hosts from CI failed releases on healthy links and on the site’s own not-yet-published `site.url`. Antora’s strict build (`runtime.log.failure_level: error`) still fails on a broken `xref:` or a missing include. See [v1.3.0](release-notes/1-3-0.md).

### URL routing: the `/latest/` alias

Rather than Antora’s own `urls.latest_version_segment` (whose default `replace` strategy turns one real version segment into a permanent redirect stub the moment a release exists — see [Versioning modes](guides-versioning-modes.md)), `duplicate_latest_version: true` on the `antora.extensions` registration entry republishes whichever version Antora computes as latest a **second** time, under `/latest/…`, as a genuinely independent copy — so both the real version segment and `/latest/` stay real content. The copy also carries that version’s `llms.txt`, `llms-full.txt` and everything under `_agent/`, byte for byte, so an agent with no pinned version has one stable URL to start from (for example `/latest/llms.txt`). Nothing inside those copies is rewritten: the `url` and `markdown` values in `manifest.json` and `chunks.jsonl` and the links in `llms.txt` keep pointing at the real version, the renditions' relative links keep working inside the copy, and `_agent/versions.json` gives the latest version an `alias` URL when the copy exists. Nothing is copied while the latest version is still a prerelease.

By default the `/latest/` pages are **not** listed in `sitemap.xml`: Antora builds the sitemap from its own page catalog only, and the copy is added to the site afterwards. Sitemap-driven indexers can opt in with the object form of the option:

```yaml
antora:
  extensions:
    - require: '@inditextech/docouture-antora-extensions'
      duplicate_latest_version:
        sitemap: true
```

Once enabled, every page of the latest version also appears as `<site-url>/latest/<page>/` in the sitemap that lists its component: `sitemap.xml` for a single-component site, `sitemap-<component>.xml` otherwise (the `sitemap.xml` index itself is unchanged). The entries reuse the real page’s `<lastmod>`. Nothing is listed without an absolute `site.url`, because Antora generates no sitemap then, or while the latest version is still a prerelease.

> **Note**
> The copies keep `<link rel="canonical">` pointing at the real version, so a crawler
> reading the sitemap sees a `/latest/…` URL whose canonical is elsewhere. That is why the
> option is off by default; the canonical is deliberately not rewritten.

### Legacy URL redirects

For a site migrated from another documentation tool, arbitrary literal legacy URLs can redirect to whatever real page now answers the equivalent URL — configured as `from`/`to` URL templates on the `@inditextech/docouture-antora-extensions` registration entry itself (not `antora.yml`, since these apply across every ref a build aggregates, not per-version):

```yaml
antora:
  extensions:
    - require: '@inditextech/docouture-antora-extensions'
      redirects:
        - from: '/docs/main/old-page'
          to: '/main/new-page'
        - from: '/docs/**'
          to: '/main/**'
```

`*` captures one path segment,  captures the remainder. Rules are first-match-wins
in authoring order — an exact override belongs ahead of a broad `` catch-all.
