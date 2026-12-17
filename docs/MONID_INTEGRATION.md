# Monid Integration Reference

Monid (`https://monid.ai`) is the unified tool gateway ("OpenRouter for agent tools") providing 4,500+ data, scraping, media, and generative AI endpoints behind one API key and one prepaid balance.

## 1. Authentication & Setup

### Signup & Free Credit
- **Signup URL:** https://app.monid.ai/?aid=RJPNVMUC ($1 free signup credit, no card required)
- **Fallback Promo Code** (if signed up elsewhere): `MONID-SIGNUP`
  - Redeem via CLI: `monid wallet promo-codes redeem -c MONID-SIGNUP`
  - Or redeem in the Monid dashboard: https://app.monid.ai

### Auth Mechanisms
1. **REST API (`https://api.monid.ai/v1/*`):**
   - Header: `Authorization: Bearer monid_live_...`
   - Header: `Content-Type: application/json`
   - Env var used by Kintax: `MONID_API_KEY`
   - Create/manage keys at: https://app.monid.ai/access/api-keys
2. **Monid CLI (`@monid-ai/cli`):**
   - Install: `npm install -g @monid-ai/cli@latest`
   - Save key: `monid keys add -k <their-api-key> -l main`
   - Verify: `monid keys list` / `monid balance`
   - Core workflow: `monid discover -q "<need>"` -> `monid inspect -p <provider> -e <endpoint>` -> `monid run -p <provider> -e <endpoint> -i '<json>' -w`
3. **MCP Server:**
   - Remote MCP URL: `https://mcp.monid.ai/v1` (OAuth in browser)
4. **x402 (Crypto/USDC):**
   - Pay-per-call with USDC supported via `https://monid.ai/docs/guide/pay-with-x402`.

### REST API Endpoints Used by Kintax
- `POST https://api.monid.ai/v1/discover` — `{ "query": "...", "limit": 5 }`
- `POST https://api.monid.ai/v1/inspect` — `{ "provider": "...", "endpoint": "..." }`
- `POST https://api.monid.ai/v1/run` — `{ "provider": "...", "endpoint": "...", "input": { ... } }`
- `GET https://api.monid.ai/v1/runs/:runId` — poll until `status == "COMPLETED"`

## 2. Motion-Graphics Tool Categories

| Production Need | Monid Categories | Typical Use in Kintax |
| --- | --- | --- |
| **Image & Stock Search** | `image-search` (22 endpoints), `image-generation` (22 endpoints), `image-enhancement` (11 endpoints) | Fetch hero photos, backgrounds, upscaled/bg-removed cutouts (`MediaCutout`, `Backdrop`) |
| **Logo & Brand Assets** | `company-enrichment` (311 endpoints), `web-extraction` (60 endpoints) | Pull company logos, brand colors, copy, and product metadata from a domain/URL |
| **Web & Product Screenshots** | `web-extraction` (60 endpoints), `browser-automation` (36 endpoints) | Capture clean product screenshots or structured page content for `DeviceFrame` |
| **Audio / SFX / BGM** | `audio` (2 endpoints), `music-generation` (2 endpoints) | Generate custom sound effects, clean audio, or generate background music (`BGM`, `SFX`) |
| **Social / Research** | `youtube`, `reddit`, `twitter`, `hackernews`, `github`, `linkedin`, `instagram` | Pull real posts, stats, comments, and developer metrics for data-driven videos |

## 3. Kintax CLI & MCP Usage

```bash
# Configure key
export MONID_API_KEY="monid_live_..."

# Fetch an external asset into .kintax/assets/ and register in assets.lock.json
kintax assets fetch --provider monid --query "minimalist studio desk" --type image --id hero-desk

# Reference in .oui
# MediaCutout(null, "polaroid", { src: "asset://hero-desk" })
```
