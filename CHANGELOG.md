# Changelog

## 1.3.2

- Give `kugu login` a dark, responsive browser page with Kugu’s silver swan. The artwork loads locally.
- Confirm sign-in only after the CLI saves the key. Cancelled and failed sign-ins now show separate messages with retry instructions.

## 1.3.1

- Move source, release signing, Homebrew and agent skill setup to the Kugu GitHub organization.
- Register local MCP installs under the verified `ai.kugu/kugu` name.

## 1.3.0

- Retire free test generation. Each signed-in account receives $5 in one-time credit across Studio, CLI, HTTP API and MCP.
- Run `kugu login` to replace a retired key. Generation requires explicit spending approval at $0.97 per image.
- Distinguish CLI and MCP requests in the Kugu dashboard.

## 1.2.1

- Allow live generations over remote HTTP MCP (`https://kugu.ai/mcp`) using OAuth-authorized live keys and explicit `approved_live_cents` confirmation without requiring a server-side `KUGU_ALLOW_LIVE` override.
- Add `app_store_url` support directly to the `kugu_generate` MCP tool so AI assistants can design App Store sets directly from an Apple App Store link.
- Add human-readable `title` and `idempotentHint` annotations to all MCP tools for Anthropic Claude Connectors and MCP Registry compliance.
- Add Official MCP Registry `server.json`, `mcpName`, `glama.json`, `smithery.yaml`, Agent Skill (`skills/kugu-screenshots/SKILL.md`), and Claude Code plugin manifests.

## 1.2.0

- Add unified USD credit billing commands (`kugu credits`, `kugu credits add 10|20|50`) and Auto Top-Up management (`kugu credits auto-topup setup|enable|disable|disconnect`).
- Support generating directly from an Apple App Store URL or numeric ID with `kugu generate --app-store <url-or-id>`.
- Add formatted terminal tables, live progress spinner, `--json` flag across all commands, and `kugu open [dashboard|billing|keys|requests|studio]`.
- Default `kugu login` to live mode (use `--test` for free daily test keys); every live image costs $0.97 USD across Studio, CLI, and API.

## 1.1.3

- Save new logins by replacing the old file atomically with an owner-only file on POSIX systems.
- Build release archives in GitHub Actions and publish through npm trusted publishing.

## 1.1.2

- Use the npm scope owned by Kugu, `@kuguai/cli`. The command names remain `kugu` and `kugu-mcp`.
- Install with `npm install -g @kuguai/cli`. Existing login settings and saved keys continue to work.

## 1.1.1

- Report failed key revocation on logout and clear the local login even when offline.
- Use the saved login for revocation, independently of API keys supplied through the environment.
- Keep the previous login and server together until a new sign-in succeeds.
- Display API error details, check input size before reading and use unique temporary files for downloads.

## 1.1.0

- Browser sign-in, API key management, screenshot generation, downloads and local MCP support.
