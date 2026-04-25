# Peach Please

Admin dashboard and public site for Peach Please, a queer sex-positive barrio at Elsewhere 2026 (Spain).

## Tech Stack
- **Frontend**: Jekyll static site, vanilla JS (no frameworks), Chart.js for charts, Flatpickr for date/time pickers, AG Grid for data tables
- **Auth**: Nextcloud OAuth2 → app issues own HS256 JWT stored as `pp_token` in localStorage
- **Backend**: Node.js/Express dev server locally; Vercel serverless functions in production
- **Data**: PostgreSQL (self-hosted on Ubuntu, same server as Nextcloud)
- **Deployment**: Self-hosted Nginx + systemd on Ubuntu (static Jekyll build served by Nginx, API by Node.js process)

## Project Structure
```
index.md                        # Public homepage
apply.html                      # Application form (posts to /api/register)
admin.html                      # Login page (Nextcloud OAuth2 flow)
admin/
  applications.html             # Application review & status management
  demographics.html             # Approved member charts & roster
  budget.html                   # Budget breakdown, charts & barrio fee tracking
  shifts.html                   # Volunteer shift grid (shift types × event days)
  inventory.html                # Equipment & materials tracker with photos
  logistics.html                # Member arrival/departure, transport, camping
  meals.html                    # Meal planning, ingredients, shopping list
  drinks.html                   # Drinks & snacks tracker by headcount
  events.html                   # Event calendar
  roles.html                    # Roles & leads assignment
  timeline.html                 # Setup timeline grid with task drag-drop
  profile.html                  # User profile page
  build.html                    # Build guide
  info.html                     # Useful info
api/
  _lib/db.js                    # PostgreSQL connection pool + query helpers
  _lib/auth.js                  # JWT verification, member lookup, admin check
  _lib/sheets.js                # Legacy Google Sheets helpers (unused)
  auth.js                       # Nextcloud user management (invite, approve)
  budget.js                     # Budget items, barrio fees, shopping requests
  drinks.js                     # Drinks & snacks CRUD
  events.js                     # Event planning CRUD
  inventory.js                  # Inventory CRUD + build photos
  logistics.js                  # Member logistics (arrival, transport, camping)
  meals.js                      # Meals, ingredients CRUD
  members.js                    # Members fetch, update fields, update status
  register.js                   # Public application submission (no auth)
  roles.js                      # Roles & leads CRUD
  shifts.js                     # Shift types & assignments
  timeline.js                   # Setup timeline entries
assets/
  css/admin.css                 # All admin styles (sidebar, panels, dark theme)
  css/ag-dark.css               # AG Grid dark theme overrides
  js/admin-auth.js              # Auth, session, shared helpers (JH namespace)
  js/admin-charts.js            # Chart.js defaults
  js/admin-applications.js      # Applications page logic
  js/admin-budget.js            # Budget page logic
  js/admin-demographics.js      # Demographics page logic
  js/admin-drinks.js            # Drinks page logic
  js/admin-events.js            # Events page logic
  js/admin-inventory.js         # Inventory page logic
  js/admin-logistics.js         # Logistics page logic
  js/admin-meals.js             # Meals page logic
  js/admin-roles.js             # Roles page logic
  js/admin-shifts.js            # Shifts page logic
  js/admin-timeline.js          # Timeline page logic
  js/admin-profile.js           # Profile page logic
images/
  logo.png                      # Peach Please logo
  favicon.svg                   # Favicon
  hero.jpg                      # Hero image (optional)
  camp_photo2025.jpg            # Camp photo 2025
  camp_photo2024.jpg            # Camp photo 2024
scripts/
  build-home-photos-manifest.mjs  # Builds _data/home_photos.json from assets/images/home/
  upload-photos.mjs               # Helper to upload local photos
schema.sql                      # PostgreSQL schema (all tables)
dev-server.mjs                  # Local development server (Express)
vercel.json                     # URL rewrites & framework config
```

## Environment Variables
- `NEXTCLOUD_URL` — Nextcloud instance URL (e.g. `https://cloud.peachplea.se`)
- `NEXTCLOUD_CLIENT_ID` — OAuth2 client ID
- `NEXTCLOUD_CLIENT_SECRET` — OAuth2 client secret
- `SITE_URL` — This app's URL (used for OAuth callback, e.g. `https://peachplea.se`)
- `JWT_SECRET` — Secret for signing HS256 JWTs
- `DATABASE_URL` — PostgreSQL connection string
- `TELEGRAM_BOT_TOKEN` — Optional: Telegram bot for admin notifications
- `TELEGRAM_CHAT_ID` — Optional: Telegram chat/group ID
- `TELEGRAM_TOPIC_ID` — Optional: Telegram topic/thread ID

## Key Patterns
- **JH namespace**: `window.JH` holds shared auth/utility functions (`esc`, `formatDate`, `formatDateLong`, `to24h`, `getHeadcount`, `getAllDates`, `initDate`, `initTime`, `isMobile`, `checkLogisticsPrompt`, `apiFetch`, `currentUser`)
- **Token**: Stored as `pp_token` in localStorage. Set from URL hash after OAuth callback, cleared on logout/expiry.
- **Event date constants**: `JH.EVENT_START`, `JH.EVENT_END`, `JH.EVENT_WEEK_START`, `JH.EVENT_WEEK_END` — set in `admin-auth.js`
- **Auth flow**: Nextcloud OAuth2. `admin.html` redirects to `/api/auth-start` → Nextcloud → `/api/auth-callback` which issues a HS256 JWT and redirects to `/admin/applications#token=...`. `JH.authenticate()` picks up the token, verifies it, fetches member data.
- **All API endpoints are POST** with `Authorization: Bearer <jwt>` header and JSON body `{ action?, ...payload }`
- **Action-based dispatch**: Each API handles multiple actions (e.g. `budget.js` handles `fetch`, `fetch-items`, `add`, `update`, `delete`, `shopping-request`, `approve-request`, `update-fee`)
- **Shared API helpers**: `/api/_lib/db.js` exports `query`, `upsert`, `deleteById`
- **Shared auth helpers**: `/api/_lib/auth.js` exports `verifyToken`, `getMemberByEmail`, `isAdmin`, `authenticateRequest`
- **Admin pages**: No Jekyll layout, fixed 220px sidebar, include `admin-auth.js` + `admin.css` + page-specific JS
- **URL rewrites**: Defined in `vercel.json` (and mirrored in `dev-server.mjs`)
- **Date format**: dd/mm/yyyy via Flatpickr (loaded dynamically in admin-auth.js)
- **Time format**: 24h (HH:MM) via Flatpickr

## Adding an Admin Page
1. Create `admin/{page}.html` with sidebar nav (copy from an existing page)
2. Create `assets/js/admin-{page}.js` that calls `JH.authenticate()`
3. Create `api/{page}.js` importing helpers from `./_lib/db.js` and `./_lib/auth.js`
4. Add URL rewrite in `vercel.json` and `dev-server.mjs`
5. Add nav link to `JH.sidebarNav` array in `assets/js/admin-auth.js`

## Database
See `schema.sql` for the full PostgreSQL schema. Key tables:
- `members` — application data + status
- `users` — Nextcloud-linked accounts with `is_approved` and `is_admin` flags
- `budget_items`, `barrio_fees`, `shopping_requests` — budget tracking
- `inventory`, `build_photos` — equipment and build documentation
- `member_logistics` — arrival/departure info
- `meals`, `meal_ingredients` — meal planning
- `drinks_snacks`, `events`, `roles`, `shift_data`, `timeline` — everything else

## Local Development

### Prerequisites
- Node.js 18+
- PostgreSQL running locally
- npm

### Setup
```bash
npm install

cat > .env << 'EOF'
NEXTCLOUD_URL=https://cloud.peachplea.se
NEXTCLOUD_CLIENT_ID=your_client_id
NEXTCLOUD_CLIENT_SECRET=your_client_secret
SITE_URL=http://localhost:3000
JWT_SECRET=your_jwt_secret
DATABASE_URL=postgresql://user:pass@localhost:5432/peachplease
TELEGRAM_BOT_TOKEN=optional
TELEGRAM_CHAT_ID=optional
EOF

npm run dev
```

Dev server at `http://localhost:3000`. No Jekyll build needed — serves static files directly.

## CSS Variables (Admin Theme)
```css
--bg: #0c0808        --surface: #150e0d     --surface2: #1c1210
--border: #2a1e1c    --text: #ede8e8        --text-muted: #8a8088
--accent: #f07040    --accent-dim: #c84e20
--heading: 'Outfit'  --body: 'DM Sans'      --mono: 'JetBrains Mono'
--sidebar-w: 220px
```

## Public Site CSS Variables
```css
--bg: #88ccff        --surface: #ffffff
--accent: #f07040    --accent-dark: #c84e20
--heading: 'Space Grotesk'  --body: 'Inter'
```
