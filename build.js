const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SRC = path.join(__dirname, 'src');
const DIST = path.join(__dirname, 'dist');

const PHOTOS = path.join(__dirname, 'photos');
const PHOTO_WIDTHS = [480, 800, 1200, 1800];

// Built-in stock photos, free under the Unsplash License (pump: Pexels License). By Timur Shakerzianov, except thumbs-up (Bangun Stock Production), bathroom (bhagya laxmi) and water-heater (Marian Florinel Condruz)
const UNSPLASH = 'https://images.unsplash.com/photo-';
const STOCK = {
  'sink-1': { id: '1676210134188-4c05dd172f89', focus: '100% 40%', alt: 'Plumber working on the drain pipe under a sink' },
  'sink-2': { id: '1676210133055-eab6ef033ce3', focus: '60% 45%', alt: 'Plumber in a red shirt fitting a drain trap in a sink cabinet' },
  'sink-3': { id: '1676210134190-3f2c0d5cf58d', focus: '60% 40%', alt: 'Plumber tightening a sink drain by hand' },
  toilet: { id: '1676210134050-6f12c6898395', focus: '60% 3%', alt: 'Plumber in work gloves fitting a toilet flush plate' },
  'thumbs-up': { id: '1649769069590-268b0b994462', focus: '48% 0%', crop: 'top', alt: 'Smiling repairman in a work uniform holding wrenches and giving a thumbs up' },
  pump: { pexels: '35290675', focus: '50% 34%', alt: 'Plumber connecting a pipe to a water pump' },
  bathroom: { id: '1749532125405-70950966b0e5', focus: '62% 40%', alt: 'Plumber in overalls working on bathroom pipes with a toolbox beside him' },
  'water-heater': { id: '1620653713380-7a34b773fef8', focus: '70% 40%', alt: 'Hand tightening a water heater pipe with pliers' },
};

const THEMES = {
  blue: { tile: '#e3eef3', ink: '#10283d', muted: '#48606f', line: '#c3d5de', cold: '#1762b5', hot: '#c9302c', 'hot-dark': '#a32320', soil: '#35566c', pale: '#bfd2de' },
  green: { tile: '#e4efe7', ink: '#14302a', muted: '#48625a', line: '#c1d6c9', cold: '#14713f', hot: '#b5450b', 'hot-dark': '#8f3608', soil: '#3c5f52', pale: '#c0d8cc' },
  maroon: { tile: '#f3e9ec', ink: '#341a24', muted: '#6b5159', line: '#dfcbd1', cold: '#8a2140', hot: '#155fa8', 'hot-dark': '#0f4880', soil: '#61404c', pale: '#dfc9d1' },
  teal: { tile: '#e0f0ef', ink: '#0f2e33', muted: '#45626a', line: '#bcd7d6', cold: '#0b6a73', hot: '#a8325e', 'hot-dark': '#85254a', soil: '#365e63', pale: '#bbd6d8' },
  indigo: { tile: '#e9e9f5', ink: '#1f1c3d', muted: '#565372', line: '#cfcee4', cold: '#46409e', hot: '#b0430b', 'hot-dark': '#8a3307', soil: '#4b4873', pale: '#cbcae3' },
  slate: { tile: '#ebedf0', ink: '#1d242d', muted: '#545f6b', line: '#cdd3da', cold: '#35506e', hot: '#b84700', 'hot-dark': '#933900', soil: '#4a5663', pale: '#c9d0d8' },
};

// Settings, strongest first: sites/<domain>.env, then Cloudflare or a local .env, then src/defaults.env
function readEnvFile(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const trimmed = line.trim();
    const eq = trimmed.indexOf('=');
    if (!trimmed || trimmed.startsWith('#') || eq === -1) continue;
    let val = trimmed.slice(eq + 1).trim();
    if (val.length > 1 && /^(["']).*\1$/.test(val)) val = val.slice(1, -1);
    if (val) out[trimmed.slice(0, eq).trim()] = val;
  }
  return out;
}
const cleanDomain = (d) => (d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
const base = { ...readEnvFile(path.join(__dirname, '.env')), ...process.env };
const SITES = path.join(__dirname, 'sites');
// The site is found by DOMAIN. If Cloudflare has no DOMAIN, it is found by the Cloudflare project name instead.
const project = (process.env.WRANGLER_CI_OVERRIDE_NAME || '').trim();
const byProject = !cleanDomain(base.DOMAIN) && project
  ? fs.readdirSync(SITES).find((f) => f.endsWith('.env') && !f.startsWith('_') && readEnvFile(path.join(SITES, f)).CLOUDFLARE_PROJECT === project)
  : undefined;
if (byProject) base.DOMAIN = byProject.replace(/\.env$/, '');
const siteFile = `${cleanDomain(base.DOMAIN).replace(/^www\./, '')}.env`;
const site = readEnvFile(path.join(SITES, siteFile));
const env = {
  ...readEnvFile(path.join(SRC, 'defaults.env')),
  ...Object.fromEntries(Object.entries(base).filter(([, v]) => v !== '')),
  ...site,
};

// Same rules for every site. These replace anything set in Cloudflare, except HOURS_DISPLAY, which is only a default.
function applySiteRules() {
  env.DOMAIN = cleanDomain(env.DOMAIN);
  if (!env.DOMAIN) console.warn('Warning: DOMAIN is not set. The page will build, but search engines are told to skip it until DOMAIN is added.');
  env.STATE = 'TX';
  env.STATE_NAME = 'Texas';
  env.EMAIL = env.DOMAIN ? `admin@${env.DOMAIN.replace(/^www\./, '')}` : '';
  env.RESPONSE_TIME = 'Under 60 minutes';
  env.HOURS_DISPLAY = (env.HOURS_DISPLAY || '').trim() || 'Open 24/7';

  // PHONE_RAW is the only phone setting. Any US format works: 5125458898, 512-545-8898, +1 (512) 545-8898
  const digits = (env.PHONE_RAW || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  if (!digits) {
    // No phone yet: the page still builds and shows the email address instead of call buttons
    console.warn('Warning: PHONE_RAW is not set. The page will show the email address instead of a phone number.');
    env.PHONE_RAW = '';
    env.PHONE_DISPLAY = '';
    return;
  }
  if (digits.length !== 10) throw new Error(`PHONE_RAW looks mistyped, it needs 10 digits. Got: "${env.PHONE_RAW}"`);
  env.PHONE_RAW = `+1${digits}`;
  env.PHONE_DISPLAY = `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
}

// Rewords call buttons and "call us" text for a site that has no phone number yet
function withoutPhone(str) {
  if (env.PHONE_RAW) return str;
  const contact = env.EMAIL ? 'mail {{EMAIL}}' : 'ontact us';
  return str
    .replace(/ *Phone: <a [^>]*>[^<]*<\/a><br>\n/g, '')
    .replace(/<a href="tel:[^"]*"( class="[^"]*")?>[^<]*<\/a>/g, (_, cls = '') => (env.EMAIL ? `<a href="mailto:{{EMAIL}}"${cls}>Email us</a>` : ''))
    .replace(/Call <a href="mailto/g, 'Contact: <a href="mailto')
    .replace(/\b([Cc])all \{\{PHONE_DISPLAY\}\}/g, (_, c) => (env.EMAIL ? (c === 'C' ? 'E' : 'e') : c) + contact)
    .replace(/\bCall (?=(now|and|any time)\b)/g, 'Contact us ')
    .replace('Speak directly with a local dispatcher', 'We reply as soon as we can');
}

const escapeHtml = (s) => String(s).replace(/&(?!#?\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const toText = (html) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&bull;/g, '•').replace(/\s+/g, ' ').trim();
const get = (key) => (env[key] || '').trim();

// Puts settings into page text. Text may contain other settings, such as {{CITY}}.
const expand = (value, depth = 0) => escapeHtml(withoutPhone(value)).replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, key) => (key in env && depth < 5 ? expand(env[key], depth + 1) : ''));
const text = (key) => expand(get(key));
const paragraphs = (key) => text(key).split('\\n').map((p) => p.trim()).filter(Boolean).map((p) => `<p>${p}</p>`).join('\n          ');
const numbered = (prefix, field, max) => Array.from({ length: max }, (_, i) => i + 1).filter((n) => get(`${prefix}_${n}_${field}`));

async function download(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok || !(res.headers.get('content-type') || '').startsWith('image/')) throw new Error(`HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

// 2. Photos: saves web-sized copies in dist/img. The value is a stock name, a file in /photos, or an image address.
async function addPhoto(value, slot, setting) {
  // The file name changes with the photo, so browsers never show an old saved copy
  const stamp = fs.existsSync(path.join(PHOTOS, path.basename(value))) ? fs.readFileSync(path.join(PHOTOS, path.basename(value))) : value;
  const name = `${slot}-${crypto.createHash('sha1').update(stamp).digest('hex').slice(0, 8)}`;
  fs.mkdirSync(path.join(DIST, 'img'), { recursive: true });
  const save = (file, data) => fs.writeFileSync(path.join(DIST, file), data);
  const result = (url, widths, social) => ({ url, srcset: widths.map((w) => `${url(w)} ${w}w`).join(', '), social });
  const local = (w) => `/img/${name}-${w}.${(STOCK[value] || {}).pexels ? 'jpg' : 'webp'}`;
  const localSocial = `/img/${name}-social.jpg`;
  const site = `https://${env.DOMAIN}`;

  const stock = STOCK[value] || {};
  const pexels = stock.pexels && `https://images.pexels.com/photos/${stock.pexels}/pexels-photo-${stock.pexels}.jpeg`;
  const unsplash = pexels || (stock.id ? UNSPLASH + stock.id : value.startsWith(UNSPLASH) ? value.split('?')[0] : null);
  if (unsplash) {
    const remote = (w) => (pexels ? `${pexels}?auto=compress&cs=tinysrgb&w=${w}` : `${unsplash}?fm=webp&fit=crop&q=62&w=${w}`);
    const remoteSocial = pexels ? `${pexels}?auto=compress&cs=tinysrgb&fit=crop&w=1200&h=630` : `${unsplash}?fm=jpg&fit=crop&crop=${(STOCK[value] || {}).crop || 'right'}&q=72&w=1200&h=630`;
    try {
      const files = await Promise.all([...PHOTO_WIDTHS.map(remote), remoteSocial].map(download));
      PHOTO_WIDTHS.forEach((w, i) => save(local(w), files[i]));
      save(localSocial, files[files.length - 1]);
      return result(local, PHOTO_WIDTHS, site + localSocial);
    } catch (err) {
      console.warn(`Warning: could not copy ${setting} (${err.message}). Using its web address instead.`);
      return result(remote, PHOTO_WIDTHS, remoteSocial);
    }
  }

  let data;
  if (/^https?:\/\//.test(value)) {
    if (/\/\/(www\.)?(unsplash|pexels)\.com\//.test(value)) {
      throw new Error(`${setting} is a link to a web page, not a picture. Download the photo, upload it to the photos folder and use its file name.`);
    }
    try { data = await download(value); } catch (err) { throw new Error(`${setting}: could not load ${value} (${err.message})`); }
  } else {
    const file = path.join(PHOTOS, path.basename(value));
    if (!fs.existsSync(file)) throw new Error(`${setting}: "${value}" is not in the photos folder. The stock photos are: ${Object.keys(STOCK).join(', ')}`);
    data = fs.readFileSync(file);
  }

  let sharp;
  try { sharp = require('sharp'); } catch { /* handled below */ }
  if (!sharp) {
    console.warn(`Warning: could not resize ${setting}, using the original file.`);
    const original = `/img/${name}${path.extname(value.split('?')[0]).toLowerCase() || '.jpg'}`;
    save(original, data);
    return result(() => original, [1200], site + original);
  }
  await Promise.all(PHOTO_WIDTHS.map((w) => sharp(data).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 72 }).toFile(path.join(DIST, local(w)))));
  await sharp(data).rotate().resize(1200, 630, { fit: 'cover', position: 'attention' }).jpeg({ quality: 76 }).toFile(path.join(DIST, localSocial));
  return result(local, PHOTO_WIDTHS, site + localSocial);
}

// Sections built from the site's own settings. Each one appears only when it has content.
async function buildSections() {
  const image = async (setting, name, alt, cls) => {
    if (!get(setting)) return '';
    const p = await addPhoto(get(setting), name, setting);
    return `<img${cls ? ` class="${cls}"` : ''} src="${escapeHtml(p.url(800))}" srcset="${escapeHtml(p.srcset)}" sizes="(max-width: 860px) 100vw, 560px" width="800" height="600" loading="lazy" decoding="async" alt="${alt}">`;
  };
  const section = (id, cls, inner) => `    <section id="${id}" class="band${cls}">\n      <div class="container">\n${inner}\n      </div>\n    </section>\n\n`;
  const split = (left, right) => `        <div class="split">\n          <div>${left}</div>\n          <div class="prose">\n          ${right}\n          </div>\n        </div>`;
  const out = { ABOUT_SECTION: '', JOBS_SECTION: '', LOCAL_SECTION: '', REVIEWS_SECTION: '' };

  const ids = ['emergency', 'water-heaters', 'drains', 'leaks', 'fixtures', 'repiping', 'service-7', 'service-8'];
  out.SERVICE_LIST = numbered('SERVICE', 'TITLE', 8).map((n) => `          <li id="${ids[n - 1]}"${n === 1 ? ' class="urgent"' : ''}>
            <h3>${text(`SERVICE_${n}_TITLE`)}</h3>
            <p>${text(`SERVICE_${n}_TEXT`)}</p>
          </li>`).join('\n');

  if (get('ABOUT_TEXT')) {
    const title = text('ABOUT_TITLE') || 'Meet your plumber';
    out.ABOUT_SECTION = section('about', '', split(`<h2>${title}</h2>${await image('ABOUT_PHOTO', 'about', title, 'about-photo')}`, paragraphs('ABOUT_TEXT')));
  }
  const jobs = numbered('JOB', 'TITLE', 6);
  if (jobs.length) {
    const items = await Promise.all(jobs.map(async (n) => {
      const title = text(`JOB_${n}_TITLE`);
      return `          <li>${await image(`JOB_${n}_PHOTO`, `job-${n}`, title)}<h3>${title}</h3><p>${text(`JOB_${n}_TEXT`)}</p></li>`;
    }));
    out.JOBS_SECTION = section('jobs', '', `        <h2>${text('JOBS_TITLE') || `Recent Jobs Around ${text('CITY')}`}</h2>\n        <ul class="jobs">\n${items.join('\n')}\n        </ul>`);
  }
  if (get('LOCAL_TEXT')) {
    out.LOCAL_SECTION = section('local', '', split(`<h2>${text('LOCAL_TITLE') || `Plumbing Advice for ${text('CITY')} Homes`}</h2>`, paragraphs('LOCAL_TEXT')));
  }
  const reviews = numbered('REVIEW', 'TEXT', 6);
  if (reviews.length) {
    const items = reviews.map((n) => {
      const source = text(`REVIEW_${n}_SOURCE`);
      return `          <li><blockquote>${text(`REVIEW_${n}_TEXT`)}</blockquote><cite>${[text(`REVIEW_${n}_NAME`), source && `${source} review`].filter(Boolean).join(', ')}</cite></li>`;
    });
    out.REVIEWS_SECTION = section('reviews', ' reviews', `        <h2>${text('REVIEWS_TITLE') || 'What Customers Say'}</h2>\n        <ul>\n${items.join('\n')}\n        </ul>`);
  }
  out.CUSTOM_FAQS = numbered('FAQ', 'Q', 8).map((n) => `          <details>
            <summary>${text(`FAQ_${n}_Q`)}</summary>
            <p>${text(`FAQ_${n}_A`)}</p>
          </details>
`).join('');
  return out;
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
    telephone: get('PHONE_RAW') || undefined, email: get('EMAIL'), priceRange: '$$', address,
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

  const areas = [...new Set([get('CITY'), ...get('SERVICE_AREAS').split(/,|&|\s+and\s+/).map((a) => a.trim().replace(/^and\s+/, ''))])].filter(Boolean);
  const theme = THEMES[get('THEME').toLowerCase()];
  if (!theme) throw new Error(`THEME "${get('THEME')}" is not available. Choose: ${Object.keys(THEMES).join(', ')}`);
  const stock = STOCK[get('HERO_PHOTO')] || {};
  const focus = { left: '0% 40%', center: '50% 40%', right: '100% 40%', top: '50% 0%', bottom: '50% 100%' };
  const photo = await addPhoto(get('HERO_PHOTO'), 'hero', 'HERO_PHOTO');

  // Worked out from the settings
  env.BASE_LINE = get('STREET_ADDRESS') ? `Based at ${get('FULL_ADDRESS')}` : `Based in ${get('CITY')}`;
  env.HERO_SIDE = get('HERO_SIDE').toLowerCase() === 'left' ? 'left' : 'right';
  env.HERO_PHOTO_ALT = get('HERO_PHOTO_ALT') || stock.alt || `Plumber at work in ${get('CITY')}`;
  env.PHOTO_SRC = photo.url(1200);
  env.PHOTO_SRCSET = photo.srcset;
  env.SOCIAL_IMAGE = photo.social;
  const ready = {
    THEME_CSS: ['      --porcelain: #ffffff;', ...Object.entries(theme).map(([k, v]) => `      --${k}: ${v};`)].join('\n'),
    HERO_POSITION: focus[get('HERO_PHOTO_FOCUS').toLowerCase()] || stock.focus || '50% 40%',
    ...(await buildSections()),
  };

  const missing = new Set();
  const fill = (template) => withoutPhone(template).replace(/\{\{([A-Z0-9_]+)\}\}/g, (match, key) => {
    if (key === 'SCHEMA_JSON' || key === 'AREA_LIST') return match;
    if (key in ready) return ready[key];
    if (!(key in env)) { missing.add(key); return ''; }
    return expand(env[key]);
  });

  // Parts marked IF or UNLESS depend on whether that setting has a value
  const template = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8')
    .replace(/ *<!-- IF ([A-Z_]+) -->\n([\s\S]*?) *<!-- END IF -->\n/g, (_, key, body) => (get(key) ? body : ''))
    .replace(/ *<!-- UNLESS ([A-Z_]+) -->\n([\s\S]*?) *<!-- END UNLESS -->\n/g, (_, key, body) => (/^(yes|true|1|on)$/i.test(get(key)) ? '' : body));
  let html = fill(template);
  html = html.replace('{{AREA_LIST}}', () => areas.map((a) => `<li>${escapeHtml(a)}</li>`).join(''));
  html = html.replace('{{SCHEMA_JSON}}', () => (env.DOMAIN ? buildSchema(html, areas, photo) : '{}'));
  if (!env.DOMAIN) {
    html = html.replace(/name="robots" content="[^"]*"/, 'name="robots" content="noindex"')
      .replace(/ *<link rel="canonical"[^>]*>\n| *<meta property="og:(url|image[^"]*)"[^>]*>\n| *(Email|Web): <a [^>]*><\/a>(<br>)?\n| *<a href="mailto:"[^>]*><\/a>\n/g, '');
  }
  fs.writeFileSync(path.join(DIST, 'index.html'), html);
  fs.writeFileSync(path.join(DIST, '404.html'), fill(fs.readFileSync(path.join(SRC, '404.html'), 'utf8')));

  // Search engine and AI crawler files
  const home = `https://${get('DOMAIN')}/`;
  const bots = ['OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'Claude-SearchBot', 'Claude-User', 'ClaudeBot',
    'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot', 'Applebot-Extended', 'Bingbot'];
  fs.writeFileSync(path.join(DIST, 'robots.txt'),
    `User-agent: *\nAllow: /\n\n# AI search and assistants are welcome\n${bots.map((b) => `User-agent: ${b}`).join('\n')}\nAllow: /\n${env.DOMAIN ? `\nSitemap: ${home}sitemap.xml\n` : ''}`);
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
  console.log(Object.keys(site).length ? `Used sites/${siteFile}` : `No sites/${siteFile} yet, so this site uses the standard wording`);
  console.log(`Built ${get('SITE_NAME') || 'site'} (${get('DOMAIN') || 'no domain'})`);
}

build().catch((err) => { console.error(err); process.exit(1); });
