PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  location TEXT,
  description TEXT,
  url TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL,
  posted_at TEXT,
  discovered_at TEXT NOT NULL,
  employment_type TEXT,
  remote_type TEXT,
  salary_text TEXT,
  salary_min REAL,
  salary_max REAL,
  currency TEXT,
  country_eligibility TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  raw_json TEXT
);

CREATE TABLE IF NOT EXISTS profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  full_name TEXT DEFAULT '',
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  location TEXT DEFAULT 'Bengaluru, India',
  years_experience TEXT DEFAULT '',
  notice_period TEXT DEFAULT '',
  expected_ctc TEXT DEFAULT '12-15 LPA',
  skills_json TEXT DEFAULT '[]',
  resume_text TEXT DEFAULT '',
  resume_filename TEXT DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  draft_text TEXT DEFAULT '',
  missing_fields_json TEXT DEFAULT '[]',
  user_approved_at TEXT,
  submitted_at TEXT,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(job_id) REFERENCES jobs(id)
);

CREATE INDEX IF NOT EXISTS idx_jobs_posted ON jobs(posted_at);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_apps_job ON applications(job_id);


CREATE TABLE IF NOT EXISTS resume_files (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  object_key TEXT NOT NULL,
  filename TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);
