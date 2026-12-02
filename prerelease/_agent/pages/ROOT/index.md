# Docouture

Source: https://inditextech.github.io/docouture/prerelease/

docouture turns an [Antora](https://antora.org) content tree into a themed, searchable documentation site in one command — `docouture new` scaffolds it, `docouture dev` serves it with live reload, and `docouture publish gh-pages` ships it.

## Get started

![A scaffold command turning into a running site](https://inditextech.github.io/docouture/prerelease/_images/card-quickstart.jpg)

Start here

[Quickstart](../main/quickstart.md)

Scaffold a site and see it running locally in a few commands.

![A content pipeline diagram connecting a page](https://inditextech.github.io/docouture/prerelease/_images/card-about.jpg)

Overview

[About](../main/index.md)

What docouture actually ships, and why it exists.

![A terminal-style browser window with a command palette and a folder navigation tree](https://inditextech.github.io/docouture/prerelease/_images/card-cli-reference.png)

Reference

[CLI reference](../main/reference-cli.md)

Every `docouture` command, its flags, and what it actually does.

![Layered building blocks connecting content sources](https://inditextech.github.io/docouture/prerelease/_images/card-architecture.jpg)

Design

[Architecture](../main/architecture.md)

How the CLI, the Antora pipeline and the themed UI bundle fit together.

## Key features

- [Scaffold in one command](#feature-tabs-panel-1)
- [Its own design tokens](#feature-tabs-panel-2)
- [Diagrams and search, built in](#feature-tabs-panel-3)
- [AI-ready docs](#feature-tabs-panel-4)

![A `docouture new` terminal command producing a scaffolded docs/ directory with content](https://inditextech.github.io/docouture/prerelease/_images/feature-scaffold.png)

`docouture new` lays down a full Antora site — content tree, [GitHub](https://github.com/features/actions) workflows, an AGENTS.md briefing for coding agents — into an existing repository. `docouture dev`, `docouture build` and `docouture publish` take it from there.

[Try it](../main/quickstart.md)

![A grid of light and dark themed UI components — buttons](https://inditextech.github.io/docouture/prerelease/_images/feature-design-tokens.jpg)

The UI bundle is a themed fork of Antora’s own default UI: dark/light mode, a version switcher, full-text search, and a set of authoring blocks — tabs, cards, accordions, feature tabs — with no plain [AsciiDoc](https://asciidoc.org) equivalent.

[See the UI bundle](../main/reference-ui-bundle.md)

![A magnifying glass over search results feeding into a document and a linked network graph](https://inditextech.github.io/docouture/prerelease/_images/feature-diagrams-search.jpg)

Mermaid/PlantUML/BPMN/Excalidraw diagrams render via a self-hosted [Kroki](https://kroki.io) service, code blocks get build-time [Shiki](https://shiki.style) highlighting, and a full-text search index ships with every build — all with zero configuration beyond what `docouture new` already wrote.

[See what ships](../main/reference-integrations.md)

![Documentation files being processed and split into a rendered site page and a structured](https://inditextech.github.io/docouture/prerelease/_images/feature-ai-ready-docs.jpg)

Every build publishes [`llms.txt`](https://llmstxt.org)/`llms-full.txt` for LLM ingestion, and `npx skills add InditexTech/docouture` installs a set of agent skills that plan, scaffold and keep a site’s content in sync with the repo it documents.

[See the skills](../main/reference-ai-first-approach.md)

## Open source

The CLI, the Antora/[Asciidoctor](https://asciidoctor.org) extensions, the UI bundle (Apache-2.0/MPL-2.0 split, being a fork of antora-ui-default) and the release tooling are all open — see the FAQ below for the licence breakdown.

[View the repository](https://github.com/InditexTech/docouture)

## Frequently asked questions

What is docouture?

An Antora documentation platform: a themed UI bundle, a set of Antora/Asciidoctor extensions, and the `docouture` CLI that scaffolds, serves, builds and publishes a site built on top of them. See [About](../main/index.md).

How do I create a new site?

`npx @inditextech/docouture-cli new <name>` — see [Quickstart](../main/quickstart.md).

Can documentation be versioned?

Yes — standalone (stable + prerelease) or versioned (full release history). See [Versioning modes](../main/guides-versioning-modes.md).

Is docouture open source?

Yes — the CLI, extensions and UI bundle are all Apache-2.0 or MPL-2.0, with nothing embedded that restricts publishing a site — see the [full FAQ](../main/faq.md) for the licence breakdown.

See the [full FAQ](../main/faq.md) for more, including diagrams, search and publishing.
