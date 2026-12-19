# Kintax Remote MCP (Cloudflare Workers)

Zero-storage, zero-database, zero-Chromium **Streamable HTTP MCP server** that runs on a free `*.workers.dev` Cloudflare Workers account (`$0/month`).

Bundles `packages/lang` directly to serve:
- `kintax_home` — Onboarding HTML card with Kintax logo, `v3.4.2` badge, 4 quick-start templates, and optional local-only Monid API key guidance (never sent/stored on Cloudflare).
- `kintax_schema` — Live v3.4.2 OpenUI Lang schema catalog, 5-key `PART_MAP`, 19 backdrops, 11 effects, transitions mood matrix, and 7 Golden Recipes.
- `kintax_compile` — Real `packages/lang` compiler & linter diagnostics.
- `kintax_preview` — Self-contained HTML/CSS/JS preview snippet + 1-line local `kintax render` command.

## Deploy in 3 Steps

1. Install dependencies inside `workers/mcp`:
   ```bash
   cd workers/mcp && npm install
   ```
2. Log in to your free Cloudflare account:
   ```bash
   npx wrangler login
   ```
3. Deploy to `*.workers.dev`:
   ```bash
   npx wrangler deploy
   ```

Your remote MCP URL will be:
```
https://kintax-mcp.<your-subdomain>.workers.dev/mcp
```

Verify health with:
```bash
curl https://kintax-mcp.<your-subdomain>.workers.dev/health
```
