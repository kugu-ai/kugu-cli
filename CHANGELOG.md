# Changelog

## 1.5.0 — 2026-12-22

- Custom v1 now chooses backgrounds to suit the campaign. All frames can stay flat. Up to two of six may use distinct accents, with at most one accent in sets of fewer than five.
- A single illustrated or photographic scene can use an available slot in the existing artwork budget. The price remains $0.97 per image.
- Use `--brief "plain backgrounds"` in the CLI or include `flat backgrounds` in the MCP `brief` to keep solid colors throughout.

## 1.4.1

- Listing imports send the Apple app ID and storefront country so Kugu can check the developer’s public site and press pages for usable in-app screens. File uploads and inline images skip this lookup.
- Custom v1 reviews the rendered sequence and individual frames before download. The quoted price includes a limited revision and recheck when needed. Six images still cost $5.82.
- The bundled guide covers first-party research, poster-only listings, private captures and final visual checks.

## 1.4.0

- **The default is now six images ($5.82).** If your CLI scripts already authorize spending, set `--num-images 3` to keep the previous $2.91 total. MCP clients can set `num_images: 3`. The per-image price stays at $0.97.
- Custom v1 connects three creative opening frames with three views of the app in use. Whole app captures support full-screen compositions. Listing posters supply real UI excerpts.
- Supply three to six portrait captures or import a listing. You can request one to six outputs independently of the input count.
- Read the bundled guide offline with `kugu art-direction` or through the MCP resource `kugu://design/art-direction`.
- The CLI validates input counts and brief length before uploading. Both MCP transports still require the exact approved amount in cents.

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
