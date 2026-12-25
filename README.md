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

## Making each site different
Each site has its own settings file in the `sites` folder, named after its domain. Example: `sites/austinplumbingpflugerville.com.env`.

1. Open `sites/_template.env` on GitHub and copy its contents.
2. Create a new file called `sites/<domain>.env` and paste them in. The name must match the `DOMAIN` setting in Cloudflare, without `www`.
3. Fill in the lines you want, remove the `# ` in front of them, and commit to `main`. Cloudflare rebuilds the sites automatically.

You can change colors, photos, headlines, services, questions, local advice, the plumber's details, recent jobs and reviews. Anything you leave out uses the standard wording in `src/defaults.env`.

**Your own photos:** upload them to the `photos` folder and use the file name, for example `HERO_PHOTO=my-photo.jpg`. They are resized automatically.

**Missing settings never stop a build.** Without `PHONE_RAW` the page shows the email address instead of call buttons. Without `DOMAIN` search engines are told to skip the page. Look for `Warning:` in the build log to see what is missing.

A mistyped value, such as a wrong photo name or a 9-digit phone number, does stop the build, so the live site stays as it was.

## Settings for each site
Set these in Cloudflare, or in the site's file in `sites` (`DOMAIN` must stay in Cloudflare):

| Variable | Example |
| --- | --- |
| `SITE_NAME` | Austin Plumbing Services, Pflugerville |
| `DOMAIN` | austinplumbingpflugerville.com |
| `CITY` | Pflugerville |
| `ZIP` | 78660 |
| `PHONE_RAW` | 5125458898 (any US format) |
| `FULL_ADDRESS` | Pflugerville, TX 78660 |
| `SERVICE_AREAS` | Pflugerville, Round Rock, Hutto |
| `LICENSE_NUMBER` | the plumber's Texas license number (the license FAQ is hidden until this is set) |
| `LATITUDE`, `LONGITUDE` | 30.4394, -97.6200 |
| `STREET_ADDRESS` | optional |
| `HOURS_DISPLAY` | optional, defaults to "Open 24/7" |

Filled in automatically, so remove them from Cloudflare: `STATE` (Texas), `EMAIL` (admin@ the domain), `RESPONSE_TIME` (Under 60 minutes) and `PHONE_DISPLAY` (from `PHONE_RAW`).
