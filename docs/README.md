# Vtopia documentation

Every Vtopia document, grouped by reader. **Keep docs in step with the code:** a PR that changes behavior also updates the doc that describes it. `src/tests/docs.test.jsx` checks that links resolve, that no secrets appear and that the name is spelled "Vtopia".

## Developers

| Doc | What's in it |
|---|---|
| [development.md](development.md) | Setup, environment variables, commands, project layout, testing |
| [architecture.md](architecture.md) | System diagram, front end, main flows, data pipeline, hosting |
| [data-model.md](data-model.md) | Every table, who can read it, functions, values with special meaning |
| [edge-functions.md](edge-functions.md) | Each function: who can call it, services, limits, how to deploy |
| [adr/](adr/README.md) | Architecture decision records: why the rules exist |
| [TEST_PLAN.md](TEST_PLAN.md) | Full-site test and troubleshooting plan |
| [booking-qa.md](booking-qa.md) | Booking flow QA checklist |
| [../CLAUDE.md](../CLAUDE.md) | Conventions summary for AI coding assistants |

## Operations

| Doc | What's in it |
|---|---|
| [operations/deployment.md](operations/deployment.md) | How releases, migrations and function deploys work; rollback |
| [operations/runbook.md](operations/runbook.md) | What to do when something breaks |
| [google-oauth-fix.md](google-oauth-fix.md) | Google sign-in consent screen setup |

## Business

| Doc | Reader |
|---|---|
| [product/overview.md](product/overview.md) | Investors, accelerators, startup programs |
| [partners/venues-and-guides.md](partners/venues-and-guides.md) | Venues, operators, guides |
| [../marketing/README.md](../marketing/README.md) | The marketing video pipeline and brand voice |

## Privacy, legal and security

| Doc | What's in it |
|---|---|
| [legal/data-inventory.md](legal/data-inventory.md) | All personal data: where it's stored, the processors, how long it's kept, visitors' rights |
| [../SECURITY.md](../SECURITY.md) | How to report a vulnerability |
| [../LICENSE](../LICENSE) | Proprietary license |

The visitor-facing **Privacy Policy**, **Terms** and **Help** pages are part of the site itself, at `src/pages/PrivacyPage.jsx`, `TermsPage.jsx` and `HelpPage.jsx`.

## Project history

| Doc | What's in it |
|---|---|
| [../CHANGELOG.md](../CHANGELOG.md) | What shipped, and when |
| [../TODO.md](../TODO.md) | Open bugs, security items, features |
| [../GROUP_TRAVEL_SUMMARY.md](../GROUP_TRAVEL_SUMMARY.md), [../GROUP_TRAVEL_AUDIT.md](../GROUP_TRAVEL_AUDIT.md) | Group travel sprint (May 2026) |
