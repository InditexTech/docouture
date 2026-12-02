# @inditextech/docouture-antora-extensions

Registered under `antora-playbook.yml`'s **`antora.extensions`** key — a different key,
and a different kind of extension, from `docouture-writing-docs-pages`' `asciidoc.extensions`
(`@inditextech/docouture-asciidoc-extensions`). This one hooks Antora's own site-generation
pipeline rather than the AsciiDoc processor; listing either package under the other's key
makes Antora log a warning and skip it.

One package require registers six sub-extensions together — they can't be enabled
individually:

| sub-extension         | reads                                                             | does                                                                                                                                                                                                                                                                                                   |
| --------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| module switcher       | `nav_modules:` in `docs/src/antora.yml`                           | stamps each nav tree with its module/title/description/icon, so the UI can show one module's nav at a time with a switcher — see `reference/page-patterns.md`'s "Mono-module vs. multi-module" section. A no-op until `nav_modules:` is authored                                                       |
| site footer           | `footer:` in `docs/src/antora.yml`                                | resolves a structured `footer: groups: […]` list of link groups and attaches it to the component version, for the UI's footer partial. A no-op until `footer:` is authored                                                                                                                             |
| search index          | (nothing authored)                                                | builds a full-text search index at build time, published per component version. **This is what the UI bundle's own search dialog reads** — without this extension registered, the search UI renders but has nothing to search                                                                          |
| `llms.txt` generation | `llms:` in `docs/src/antora.yml` (optional `summary`/`exclude`)   | generates `llms.txt` and `llms-full.txt` for LLM ingestion (see `https://llmstxt.org`). The site root pair covers only each component's latest version; each component version also publishes its own pair under its URL prefix, with that version's own `summary`/`exclude`. With the agent-ready artifacts on (the default) each entry links to the page's Markdown rendition and a deprecated page is marked `(deprecated: reason; use [Title](url))`; `exclude` also keeps a page out of `_agent/`                           |
| agent-ready artifacts | `agent:` in `docs/src/antora.yml` (optional `kinds`), and `:page-kind:` / `:page-since:` / `:page-deprecated:` / `:page-replaced-by:` / `:page-symbols:` in page headers | publishes, per component version, `_agent/pages/<module>/<path>.md` (one Markdown rendition per page), `_agent/chunks.jsonl` (one record per section) and `_agent/manifest.json`, plus `_agent/versions.json` at the site root; `llms.txt` links to the renditions. **On by default** — `agent_docs: false` on the playbook's extension entry turns it off, page-attribute validation included. An invalid attribute (unknown kind, malformed `since`, unresolvable `replaced-by`) fails a strict build. With `duplicate_latest_version` on, `latest/` also carries copies of these files and of the `llms` pair |
| Shiki prewarm         | `asciidoc.attributes.source-highlighter` in `antora-playbook.yml` | pre-builds the Shiki syntax highlighter once, up front. Only useful if `source-highlighter: shiki` is actually set — this site keeps Antora's default `highlight.js` instead, so this sub-extension runs unconditionally but has nothing to prewarm for. Harmless, just a small unused build-time cost |

## Authoring the optional keys

All four authored keys (`nav_modules`, `footer`, `llms`, `agent`) live in `docs/src/antora.yml`,
not the playbook — `site.keys` there is declared as a flat primitive map and can't carry
a nested list, so the component descriptor is the one place a nested structure can be
authored:

```yaml
# docs/src/antora.yml
nav_modules:
  - module: framework
    title: Framework
    description: One-line description.
    icon: design/grid-outlined

footer:
  groups:
    - title: Resources
      links:
        - text: Home
          url: ROOT:index.adoc
        - text: Repository
          url: https://github.com/example/example

llms:
  summary: >-
    One or two sentences describing what this site documents — becomes the
    blockquote under the site title in the generated llms.txt.
  # exclude:
  #   - module:some-internal-page.adoc

agent:
  # page kinds beyond the defaults (concept, tutorial, guide, reference,
  # migration, release-notes, faq, contributing) that `:page-kind:` may name;
  # a kind declared by any version of the component is accepted in all of them
  kinds:
    - api
```

`url`/`links[].url` values are either a page ID (the same string `xref:...[]` accepts) or
a literal URL — a page ID that resolves to nothing is dropped with a warning rather than
rendered dead.
