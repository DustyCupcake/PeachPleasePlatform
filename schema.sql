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

-- ── Members / Applications ────────────────────────────────────────────────────
-- Core identity columns stay typed; variable form data lives in JSONB sections.
-- application_data — essay answers, preferences, burn history, logistics estimates
-- onboarding_data  — travel logistics, dietary, sleeping, preferred username
-- logistics_data   — actual arrival/departure dates+times, transport, camping
-- health_data      — private: legal name, emergency contact, medical info
CREATE TABLE IF NOT EXISTS members (
  email                   TEXT PRIMARY KEY,
  name                    TEXT,
  playa_name              TEXT,
  telegram                TEXT,
  responsible_hr          TEXT,
  status                  TEXT DEFAULT 'Pending',
  timestamp               TIMESTAMPTZ DEFAULT now(),
  onboarding_completed_at TIMESTAMPTZ,
  application_data        JSONB DEFAULT '{}',
  onboarding_data         JSONB DEFAULT '{}',
  logistics_data          JSONB DEFAULT '{}',
  health_data             JSONB DEFAULT '{}'
);

-- ── Forms ─────────────────────────────────────────────────────────────────────
-- Stores field configs for all forms (application, onboarding, ad-hoc).
-- Core forms use settings.member_section to route data into members JSONB columns.
-- Ad-hoc forms store responses in form_responses.
CREATE TABLE IF NOT EXISTS forms (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT,
  fields      JSONB NOT NULL DEFAULT '[]',
  settings    JSONB DEFAULT '{}',
  status      TEXT DEFAULT 'open',
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now(),
  created_by  TEXT
);

CREATE TABLE IF NOT EXISTS form_responses (
  id           SERIAL PRIMARY KEY,
  form_id      TEXT REFERENCES forms(id) ON DELETE CASCADE,
  member_email TEXT,
  data         JSONB NOT NULL DEFAULT '{}',
  submitted_at TIMESTAMPTZ DEFAULT now()
);

-- ── Seed: Application Form ────────────────────────────────────────────────────
INSERT INTO forms (id, title, description, fields, settings, status) VALUES (
'application',
'Peach Please Application',
'Want to join Peach Please this year? Please help us get to know you a bit!',
$fields$[
  {"id":"name","type":"text","label":"Name","required":true,"column":"name"},
  {"id":"pronouns","type":"checkboxes","label":"Preferred Pronouns","required":true,"section":"application_data","options":["she/her","they/them","he/him"],"allowOther":true},
  {"id":"email","type":"email","label":"E-mail address","required":true,"column":"email","description":"Please confirm spelling or it may be hard for us to reach you."},
  {"id":"why_barrio","type":"textarea","label":"Why would Peach Please be the right barrio for you?","section":"application_data"},
  {"id":"sex_positivity","type":"textarea","label":"What does sex positivity mean to you?","description":"Don't worry about a right answer. We just want to feel your vibe.","section":"application_data"},
  {"id":"consent","type":"textarea","label":"What are your thoughts about consent and intoxication at burns and in our playspace?","description":"It is a safe data space here and we handle your personal data with extra care and discretion.","section":"application_data"},
  {"id":"about_you","type":"textarea","label":"Tell us a bit about yourself","description":"e.g. how friends would describe creating things with you, what you like about yourself in sex-positive spaces, what you love about burns, etc.","section":"application_data"},
  {"id":"participation","type":"checkboxes","label":"Participation!","section":"application_data","options":["I understand that Elsewhere is a participatory event and that my contribution of time and effort to this endeavor is essential to its success. In joining Peach Please, I commit to getting involved and contributing concretely to helping Peach Please provide a queer space and events to the community."]},
  {"id":"responsibility","type":"checkboxes","label":"What form of responsibility makes you thrive the most?","section":"application_data","options":["Tell me exactly what to do and when and I'll be a happy hard-working bee.","I like getting some responsibility and guidance but prefer to figure out for myself what to do and when.","I love to take responsibility not only for myself but also for others and to lead us to achievement."],"allowOther":true},
  {"id":"workshop","type":"textarea","label":"Do you want to organize a workshop, activity, performance or other event with Peach Please? What?","section":"application_data"},
  {"id":"contribution","type":"textarea","label":"Do you have specific ways you'd like to contribute to barrio?","section":"application_data"},
  {"id":"can_build","type":"radio","label":"Would you join for (at least for a part of) build?","description":"Starts Wednesday before event.","section":"application_data","options":["Yes!","No","Not sure yet"]},
  {"id":"can_strike","type":"radio","label":"Will you stay for strike?","description":"Ends Tuesday evening after event.","section":"application_data","options":["Yes!","No","Not sure yet"]},
  {"id":"burn_history","type":"radio","label":"Have you been to Nowhere?","section":"application_data","options":["No, this will be my first burn","No, but I've been to other burn(s)","Yes, freecamping or other barrio","Yes, I was a Peach!"]},
  {"id":"barrios","type":"text","label":"If you've been to Nowhere, which barrio(s) have you been a part of?","section":"application_data"},
  {"id":"has_ticket","type":"radio","label":"Do you have a ticket to Elsewhere now?","section":"application_data","options":["Yes! Definitely going","No, but will buy soon","No, still trying to figure things out first"]},
  {"id":"sticking_with","type":"text","label":"Other applicant(s) you're trying to stick with for this burn?","description":"Yes, they should also fill out an application!","section":"application_data"},
  {"id":"telegram","type":"text","label":"Telegram username","description":"Starts with an @ symbol — we mostly use Telegram for group communication.","column":"telegram","placeholder":"@username"},
  {"id":"languages","type":"text","label":"Language(s) spoken","section":"application_data"},
  {"id":"country","type":"text","label":"Country of residence","section":"application_data"}
]$fields$,
'{"submit_endpoint":"/api/register","allow_public":true}'::jsonb,
'open'
) ON CONFLICT (id) DO NOTHING;

-- ── Seed: Onboarding Form ─────────────────────────────────────────────────────
INSERT INTO forms (id, title, description, fields, settings, status) VALUES (
'onboarding',
'Peach Please Onboarding',
'Congrats! You''ve been invited to join Peach Please this year. That means we''ll need some more practical information from you.',
$fields$[
  {"id":"name","type":"text","label":"Name","required":true,"column":"name","readonly":true},
  {"id":"preferred_username","type":"text","label":"Preferred username","description":"What would you like your username to be for The Pit if your name is not available? Leave blank if you already have an account.","section":"onboarding_data"},
  {"id":"email","type":"email","label":"E-mail address","required":true,"column":"email","readonly":true,"description":"The link to set your password on The Pit will be emailed to this address."},
  {"id":"telegram","type":"text","label":"Telegram username","description":"Starts with an @ symbol.","column":"telegram","placeholder":"@username"},
  {"id":"preplanning_availability","type":"radio","label":"Pre-planning availability","description":"How much engagement can we expect from you before we arrive on site?","section":"onboarding_data","options":["3+ hours per week","1-2 hours per week","I'll follow the threads and join occasional calls, but can't put much time in","I'm already swamped"]},
  {"id":"onboarding_arrival","type":"radio","label":"What day do you expect to arrive at the event?","description":"Please give an estimate if you've got any idea, even if it isn't certain yet. Just let us know if this changes.","section":"onboarding_data","options":["Before barrio build start (Norg volunteers only)","Wednesday build start","Thursday build","Friday build","Saturday build","Sunday build","Monday start of event","After that"]},
  {"id":"onboarding_departure","type":"radio","label":"When do you plan to leave site?","description":"Please give an estimate if you've got any idea, even if it isn't certain yet. Just let us know if this changes.","section":"onboarding_data","options":["Before Sunday noon","Sunday afternoon/evening","Monday morning","Monday afternoon/evening","Tuesday morning","Tuesday afternoon/evening","After Tuesday (stay for Norg strike!)"]},
  {"id":"transport","type":"radio","label":"How are you getting to and from the event?","description":"So that we can make sure that no one is stranded and everyone gets there!","section":"onboarding_data","options":["Elsewhere bus","Other public transit","Driving my vehicle","In another person's vehicle","No idea"],"allowOther":true},
  {"id":"transport_room","type":"checkboxes","label":"If you're driving, would you have extra room?","section":"onboarding_data","options":["No, the vehicle will be totally packed","Yes, for smaller items","Yes, for medium to large items","Yes, for another person"]},
  {"id":"transport_from","type":"text","label":"From where are you leaving to go to the event?","description":"Especially if you're driving and have room, or if you might be looking for a ride.","section":"onboarding_data"},
  {"id":"sleeping","type":"radio","label":"Where will you sleep?","section":"onboarding_data","options":["Alone, in a tent at Peach Please","Alone, in a vehicle at Peach Please","In a shared tent at Peach Please","In a shared vehicle at Peach Please","Outside of Peach Please"]},
  {"id":"dietary","type":"text","label":"Dietary restrictions","description":"Note that our meals will be plant-based but there may be animal products in camp for those that want some.","section":"onboarding_data"},
  {"id":"access_needs","type":"textarea","label":"Access needs","section":"onboarding_data"},
  {"id":"allergies","type":"text","label":"Allergies","description":"Please note especially any serious ones that require medical intervention.","section":"onboarding_data"},
  {"id":"legal_name","type":"text","label":"Full legal name","required":true,"section":"health_data","private":true},
  {"id":"emergency_contact","type":"text","label":"Emergency contact name","required":true,"section":"health_data","private":true},
  {"id":"emergency_phone","type":"text","label":"Emergency contact phone number","required":true,"section":"health_data","private":true},
  {"id":"critical_meds","type":"textarea","label":"Critical medications","section":"health_data","private":true},
  {"id":"health_insurance","type":"textarea","label":"Health insurance information","description":"Contents of EU Health Card or private insurance.","section":"health_data","private":true}
]$fields$,
'{"submit_endpoint":"/api/onboard","require_token":true,"member_section":"onboarding_data"}'::jsonb,
'open'
) ON CONFLICT (id) DO NOTHING;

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
