# Changelog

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
