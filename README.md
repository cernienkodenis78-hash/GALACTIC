# GalacticGuard

A Minecraft Bedrock companion bot for the GALACTIC VIBES server.

## Railway setup

The service runs from the repository root with `npm start`.

Required Railway variables:

- `MC_HOST` — Bedrock server hostname
- `MC_PORT` — Bedrock UDP port
- `BOT_USERNAME` — the bot's own permitted Minecraft username
- `MC_VERSION` — server-compatible Bedrock protocol version

The bot uses official Microsoft/Xbox authentication (`offline: false`). It does not bypass account ownership, server authentication, allowlists, CAPTCHA, or server rules. Complete any sign-in prompt yourself in the official Microsoft device-login page. Never share passwords or one-time codes.

## Guard features

- Reconnects after a dropped connection with a capped backoff delay.
- Greets a player at most once per 10 minutes per running process.
- Limits bot chat output length and rate-limits replies to mentions.
- Logs player join events and connection status.

These are basic bot-side safeguards, not a server-side anti-cheat or firewall. They cannot detect or ban every malicious client. For actual moderation and kick/ban enforcement, use trusted server-side permissions and moderation tools.

## Network and storage notes

- Minecraft Bedrock uses RakNet over UDP. The bot makes an outbound UDP connection; successful Railway deployment alone does not prove the server is reachable.
- A Railway Volume mounted at `/data` is needed if you want the Microsoft auth cache at `/data/.minecraft` to persist across redeployments. No volume is attached currently, so the cache may be lost on restarts.
- Do not add passwords, Microsoft tokens, or other secrets to GitHub. Use Railway's private Variables interface.
- The separate `aternos-watchdog/` folder is a standalone server-status monitor and is intentionally retained.
