const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, 'src');
const DIST = path.join(__dirname, 'dist');

// Hero photo: Timur Shakerzianov, Unsplash License (unsplash.com/photos/c314Gh8dXAo)
const PHOTO = 'https://images.unsplash.com/photo-1676210134188-4c05dd172f89';
const PHOTO_WIDTHS = [480, 800, 1200, 1800];

// 1. Settings: Cloudflare environment variables first, then a local .env file
const env = { ...process.env };
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    const eq = trimmed.indexOf('=');
    if (!trimmed || trimmed.startsWith('#') || eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (/^(["']).*\1$/.test(val)) val = val.slice(1, -1);
    if (!(key in env)) env[key] = val;
  }
}

// Same rules for every site. These replace anything set in Cloudflare, except HOURS_DISPLAY, which is only a default.
function applySiteRules() {
  env.DOMAIN = (env.DOMAIN || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!env.DOMAIN) throw new Error('DOMAIN is not set. Example: austinplumbingpflugerville.com');
  env.STATE = 'TX';
  env.STATE_NAME = 'Texas';
  env.EMAIL = `admin@${env.DOMAIN.replace(/^www\./, '')}`;
  env.RESPONSE_TIME = 'Under 60 minutes';
  env.HOURS_DISPLAY = (env.HOURS_DISPLAY || '').trim() || 'Open 24/7';

  // PHONE_RAW is the only phone setting. Any US format works: 5125458898, 512-545-8898, +1 (512) 545-8898
  const digits = (env.PHONE_RAW || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  if (digits.length !== 10) throw new Error(`PHONE_RAW must be a 10-digit US number. Got: "${env.PHONE_RAW || ''}"`);
  env.PHONE_RAW = `+1${digits}`;
  env.PHONE_DISPLAY = `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
}

const escapeHtml = (s) => String(s).replace(/&(?!#?\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const toText = (html) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&bull;/g, '•').replace(/\s+/g, ' ').trim();
const get = (key) => (env[key] || '').trim();

// 2. Copy the hero photo onto this site so it loads from the same server as the page.
//    If the download fails, the page uses the Unsplash address and the build still succeeds.
async function getPhoto() {
  const remote = (w) => `${PHOTO}?fm=webp&fit=crop&q=62&w=${w}`;
  const social = `${PHOTO}?fm=jpg&fit=crop&crop=right&q=72&w=1200&h=630`;
  try {
    const download = async (url) => {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!res.ok || !(res.headers.get('content-type') || '').startsWith('image/')) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    };
    const files = await Promise.all([...PHOTO_WIDTHS.map(remote), social].map(download));
    fs.mkdirSync(path.join(DIST, 'img'), { recursive: true });
    PHOTO_WIDTHS.forEach((w, i) => fs.writeFileSync(path.join(DIST, 'img', `plumber-${w}.webp`), files[i]));
    fs.writeFileSync(path.join(DIST, 'img', 'social.jpg'), files[files.length - 1]);
    return { url: (w) => `/img/plumber-${w}.webp`, social: `https://${get('DOMAIN')}/img/social.jpg` };
  } catch (err) {
    console.warn(`Warning: could not copy the hero photo (${err.message}). Using the Unsplash address instead.`);
    return { url: remote, social };
  }
}

// 3. Structured data, read from the finished page so it always matches what visitors see
function buildSchema(html, areas, photo) {
  const url = `https://${get('DOMAIN')}/`;
  const services = [...html.matchAll(/<li[^>]*>\s*<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)];
  const faqs = [...html.matchAll(/<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>/g)];
  const address = { '@type': 'PostalAddress', addressLocality: get('CITY'), addressRegion: get('STATE'), postalCode: get('ZIP'), addressCountry: 'US' };
  if (get('STREET_ADDRESS')) address.streetAddress = get('STREET_ADDRESS');
  const business = {
    '@type': 'Plumber', '@id': `${url}#business`, name: get('SITE_NAME'), url, image: photo.social,
    telephone: get('PHONE_RAW'), email: get('EMAIL'), priceRange: '$$', address,
    areaServed: areas.map((name) => ({ '@type': 'Place', name: `${name}, ${get('STATE')}` })),
    openingHoursSpecification: {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      opens: '00:00', closes: '23:59',
    },
    hasOfferCatalog: {
      '@type': 'OfferCatalog', name: 'Plumbing Services',
      itemListElement: services.map(([, name, description]) => ({
        '@type': 'Offer', itemOffered: { '@type': 'Service', name: toText(name), description: toText(description) },
      })),
    },
  };
  const lat = parseFloat(get('LATITUDE'));
  const lng = parseFloat(get('LONGITUDE'));
  if (Number.isFinite(lat) && Number.isFinite(lng)) business.geo = { '@type': 'GeoCoordinates', latitude: lat, longitude: lng };
  const graph = [
    business,
    { '@type': 'WebSite', '@id': `${url}#website`, url, name: get('SITE_NAME'), publisher: { '@id': `${url}#business` } },
    { '@type': 'FAQPage', '@id': `${url}#faq`, mainEntity: faqs.map(([, q, a]) => ({
      '@type': 'Question', name: toText(q), acceptedAnswer: { '@type': 'Answer', text: toText(a) },
    })) },
  ];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

async function build() {
  applySiteRules();
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });
  fs.cpSync(path.join(SRC, 'fonts'), path.join(DIST, 'fonts'), { recursive: true });
  fs.copyFileSync(path.join(SRC, 'favicon.svg'), path.join(DIST, 'favicon.svg'));

  const photo = await getPhoto();
  const areas = [...new Set([get('CITY'), ...get('SERVICE_AREAS').split(/,|&|\s+and\s+/).map((a) => a.trim().replace(/^and\s+/, ''))])].filter(Boolean);

  // Values worked out from the settings, so no new variables are needed in Cloudflare
  const extra = {
    BASE_LINE: get('STREET_ADDRESS') ? `Based at ${get('FULL_ADDRESS')}` : `Based in ${get('CITY')}`,
    PHOTO_SRC: photo.url(1200),
    PHOTO_SRCSET: PHOTO_WIDTHS.map((w) => `${photo.url(w)} ${w}w`).join(', '),
    SOCIAL_IMAGE: photo.social,
  };

  const missing = new Set();
  const fill = (template) => template.replace(/\{\{([A-Z0-9_]+)\}\}/g, (match, key) => {
    if (key === 'SCHEMA_JSON' || key === 'AREA_LIST') return match;
    const val = key in extra ? extra[key] : env[key];
    if (val === undefined) { missing.add(key); return match; }
    return escapeHtml(val);
  });

  // Sections marked IF SETTING are left out until that setting has a value
  const template = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8')
    .replace(/ *<!-- IF ([A-Z_]+) -->\n([\s\S]*?) *<!-- END IF -->\n/g, (_, key, body) => (get(key) ? body : ''));
  let html = fill(template);
  html = html.replace('{{AREA_LIST}}', () => areas.map((a) => `<li>${escapeHtml(a)}</li>`).join(''));
  html = html.replace('{{SCHEMA_JSON}}', () => buildSchema(html, areas, photo));
  fs.writeFileSync(path.join(DIST, 'index.html'), html);
  fs.writeFileSync(path.join(DIST, '404.html'), fill(fs.readFileSync(path.join(SRC, '404.html'), 'utf8')));

  // Search engine and AI crawler files
  const home = `https://${get('DOMAIN')}/`;
  const bots = ['OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'Claude-SearchBot', 'Claude-User', 'ClaudeBot',
    'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot', 'Applebot-Extended', 'Bingbot'];
  fs.writeFileSync(path.join(DIST, 'robots.txt'),
    `User-agent: *\nAllow: /\n\n# AI search and assistants are welcome\n${bots.map((b) => `User-agent: ${b}`).join('\n')}\nAllow: /\n\nSitemap: ${home}sitemap.xml\n`);
  fs.writeFileSync(path.join(DIST, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${home}</loc></url>\n</urlset>\n`);

  // Cloudflare Pages: long caching for fonts and photos, and keep the *.pages.dev copy out of search
  fs.writeFileSync(path.join(DIST, '_headers'), `/fonts/*
  Cache-Control: public, max-age=31536000, immutable

/img/*
  Cache-Control: public, max-age=604800

/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin

https://:project.pages.dev/*
  X-Robots-Tag: noindex
`);

  if (missing.size) console.warn(`Warning: missing settings: ${[...missing].join(', ')}`);
  console.log(`Built ${get('SITE_NAME') || 'site'} (${get('DOMAIN') || 'no domain'})`);
}

build().catch((err) => { console.error(err); process.exit(1); });
