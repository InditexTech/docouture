# Versioning &amp; publishing

Source: https://inditextech.github.io/docouture/prerelease/main/guides-versioning-publishing/

Taking a site from a local build to a published, versioned one: the mode chosen at scaffold time, cutting a release, and the workflows that actually publish it.

- [Versioning modes](guides-versioning-modes.md) — Standalone (Stable + Prerelease) vs. Versioned (Full History), decided once at scaffold time.
- [Branching model](guides-branching-model.md) — trunk-based vs. git-flow, switchable later with `docouture branch-model`.
- [Releasing a documentation](guides-releasing-a-documentation.md) — cutting a release via `docouture-release.yml`, manually or on a labelled merge to `main`.
- [Publishing a documentation](guides-publishing-a-documentation.md) — the prerelease and release publish workflows that run `docouture publish gh-pages`.
