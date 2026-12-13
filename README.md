# Kugu CLI and MCP

Generate App Store screenshots from three iPhone captures using the [Kugu API](https://kugu.ai/developers/).
This repository contains the command-line client and local MCP server. The hosted service processes your images.

[CLI guide](https://kugu.ai/developers/cli/) · [MCP guide](https://kugu.ai/developers/mcp/) · [Console](https://kugu.ai/developers/keys/) · [Release notes](CHANGELOG.md) · [Security](SECURITY.md)

[![Install in VS Code](https://img.shields.io/badge/VS_Code-Install_Kugu_MCP-0098FF?style=flat-square&logo=visualstudiocode&logoColor=white)](vscode:mcp/install?%7B%22name%22%3A%22kugu%22%2C%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fkugu.ai%2Fmcp%22%7D)
[![Install in Cursor](https://img.shields.io/badge/Cursor-Install_Kugu_MCP-000000?style=flat-square)](cursor://anysphere.cursor-deeplink/mcp/install?name=kugu&config=eyJ1cmwiOiJodHRwczovL2t1Z3UuYWkvbWNwIn0%3D)

## Install

Use Node.js 22.16 or newer. Install via npm or Homebrew (macOS & Linux):

```sh
# npm (cross-platform)
npm install -g @kuguai/cli

# Homebrew (macOS & Linux)
brew install musakurel/tap/kugu

# Agent Skill (Claude Code, Cursor, Windsurf, Codex, Antigravity)
npx skills add musakurel/kugu-cli
```

To inspect the package before installing, download the archive and SHA256SUMS
from the [GitHub release](https://github.com/musakurel/kugu-cli/releases/tag/v1.3.0), then run these commands in the download directory.

```sh
shasum -a 256 -c SHA256SUMS
tar -tzf kuguai-cli-1.3.0.tgz
npm install -g ./kuguai-cli-1.3.0.tgz
```

To verify the build with GitHub CLI, run this in the download directory.

```sh
gh attestation verify kuguai-cli-1.3.0.tgz --repo musakurel/kugu-cli
```

## Quick start

```sh
kugu login
kugu credits add 10
kugu generate home.png detail.png settings.png --app "My App" --yes --out ./designs
```

Or pull directly from an App Store link:

```sh
kugu generate --app-store https://apps.apple.com/us/app/obsidian-connected-notes/id1557175442 --yes
```

Every live image costs **$0.97 USD** across Kugu Studio, CLI, and HTTP API. Sign in to receive **$5 in one-time welcome credit**. This covers five images with $0.15 left. Run `kugu login` again to replace a retired key. See [data handling](https://kugu.ai/#privacy) before uploading.


## Sign in

```sh
kugu login          # opens a browser, stores a key in ~/.config/kugu
kugu logout         # removes the saved sign-in (revokes login-issued keys)
```

`kugu login` uses browser OAuth with PKCE against `https://kugu.ai` —
the same flow remote MCP clients use. You can also set `KUGU_API_KEY` in the
environment preferably through a secret manager. Create a key manually at
https://kugu.ai/developers/keys/ if you prefer.

## Commands

```sh
kugu whoami                    # key mode, USD balance, and remaining images
kugu credits                   # USD balance, auto top-up status, and billing history
kugu credits add 10            # add $10, $20, or $50 via Dodo Payments
kugu credits auto-topup setup --threshold 5 --amount 20 --monthly-limit 100
kugu open [dashboard|billing|keys|requests|studio]
kugu keys                      # list API keys on this account
kugu keys create --name "CI"
kugu keys revoke KEY_ID
kugu jobs                      # recent generations for this key
kugu estimate --num-images 3
kugu generate home.png detail.png settings.png --app "My App" \
  --num-images 3 --out ./designs [--yes] [--callback https://example.com/hook]
kugu generate --app-store <url-or-id> --num-images 3 --yes
kugu status ID
kugu download ID --out ./designs
kugu mcp                       # run the local stdio MCP server
```

Pass `--json` to any command for machine-readable output (piped stdout automatically outputs JSON).

Live keys spend 97 US cents per output. `kugu generate` prints an estimate and
asks for `--yes` (or `KUGU_ALLOW_LIVE=1`) before spending. For reliable retries, pass the same
`--idempotency-key` with the same inputs. The CLI can also reuse the last
submission key when it was saved successfully. Finished jobs
stay downloadable for 24 hours; files are never overwritten.

## MCP

### Local (stdio)

Run `kugu-mcp` over stdio. It reads `KUGU_API_KEY` (or the `kugu login` config).
Set `KUGU_INPUT_DIR` and `KUGU_OUTPUT_DIR` to dedicated directories. Generation requires `KUGU_ALLOW_LIVE=1` and an exact
`approved_live_cents` value.

### Remote (recommended)

Add `https://kugu.ai/mcp` in any MCP client that supports remote Streamable HTTP servers (Claude, Cursor, VS Code, Windsurf, ChatGPT). The client discovers OAuth 2.1 + PKCE sign-in automatically (`/.well-known/oauth-authorization-server`, `/.well-known/oauth-protected-resource`) and opens a consent page — no API key to paste.

- Pass an Apple App Store URL directly via `app_store_url`, or three inline base64/data-URL captures, to `kugu_generate`.
- `kugu_download` returns finished `1320 × 2868` PNGs inline.
- Live runs cost **$0.97 USD per image** and require passing the exact `approved_live_cents` after confirming with the user.

### Claude Code Plugin

```text
/plugin marketplace add musakurel/kugu-cli
```

## Errors

402 responses include `code:"insufficient_allowance"`, `remaining`, `required`
and `required_cents`. 409 idempotency mismatches include the existing
`job_id`. See https://kugu.ai/developers/api/ for the full reference.

## Development

Run `npm ci --ignore-scripts` and `npm test`. The tests use a local HTTP server
and require no Kugu credentials. Inspect release contents with `npm pack --dry-run`.

The client is distributed under the [MIT license](LICENSE). Use of the hosted
service is subject to the [Kugu terms](https://kugu.ai/#terms).
