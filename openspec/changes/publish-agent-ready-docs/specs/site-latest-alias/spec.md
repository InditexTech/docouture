# Spec Delta

## Purpose

Defines which generated discovery files the `latest` alias of a component also carries, so a reader with no pinned version has one stable URL for them as well as for the HTML pages.

## ADDED Requirements

### Requirement: The latest alias also carries the generated llms and agent files
When a component's `latest` alias is published (the site enables `duplicate_latest_version`, the component's latest version is not a prerelease, and that version's own URL segment is not already `latest`), the latest version's `llms.txt`, `llms-full.txt` and every file under its `_agent/` directory SHALL also be published under the alias segment (`latest/` for the `ROOT` component, `<component>/latest/` for any other), at the same relative path. Each copy SHALL be byte-identical to its source. No other generated file SHALL be copied.

#### Scenario: ROOT component
- **WHEN** the `ROOT` component's latest version is `1.2.0` and the alias is published
- **THEN** `latest/llms.txt`, `latest/llms-full.txt`, `latest/_agent/manifest.json`, `latest/_agent/chunks.jsonl` and every `latest/_agent/pages/**/*.md` are published, identical to their `1.2.0/` counterparts

#### Scenario: Named component
- **WHEN** a component named `sdk` has latest version `2.0.0` and the alias is published
- **THEN** `sdk/latest/llms.txt` and `sdk/latest/_agent/manifest.json` are published

#### Scenario: Prerelease only
- **WHEN** a component's latest version is a prerelease
- **THEN** no `latest/` copy of any generated file is published

#### Scenario: Alias not enabled
- **WHEN** the site does not enable `duplicate_latest_version`
- **THEN** no `latest/` copy of any generated file is published

#### Scenario: Agent documentation turned off
- **WHEN** the alias is published and the site opts out of agent documentation
- **THEN** only `latest/llms.txt` and `latest/llms-full.txt` are added to the alias

#### Scenario: Other generated files
- **WHEN** the latest version's URL prefix also holds a redirect stub or another generated file that is not part of the llms or agent files
- **THEN** it is not copied under `latest/`

### Requirement: Copies keep the canonical URLs
The contents of a `latest/` copy SHALL NOT be rewritten. URLs inside `manifest.json` and `chunks.jsonl`, the entry links in `llms.txt` and the `Source:` lines SHALL keep pointing at the latest version's own URLs, and the Markdown renditions keep their relative links, so a copy identifies the same content as its source.

#### Scenario: Manifest URLs
- **WHEN** `latest/_agent/manifest.json` is read
- **THEN** its `url` and `markdown` values point under the latest version's own prefix, not under `latest/`

#### Scenario: Relative links between renditions
- **WHEN** a rendition under `latest/_agent/pages/` links to another rendition
- **THEN** the relative link resolves to the sibling file in the same `latest/` copy
