# Kugu CLI and MCP for App Store screenshots

Kugu turns real app captures into a set of **six 1320 × 2868 iPhone PNGs by default**. Custom v1 pairs three creative opening frames with three views of the app in use. Choose 1–6 outputs with CLI `--num-images` or MCP `num_images`.

**Upgrading from 1.3?** Generation now defaults to $5.82. Set `--num-images 3` or `num_images: 3` before running existing automations to keep the previous $2.91 total.

Supply 3–6 distinct portrait captures (PNG, JPEG or WebP, at least 320 px wide and up to 8 MiB each) or an [App Store URL or numeric app ID](https://kugu.ai/learn/app-store-link/). The client imports the first three iPhone screenshots, then tries additional ones up to the requested output count. Missing extra images do not reduce the output count. The hosted [Kugu API](https://kugu.ai/developers/api/) processes the images.

[Pricing](https://kugu.ai/pricing/) is **$0.97 USD per generated screenshot**. The default six cost $5.82. Three cost $2.91. The $5 welcome credit is a one-time balance shared by Studio, CLI, API and MCP. The welcome credit alone covers up to five images. You can estimate a job for free.

Use Kugu for finished iPhone artwork. If you need editable layers or native iPad or Android designs, start with a design editor. [Compare workflows](https://kugu.ai/compare/best-app-store-screenshot-tools/) or [see examples](https://kugu.ai/developers/mcp/).

[CLI guide](https://kugu.ai/developers/cli/) · [MCP guide](https://kugu.ai/developers/mcp/) · [Console](https://kugu.ai/developers/keys/) · [Release notes](CHANGELOG.md) · [Security](SECURITY.md)

[![Install in VS Code](https://img.shields.io/badge/VS_Code-Install_Kugu_MCP-0098FF?style=flat-square&logo=visualstudiocode&logoColor=white)](vscode:mcp/install?%7B%22name%22%3A%22kugu%22%2C%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fkugu.ai%2Fmcp%22%7D)
[![Install in Cursor](https://img.shields.io/badge/Cursor-Install_Kugu_MCP-000000?style=flat-square)](cursor://anysphere.cursor-deeplink/mcp/install?name=kugu&config=eyJ1cmwiOiJodHRwczovL2t1Z3UuYWkvbWNwIn0%3D)

## Install

Use Node.js 22.16 or newer. Install via npm or Homebrew.

```sh
# npm (cross-platform)
npm install -g @kuguai/cli

# Homebrew (macOS & Linux)
brew install kugu-ai/tap/kugu

# Agent Skill (Claude Code, Cursor, Windsurf, Codex, Antigravity)
npx skills add kugu-ai/kugu-cli
```

To inspect the package before installing, download the archive and SHA256SUMS
from the [GitHub release](https://github.com/kugu-ai/kugu-cli/releases/tag/v1.5.0), then run these commands in the download directory.

```sh
shasum -a 256 -c SHA256SUMS
tar -tzf kuguai-cli-1.5.0.tgz
npm install -g ./kuguai-cli-1.5.0.tgz
```

To verify the build with GitHub CLI, run this in the download directory.

```sh
gh attestation verify kuguai-cli-1.5.0.tgz --repo kugu-ai/kugu-cli
```

## Quick start

```sh
kugu art-direction
kugu login
kugu estimate
kugu whoami
# Run after approving the $5.82 charge for the default six images.
kugu generate home.png detail.png settings.png --app "My App" --yes --out ./designs
```

Or request three outputs from an App Store link after approving $2.91.

```sh
kugu estimate --num-images 3
kugu generate --app-store https://apps.apple.com/us/app/obsidian-connected-notes/id1557175442 --num-images 3 --yes
```

The `--yes` flag approves the charge. Check your balance with `kugu credits`. Run `kugu login` again to replace a retired key. See [data handling](https://kugu.ai/#privacy) before uploading.


## Sign in

```sh
kugu login          # opens a browser, stores a key in ~/.config/kugu
kugu logout         # removes the saved sign-in (revokes login-issued keys)
```

`kugu login` uses browser OAuth with PKCE against `https://kugu.ai` —
the same flow remote MCP clients use. You can also set `KUGU_API_KEY` in the
environment preferably through a secret manager. Create a key manually at
https://kugu.ai/developers/keys/ if you prefer.

## Screenshot art direction

Run `kugu art-direction` offline or read the same guide through the MCP resource `kugu://design/art-direction`. Leave the brief empty for automatic art direction. Kugu chooses one visual idea based on your product and varies the scale, colors and layout across the set.

For the clearest last three frames, include three complete in-app screens showing different features. File uploads and inline images use your supplied captures and skip public research.

When you import an Apple listing, the CLI or MCP server sends the Apple app ID and storefront country along with the imported screenshots. Kugu checks the developer’s public site and press pages for usable screens. Public assets can be missing, out of date or too small. If only promotional posters are usable, Kugu keeps continuous excerpts of the visible interface and leaves hidden controls out.

The hosted workflow reviews each composition and the sequence before applying the final backgrounds. It can make a limited revision and recheck the result within the same quote. Review the exported PNGs at full size for contrast, small text, real UI details and current product claims. Starting a new generation is a separate paid request.

For specific requirements, use CLI `--brief` or MCP `brief` (up to 800 characters). Include the benefit, language, details to keep visible and any exclusions, including UI-only requests.

### Automatic backgrounds

Kugu starts with flat colors and chooses accents only when they help explain the product. For a photo editor, light might separate a product from the background on the first frame. A pixel grid might illustrate background removal on the second. The other four stay flat.

A set can stay entirely flat. Kugu uses at most two distinct accents in five or six frames, or one in shorter sets. One accent may be an original illustrated or photographic scene if there’s room in the existing artwork budget. Pricing stays the same.

To keep solid colors throughout, include `--brief "plain backgrounds"` in your CLI command or set the MCP field `brief` to `"flat backgrounds"`. Both phrases also work as part of a longer brief.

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
kugu art-direction             # offline design guide
kugu estimate [--num-images N]
kugu generate home.png detail.png settings.png --app "My App" \
  [--num-images N] --out ./designs [--yes] [--callback https://example.com/hook]
kugu generate --app-store <url-or-id> [--num-images N] [--yes]
kugu status ID
kugu download ID --out ./designs
kugu mcp                       # run the local stdio MCP server
```

Use `--json` for machine-readable output. The design guide prints Markdown unless you pass `--json`.

Live keys spend 97 US cents per output. `kugu generate` prints an estimate and
asks for `--yes` (or `KUGU_ALLOW_LIVE=1`) before spending. For reliable retries, pass the same
`--idempotency-key` with the same inputs. The CLI can also reuse the last
submission key when it was saved successfully. Finished jobs
stay downloadable for 24 hours. Downloads preserve existing files.

## MCP

Call `kugu_estimate` and `kugu_usage` first. Confirm the exact cost with the user before calling `kugu_generate`. Six images require `approved_live_cents: 582`. For three images set both `num_images: 3` and `approved_live_cents: 291`. Supply a unique `idempotency_key` and reuse it only for retries of the same request. Check `kugu_status` until the job succeeds, then call `kugu_download`.

### Local (stdio)

Run `kugu-mcp` over stdio. It reads `KUGU_API_KEY` (or the `kugu login` config).
Use `screens` for 3–6 filenames under `KUGU_INPUT_DIR` or pass `app_store_url`. Downloads go into a job folder under `KUGU_OUTPUT_DIR`. Generation requires `KUGU_ALLOW_LIVE=1` and an exact
`approved_live_cents` value.

### Remote (recommended)

Add `https://kugu.ai/mcp` in any MCP client that supports remote Streamable HTTP servers (Claude, Cursor, VS Code, Windsurf, ChatGPT). The client discovers OAuth 2.1 + PKCE sign-in automatically (`/.well-known/oauth-authorization-server`, `/.well-known/oauth-protected-resource`) and opens a consent page — no API key to paste.

- Pass an Apple App Store URL directly via `app_store_url`, or 3–6 inline base64/data-URL captures through `images`, to `kugu_generate`.
- `kugu_download` returns finished `1320 × 2868` PNGs inline.
- Live runs cost **$0.97 USD per image** and require passing the exact `approved_live_cents` after confirming with the user.

### Claude Code Plugin

```text
/plugin marketplace add kugu-ai/kugu-cli
```

## Errors

402 responses include `code:"insufficient_allowance"`, `remaining`, `required`
and `required_cents`. 409 idempotency mismatches include the existing
`job_id`. See https://kugu.ai/developers/api/ for the full reference.

## Development

Run `npm ci --ignore-scripts` and `npm test`. The tests use a local HTTP server
and require no Kugu credentials. Inspect release contents with `npm pack --dry-run`.

The GitHub release workflow can publish tagged builds to `@kuguai/cli` using npm trusted publishing. The MCP Registry workflow publishes `ai.kugu/kugu` using the domain proof at `https://kugu.ai/.well-known/mcp-registry-auth`. Publish the npm version before adding it to the registry manifest as a local stdio package.

The client is distributed under the [MIT license](LICENSE). Use of the hosted
service is subject to the [Kugu terms](https://kugu.ai/#terms).
