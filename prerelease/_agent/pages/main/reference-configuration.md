# Configuration

Source: https://inditextech.github.io/docouture/prerelease/main/reference-configuration/

The two files that configure a docouture site, and what every key in each one actually does — see [Architecture](architecture.md) for why there are two of them instead of one.

- [Antora Playbook](reference-antora-playbook-configuration.md) — `antora-playbook.yml`, Antora’s single entry-point config file: site identity, content sources, the UI bundle, output, URLs, runtime logging, and the AsciiDoc/Antora extensions.
- [Antora Descriptor](reference-antora-descriptor-configuration.md) — `docs/src/antora.yml`, the per-component descriptor: version, navigation modules, footer links, and `llms.txt` generation.
