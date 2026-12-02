# Contributing

Source: https://inditextech.github.io/docouture/prerelease/main/contributing/

docouture is developed at [InditexTech/docouture](https://github.com/InditexTech/docouture). Contributions there follow the repository’s own guide, not this scaffolded site’s — the summary below is what actually applies; see `CONTRIBUTING.md` in that repository for the full text.

## Before contributing

- Sign the [Contributor License Agreement (CLA)](https://github.com/InditexTech/foss/blob/main/CLA.md) — required before any code contribution is accepted.
- Install `just`, `asdf`, and the pinned [Node](https://nodejs.org)/https://pnpm.io[pnpm] versions the repository’s own `README.md` documents.

## Workflow

1. Open an issue to discuss the change first.
2. Fork, branch, and make the change.
3. Run `just check` (lint, typecheck, formatting — what CI runs).
4. Open a pull request that closes the issue (`Closes #N`; a plain `#N` does not count). Do not edit `code/CHANGELOG.md`: its entries are generated at release time from the closing issue’s title and `kind/*` label. A PR labelled `skip-release` may omit the issue.

## Contributing to this site specifically

If what needs fixing is a page under `docs/` (this site, not docouture itself), that’s a normal docs PR against whatever repository this site was scaffolded into — see [Adding a page](guides-adding-a-page.md) for the mechanics, and [AI-First approach](reference-ai-first-approach.md)'s `docouture-documenting-changes` skill for keeping content in sync as the underlying repo changes.

## License

Apache-2.0, except `packages/ui-bundle` (a fork of [antora-ui-default](https://gitlab.com/antora/antora-ui-default)), which mixes MPL-2.0 and Apache-2.0 file by file under its own LICENSE/NOTICE — see each file’s own SPDX header for which applies to it.
