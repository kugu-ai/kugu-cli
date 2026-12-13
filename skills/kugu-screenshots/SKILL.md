---
name: kugu-screenshots
description: Generate 1320x2868 iPhone App Store screenshots from an Apple App Store URL or three portrait app captures using the Kugu CLI (@kuguai/cli) or Kugu MCP server (https://kugu.ai/mcp). Use when the user wants to design, iterate, or export App Store marketing screenshots from the terminal or an AI assistant.
---

# Kugu App Store Screenshot Designer

Use Kugu to turn three portrait iPhone UI captures (or an existing Apple App Store URL) into coordinated, ready-to-upload `1320 × 2868` App Store PNG screenshots.

## Pricing & Safety Rules

- Every signed-in account gets $5 in one-time welcome credit. Check the current balance and confirm costs before generating.
- **Live AI design**: **$0.97 USD per generated image** (`$2.91` for 3 screenshots, `$5.82` for 6) across Studio, CLI, HTTP API, and MCP. Failed generations always cost `$0.00`.
- Always check the estimate and balance **before** running a live job, and confirm spend with the user before passing `--yes` or `approved_live_cents`.

## CLI Workflow (`@kuguai/cli`)

Install via npm or Homebrew:

```sh
npm install -g @kuguai/cli
# or on macOS / Linux:
brew install musakurel/tap/kugu
```

1. **Authenticate & check balance**:
   ```sh
   kugu login            # opens browser OAuth (live key)
   kugu whoami           # show key mode, USD balance, remaining images
   kugu credits          # show USD balance, auto top-up status, history
   ```
2. **Add credits or enable Auto Top-Up** (if balance is low):
   ```sh
   kugu credits add 10   # $10, $20, or $50 pack via Dodo Payments
   kugu credits auto-topup setup --threshold 5 --amount 20 --monthly-limit 100
   ```
3. **Quote cost first**:
   ```sh
   kugu estimate --num-images 3
   ```
4. **Generate screenshots**:
   - From three local portrait PNG/JPG/WebP captures (at least 320px wide, 1.5–2.5 aspect ratio):
     ```sh
     kugu generate screen1.png screen2.png screen3.png \
       --app "My App" --num-images 3 \
       --brief "Editorial typography, warm neutral palette" \
       --out ./app-store-screenshots --yes
     ```
   - Or directly from an Apple App Store URL:
     ```sh
     kugu generate --app-store "https://apps.apple.com/us/app/obsidian-connected-notes/id1557175442" \
       --num-images 3 --out ./app-store-screenshots --yes
     ```
   - Pass `--json` on any command for structured output.

## MCP Workflow (`https://kugu.ai/mcp` or `kugu-mcp`)

1. Call `kugu_estimate` and `kugu_usage` first.
2. Call `kugu_generate` with `app_store_url` (or three images) plus a unique `idempotency_key` and `approved_live_cents` (after user confirmation for live keys).
3. Poll `kugu_status` every few seconds until `status === "succeeded"`.
4. Call `kugu_download` to retrieve the `1320 × 2868` PNGs.
