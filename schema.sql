-- Peach Please — PostgreSQL schema
-- Run: psql -U peachplease -d peachplease -f schema.sql

-- ── Auth ──────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  email         TEXT UNIQUE NOT NULL,
  is_admin      BOOLEAN DEFAULT false,
  is_approved   BOOLEAN DEFAULT false,
  nextcloud_sub TEXT UNIQUE
);

-- ── Members / Applications (was Sheet1) ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS members (
  email              TEXT PRIMARY KEY,
  timestamp          TIMESTAMPTZ DEFAULT now(),
  name               TEXT,
  playa_name         TEXT,
  phone              TEXT,
  telegram           TEXT,
  contact_methods    TEXT,
  contact_other      TEXT,
  location           TEXT,
  nationality        TEXT,
  gender             TEXT,
  age                TEXT,
  language           TEXT,
  other_languages    TEXT,
  first_burn         TEXT,
  first_elsewhere    TEXT,
  know_core_team     TEXT,
  leave_no_trace     TEXT,
  consent            TEXT,
  why_elsewhere      TEXT,
  background         TEXT,
  art_project        TEXT,
  skills             TEXT,
  lift_kg            TEXT,
  deepest_secrets    TEXT,
  talents            TEXT,
  has_ticket         TEXT,
  can_build          TEXT,
  has_car            TEXT,
  moving_car         TEXT,
  other_camp         TEXT,
  volunteer          TEXT,
  how_heard          TEXT,
  special_needs      TEXT,
  needs_description  TEXT,
  status             TEXT DEFAULT 'Pending'
);

-- ── Inventory ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS inventory (
  item_id     TEXT PRIMARY KEY,
  name        TEXT,
  category    TEXT,
  description TEXT,
  photo_url   TEXT,
  quantity    TEXT,
  location    TEXT,
  notes       TEXT
);

CREATE TABLE IF NOT EXISTS build_photos (
  id          TEXT PRIMARY KEY,
  url         TEXT,
  labels      TEXT,
  uploaded_by TEXT,
  uploaded_at TEXT
);

-- ── Member Logistics ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS member_logistics (
  member_name    TEXT PRIMARY KEY,
  arrival_date   TEXT,
  arrival_time   TEXT,
  transport      TEXT,
  needs_pickup   TEXT,
  departure_date TEXT,
  camping_type   TEXT,
  tent_size      TEXT,
  notes          TEXT,
  no_org_dates   TEXT
);

-- ── Meals ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS meals (
  meal_id      TEXT PRIMARY KEY,
  name         TEXT,
  date         TEXT,
  meal_type    TEXT,
  description  TEXT,
  instructions TEXT
);

CREATE TABLE IF NOT EXISTS meal_ingredients (
  ingredient_id TEXT PRIMARY KEY,
  meal_id       TEXT REFERENCES meals(meal_id) ON DELETE CASCADE,
  name          TEXT,
  quantity      TEXT,
  unit          TEXT
);

-- ── Shifts ────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS shift_data (
  shift_id     TEXT PRIMARY KEY,
  name         TEXT,
  description  TEXT,
  date         TEXT,
  start_time   TEXT,
  end_time     TEXT,
  assigned_to  TEXT,
  max_per_slot TEXT
);

-- ── Drinks & Snacks ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS drinks_snacks (
  name              TEXT PRIMARY KEY,
  category          TEXT,
  unit              TEXT,
  per_person_per_day TEXT,
  notes             TEXT
);

-- ── Events ────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS events (
  name        TEXT PRIMARY KEY,
  date        TEXT,
  time        TEXT,
  end_time    TEXT,
  description TEXT,
  responsible TEXT,
  status      TEXT,
  notes       TEXT
);

-- ── Roles ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS roles (
  name        TEXT PRIMARY KEY,
  description TEXT,
  assigned_to TEXT,
  status      TEXT,
  notes       TEXT
);

-- ── Timeline ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS timeline (
  person TEXT,
  date   TEXT,
  period TEXT,
  task   TEXT,
  PRIMARY KEY (person, date, period)
);

-- ── Budget ────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS budget_items (
  id       SERIAL PRIMARY KEY,
  category TEXT,
  item     TEXT,
  qty      NUMERIC,
  price    NUMERIC,
  paid     BOOLEAN DEFAULT false,
  notes    TEXT
);

CREATE TABLE IF NOT EXISTS budget_totals (
  category TEXT PRIMARY KEY,
  total    NUMERIC
);

CREATE TABLE IF NOT EXISTS barrio_fees (
  id           SERIAL PRIMARY KEY,
  member_name  TEXT,
  expected_fee NUMERIC DEFAULT 250,
  amount_paid  NUMERIC,
  paid_in_full BOOLEAN DEFAULT false
);

CREATE TABLE IF NOT EXISTS shopping_requests (
  request_id   TEXT PRIMARY KEY,
  item         TEXT,
  description  TEXT,
  link         TEXT,
  price        TEXT,
  submitted_by TEXT,
  status       TEXT DEFAULT 'pending',
  created_at   TIMESTAMPTZ DEFAULT now()
);
