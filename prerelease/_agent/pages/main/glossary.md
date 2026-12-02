# Glossary

Source: https://inditextech.github.io/docouture/prerelease/main/glossary/

## Component

An [Antora](https://antora.org) unit of documentation: a directory with its own `antora.yml`, one or more `modules/`, and (optionally) several **versions**. A scaffolded site starts with exactly one component.

## Module

A subdivision of a component with its own `nav.adoc` and `pages/` tree. A scaffolded site starts with two: `ROOT` (the landing page only) and `main` (everything else).

## Playbook

`antora-playbook.yml` — Antora’s single entry-point config file: which content to aggregate, which UI bundle to use, and which [AsciiDoc](https://asciidoc.org)/Antora extensions to load. See [Antora Playbook](reference-antora-playbook-configuration.md).

## Component descriptor

`antora.yml` (this site’s own lives at `docs/src/antora.yml`) — a component’s name, title, version, navigation list, and the docouture-specific keys (`nav_modules`/`footer`/`llms`/`not_found_module`) that `@inditextech/docouture-antora-extensions` reads. See [Antora Descriptor](reference-antora-descriptor-configuration.md).

## Resource ID

How Antora addresses content — `version@component:module:family$relative/path.adoc`, most of which defaults to the current page’s own context. `Quickstart` is a resource ID, not a file path.

## Standalone / Versioned

The two versioning modes `docouture new --mode` offers, decided once at scaffold time. Standalone keeps `main` as a permanent **prerelease** build and moves a single rolling `docs/stable` tag on each release — no historical archive, only "now" and "what’s next". Versioned keeps `main` as prerelease too, but gives every release its own immutable `docs/vX.Y.Z` tag forever, plus a `docs/.release-version` file tracking the next release’s target version — appropriate when old releases (an SDK, a CLI) must keep resolving unchanged after a new one ships. See [Versioning modes](guides-versioning-modes.md).

## Antora extension

A package registered under the playbook’s `antora.extensions` key — it hooks Antora’s own site-generation pipeline, running over the whole aggregated site model rather than a single page. This is where docouture’s module switcher, site footer, search index, `llms.txt` generation, Kroki/Shiki prewarm steps, legacy URL redirects and the `/latest/` alias live (`@inditextech/docouture-antora-extensions`). See [Architecture](architecture.md).

## Asciidoctor extension

A package registered under the playbook’s `asciidoc.extensions` key — it hooks the [Asciidoctor](https://asciidoctor.org) content processor itself, running per-page during AsciiDoc conversion. This is where docouture’s custom syntax lives — `[tabs]`, `[cards]`, `[accordion]`, `[feature-tabs]`, `[cta]`, the `label:`/`mono:` macros, table/video sizing attributes, and the Kroki/Shiki block implementations (`@inditextech/docouture-asciidoc-extensions`). Listing it under `antora.extensions` instead (or vice versa) makes Antora log a warning and skip it. See [Architecture](architecture.md).

## Publish driver

The package a publish target resolves to: named `@inditextech/docouture-publish-<target>`, looked up in the site’s own `node_modules` when `docouture publish <target>` runs. It does the actual work of getting a built site live — for `gh-pages`, the only driver docouture ships today, that means pushing `output.dir` to a `gh-pages` branch, plus fixes the bare `gh-pages` npm package doesn’t provide on its own: a default `github-actions[bot]` git identity, surfaced failures instead of silent ones, a clean orphan first commit, and an always-written `.nojekyll`. See [Publishing a documentation](guides-publishing-a-documentation.md).
