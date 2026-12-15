-- ASR Public Directory — PostgreSQL + PostGIS Production Schema
-- Matches Project Proposal Section 5 & Section 7

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Administrative Reference Master Tables
CREATE TABLE IF NOT EXISTS districts (
    district_id TEXT PRIMARY KEY,
    official_name_en TEXT NOT NULL,
    official_name_te TEXT,
    headquarters_en TEXT NOT NULL,
    headquarters_te TEXT,
    official_website TEXT,
    key_contacts JSONB DEFAULT '{}'::jsonb,
    administrative_profile JSONB DEFAULT '{}'::jsonb,
    disclaimer_note TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mandals (
    mandal_id TEXT PRIMARY KEY,
    district_id TEXT NOT NULL REFERENCES districts(district_id),
    official_mandal_code TEXT,
    official_name_en TEXT NOT NULL,
    official_name_te TEXT,
    headquarters_en TEXT,
    headquarters_te TEXT,
    pincode TEXT,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    geom GEOGRAPHY(Point, 4326),
    source_url TEXT,
    boundary_status TEXT NOT NULL DEFAULT 'draft_pending_go_confirmation',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gram_panchayats (
    gram_panchayat_id TEXT PRIMARY KEY,
    mandal_id TEXT NOT NULL REFERENCES mandals(mandal_id),
    official_gp_code TEXT,
    official_name_en TEXT NOT NULL,
    official_name_te TEXT,
    village_coverage TEXT,
    office_address TEXT,
    public_phone TEXT,
    source_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS villages (
    village_id TEXT PRIMARY KEY,
    mandal_id TEXT NOT NULL REFERENCES mandals(mandal_id),
    gram_panchayat_id TEXT REFERENCES gram_panchayats(gram_panchayat_id),
    official_village_code TEXT,
    official_name_en TEXT NOT NULL,
    official_name_te TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Role-Based Admin & Reviewer Accounts
CREATE TABLE IF NOT EXISTS users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('administrator', 'reviewer', 'data_entry')),
    password_hash TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login_at TIMESTAMPTZ
);

-- 3. Unified Core Institution Table (institution_id never reused)
CREATE TABLE IF NOT EXISTS institutions (
    institution_id TEXT PRIMARY KEY,
    official_code TEXT,
    official_name_en TEXT NOT NULL,
    official_name_te TEXT,
    category TEXT NOT NULL CHECK (category IN (
        'mandal_office',
        'police_station',
        'hospital',
        'school',
        'degree_college',
        'intermediate_college',
        'gram_panchayat'
    )),
    subcategory TEXT,
    district_id TEXT NOT NULL REFERENCES districts(district_id),
    mandal_id TEXT NOT NULL REFERENCES mandals(mandal_id),
    village_id TEXT REFERENCES villages(village_id),
    gram_panchayat_id TEXT REFERENCES gram_panchayats(gram_panchayat_id),
    address TEXT NOT NULL DEFAULT 'Not published',
    public_phone TEXT NOT NULL DEFAULT 'Not published',
    office_hours TEXT NOT NULL DEFAULT 'Not yet verified',
    services TEXT,
    extra_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    geom GEOGRAPHY(Point, 4326),
    website TEXT,
    source_url TEXT,
    verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (
        verification_status IN ('unverified', 'submitted', 'verified', 'needs_review', 'inactive')
    ),
    last_verified_at TIMESTAMPTZ,
    verified_by UUID REFERENCES users(user_id),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_institutions_mandal_cat ON institutions (mandal_id, category);
CREATE INDEX IF NOT EXISTS idx_institutions_status ON institutions (verification_status, is_active);
CREATE INDEX IF NOT EXISTS idx_institutions_geom ON institutions USING GIST (geom);

-- 4. Resident Correction Reports
CREATE TABLE IF NOT EXISTS correction_reports (
    report_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id TEXT NOT NULL REFERENCES institutions(institution_id),
    field_name TEXT NOT NULL,
    current_value TEXT,
    suggested_value TEXT NOT NULL,
    evidence_note TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'needs_follow_up')),
    reviewed_by UUID REFERENCES users(user_id),
    resolution_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

-- 5. Public Notices (Home screen announcements)
CREATE TABLE IF NOT EXISTS public_notices (
    notice_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title_en TEXT NOT NULL,
    title_te TEXT,
    body_en TEXT NOT NULL,
    body_te TEXT,
    source_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Immutable Audit Log
CREATE TABLE IF NOT EXISTS audit_logs (
    log_id BIGSERIAL PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    action TEXT NOT NULL,
    actor_id TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    reason TEXT,
    before_json JSONB,
    after_json JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
