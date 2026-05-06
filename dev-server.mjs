import { createRequire } from 'module';
import { execSync } from 'child_process';
const require = createRequire(import.meta.url);

const express = require('express');
const { config } = require('dotenv');
const path = require('path');
const fs = require('fs');
const { fileURLToPath } = await import('url');

const __dirname = path.dirname(fileURLToPath(import.meta.url));

config({ path: path.join(__dirname, '.env') });

let COMMIT_HASH;
try { COMMIT_HASH = execSync('git rev-parse --short HEAD', { cwd: __dirname }).toString().trim(); }
catch { COMMIT_HASH = 'dev'; }

function serveHtml(res, filePath) {
  const html = fs.readFileSync(filePath, 'utf8').replace(/__COMMIT__/g, COMMIT_HASH);
  res.setHeader('Content-Type', 'text/html');
  res.send(html);
}

const app = express();
app.use(express.json());

// ── Nextcloud OAuth2 start ────────────────────────────────────────────────────
// Redirects to Nextcloud authorize endpoint. Keeps client credentials server-side.
app.get('/api/auth-start', (req, res) => {
  const ncUrl = process.env.NEXTCLOUD_URL;
  const clientId = process.env.NEXTCLOUD_CLIENT_ID;
  const redirectUri = encodeURIComponent(`${process.env.SITE_URL}/api/auth-callback`);
  if (!ncUrl || !clientId) return res.status(500).send('Nextcloud OAuth not configured');
  res.redirect(`${ncUrl}/index.php/apps/oauth2/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code`);
});

// ── Nextcloud OAuth2 callback ─────────────────────────────────────────────────
// Exchanges authorization code for a Nextcloud access token, fetches the user's
// identity, then issues our own HS256 JWT and redirects into the admin area.
app.get('/api/auth-callback', async (req, res) => {
  const { code } = req.query;
  if (!code) return res.status(400).send('Missing code');

  try {
    const { default: jwt } = await import('jsonwebtoken');
    const { query } = await import('./api/_lib/db.js');

    const ncUrl = process.env.NEXTCLOUD_URL;
    const tokenRes = await fetch(`${ncUrl}/index.php/apps/oauth2/api/v1/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: `${process.env.SITE_URL}/api/auth-callback`,
        client_id: process.env.NEXTCLOUD_CLIENT_ID,
        client_secret: process.env.NEXTCLOUD_CLIENT_SECRET,
      }),
    });

    if (!tokenRes.ok) throw new Error('Token exchange failed');
    const { access_token } = await tokenRes.json();

    const userRes = await fetch(`${ncUrl}/ocs/v2.php/cloud/user?format=json`, {
      headers: { Authorization: `Bearer ${access_token}`, 'OCS-APIRequest': 'true' },
    });
    if (!userRes.ok) throw new Error('User info fetch failed');
    const userJson = await userRes.json();
    const ncUser = userJson.ocs?.data;
    const email = (ncUser?.email || '').toLowerCase().trim();
    const sub = ncUser?.id;

    if (!email) return res.status(401).send('Nextcloud account has no email address');

    const existing = await query('SELECT * FROM users WHERE email = $1', [email]);
    if (!existing.rows[0]?.is_approved) {
      return res.status(403).send('Your account is not yet approved. Contact an admin.');
    }

    // Keep nextcloud_sub up to date
    await query('UPDATE users SET nextcloud_sub = $1 WHERE email = $2', [sub, email]);

    const token = jwt.sign({ email, sub }, process.env.JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: '7d',
    });

    res.redirect(`/admin/applications#token=${token}`);
  } catch (e) {
    console.error('Auth callback error:', e);
    res.status(500).send('Authentication failed');
  }
});

// ── API routes ────────────────────────────────────────────────────────────────
const apiFiles = ['auth', 'budget', 'drinks', 'events', 'forms', 'inventory', 'logistics', 'meals', 'members', 'onboard', 'register', 'roles', 'shifts', 'timeline'];

for (const name of apiFiles) {
  const mod = await import(`./api/${name}.js`);
  const handler = async (req, res) => {
    try {
      await mod.default(req, res);
    } catch (e) {
      console.error(`API error [${name}]:`, e);
      if (!res.headersSent) res.status(500).json({ error: 'Internal server error' });
    }
  };
  app.post(`/api/${name}`, handler);
  // forms supports GET for public form fetch
  if (name === 'forms') app.get(`/api/${name}`, handler);
}

// ── Vercel-style rewrites ─────────────────────────────────────────────────────
const rewrites = [
  ['/admin', '/admin.html'],
  ['/admin/applications', '/admin/applications.html'],
  ['/admin/demographics', '/admin/demographics.html'],
  ['/admin/budget', '/admin/budget.html'],
  ['/admin/shifts', '/admin/shifts.html'],
  ['/admin/inventory', '/admin/inventory.html'],
  ['/admin/logistics', '/admin/logistics.html'],
  ['/admin/meals', '/admin/meals.html'],
  ['/admin/drinks', '/admin/drinks.html'],
  ['/admin/events', '/admin/events.html'],
  ['/admin/roles', '/admin/roles.html'],
  ['/admin/timeline', '/admin/timeline.html'],
  ['/admin/profile', '/admin/profile.html'],
  ['/admin/build', '/admin/build.html'],
  ['/admin/info', '/admin/info.html'],
  ['/admin/forms', '/admin/forms.html'],
  ['/apply', '/apply.html'],
  ['/onboard', '/onboard.html'],
  ['/form', '/form.html'],
];

for (const [source, dest] of rewrites) {
  app.get(source, (req, res) => {
    serveHtml(res, path.join(__dirname, dest));
  });
}

// ── Static files ──────────────────────────────────────────────────────────────
// Inject commit hash into HTML files; serve everything else normally.
app.use((req, res, next) => {
  if (!req.path.endsWith('.html')) return next();
  const filePath = path.join(__dirname, req.path);
  if (!fs.existsSync(filePath)) return next();
  serveHtml(res, filePath);
});
app.use(express.static(__dirname, { extensions: ['html'] }));

// ── Start ─────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n  Peach Please running at http://localhost:${PORT}\n`);
});
