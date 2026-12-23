# Spec Delta

## Purpose

Defines which entry points of the `@inditextech/docouture-antora-extensions` package consumers may rely on, and the contract of its public Markdown converter, so sites and tools stop depending on private files.

## ADDED Requirements

### Requirement: The package declares its public entry points
The `@inditextech/docouture-antora-extensions` package SHALL declare which subpaths resolve by package name: the package root (the Antora extension entry point), `./html-to-markdown`, everything under `./resources/`, and `./package.json`. Every other subpath, including every file under `lib/`, SHALL NOT resolve. The package SHALL keep a `main` entry, so resolvers that ignore declared entry points still load the extension.

#### Scenario: Antora loads the extension
- **WHEN** a playbook lists `require: '@inditextech/docouture-antora-extensions'`
- **THEN** the package resolves to the same extension entry point as before and registers its extensions

#### Scenario: Public converter specifier
- **WHEN** a consumer requires `@inditextech/docouture-antora-extensions/html-to-markdown`
- **THEN** it receives the `htmlToMarkdown` function

#### Scenario: Bundled resources stay resolvable
- **WHEN** a site's tooling resolves `@inditextech/docouture-antora-extensions/resources/kroki-compose.yml`
- **THEN** it resolves to the bundled file, so `docouture eject kroki` and `docouture teardown kroki` keep working

#### Scenario: Internal files are not importable
- **WHEN** a consumer requires `@inditextech/docouture-antora-extensions/lib/llms-txt` or `@inditextech/docouture-antora-extensions/lib/html-to-markdown`
- **THEN** resolution fails because the subpath is not exported

#### Scenario: Resolver that ignores declared entry points
- **WHEN** a resolver reads only the package's `main` field
- **THEN** it still loads the extension entry point

### Requirement: htmlToMarkdown converts one page's HTML to Markdown
`htmlToMarkdown(html)` SHALL take the converted-HTML body of one page and return its Markdown. It SHALL be the export of the `./html-to-markdown` specifier. Called without options, it SHALL give the same output it gave before options existed.

#### Scenario: Plain call
- **WHEN** `htmlToMarkdown` is called with a page body containing a heading, a paragraph and a source block in `ts`
- **THEN** the result is the Markdown rendering of that content, with the code fence opened as ` ```ts `

### Requirement: Link targets and image sources can be rewritten
`htmlToMarkdown(html, options)` SHALL accept `options.rewriteHref`, a function. It SHALL call it with every link target and image source that appears in the output, passing the raw attribute value and an object `{ tag }` where `tag` is `'a'` for a link target and `'img'` for an image source. When the function returns a string, that string SHALL replace the target; for any other return value the original SHALL be kept. It SHALL NOT be called for an anchor that produces no link (an anchor with no text).

#### Scenario: Rewriting a link
- **WHEN** a page contains `<a href="../guides/foo/">Foo</a>` and `rewriteHref` returns `foo.md` for that value
- **THEN** the output contains `[Foo](foo.md)`, and the callback received `{ tag: 'a' }`

#### Scenario: Rewriting an image source
- **WHEN** a page contains `<img src="../_images/a.png" alt="A">` and `rewriteHref` returns `https://docs.example.com/_images/a.png`
- **THEN** the output contains `![A](https://docs.example.com/_images/a.png)`, and the callback received `{ tag: 'img' }`

#### Scenario: Callback leaves a target alone
- **WHEN** `rewriteHref` returns `undefined` for a link
- **THEN** the output keeps the original target

#### Scenario: Anchor without text
- **WHEN** a page contains an empty heading anchor `<a class="anchor" href="#x"></a>`
- **THEN** `rewriteHref` is not called for it and the output contains no link for it
