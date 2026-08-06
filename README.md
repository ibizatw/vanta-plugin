# Vanta for GoWarehouse

Vanta is the official GoWarehouse plugin for ChatGPT and Codex. It connects to live warehouse data through the hosted GoWarehouse MCP server and OAuth.

The plugin is designed to activate naturally for warehouse work, including products and SKUs, inventory and batches, orders and shipments, inbound receiving, returns, stock movements, and GoWarehouse operating rules. Users may also invoke the bundled `$vanta` skill explicitly.

## Contents

- `.codex-plugin/plugin.json` — plugin listing and discovery metadata
- `.mcp.json` — production Streamable HTTP MCP endpoint
- `skills/vanta/` — warehouse intent routing and safe-operation guidance
- `assets/` — GoWarehouse brand assets used by the plugin UI

The MCP server implementation lives in the separate `vanta-mcp` repository. This repository contains no OAuth client secret, access token, customer credential, or warehouse data.

## Production connection

```text
https://mcp.gowarehouse.ai/mcp
```

Authentication is negotiated through the MCP server's OAuth discovery endpoints. Tenant and merchant access are determined by the signed-in GoWarehouse user.

## Development validation

From a Codex development environment containing the built-in plugin and skill validators:

```bash
python3 ~/.codex/skills/.system/skill-creator/scripts/quick_validate.py skills/vanta
python3 ~/.codex/skills/.system/plugin-creator/scripts/validate_plugin.py .
```

Test the MCP connection in ChatGPT Developer mode before submitting a release. A successful OAuth login is required before testing live warehouse prompts.

## Release model

This Git repository and the hosted MCP service are released independently:

1. Deploy compatible MCP server changes to `https://mcp.gowarehouse.ai/mcp`.
2. Update and validate plugin metadata and the bundled skill.
3. Test read and write workflows with a non-production review tenant.
4. Create or update the plugin version in the OpenAI Plugin Submission Portal.
5. Scan tools, submit for review, and publish the approved version.

Publishing this repository does not publish the plugin listing. Public availability in ChatGPT and Codex begins only after OpenAI review and an explicit publish action.

## Before public submission

- Create the approved GitHub remote and add its URL to `plugin.json` if the source repository will be public.
- Confirm the public website and add a dedicated plugin support URL; privacy policy and terms-of-service URLs are already included.
- Add approved marketplace screenshots and final icon variants if required.
- Verify OAuth discovery and the OpenAI domain challenge on the production host.
- Provide a reviewer tenant and credentials that do not require MFA or email/SMS confirmation.
- Review every MCP tool's title, description, input schema, result data, and safety annotations.
- Prepare positive and negative review test cases for read and write workflows.
- Confirm that no tool result exposes tokens, unnecessary personal data, or internal implementation details.
