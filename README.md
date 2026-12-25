# Local Plumbing SEO Site Template

## Cloudflare Pages Setup (Zero-Code Cloning for Multiple Sites)
You can point **all 6 Cloudflare Pages projects** to this **single GitHub repository** without creating separate repos or editing code:

1. Push this folder to a GitHub repo (do NOT commit your private `.env` if you want per-site overrides, or keep `.env` as the default fallback).
2. In **Cloudflare Pages**, create a project for each domain (`austinplumbingpflugerville.com`, etc.):
   - **Build command:** `node build.js`
   - **Build output directory:** `dist`
3. Under **Settings > Environment variables** in Cloudflare Pages, paste the key/value pairs from `.env` for that specific site.
4. Deploy. `build.js` reads Cloudflare's environment variables first (falling back to `.env` locally) and outputs a pure static `dist/index.html`.

## What the build creates
- `index.html`, `404.html`, `robots.txt` (search and AI crawlers allowed), `sitemap.xml` and `_headers` (caching).
- Structured data (business, services, areas, FAQ), generated from the page text and the site's settings.
- `/img`: the hero photo, copied from Unsplash during the build. If that download fails, the page links to Unsplash instead.

Leave `STREET_ADDRESS` empty for a service-area business: the page then says "Based in CITY" and no street address is published. Separate the towns in `SERVICE_AREAS` with commas.
