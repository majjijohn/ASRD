# Data Source Register & Verification Workflow

## 1. Recommended Source Order (Authoritative Priority)

1. **Government of Andhra Pradesh Notifications** — Official Gazette / GO notifications confirming district, mandal, village, and Gram Panchayat boundaries and official codes.
2. **ASR District Collectorate & Official District Portals** — `allurisitharamaraju.ap.gov.in` and official district department directories.
3. **Concerned Line Departments**:
   - Revenue (MRO / Tahsildar offices)
   - Rural Development & Panchayat Raj (MPDO, Gram Panchayats)
   - Police (Station names, jurisdictions, published station landlines)
   - Health & Family Welfare (Area Hospitals, CHCs, PHCs)
   - School Education (Government schools, UDISE codes, medium, level)
   - Collegiate & Intermediate Education (Government Degree & Junior Colleges)
4. **Official Institution Directories & Websites** — UDISE+, AISHE, National Health Portal, AP Police directories.
5. **Written Confirmation** — Direct written confirmation from the relevant office when public records conflict or are missing.

## 2. Verification Workflow (8-Step Gate)

1. **Collect records** using the CSV templates in `data/templates/`.
2. **Attach source** (`website` / `source_url`) — mandatory for publication.
3. **Check administrative boundary** (`mandal_id`, `village_id`, `gram_panchayat_id`) against current AP notifications.
4. **Remove duplicates** using official institution code (`official_code`), normalized name, and coordinates.
5. **Verify address and contact** — only publicly published official phone numbers. Never copy unverified social-media numbers.
6. **Check map pin** (`latitude`, `longitude`) against reliable maps or official coordinates.
7. **Reviewer approval** — an authorized `reviewer` or `administrator` sets `verification_status = 'verified'` and records `verified_by` + `last_verified_at`.
8. **Publish with last-verified date** — display `"Not published"` or `"Not yet verified"` for any unconfirmed field instead of guessing.

## 3. Maintenance Cycle

- Review contact numbers and office addresses every **3–6 months** (or sooner on department notice / correction report).
- Review boundary changes whenever a new Government of Andhra Pradesh notification is issued.
- Never silently delete closed, merged, or renamed institutions; mark `verification_status = 'inactive'` and `is_active = false`, retaining `institution_id` history.
