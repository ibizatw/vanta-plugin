# Vanta for GoWarehouse

Vanta is the official GoWarehouse plugin for ChatGPT, Codex, and compatible skill-based agents. It connects operational users to live warehouse data through the hosted GoWarehouse MCP server and helps developers build reliable GoWarehouse Partners API integrations and Vanta Apps.

The plugin includes three skills:

- `$vanta` handles live warehouse work.
- `$gowarehouse-partners-api` supports ERP, ecommerce, OMS, and webhook integrations against Partners API v1.
- `$vanta-app-builder` guides Vanta App development through public integration contracts, recommended workflows, and common pitfalls, using the developer's chosen stack and hosting.

## Contents

- `.codex-plugin/plugin.json` — plugin listing and discovery metadata
- `.mcp.json` — production Streamable HTTP MCP endpoint
- `skills/vanta/` — live warehouse intent routing and safe-operation guidance
- `skills/gowarehouse-partners-api/` — Partners API contracts, document lifecycles, integration patterns, and current OpenAPI lookup
- `skills/vanta-app-builder/` — public App integration guidance, authorization, background concurrency, Partners API throttling and retries, and upgrade continuity
- `assets/` — GoWarehouse brand assets used by the plugin UI

The hosted MCP service is maintained and deployed separately from this plugin. Public plugin content must not include OAuth client secrets, access tokens, customer credentials, or real warehouse data.

## Install the Partners API skill

Install only the developer-integration skill into a compatible agent such as Claude Code or Codex:

```bash
npx skills add ibizatw/vanta-plugin --skill gowarehouse-partners-api
```

Start a new agent session after installation, then invoke `$gowarehouse-partners-api` explicitly or ask about a GoWarehouse Partners API integration. The skill does not require a GoWarehouse token to explain, design, generate, or review integration code.

## Install the Vanta App builder skill

Install the App development skill independently:

```bash
npx skills add ibizatw/vanta-plugin --skill vanta-app-builder
```

Start a new agent session, then invoke `$vanta-app-builder` with the App's requirements or an existing repository. Developers choose their language, framework, storage, repository layout, and hosting. The skill explains public platform contracts, recommended integration workflows, and common pitfalls without prescribing a stack. Reading the guidance requires no GoWarehouse credentials; live platform operations still require authorization.

The canonical source is [`skills/vanta-app-builder/`](./skills/vanta-app-builder/SKILL.md). Its bundled references cover distribution and trusted origins, safe retries, shared API budgets, and upgrade data continuity. Keep public guidance based on developer-facing contracts and generic examples; omit private source references, internal deployment details, and real customer data.

## Production connection

```text
https://mcp.gowarehouse.ai/mcp
```

Authentication is negotiated through the MCP server's OAuth discovery endpoints. Tenant and merchant access are determined by the signed-in GoWarehouse user.

## Development validation

From a Codex development environment containing the built-in plugin and skill validators:

```bash
python3 ~/.codex/skills/.system/skill-creator/scripts/quick_validate.py skills/vanta
python3 ~/.codex/skills/.system/skill-creator/scripts/quick_validate.py skills/gowarehouse-partners-api
python3 ~/.codex/skills/.system/skill-creator/scripts/quick_validate.py skills/vanta-app-builder
python3 ~/.codex/skills/.system/plugin-creator/scripts/validate_plugin.py .
```

The Partners API skill queries the current public OpenAPI document at `https://app.gowarehouse.ai/openapi/en/partners_v1.yml` and falls back to its bundled snapshot when offline. Refresh that snapshot from the public OpenAPI document whenever the public contract changes.

Test the MCP connection in ChatGPT Developer mode before submitting a release. A successful OAuth login is required before testing live warehouse prompts.

## Release model

This Git repository and the hosted MCP service are released independently:

1. Deploy compatible MCP server changes to `https://mcp.gowarehouse.ai/mcp`.
2. Update and validate plugin metadata and the bundled skills.
3. Test read and write workflows with a non-production review tenant.
4. Create or update the plugin version in the OpenAI Plugin Submission Portal.
5. Scan tools, submit for review, and publish the approved version.

Publishing this repository does not publish the plugin listing. Public availability in ChatGPT and Codex begins only after OpenAI review and an explicit publish action.

## Before public submission

- Confirm the public website and add a dedicated plugin support URL; privacy policy and terms-of-service URLs are already included.
- Add approved marketplace screenshots and final icon variants if required.
- Verify OAuth discovery and the OpenAI domain challenge on the production host.
- Provide a reviewer tenant and credentials that do not require MFA or email/SMS confirmation.
- Review every MCP tool's title, description, input schema, result data, and safety annotations.
- Prepare positive and negative review test cases for read and write workflows.
- Confirm that no tool result exposes tokens, unnecessary personal data, or internal implementation details.
