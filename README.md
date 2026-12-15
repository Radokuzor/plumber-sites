# Local Plumbing SEO Site Template

## Cloudflare Pages Setup (Zero-Code Cloning for Multiple Sites)
You can point **all 6 Cloudflare Pages projects** to this **single GitHub repository** without creating separate repos or editing code:

1. Push this folder to a GitHub repo (do NOT commit your private `.env` if you want per-site overrides, or keep `.env` as the default fallback).
2. In **Cloudflare Pages**, create a project for each domain (`austinplumbingpflugerville.com`, etc.):
   - **Build command:** `node build.js`
   - **Build output directory:** `dist`
3. Under **Settings > Environment variables** in Cloudflare Pages, paste the key/value pairs from `.env` for that specific site.
4. Deploy. `build.js` reads Cloudflare's environment variables first (falling back to `.env` locally) and outputs a pure static `dist/index.html`.
