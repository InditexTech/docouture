# AI-First approach

Source: https://inditextech.github.io/docouture/prerelease/main/reference-ai-first-approach/

docouture treats a documentation site as something a coding agent both **reads** and **writes**, not just something a human authors and an agent happens to stumble into. Three things make that real: the site publishes itself in a form an agent can read directly, a set of agent skills can write and maintain it, and a ledger keeps that writing honest instead of letting it decay into "AI-authored once and never touched again."

## Reading the site — `llms.txt` and the agent artifacts

Every build publishes `llms.txt` (a Markdown index) and `llms-full.txt` (a full Markdown dump) at the site root, the [llms.txt convention](https://llmstxt.org) — so an agent can load the site’s latest content directly instead of scraping rendered HTML. Each published version also has its own pair under its URL prefix, for an agent that needs a specific release. Configuration (the `summary` blockquote, excluding specific pages) lives with the rest of this site’s build-time integrations, not here — see [Integrations](reference-integrations.md).

For an agent working inside a project that installed one particular version, each version also publishes a Markdown rendition of every page, a chunk per section (code included) and a manifest of page metadata under `_agent/`, and the site root lists every published version in `_agent/versions.json`. `llms.txt` is where an agent starts: it links to the renditions and marks deprecated pages. They cover the same pages as the HTML a human reads, version by version, with nothing to scrape. The file tree and fields are in [Integrations](reference-integrations.md).

## Describing a page for agents

Five optional page attributes tell a reading agent what a page is, from which version it applies and whether to trust it. They go in the page header like any other AsciiDoc attribute, and a page that sets none of them builds exactly as before.

| Attribute | Meaning |
| --- | --- |
| `:page-kind:` | What sort of page this is: `concept`, `tutorial`, `guide`, `reference`, `migration`, `release-notes`, `faq` or `contributing`. A site adds its own kinds with `agent.kinds` (see [Antora Descriptor](reference-antora-descriptor-configuration.md)). |
| `:page-since:` | The version that introduced what the page documents, as `5.2` or `5.2.1`. Only the shape is checked, not that docs for that version are published. |
| `:page-deprecated:` | Present means deprecated, even with no value. A value, if any, is the free-text reason. |
| `:page-replaced-by:` | A page ID (the string `xref:` accepts), resolved from this page’s own component, version and module. Needs `:page-deprecated:`, and must name another page. |
| `:page-symbols:` | Comma-separated names the page documents, such as API symbols. |

```asciidoc
= Streaming (legacy)
:page-kind: guide
:page-since: 4.1
:page-deprecated: Superseded by the streaming API
:page-replaced-by: main:guides-streaming.adoc
:page-symbols: createStream, StreamOptions
```

An unknown `:page-kind:`, a `:page-since:` that is not a version, and a `:page-replaced-by:` that resolves to no page (or to the page itself, or sits on a page that is not deprecated) are reported as errors, so the strict build fails on them. These values are only checked, and only published, while agent documentation is on.

## Writing the site — agent skills

`npx skills@latest add InditexTech/docouture --all` installs a set of agent skills that plan a site’s structure, draft its first content from whatever the repo already has, and keep it in sync as the repo changes. Skill installation is deliberately separate from, and never scaffolded by, `docouture new`/`docouture upgrade` themselves — a repository picks up, updates, or drops these skills on its own schedule, independent of scaffolding.

| Skill | What it’s for |
| --- | --- |
| `docouture-getting-started` | The entry point for a repo with no site yet: scaffolding it if needed, planning its module/page structure, and drafting first content from whatever the repo actually has. This site was drafted this way — see [About](index.md). |
| `docouture-docs-internals` | The mechanics once a page/module needs to exist: the playbook, the component descriptor, the four names that must agree, the home-page vs. content-page patterns. |
| `docouture-authoring-guides` | What to actually write on each page: purpose, section skeleton, per-section instructions, a copyable AsciiDoc starting point and a quality checklist — for the six standard sections (Overview, Getting started, Guides, Reference, Additional information, Contributing) and the home page. |
| `docouture-writing-docs-pages` | [AsciiDoc](https://asciidoc.org) itself: the language, `xref:` references, `nav.adoc`, and this site’s own custom blocks (`[tabs]`, `[cards]`, `[accordion]`, …). |
| `docouture-documenting-changes` | The re-entry point once a site exists and is evolving: figuring out what a diff/PR changed, whether it needs a docs update, and keeping `AGENTS.md’s documentation-state ledger honest. |
| `docouture-docs-versioning` | Cutting a release on a `versioned`-mode site: `docouture version`, `docs/.release-version`, and the release workflow. Relevant only in that mode — see [Versioning modes](guides-versioning-modes.md). |

### Setting up the skills

The skills are installed with [`skills`](https://github.com/vercel-labs/skills), a third-party CLI for the open agent-skills ecosystem (not part of docouture itself) that works across dozens of coding-agent harnesses — OpenCode and Claude Code among them.

1. **Install them** from the repository root: ```bash npx skills@latest add InditexTech/docouture --all ``` `--all` installs every skill listed above to every agent harness the CLI finds; pass `--skill <name>` one or more times to install only specific skills, or `-a/--agent <agent>` to target one harness instead of all detected ones.
2. **Let it detect your harness.** The CLI scans the repository for installed coding agents (OpenCode, Claude Code, Codex, Cursor, and others) and installs to each one it finds; if it finds none, it prompts for which to install to instead.
3. **Know where the files land.** Each harness reads skills from its own project-scoped directory — for example `.claude/skills/` for Claude Code or `.agents/skills/` for OpenCode, Codex, Cursor, and several others. By default the CLI symlinks every harness’s copy back to one canonical install rather than duplicating the files, so a later update only has to touch one place.
4. **Verify the install:** ```bash npx skills list ```
5. **Reload the agent session.** A skill’s `description` is what lets an agent reach for it on its own; that only takes effect once the agent (re)reads its skill directory, so restart or reload the session after installing before expecting a skill to fire automatically.
6. **Keep them current** as this repository’s skills evolve: ```bash npx skills update ```

See the `skills` CLI’s own [documentation](https://github.com/vercel-labs/skills#readme) for the full command reference (removing skills, global vs. project scope, and the complete list of supported agent harnesses).

## Staying honest — the documentation-state ledger

`docouture-documenting-changes` maintains a `## Documentation state` table in `AGENTS.md`: which pages were drafted straight from the repo’s own code (and from what), versus hand-written — so a later pass can tell "still matches the code" apart from "needs a look" without re-deriving every page from scratch. This site’s own `AGENTS.md` carries exactly that table.

`docouture doctor` advisory-checks that `AGENTS.md` is still present (not the skills themselves — see [CLI](reference-cli.md), installing and maintaining them is entirely the `skills` CLI’s job), so a repository that loses its ledger notices rather than silently drifting into undocumented territory.

This site you’re reading was itself scaffolded and drafted this way — see [About](index.md).
