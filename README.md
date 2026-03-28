# puter-puter

This app prefers Discord when it is running as a Discord Activity, but it also works outside Discord in manual mode. Manual participants are stored in browser `localStorage`.

To install dependencies:

```bash
bun install
```

To deploy this app as a single Cloudflare Worker with Hono plus static assets:

```bash
bun run build
wrangler secret put CLIENT_SECRET
wrangler deploy
```

Set `CLIENT_ID` in `wrangler.jsonc` and keep `CLIENT_SECRET` as a Wrangler secret.
For local `wrangler dev`, copy `.dev.vars.example` to `.dev.vars` and fill in both values.
Discord credentials are only required when you want Discord Activity mode to work. Without them, the client can still run in manual mode outside Discord.

For local development with Workers:

```bash
bun run dev
```
