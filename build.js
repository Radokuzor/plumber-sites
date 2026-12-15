const fs = require('fs');
const path = require('path');

// 1. Load variables from .env (if present) and merge with process.env (Cloudflare Pages UI env vars)
const env = { ...process.env };
const envPath = path.join(__dirname, '.env');

if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  envContent.split('\n').forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) return;
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in env)) {
      env[key] = val;
    }
  });
}

// 2. Load template and replace all {{KEY}} placeholders
const templatePath = path.join(__dirname, 'src', 'index.html');
let html = fs.readFileSync(templatePath, 'utf8');

html = html.replace(/\{\{([A-Z0-9_]+)\}\}/g, (match, key) => {
  if (!(key in env)) {
    console.warn(`Warning: Missing environment variable for ${key}`);
    return match;
  }
  return env[key];
});

// 3. Write compiled SEO-ready static HTML to dist/index.html
const distDir = path.join(__dirname, 'dist');
if (!fs.existsSync(distDir)) fs.mkdirSync(distDir, { recursive: true });
fs.writeFileSync(path.join(distDir, 'index.html'), html, 'utf8');

console.log(`Built dist/index.html for ${env.SITE_NAME || 'Site'} (${env.DOMAIN || 'no-domain'})`);
