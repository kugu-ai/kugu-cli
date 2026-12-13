# Security

Use the [latest release](https://github.com/musakurel/kugu-cli/releases/latest) for security fixes.

## Report a vulnerability

[Send a private report through GitHub](https://github.com/musakurel/kugu-cli/security/advisories/new).
Include the CLI version, operating system, expected behavior and steps to reproduce
with sample data. Keep API keys, login URLs, customer data and private screenshots
out of reports and public issues.

## Protect your account

- Sign in with `kugu login`. Run `kugu whoami` to check your balance. Every generated image costs $0.97 in credits.
- The CLI stores a plaintext key in your user configuration directory. Protect access to your account and backups. For CI, use a dedicated key in your secret manager.
- `kugu logout` requests revocation of the saved login key and clears the saved credentials. It does not revoke keys supplied through your environment.
- If you lose a device, see a logout error, or suspect a key was exposed, [revoke it in the dashboard](https://kugu.ai/developers/keys/) and review recent jobs.
- For MCP, grant access only to dedicated input and output folders. Keep live mode disabled unless you intend to spend live units.
