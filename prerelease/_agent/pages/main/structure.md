# Structure

Source: https://inditextech.github.io/docouture/prerelease/main/structure/

docouture is an [Nx](https://nx.dev)/https://pnpm.io[pnpm] monorepo. What a scaffolded site actually depends on is a small slice of it — the rest is how docouture itself is built.

| Path | What’s there |
| --- | --- |
| `packages/cli` | `@inditextech/docouture-cli` — the `docouture` binary. Bundles its own scaffolding template (`templates/starter`) and [GitHub](https://github.com/features/actions) workflow templates (`templates/workflows`). |
| `packages/ui-bundle` | `@inditextech/docouture-ui-bundle` — the themed [Antora](https://antora.org) UI, built to a zip (`build/ui-bundle-<version>.zip` plus an unversioned alias). |
| `packages/antora-extensions` | `@inditextech/docouture-antora-extensions` — the Antora pipeline extensions (module switcher, footer, search index, llms.txt, [Kroki](https://kroki.io)/https://shiki.style[Shiki] prewarm, redirects). |
| `packages/asciidoc-extensions` | `@inditextech/docouture-asciidoc-extensions` — the [Asciidoctor](https://asciidoctor.org) content extensions (tabs, cards, accordion, feature-tabs, cta, label/mono macros, Kroki, Shiki). |
| `packages/publish-gh-pages` | `@inditextech/docouture-publish-gh-pages` — the `docouture publish gh-pages` driver. |
| `packages/tooling` | Internal workspace tooling (release bumps, changelog checks, a local snapshot registry) — not something a scaffolded site ever depends on. |

## What a scaffolded site actually contains

`docouture new` writes into the **target** repository, not into this one:

```
docs/
  antora-playbook.yml               real build (main + stable/version tags)
  antora-playbook.local.yml         HEAD-only build, used by `docouture dev` and PR checks
  package.json                      devDependencies: the CLI, ui-bundle, both extension
                                     packages, the gh-pages publish driver, antora itself
  src/
    antora.yml                      component descriptor: name, title, version, nav
    modules/
      ROOT/pages/index.adoc         the landing page only
      main/nav.adoc                 the navigation tree
      main/pages/*.adoc             every other page
.github/workflows/docouture-*.yml   PR verification, prerelease/release publish, release cutting
AGENTS.md                           docouture's own managed section, merged into whatever
                                     was already there
```

This site you’re reading is exactly that shape — see it directly at [`docs/` on `main`](https://github.com/InditexTech/docouture/tree/main/docs).
