import crypto from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import { CATEGORIES, CATEGORY_IDS, ROLES, VERIFICATION_STATUSES } from '../config.js';
import { parseCsv, serializeCsv } from '../csv.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { writeAuditLog } from '../utils/audit.js';
import {
  findDuplicateInstitution,
  parseNullableNumber,
  validateInstitutionInput
} from '../utils/validation.js';
import { formatInstitutionRow } from './public.js';

export function createAdminRouter(db) {
  const router = express.Router();
  router.use(requireAuth);

  // List all institutions (including inactive/unverified) for admin/reviewer/data_entry
  router.get('/institutions', (req, res) => {
    const { mandal_id: mandalId, category, status, q } = req.query;
    const conditions = [];
    const params = [];

    if (mandalId) {
      conditions.push('i.mandal_id = ?');
      params.push(mandalId);
    }
    if (category) {
      conditions.push('i.category = ?');
      params.push(category);
    }
    if (status) {
      conditions.push('i.verification_status = ?');
      params.push(status);
    }
    if (q && String(q).trim()) {
      const term = `%${String(q).trim().toLowerCase()}%`;
      conditions.push(`(LOWER(i.official_name_en) LIKE ? OR LOWER(COALESCE(i.official_code, '')) LIKE ?)`);
      params.push(term, term);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db.prepare(`
      SELECT i.*, m.official_name_en AS mandal_name_en, m.official_name_te AS mandal_name_te
      FROM institutions i
      JOIN mandals m ON m.mandal_id = i.mandal_id
      ${where}
      ORDER BY i.updated_at DESC
      LIMIT 1000
    `).all(...params);

    res.json({ institutions: rows.map(formatInstitutionRow) });
  });

  // Create institution
  router.post('/institutions', requireRole('administrator', 'reviewer', 'data_entry'), (req, res) => {
    const body = req.body || {};
    const errors = validateInstitutionInput(body);
    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' ') });
    }

    const mandal = db.prepare('SELECT mandal_id FROM mandals WHERE mandal_id = ?').get(body.mandal_id);
    if (!mandal) {
      return res.status(400).json({ error: 'Unknown mandal_id.' });
    }

    const duplicate = findDuplicateInstitution(db, {
      officialCode: body.official_code,
      mandalId: body.mandal_id,
      category: body.category,
      officialNameEn: body.official_name_en
    });
    if (duplicate) {
      return res.status(409).json({
        error: `Potential duplicate found (${duplicate.institution_id}: ${duplicate.official_name_en}).`
      });
    }

    // Only reviewers and administrators can publish directly as verified
    const requestedStatus = body.verification_status || 'submitted';
    const effectiveStatus =
      requestedStatus === 'verified' && req.user.role === 'data_entry'
        ? 'submitted'
        : requestedStatus;

    const now = new Date().toISOString();
    const institutionId = body.institution_id && /^[a-z0-9-]+$/i.test(body.institution_id)
      ? body.institution_id
      : `inst-${crypto.randomUUID().slice(0, 12)}`;

    db.prepare(`
      INSERT INTO institutions (
        institution_id, official_code, official_name_en, official_name_te, category, subcategory,
        district_id, mandal_id, village_name_en, address, public_phone, office_hours, services,
        extra_metadata_json, latitude, longitude, website, source_url, verification_status,
        last_verified_at, verified_by, is_active, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `).run(
      institutionId,
      body.official_code ? String(body.official_code).trim() : null,
      String(body.official_name_en).trim(),
      body.official_name_te ? String(body.official_name_te).trim() : null,
      body.category,
      body.subcategory ? String(body.subcategory).trim() : null,
      'asr-district',
      body.mandal_id,
      body.village_name_en ? String(body.village_name_en).trim() : null,
      body.address ? String(body.address).trim() : 'Not published',
      body.public_phone ? String(body.public_phone).trim() : 'Not published',
      body.office_hours ? String(body.office_hours).trim() : 'Not yet verified',
      body.services ? String(body.services).trim() : null,
      JSON.stringify(body.extra_metadata || {}),
      parseNullableNumber(body.latitude),
      parseNullableNumber(body.longitude),
      body.website ? String(body.website).trim() : null,
      body.source_url ? String(body.source_url).trim() : null,
      effectiveStatus,
      effectiveStatus === 'verified' ? now : null,
      effectiveStatus === 'verified' ? req.user.sub : null,
      body.notes ? String(body.notes).trim() : null,
      now,
      now
    );

    const created = db.prepare('SELECT * FROM institutions WHERE institution_id = ?').get(institutionId);
    writeAuditLog(db, {
      entityType: 'institution',
      entityId: institutionId,
      action: 'create',
      actorId: req.user.sub,
      actorRole: req.user.role,
      reason: body.audit_reason || 'Created via admin dashboard',
      after: created
    });

    return res.status(201).json({ institution: formatInstitutionRow(created) });
  });

  // Update institution
  router.patch('/institutions/:id', requireRole('administrator', 'reviewer', 'data_entry'), (req, res) => {
    const existing = db.prepare('SELECT * FROM institutions WHERE institution_id = ?').get(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Institution not found' });
    }

    const body = req.body || {};
    const mergedForValidation = { ...existing, ...body };
    const errors = validateInstitutionInput(mergedForValidation, { isUpdate: true });
    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' ') });
    }

    if (body.verification_status === 'verified' && req.user.role === 'data_entry') {
      return res.status(403).json({
        error: 'Data-entry operators cannot approve records as verified. Submit for reviewer approval instead.'
      });
    }

    const nextStatus = body.verification_status ?? existing.verification_status;
    const now = new Date().toISOString();
    const lastVerifiedAt = nextStatus === 'verified' ? now : existing.last_verified_at;
    const verifiedBy = nextStatus === 'verified' ? req.user.sub : existing.verified_by;
    const isActive =
      nextStatus === 'inactive'
        ? 0
        : body.is_active !== undefined
          ? (body.is_active ? 1 : 0)
          : body.verification_status && body.verification_status !== 'inactive'
            ? 1
            : existing.is_active;

    db.prepare(`
      UPDATE institutions SET
        official_code = ?, official_name_en = ?, official_name_te = ?, category = ?, subcategory = ?,
        mandal_id = ?, village_name_en = ?, address = ?, public_phone = ?, office_hours = ?, services = ?,
        extra_metadata_json = ?, latitude = ?, longitude = ?, website = ?, source_url = ?,
        verification_status = ?, last_verified_at = ?, verified_by = ?, is_active = ?, notes = ?, updated_at = ?
      WHERE institution_id = ?
    `).run(
      body.official_code !== undefined ? body.official_code || null : existing.official_code,
      body.official_name_en ?? existing.official_name_en,
      body.official_name_te !== undefined ? body.official_name_te || null : existing.official_name_te,
      body.category ?? existing.category,
      body.subcategory !== undefined ? body.subcategory || null : existing.subcategory,
      body.mandal_id ?? existing.mandal_id,
      body.village_name_en !== undefined ? body.village_name_en || null : existing.village_name_en,
      body.address ?? existing.address,
      body.public_phone ?? existing.public_phone,
      body.office_hours ?? existing.office_hours,
      body.services !== undefined ? body.services || null : existing.services,
      body.extra_metadata !== undefined ? JSON.stringify(body.extra_metadata) : existing.extra_metadata_json,
      body.latitude !== undefined ? parseNullableNumber(body.latitude) : existing.latitude,
      body.longitude !== undefined ? parseNullableNumber(body.longitude) : existing.longitude,
      body.website !== undefined ? body.website || null : existing.website,
      body.source_url !== undefined ? body.source_url || null : existing.source_url,
      nextStatus,
      lastVerifiedAt,
      verifiedBy,
      isActive,
      body.notes !== undefined ? body.notes || null : existing.notes,
      now,
      existing.institution_id
    );

    const updated = db.prepare('SELECT * FROM institutions WHERE institution_id = ?').get(existing.institution_id);
    writeAuditLog(db, {
      entityType: 'institution',
      entityId: existing.institution_id,
      action: 'update',
      actorId: req.user.sub,
      actorRole: req.user.role,
      reason: body.audit_reason || 'Updated via admin dashboard',
      before: existing,
      after: updated
    });

    return res.json({ institution: formatInstitutionRow(updated) });
  });

  // Reviewer/Admin explicit verification gate
  router.post('/institutions/:id/verify', requireRole('administrator', 'reviewer'), (req, res) => {
    const existing = db.prepare('SELECT * FROM institutions WHERE institution_id = ?').get(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Institution not found' });
    }

    const sourceUrl = (req.body?.source_url || existing.source_url || '').trim();
    if (!sourceUrl) {
      return res.status(400).json({
        error: 'Cannot verify record without a valid source_url.'
      });
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE institutions
      SET verification_status = 'verified', source_url = ?, last_verified_at = ?, verified_by = ?, is_active = 1, updated_at = ?
      WHERE institution_id = ?
    `).run(sourceUrl, now, req.user.sub, now, existing.institution_id);

    const updated = db.prepare('SELECT * FROM institutions WHERE institution_id = ?').get(existing.institution_id);
    writeAuditLog(db, {
      entityType: 'institution',
      entityId: existing.institution_id,
      action: 'verify',
      actorId: req.user.sub,
      actorRole: req.user.role,
      reason: req.body?.audit_reason || 'Verified against official source',
      before: existing,
      after: updated
    });

    return res.json({ institution: formatInstitutionRow(updated) });
  });

  // Soft-deactivate rather than silently deleting (Section 5 data quality rule)
  router.post('/institutions/:id/deactivate', requireRole('administrator', 'reviewer'), (req, res) => {
    const existing = db.prepare('SELECT * FROM institutions WHERE institution_id = ?').get(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Institution not found' });
    }

    const now = new Date().toISOString();
    const reason = req.body?.reason || 'Marked inactive (closed, merged, or replaced)';
    db.prepare(`
      UPDATE institutions
      SET verification_status = 'inactive', is_active = 0, updated_at = ?
      WHERE institution_id = ?
    `).run(now, existing.institution_id);

    const updated = db.prepare('SELECT * FROM institutions WHERE institution_id = ?').get(existing.institution_id);
    writeAuditLog(db, {
      entityType: 'institution',
      entityId: existing.institution_id,
      action: 'deactivate',
      actorId: req.user.sub,
      actorRole: req.user.role,
      reason,
      before: existing,
      after: updated
    });

    return res.json({ institution: formatInstitutionRow(updated) });
  });

  // Reactivate an inactive institution
  router.post('/institutions/:id/activate', requireRole('administrator', 'reviewer'), (req, res) => {
    const existing = db.prepare('SELECT * FROM institutions WHERE institution_id = ?').get(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Institution not found' });
    }

    const requestedStatus = req.body?.verification_status;
    const nextStatus =
      requestedStatus && VERIFICATION_STATUSES.includes(requestedStatus) && requestedStatus !== 'inactive'
        ? requestedStatus
        : existing.last_verified_at && existing.source_url
          ? 'verified'
          : 'submitted';

    const now = new Date().toISOString();
    const reason = req.body?.reason || 'Reactivated via admin dashboard';
    db.prepare(`
      UPDATE institutions
      SET verification_status = ?, is_active = 1, updated_at = ?
      WHERE institution_id = ?
    `).run(nextStatus, now, existing.institution_id);

    const updated = db.prepare('SELECT * FROM institutions WHERE institution_id = ?').get(existing.institution_id);
    writeAuditLog(db, {
      entityType: 'institution',
      entityId: existing.institution_id,
      action: 'activate',
      actorId: req.user.sub,
      actorRole: req.user.role,
      reason,
      before: existing,
      after: updated
    });

    return res.json({ institution: formatInstitutionRow(updated) });
  });

  // Bulk update open/close timings by category (and optional mandal)
  router.post('/timings/bulk', requireRole('administrator', 'reviewer'), (req, res) => {
    const { category, mandal_id: mandalId, office_hours: officeHours, reason } = req.body || {};
    const cleanHours = String(officeHours || '').trim();
    if (!cleanHours) {
      return res.status(400).json({ error: 'office_hours is required.' });
    }
    if (!category || (category !== 'all' && !CATEGORY_IDS.includes(category))) {
      return res.status(400).json({ error: 'Valid category or "all" is required.' });
    }

    const conditions = ['is_active = 1'];
    const params = [cleanHours, new Date().toISOString()];
    if (category !== 'all') {
      conditions.push('category = ?');
      params.push(category);
    }
    if (mandalId) {
      conditions.push('mandal_id = ?');
      params.push(mandalId);
    }

    const result = db.prepare(`
      UPDATE institutions
      SET office_hours = ?, updated_at = ?
      WHERE ${conditions.join(' AND ')}
    `).run(...params);

    writeAuditLog(db, {
      entityType: 'institution_bulk',
      entityId: `${category}${mandalId ? `:${mandalId}` : ''}`,
      action: 'update_timings',
      actorId: req.user.sub,
      actorRole: req.user.role,
      reason: reason || `Updated open/close timings to "${cleanHours}"`,
      after: { category, mandal_id: mandalId || null, office_hours: cleanHours, updated_count: result.changes }
    });

    return res.json({
      updatedCount: result.changes,
      category,
      mandal_id: mandalId || null,
      office_hours: cleanHours
    });
  });

  // Bulk CSV import
  router.post('/import/csv', requireRole('administrator', 'reviewer', 'data_entry'), (req, res) => {
    const { csvText } = req.body || {};
    if (!csvText || typeof csvText !== 'string') {
      return res.status(400).json({ error: 'csvText string is required.' });
    }

    const rows = parseCsv(csvText);
    if (rows.length === 0) {
      return res.status(400).json({ error: 'No data rows found in CSV.' });
    }

    let imported = 0;
    let skipped = 0;
    const errors = [];
    const now = new Date().toISOString();

    const insertStmt = db.prepare(`
      INSERT INTO institutions (
        institution_id, official_code, official_name_en, official_name_te, category, subcategory,
        district_id, mandal_id, village_name_en, address, public_phone, office_hours, services,
        extra_metadata_json, latitude, longitude, website, source_url, verification_status,
        last_verified_at, verified_by, is_active, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);

    rows.forEach((row, index) => {
      const rowErrors = validateInstitutionInput(row);
      if (rowErrors.length > 0) {
        errors.push({ row: index + 2, error: rowErrors.join(' ') });
        skipped += 1;
        return;
      }

      const mandalExists = db.prepare('SELECT 1 FROM mandals WHERE mandal_id = ?').get(row.mandal_id);
      if (!mandalExists) {
        errors.push({ row: index + 2, error: `Unknown mandal_id: ${row.mandal_id}` });
        skipped += 1;
        return;
      }

      const dup = findDuplicateInstitution(db, {
        officialCode: row.official_code,
        mandalId: row.mandal_id,
        category: row.category,
        officialNameEn: row.official_name_en
      });
      if (dup) {
        errors.push({ row: index + 2, error: `Duplicate of ${dup.institution_id}` });
        skipped += 1;
        return;
      }

      const requestedStatus = VERIFICATION_STATUSES.includes(row.verification_status)
        ? row.verification_status
        : 'submitted';
      const effectiveStatus =
        requestedStatus === 'verified' && req.user.role === 'data_entry'
          ? 'submitted'
          : requestedStatus;
      const instId = row.institution_id && /^[a-z0-9-]+$/i.test(row.institution_id)
        ? row.institution_id
        : `inst-${crypto.randomUUID().slice(0, 12)}`;

      insertStmt.run(
        instId,
        row.official_code || null,
        row.official_name_en,
        row.official_name_te || null,
        row.category,
        row.subcategory || null,
        row.district_id || 'asr-district',
        row.mandal_id,
        row.village_name_en || null,
        row.address || 'Not published',
        row.public_phone || 'Not published',
        row.office_hours || 'Not yet verified',
        row.services || null,
        '{}',
        parseNullableNumber(row.latitude),
        parseNullableNumber(row.longitude),
        row.website || null,
        row.source_url || null,
        effectiveStatus,
        effectiveStatus === 'verified' ? now : null,
        effectiveStatus === 'verified' ? req.user.sub : null,
        row.notes || null,
        now,
        now
      );
      imported += 1;
    });

    writeAuditLog(db, {
      entityType: 'bulk_import',
      entityId: `csv-${Date.now()}`,
      action: 'import_csv',
      actorId: req.user.sub,
      actorRole: req.user.role,
      reason: `Imported ${imported}, skipped ${skipped}`,
      after: { imported, skipped }
    });

    return res.json({ imported, skipped, errors });
  });

  // Export CSV
  router.get('/export/csv', (_req, res) => {
    const rows = db.prepare(`
      SELECT institution_id, official_code, official_name_en, official_name_te, category, subcategory,
        district_id, mandal_id, village_name_en, address, public_phone, office_hours, services,
        latitude, longitude, website, source_url, verification_status, last_verified_at, is_active, notes
      FROM institutions
      ORDER BY mandal_id ASC, category ASC, official_name_en ASC
    `).all();

    const headers = [
      'institution_id', 'official_code', 'official_name_en', 'official_name_te', 'category', 'subcategory',
      'district_id', 'mandal_id', 'village_name_en', 'address', 'public_phone', 'office_hours', 'services',
      'latitude', 'longitude', 'website', 'source_url', 'verification_status', 'last_verified_at', 'is_active', 'notes'
    ];
    const csv = serializeCsv(headers, rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="asr_institutions_export.csv"');
    res.send(csv);
  });

  // Data completeness report by mandal & category (Section 3 & 10)
  router.get('/completeness', (_req, res) => {
    const mandals = db.prepare('SELECT mandal_id, official_name_en, official_name_te FROM mandals WHERE is_active = 1 ORDER BY official_name_en ASC').all();
    const counts = db.prepare(`
      SELECT mandal_id, category,
        COUNT(*) AS total,
        SUM(CASE WHEN verification_status = 'verified' THEN 1 ELSE 0 END) AS verified
      FROM institutions
      WHERE is_active = 1
      GROUP BY mandal_id, category
    `).all();

    const summary = db.prepare(`
      SELECT
        COUNT(*) AS total_active,
        SUM(CASE WHEN verification_status = 'verified' THEN 1 ELSE 0 END) AS verified_count,
        SUM(CASE WHEN verification_status = 'submitted' THEN 1 ELSE 0 END) AS submitted_count,
        SUM(CASE WHEN verification_status = 'unverified' THEN 1 ELSE 0 END) AS unverified_count,
        SUM(CASE WHEN verification_status = 'needs_review' THEN 1 ELSE 0 END) AS needs_review_count,
        SUM(CASE WHEN latitude IS NOT NULL AND longitude IS NOT NULL THEN 1 ELSE 0 END) AS with_coordinates
      FROM institutions
      WHERE is_active = 1
    `).get();

    const pendingCorrections = db.prepare(
      "SELECT COUNT(*) AS cnt FROM correction_reports WHERE status = 'pending'"
    ).get().cnt;

    const matrix = mandals.map((m) => {
      const byCategory = {};
      for (const c of CATEGORIES) {
        const match = counts.find((r) => r.mandal_id === m.mandal_id && r.category === c.id);
        byCategory[c.id] = match ? { total: match.total, verified: match.verified } : { total: 0, verified: 0 };
      }
      return {
        mandal_id: m.mandal_id,
        official_name_en: m.official_name_en,
        official_name_te: m.official_name_te,
        categories: byCategory
      };
    });

    res.json({
      summary: { ...summary, pending_corrections: pendingCorrections },
      matrix
    });
  });

  // Correction reports queue
  router.get('/corrections', (req, res) => {
    const status = req.query.status;
    const rows = db.prepare(`
      SELECT cr.*, i.official_name_en AS institution_name_en, m.official_name_en AS mandal_name_en
      FROM correction_reports cr
      JOIN institutions i ON i.institution_id = cr.institution_id
      JOIN mandals m ON m.mandal_id = i.mandal_id
      ${status ? 'WHERE cr.status = ?' : ''}
      ORDER BY cr.created_at DESC
      LIMIT 200
    `).all(...(status ? [status] : []));

    res.json({ reports: rows });
  });

  router.patch('/corrections/:reportId', requireRole('administrator', 'reviewer'), (req, res) => {
    const report = db.prepare('SELECT * FROM correction_reports WHERE report_id = ?').get(req.params.reportId);
    if (!report) {
      return res.status(404).json({ error: 'Correction report not found' });
    }

    const { status, resolution_note: resolutionNote } = req.body || {};
    if (!['accepted', 'rejected', 'needs_follow_up', 'pending'].includes(status)) {
      return res.status(400).json({ error: 'Invalid correction report status.' });
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE correction_reports
      SET status = ?, reviewed_by = ?, resolution_note = ?, resolved_at = ?
      WHERE report_id = ?
    `).run(status, req.user.sub, resolutionNote || null, status === 'pending' ? null : now, report.report_id);

    writeAuditLog(db, {
      entityType: 'correction_report',
      entityId: report.report_id,
      action: `status_${status}`,
      actorId: req.user.sub,
      actorRole: req.user.role,
      reason: resolutionNote || `Marked ${status}`
    });

    const updated = db.prepare('SELECT * FROM correction_reports WHERE report_id = ?').get(report.report_id);
    return res.json({ report: updated });
  });

  // Audit logs
  router.get('/audit-logs', requireRole('administrator', 'reviewer'), (_req, res) => {
    const logs = db.prepare(`
      SELECT l.*, u.full_name AS actor_name, u.email AS actor_email
      FROM audit_logs l
      LEFT JOIN users u ON u.user_id = l.actor_id
      ORDER BY l.log_id DESC
      LIMIT 200
    `).all();
    res.json({ logs });
  });

  // User management (administrator only)
  router.get('/users', requireRole('administrator'), (_req, res) => {
    const users = db.prepare(
      'SELECT user_id, email, full_name, role, is_active, created_at, last_login_at FROM users ORDER BY created_at ASC'
    ).all();
    res.json({ users: users.map((u) => ({ ...u, is_active: Boolean(u.is_active) })) });
  });

  router.post('/users', requireRole('administrator'), (req, res) => {
    const { email, full_name: fullName, role, password } = req.body || {};
    if (!email || !fullName || !ROLES.includes(role) || !password || String(password).length < 8) {
      return res.status(400).json({
        error: 'email, full_name, valid role, and password (min 8 chars) are required.'
      });
    }

    const exists = db.prepare('SELECT 1 FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim());
    if (exists) {
      return res.status(409).json({ error: 'A user with this email already exists.' });
    }

    const userId = `usr-${crypto.randomUUID().slice(0, 12)}`;
    const hash = bcrypt.hashSync(String(password), 10);
    db.prepare(`
      INSERT INTO users (user_id, email, full_name, role, password_hash, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `).run(userId, email.trim().toLowerCase(), fullName.trim(), role, hash, new Date().toISOString());

    writeAuditLog(db, {
      entityType: 'user',
      entityId: userId,
      action: 'create_user',
      actorId: req.user.sub,
      actorRole: req.user.role,
      reason: `Created ${role} user ${email}`
    });

    return res.status(201).json({
      user: { user_id: userId, email: email.trim().toLowerCase(), full_name: fullName.trim(), role, is_active: true }
    });
  });

  return router;
}
