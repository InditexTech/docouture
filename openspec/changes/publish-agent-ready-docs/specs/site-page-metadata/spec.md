# Spec Delta

## Purpose

Defines the optional page attributes that describe a documentation page for coding agents (kind, since, deprecation, replacement and symbols), the vocabulary of page kinds, and the validation that keeps those values trustworthy.

## ADDED Requirements

### Requirement: Pages declare agent-facing metadata with five optional attributes
A page MAY declare `:page-kind:`, `:page-since:`, `:page-deprecated:`, `:page-replaced-by:` and `:page-symbols:` in its header. All five SHALL be optional. A page that declares none SHALL build exactly as before and SHALL NOT be reported. The attributes SHALL be recognised on a page of any module of any component version.

#### Scenario: Page without metadata
- **WHEN** a page declares none of the five attributes
- **THEN** it builds without any report, and its metadata is unset in the generated artifacts

### Requirement: Kinds come from a default set that a site can extend
The default kinds SHALL be `concept`, `tutorial`, `guide`, `reference`, `migration`, `release-notes`, `faq` and `contributing`. A component descriptor MAY declare `agent.kinds`, a list of additional kind names. The kinds allowed for a component SHALL be the default kinds plus every `agent.kinds` entry declared by any version of that component. An `agent.kinds` value that is not a list of non-empty strings SHALL be reported as an error and ignored.

#### Scenario: Default kind
- **WHEN** a page declares `:page-kind: guide` and no descriptor declares `agent.kinds`
- **THEN** the kind is accepted

#### Scenario: Site-declared kind
- **WHEN** the latest version's descriptor declares `agent: { kinds: [api] }` and a page declares `:page-kind: api`
- **THEN** the kind is accepted

#### Scenario: Older version without the declaration
- **WHEN** version `1.0.0` has no `agent.kinds`, version `2.0.0` declares `[api]`, and a page of `1.0.0` declares `:page-kind: api`
- **THEN** the kind is accepted, so a frozen older version never fails because of a vocabulary declared later

#### Scenario: Malformed declaration
- **WHEN** a descriptor declares `agent: { kinds: api }`
- **THEN** an error naming the component version is reported and the declaration is ignored

### Requirement: A page's kind must be an allowed kind
A page whose `:page-kind:` value is empty or not an allowed kind SHALL be reported as an error naming the page, the value and the allowed kinds.

#### Scenario: Unknown kind
- **WHEN** a page declares `:page-kind: howto`
- **THEN** an error names the page, `howto` and the allowed kinds, and the page's kind is unset in the generated artifacts

#### Scenario: Empty kind
- **WHEN** a page declares `:page-kind:` with no value
- **THEN** an error is reported for the page

### Requirement: Since is a version number
`:page-since:` SHALL be `<major>.<minor>` or `<major>.<minor>.<patch>`, each part digits only. Any other value, including an empty one, SHALL be reported as an error naming the page and the value. The value SHALL NOT be compared with the versions the site publishes.

#### Scenario: Valid since
- **WHEN** a page declares `:page-since: 5.2` or `:page-since: 5.2.1`
- **THEN** the value is accepted

#### Scenario: Malformed since
- **WHEN** a page declares `:page-since: latest`
- **THEN** an error is reported and the page's since is unset in the generated artifacts

#### Scenario: Version with no published docs
- **WHEN** a page declares `:page-since: 4.0` and no `4.0` docs are published
- **THEN** the value is accepted

### Requirement: A page is deprecated when the attribute is present
A page SHALL be deprecated exactly when `:page-deprecated:` is present in its header, whatever its value, including an empty one. A non-empty value SHALL be the deprecation reason, taken as the author wrote it with each run of whitespace collapsed to one space. A page that unsets the attribute (`:!page-deprecated:`) SHALL NOT be deprecated.

#### Scenario: Bare attribute
- **WHEN** a page declares `:page-deprecated:` with no value
- **THEN** the page is deprecated and has no reason

#### Scenario: Attribute with a reason
- **WHEN** a page declares `:page-deprecated: Superseded by the streaming API`
- **THEN** the page is deprecated and its reason is `Superseded by the streaming API`

#### Scenario: Unset attribute
- **WHEN** a page declares `:!page-deprecated:`
- **THEN** the page is not deprecated

### Requirement: A replacement must be an existing page and the page must be deprecated
`:page-replaced-by:` SHALL be a page ID, resolved the way an `xref:` from the page resolves it, with the page's own component, version and module as defaults. It SHALL be reported as an error when it resolves to no page, when it resolves to the page itself, or when the page is not deprecated.

#### Scenario: Valid replacement
- **WHEN** a deprecated page declares `:page-replaced-by: main:guides/streaming.adoc` and that page exists in the same version
- **THEN** the replacement is accepted

#### Scenario: Unresolvable replacement
- **WHEN** a deprecated page declares `:page-replaced-by: main:guides/missing.adoc`
- **THEN** an error names the page and the target, and the replacement is unset in the generated artifacts

#### Scenario: Replacement without deprecation
- **WHEN** a page that is not deprecated declares `:page-replaced-by:`
- **THEN** an error is reported for the page

#### Scenario: Page replaces itself
- **WHEN** a deprecated page names itself in `:page-replaced-by:`
- **THEN** an error is reported for the page

### Requirement: Symbols are a comma-separated list
`:page-symbols:` SHALL be read as a comma-separated list. Each entry SHALL be trimmed and keep its case, and empty entries SHALL be dropped. A repeated entry SHALL appear once, at its first position. An empty attribute SHALL give an empty list and SHALL NOT be reported.

#### Scenario: Several symbols
- **WHEN** a page declares `:page-symbols: WeaveStore, createNode,  WeaveStore`
- **THEN** its symbols are `["WeaveStore", "createNode"]`

#### Scenario: Empty list
- **WHEN** a page declares `:page-symbols:` with no value
- **THEN** its symbols are an empty list and no error is reported

### Requirement: Invalid metadata is reported as an error and treated as unset
Every report in this capability SHALL be logged at error level, so that a site whose playbook fails the build on errors fails on it, while a site that does not still builds. In either case the invalid attribute SHALL be treated as unset in the generated artifacts.

#### Scenario: Strict site
- **WHEN** the playbook fails the build on errors and a page declares an unknown kind
- **THEN** the build fails and the report names the page

#### Scenario: Lenient site
- **WHEN** the playbook does not fail the build on errors and a page declares an unknown kind
- **THEN** the build completes and that page's kind is unset in the generated artifacts

### Requirement: Metadata is validated only while agent documentation is enabled
Validation SHALL run only when agent documentation is published (see `site-agent-docs`). A site that opts out SHALL NOT have any page reported for these attributes, whatever their values, so a site already using `:page-kind:` or the others for its own purposes is unaffected.

#### Scenario: Opted out
- **WHEN** the site opts out of agent documentation and a page declares `:page-kind: whatever`
- **THEN** no report is produced and the build is unaffected
