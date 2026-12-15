import crypto from 'node:crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { CATEGORIES, DISCLAIMER, EMERGENCY_NUMBERS } from '../config.js';
import { containsDisallowedSensitiveData } from '../utils/validation.js';

export function createPublicRouter(db) {
  const router = express.Router();

  const correctionLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many correction submissions. Please try again later.' }
  });

  router.get('/health', (_req, res) => {
    const stats = db.prepare('SELECT COUNT(*) AS institutions FROM institutions WHERE is_active = 1').get();
    res.json({
      status: 'ok',
      service: 'asr-public-directory-api',
      activeInstitutions: stats.institutions,
      timestamp: new Date().toISOString()
    });
  });

  router.get('/meta', (_req, res) => {
    const district = db.prepare('SELECT * FROM districts LIMIT 1').get();
    const notices = db.prepare(
      'SELECT * FROM public_notices WHERE is_active = 1 ORDER BY published_at DESC LIMIT 10'
    ).all();

    res.json({
      district: district
        ? {
            ...district,
            key_contacts: JSON.parse(district.key_contacts_json || '{}'),
            administrative_profile: JSON.parse(district.administrative_profile_json || '{}')
          }
        : null,
      categories: CATEGORIES,
      emergency_numbers: EMERGENCY_NUMBERS,
      disclaimer: DISCLAIMER,
      notices
    });
  });

  router.get('/mandals', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    let rows = db.prepare(`
      SELECT m.*,
        (SELECT COUNT(*) FROM institutions i WHERE i.mandal_id = m.mandal_id AND i.is_active = 1) AS institution_count,
        (SELECT COUNT(*) FROM institutions i WHERE i.mandal_id = m.mandal_id AND i.is_active = 1 AND i.category = 'gram_panchayat') AS gram_panchayat_count
      FROM mandals m
      WHERE m.is_active = 1
      ORDER BY m.official_name_en ASC
    `).all();

    if (q) {
      rows = rows.filter(
        (m) =>
          m.official_name_en.toLowerCase().includes(q) ||
          (m.official_name_te && m.official_name_te.toLowerCase().includes(q)) ||
          (m.headquarters_en && m.headquarters_en.toLowerCase().includes(q)) ||
          (m.pincode && m.pincode.includes(q))
      );
    }

    res.json({ mandals: rows });
  });

  router.get('/mandals/:mandalId', (req, res) => {
    const mandal = db.prepare(`
      SELECT m.*,
        (SELECT COUNT(*) FROM institutions i WHERE i.mandal_id = m.mandal_id AND i.is_active = 1) AS institution_count,
        (SELECT COUNT(*) FROM institutions i WHERE i.mandal_id = m.mandal_id AND i.is_active = 1 AND i.category = 'gram_panchayat') AS gram_panchayat_count
      FROM mandals m
      WHERE m.mandal_id = ? AND m.is_active = 1
    `).get(req.params.mandalId);

    if (!mandal) {
      return res.status(404).json({ error: 'Mandal not found' });
    }

    const gramPanchayats = db.prepare(`
      SELECT i.*, m.official_name_en AS mandal_name_en, m.official_name_te AS mandal_name_te, m.pincode AS mandal_pincode
      FROM institutions i
      JOIN mandals m ON m.mandal_id = i.mandal_id
      WHERE i.mandal_id = ? AND i.category = 'gram_panchayat' AND i.is_active = 1
      ORDER BY i.official_name_en ASC
    `).all(req.params.mandalId);

    const categoryCounts = db.prepare(`
      SELECT category, COUNT(*) AS count
      FROM institutions
      WHERE mandal_id = ? AND is_active = 1
      GROUP BY category
    `).all(req.params.mandalId);

    return res.json({
      mandal,
      gram_panchayats: gramPanchayats.map(formatInstitutionRow),
      category_counts: categoryCounts
    });
  });

  router.get('/institutions', (req, res) => {
    const {
      mandal_id: mandalId,
      category,
      q,
      status,
      verified_only: verifiedOnly,
      has_coords: hasCoords,
      include_inactive: includeInactive
    } = req.query;

    const conditions = [];
    const params = [];

    if (includeInactive !== 'true') {
      conditions.push('i.is_active = 1');
    }
    if (mandalId) {
      conditions.push('i.mandal_id = ?');
      params.push(mandalId);
    }
    if (category) {
      conditions.push('i.category = ?');
      params.push(category);
    }
    if (verifiedOnly === 'true') {
      conditions.push("i.verification_status = 'verified'");
    } else if (status) {
      conditions.push('i.verification_status = ?');
      params.push(status);
    }
    if (hasCoords === 'true') {
      conditions.push('i.latitude IS NOT NULL AND i.longitude IS NOT NULL');
    }
    if (q && String(q).trim()) {
      const term = `%${String(q).trim().toLowerCase()}%`;
      conditions.push(`(
        LOWER(i.official_name_en) LIKE ?
        OR LOWER(COALESCE(i.official_name_te, '')) LIKE ?
        OR LOWER(COALESCE(i.official_code, '')) LIKE ?
        OR LOWER(COALESCE(i.village_name_en, '')) LIKE ?
        OR LOWER(COALESCE(i.address, '')) LIKE ?
        OR LOWER(COALESCE(i.subcategory, '')) LIKE ?
        OR LOWER(m.official_name_en) LIKE ?
      )`);
      params.push(term, term, term, term, term, term, term);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db.prepare(`
      SELECT i.*, m.official_name_en AS mandal_name_en, m.official_name_te AS mandal_name_te, m.pincode AS mandal_pincode
      FROM institutions i
      JOIN mandals m ON m.mandal_id = i.mandal_id
      ${whereClause}
      ORDER BY
        CASE i.verification_status WHEN 'verified' THEN 0 WHEN 'submitted' THEN 1 ELSE 2 END,
        i.official_name_en ASC
      LIMIT 500
    `).all(...params);

    res.json({
      institutions: rows.map(formatInstitutionRow),
      total: rows.length
    });
  });

  router.get('/institutions/:id', (req, res) => {
    const row = db.prepare(`
      SELECT i.*, m.official_name_en AS mandal_name_en, m.official_name_te AS mandal_name_te, m.pincode AS mandal_pincode,
        u.full_name AS verified_by_name
      FROM institutions i
      JOIN mandals m ON m.mandal_id = i.mandal_id
      LEFT JOIN users u ON u.user_id = i.verified_by
      WHERE i.institution_id = ?
    `).get(req.params.id);

    if (!row) {
      return res.status(404).json({ error: 'Institution not found' });
    }
    return res.json({ institution: formatInstitutionRow(row) });
  });

  router.post('/corrections', correctionLimiter, (req, res) => {
    const {
      institution_id: institutionId,
      field_name: fieldName,
      suggested_value: suggestedValue,
      evidence_note: evidenceNote
    } = req.body || {};

    if (!institutionId || !fieldName || !suggestedValue) {
      return res.status(400).json({
        error: 'institution_id, field_name, and suggested_value are required.'
      });
    }

    if (
      containsDisallowedSensitiveData(suggestedValue) ||
      containsDisallowedSensitiveData(evidenceNote)
    ) {
      return res.status(400).json({
        error: 'Do not include Aadhaar numbers or sensitive personal data in correction reports.'
      });
    }

    const inst = db.prepare('SELECT * FROM institutions WHERE institution_id = ?').get(institutionId);
    if (!inst) {
      return res.status(404).json({ error: 'Institution not found' });
    }

    const reportId = `rep-${crypto.randomUUID()}`;
    const allowedFields = [
      'official_name_en',
      'official_name_te',
      'address',
      'public_phone',
      'office_hours',
      'services',
      'coordinates',
      'website',
      'status_closed_or_merged',
      'other'
    ];
    const cleanField = allowedFields.includes(fieldName) ? fieldName : 'other';
    const currentValue = inst[cleanField] ?? null;

    db.prepare(`
      INSERT INTO correction_reports (
        report_id, institution_id, field_name, current_value, suggested_value, evidence_note, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
    `).run(
      reportId,
      institutionId,
      cleanField,
      currentValue ? String(currentValue) : null,
      String(suggestedValue).trim().slice(0, 500),
      evidenceNote ? String(evidenceNote).trim().slice(0, 500) : null,
      new Date().toISOString()
    );

    return res.status(201).json({
      message: 'Correction report submitted for reviewer verification.',
      report_id: reportId
    });
  });

  // Lightweight offline cache bundle for low-connectivity Android & PWA users
  router.get('/sync', (_req, res) => {
    const district = db.prepare('SELECT * FROM districts LIMIT 1').get();
    const mandals = db.prepare('SELECT * FROM mandals WHERE is_active = 1 ORDER BY official_name_en ASC').all();
    const institutions = db.prepare(`
      SELECT i.*, m.official_name_en AS mandal_name_en, m.official_name_te AS mandal_name_te, m.pincode AS mandal_pincode
      FROM institutions i
      JOIN mandals m ON m.mandal_id = i.mandal_id
      WHERE i.is_active = 1
      ORDER BY i.official_name_en ASC
    `).all();
    const notices = db.prepare('SELECT * FROM public_notices WHERE is_active = 1 ORDER BY published_at DESC').all();

    res.json({
      synced_at: new Date().toISOString(),
      district,
      categories: CATEGORIES,
      emergency_numbers: EMERGENCY_NUMBERS,
      disclaimer: DISCLAIMER,
      mandals,
      institutions: institutions.map(formatInstitutionRow),
      notices
    });
  });

  return router;
}

export function formatInstitutionRow(row) {
  const { extra_metadata_json: extraJson, ...rest } = row;
  let extraMetadata = {};
  try {
    extraMetadata = extraJson ? JSON.parse(extraJson) : {};
  } catch {
    extraMetadata = {};
  }
  return {
    ...rest,
    is_active: Boolean(row.is_active),
    extra_metadata: extraMetadata
  };
}
