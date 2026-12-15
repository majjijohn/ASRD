import { useEffect, useState } from 'react';
import { apiRequest, getSavedToken, setSavedToken } from '../api.js';
import { formatOpenCloseTiming, TIMING_PRESETS } from '../utils/timings.js';

const EMPTY_FORM = {
  official_code: '',
  official_name_en: '',
  official_name_te: '',
  category: 'mandal_office',
  subcategory: '',
  mandal_id: 'mdl-paderu',
  village_name_en: '',
  address: 'Not published',
  public_phone: 'Not published',
  office_hours: 'Not yet verified',
  services: '',
  latitude: '',
  longitude: '',
  website: '',
  source_url: '',
  verification_status: 'submitted',
  notes: '',
  extra_metadata: {}
};

export function AdminDashboard({ mandals, categories, onDataChanged }) {
  const [token, setToken] = useState(getSavedToken);
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  const [tab, setTab] = useState('records');
  const [recordFilter, setRecordFilter] = useState('');
  const [recordMandalFilter, setRecordMandalFilter] = useState('');
  const [institutions, setInstitutions] = useState([]);
  const [corrections, setCorrections] = useState([]);
  const [completeness, setCompleteness] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [users, setUsers] = useState([]);

  const [form, setForm] = useState(EMPTY_FORM);
  const [formOpenTime, setFormOpenTime] = useState('09:00');
  const [formCloseTime, setFormCloseTime] = useState('16:00');
  const [formDaysNote, setFormDaysNote] = useState('Mon-Sat');
  const [bulkCategory, setBulkCategory] = useState('school');
  const [bulkMandalId, setBulkMandalId] = useState('');
  const [bulkOpenTime, setBulkOpenTime] = useState('09:00');
  const [bulkCloseTime, setBulkCloseTime] = useState('16:00');
  const [bulkDaysNote, setBulkDaysNote] = useState('Mon-Sat');
  const [bulkOfficeHours, setBulkOfficeHours] = useState('9:00 AM - 4:00 PM (Mon-Sat)');
  const [editingId, setEditingId] = useState(null);
  const [csvText, setCsvText] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!token) return;
    apiRequest('/auth/me', { token })
      .then((res) => {
        setUser(res.user);
        refreshAdminData(token, res.user.role);
      })
      .catch(() => {
        setSavedToken('');
        setToken('');
        setUser(null);
      });
  }, [token]);

  async function refreshAdminData(activeToken, role) {
    try {
      const [instRes, corrRes, compRes] = await Promise.all([
        apiRequest('/admin/institutions', { token: activeToken }),
        apiRequest('/admin/corrections', { token: activeToken }),
        apiRequest('/admin/completeness', { token: activeToken })
      ]);
      setInstitutions(instRes.institutions || []);
      setCorrections(corrRes.reports || []);
      setCompleteness(compRes);

      if (role === 'administrator' || role === 'reviewer') {
        const logsRes = await apiRequest('/admin/audit-logs', { token: activeToken });
        setAuditLogs(logsRes.logs || []);
      }
      if (role === 'administrator') {
        const usersRes = await apiRequest('/admin/users', { token: activeToken });
        setUsers(usersRes.users || []);
      }
    } catch (err) {
      setErrorMessage(err.message);
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: { email, password }
      });
      setSavedToken(res.token);
      setToken(res.token);
      setUser(res.user);
    } catch (err) {
      setAuthError(err.message);
    }
  }

  function handleLogout() {
    setSavedToken('');
    setToken('');
    setUser(null);
  }

  async function handleSaveRecord(e) {
    e.preventDefault();
    setStatusMessage('');
    setErrorMessage('');
    try {
      if (editingId) {
        await apiRequest(`/admin/institutions/${editingId}`, {
          method: 'PATCH',
          token,
          body: form
        });
        setStatusMessage('Record updated successfully.');
      } else {
        await apiRequest('/admin/institutions', {
          method: 'POST',
          token,
          body: form
        });
        setStatusMessage('Institution created successfully.');
      }
      setForm(EMPTY_FORM);
      setEditingId(null);
      await refreshAdminData(token, user.role);
      onDataChanged?.();
    } catch (err) {
      setErrorMessage(err.message);
    }
  }

  async function handleVerify(inst) {
    setStatusMessage('');
    setErrorMessage('');
    try {
      await apiRequest(`/admin/institutions/${inst.institution_id}/verify`, {
        method: 'POST',
        token,
        body: { source_url: inst.source_url }
      });
      setStatusMessage(`Verified ${inst.official_name_en}`);
      await refreshAdminData(token, user.role);
      onDataChanged?.();
    } catch (err) {
      setErrorMessage(err.message);
    }
  }

  async function handleDeactivate(inst) {
    setStatusMessage('');
    setErrorMessage('');
    try {
      await apiRequest(`/admin/institutions/${inst.institution_id}/deactivate`, {
        method: 'POST',
        token,
        body: { reason: 'Deactivated via admin dashboard' }
      });
      setStatusMessage(`Marked inactive: ${inst.official_name_en}`);
      await refreshAdminData(token, user.role);
      onDataChanged?.();
    } catch (err) {
      setErrorMessage(err.message);
    }
  }

  async function handleActivate(inst) {
    setStatusMessage('');
    setErrorMessage('');
    try {
      await apiRequest(`/admin/institutions/${inst.institution_id}/activate`, {
        method: 'POST',
        token,
        body: { reason: 'Reactivated via admin dashboard' }
      });
      setStatusMessage(`Activated: ${inst.official_name_en}`);
      await refreshAdminData(token, user.role);
      onDataChanged?.();
    } catch (err) {
      setErrorMessage(err.message);
    }
  }

  async function handleBulkTimingUpdate(e) {
    e.preventDefault();
    setStatusMessage('');
    setErrorMessage('');
    try {
      const res = await apiRequest('/admin/timings/bulk', {
        method: 'POST',
        token,
        body: {
          category: bulkCategory,
          mandal_id: bulkMandalId || undefined,
          office_hours: bulkOfficeHours
        }
      });
      setStatusMessage(
        `Updated open/close timings for ${res.updatedCount} ${bulkCategory === 'all' ? 'records' : bulkCategory} record(s): ${res.office_hours}`
      );
      await refreshAdminData(token, user.role);
      onDataChanged?.();
    } catch (err) {
      setErrorMessage(err.message);
    }
  }

  async function handleCsvImport(e) {
    e.preventDefault();
    setStatusMessage('');
    setErrorMessage('');
    try {
      const res = await apiRequest('/admin/import/csv', {
        method: 'POST',
        token,
        body: { csvText }
      });
      setStatusMessage(`CSV Import finished: ${res.imported} imported, ${res.skipped} skipped.`);
      if (res.errors?.length) {
        setErrorMessage(res.errors.map((x) => `Row ${x.row}: ${x.error}`).join(' | '));
      }
      await refreshAdminData(token, user.role);
      onDataChanged?.();
    } catch (err) {
      setErrorMessage(err.message);
    }
  }

  async function handleExportCsv() {
    const res = await fetch('/api/v1/admin/export/csv', {
      headers: { Authorization: `Bearer ${token}` }
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'asr_institutions_export.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleResolveCorrection(reportId, status) {
    try {
      await apiRequest(`/admin/corrections/${reportId}`, {
        method: 'PATCH',
        token,
        body: { status, resolution_note: `Reviewed by ${user.fullName}` }
      });
      await refreshAdminData(token, user.role);
    } catch (err) {
      setErrorMessage(err.message);
    }
  }

  if (!user) {
    return (
      <div className="card" style={{ maxWidth: 460, margin: '1rem auto' }}>
        <h2 style={{ marginTop: 0 }}>Admin & Reviewer Sign-In</h2>
        <p className="muted">
          Role-based access for Administrators, Reviewers, and Data-Entry Operators.
        </p>
        <form onSubmit={handleLogin}>
          <div style={{ marginBottom: '0.75rem' }}>
            <label>Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div style={{ marginBottom: '0.75rem' }}>
            <label>Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {authError && <p style={{ color: '#a11b1b' }}>{authError}</p>}
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
            Sign In
          </button>
        </form>
        <div className="muted" style={{ marginTop: '1rem', fontSize: '0.82rem' }}>
          <strong>Local Dev Demo Accounts:</strong>
          <br />• Administrator: <code>admin@asrdirectory.local</code> / <code>Admin@ASR2026!</code>
          <br />• Reviewer: <code>reviewer@asrdirectory.local</code> / <code>Reviewer@ASR2026!</code>
          <br />• Operator: <code>operator@asrdirectory.local</code> / <code>Operator@ASR2026!</code>
        </div>
      </div>
    );
  }

  const canVerify = user.role === 'administrator' || user.role === 'reviewer';
  const schoolRecords = institutions.filter((inst) => inst.category === 'school');
  const gpRecords = institutions.filter((inst) => inst.category === 'gram_panchayat');
  const otherRecords = institutions.filter(
    (inst) => inst.category !== 'school' && inst.category !== 'gram_panchayat'
  );

  function filterRecords(list) {
    const q = recordFilter.trim().toLowerCase();
    return list.filter((inst) => {
      if (recordMandalFilter && inst.mandal_id !== recordMandalFilter) return false;
      if (!q) return true;
      return (
        inst.official_name_en.toLowerCase().includes(q) ||
        (inst.official_name_te || '').toLowerCase().includes(q) ||
        (inst.official_code || '').toLowerCase().includes(q) ||
        (inst.mandal_name_en || '').toLowerCase().includes(q) ||
        inst.institution_id.toLowerCase().includes(q)
      );
    });
  }

  function renderRecordsTable(rows, emptyLabel) {
    const visibleRows = filterRecords(rows);
    return (
      <div>
        <div className="card" style={{ marginBottom: '0.85rem' }}>
          <div className="search-row">
            <input
              type="search"
              value={recordFilter}
              onChange={(e) => setRecordFilter(e.target.value)}
              placeholder="Search by name, code/UDISE, ID, or mandal..."
            />
            <select
              value={recordMandalFilter}
              onChange={(e) => setRecordMandalFilter(e.target.value)}
              style={{ flex: '1 1 210px' }}
            >
              <option value="">All Mandals</option>
              {mandals.map((m) => (
                <option key={m.mandal_id} value={m.mandal_id}>
                  {m.official_name_en}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Institution</th>
                <th>Mandal & Category</th>
                <th>Open / Close Timing</th>
                <th>Status</th>
                <th>Source</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((inst) => (
                <tr key={inst.institution_id}>
                  <td>
                    <strong>{inst.official_name_en}</strong>
                    {inst.official_name_te && <div className="muted">{inst.official_name_te}</div>}
                    <div className="muted">
                      {inst.institution_id}
                      {inst.official_code ? ` • Code: ${inst.official_code}` : ''}
                    </div>
                  </td>
                  <td>
                    {inst.mandal_name_en}
                    <div className="muted">{inst.subcategory || inst.category}</div>
                  </td>
                  <td>{inst.office_hours || 'Not yet verified'}</td>
                  <td>
                    <span className={`badge badge-${inst.verification_status}`}>
                      {inst.verification_status}
                    </span>
                  </td>
                  <td>{inst.source_url ? <a href={inst.source_url} target="_blank" rel="noreferrer">Source</a> : 'Missing'}</td>
                  <td style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setEditingId(inst.institution_id);
                        setForm({
                          ...EMPTY_FORM,
                          ...inst,
                          latitude: inst.latitude ?? '',
                          longitude: inst.longitude ?? '',
                          extra_metadata: inst.extra_metadata || {}
                        });
                        setTab('add_edit');
                      }}
                    >
                      Edit
                    </button>
                    {canVerify && inst.verification_status !== 'verified' && inst.is_active && (
                      <button type="button" className="btn btn-sm btn-accent" onClick={() => handleVerify(inst)}>
                        Verify
                      </button>
                    )}
                    {canVerify && inst.is_active ? (
                      <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDeactivate(inst)}>
                        Deactivate
                      </button>
                    ) : null}
                    {canVerify && !inst.is_active ? (
                      <button type="button" className="btn btn-sm btn-accent" onClick={() => handleActivate(inst)}>
                        Activate
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
              {visibleRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="muted">{emptyLabel}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {canVerify && (
          <div className="card" style={{ marginTop: '0.85rem' }}>
            <h3 style={{ marginTop: 0, marginBottom: '0.5rem' }}>Update Open / Close Timings by Category</h3>
            <form onSubmit={handleBulkTimingUpdate} className="grid grid-3" style={{ alignItems: 'end' }}>
              <div>
                <label>Category</label>
                <select value={bulkCategory} onChange={(e) => setBulkCategory(e.target.value)}>
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name_en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label>Mandal (Optional)</label>
                <select value={bulkMandalId} onChange={(e) => setBulkMandalId(e.target.value)}>
                  <option value="">All Mandals</option>
                  {mandals.map((m) => (
                    <option key={m.mandal_id} value={m.mandal_id}>{m.official_name_en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label>Quick Preset</label>
                <select
                  value={TIMING_PRESETS.includes(bulkOfficeHours) ? bulkOfficeHours : ''}
                  onChange={(e) => {
                    if (e.target.value) setBulkOfficeHours(e.target.value);
                  }}
                >
                  <option value="">Custom Open / Close Time...</option>
                  {TIMING_PRESETS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div>
                <label>Open Time</label>
                <input
                  type="time"
                  value={bulkOpenTime}
                  onChange={(e) => {
                    const nextOpen = e.target.value;
                    setBulkOpenTime(nextOpen);
                    const formatted = formatOpenCloseTiming(nextOpen, bulkCloseTime, bulkDaysNote);
                    if (formatted) setBulkOfficeHours(formatted);
                  }}
                />
              </div>
              <div>
                <label>Close Time</label>
                <input
                  type="time"
                  value={bulkCloseTime}
                  onChange={(e) => {
                    const nextClose = e.target.value;
                    setBulkCloseTime(nextClose);
                    const formatted = formatOpenCloseTiming(bulkOpenTime, nextClose, bulkDaysNote);
                    if (formatted) setBulkOfficeHours(formatted);
                  }}
                />
              </div>
              <div>
                <label>Working Days Note</label>
                <input
                  value={bulkDaysNote}
                  onChange={(e) => {
                    const nextDays = e.target.value;
                    setBulkDaysNote(nextDays);
                    const formatted = formatOpenCloseTiming(bulkOpenTime, bulkCloseTime, nextDays);
                    if (formatted) setBulkOfficeHours(formatted);
                  }}
                  placeholder="e.g. Mon-Sat or Working Days"
                />
              </div>
              <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  required
                  value={bulkOfficeHours}
                  onChange={(e) => setBulkOfficeHours(e.target.value)}
                  placeholder="e.g. 9:00 AM - 4:00 PM (Mon-Sat)"
                  style={{ flex: '1 1 280px' }}
                />
                <button type="submit" className="btn btn-primary">
                  Apply Timings
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
        <div>
          <strong>{user.fullName}</strong>{' '}
          <span className="badge badge-submitted">{user.role}</span>
          <div className="muted">{user.email}</div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm" onClick={handleExportCsv}>
            Export CSV
          </button>
          <button type="button" className="btn btn-sm btn-danger" onClick={handleLogout}>
            Sign Out
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        {['records', 'schools', 'gram_panchayats', 'add_edit', 'import', 'corrections', 'completeness', 'audit'].map((tKey) => (
          <button
            key={tKey}
            type="button"
            className={`btn btn-sm ${tab === tKey ? 'btn-primary' : ''}`}
            onClick={() => setTab(tKey)}
          >
            {tKey === 'records' && `Records (${otherRecords.length})`}
            {tKey === 'schools' && `Schools (${schoolRecords.length})`}
            {tKey === 'gram_panchayats' && `Gram Panchayats (${gpRecords.length})`}
            {tKey === 'add_edit' && (editingId ? 'Edit Record' : 'Add Record')}
            {tKey === 'import' && 'CSV Bulk Import'}
            {tKey === 'corrections' && `Corrections (${corrections.filter((c) => c.status === 'pending').length})`}
            {tKey === 'completeness' && 'Data Completeness'}
            {tKey === 'audit' && 'Audit Trail'}
          </button>
        ))}
        {user.role === 'administrator' && (
          <button
            type="button"
            className={`btn btn-sm ${tab === 'users' ? 'btn-primary' : ''}`}
            onClick={() => setTab('users')}
          >
            Users ({users.length})
          </button>
        )}
      </div>

      {statusMessage && <div className="card" style={{ borderColor: '#8ad4a9', background: '#edf9f1' }}>{statusMessage}</div>}
      {errorMessage && <div className="card" style={{ borderColor: '#f0aaaa', background: '#fdecec', color: '#a11b1b' }}>{errorMessage}</div>}

      {tab === 'records' && renderRecordsTable(otherRecords, 'No office, police, hospital, or college records match the filter.')}

      {tab === 'schools' && renderRecordsTable(schoolRecords, 'No school records match the filter.')}

      {tab === 'gram_panchayats' && renderRecordsTable(gpRecords, 'No Gram Panchayat records match the filter.')}

      {tab === 'add_edit' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>{editingId ? `Edit ${editingId}` : 'Add New Institution'}</h3>
          <form onSubmit={handleSaveRecord} className="grid grid-2">
            <div>
              <label>Official Name (English)*</label>
              <input required value={form.official_name_en} onChange={(e) => setForm({ ...form, official_name_en: e.target.value })} />
            </div>
            <div>
              <label>Official Name (Telugu)</label>
              <input value={form.official_name_te || ''} onChange={(e) => setForm({ ...form, official_name_te: e.target.value })} />
            </div>
            <div>
              <label>Category*</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}
              </select>
            </div>
            <div>
              <label>Subcategory</label>
              <input value={form.subcategory || ''} onChange={(e) => setForm({ ...form, subcategory: e.target.value })} />
            </div>
            <div>
              <label>Mandal*</label>
              <select value={form.mandal_id} onChange={(e) => setForm({ ...form, mandal_id: e.target.value })}>
                {mandals.map((m) => <option key={m.mandal_id} value={m.mandal_id}>{m.official_name_en}</option>)}
              </select>
            </div>
            <div>
              <label>Village</label>
              <input value={form.village_name_en || ''} onChange={(e) => setForm({ ...form, village_name_en: e.target.value })} />
            </div>
            <div>
              <label>Official Code (UDISE / AISHE / Office ID)</label>
              <input value={form.official_code || ''} onChange={(e) => setForm({ ...form, official_code: e.target.value })} />
            </div>
            <div>
              <label>Public Phone (Official published only)</label>
              <input value={form.public_phone} onChange={(e) => setForm({ ...form, public_phone: e.target.value })} />
            </div>
            <div>
              <label>Address</label>
              <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div>
              <label>Office Hours (Open / Close Timing)</label>
              <input value={form.office_hours} onChange={(e) => setForm({ ...form, office_hours: e.target.value })} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.4rem', marginTop: '0.4rem' }}>
                <input
                  type="time"
                  aria-label="Open time"
                  value={formOpenTime}
                  onChange={(e) => {
                    const nextOpen = e.target.value;
                    setFormOpenTime(nextOpen);
                    const formatted = formatOpenCloseTiming(nextOpen, formCloseTime, formDaysNote);
                    if (formatted) setForm({ ...form, office_hours: formatted });
                  }}
                />
                <input
                  type="time"
                  aria-label="Close time"
                  value={formCloseTime}
                  onChange={(e) => {
                    const nextClose = e.target.value;
                    setFormCloseTime(nextClose);
                    const formatted = formatOpenCloseTiming(formOpenTime, nextClose, formDaysNote);
                    if (formatted) setForm({ ...form, office_hours: formatted });
                  }}
                />
                <select
                  aria-label="Timing preset"
                  value={TIMING_PRESETS.includes(form.office_hours) ? form.office_hours : ''}
                  onChange={(e) => {
                    if (e.target.value) setForm({ ...form, office_hours: e.target.value });
                  }}
                >
                  <option value="">Presets...</option>
                  {TIMING_PRESETS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label>Latitude</label>
              <input value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} placeholder="e.g. 18.0833" />
            </div>
            <div>
              <label>Longitude</label>
              <input value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} placeholder="e.g. 82.6667" />
            </div>
            <div>
              <label>Source URL (Required for Verified)</label>
              <input value={form.source_url || ''} onChange={(e) => setForm({ ...form, source_url: e.target.value })} />
            </div>
            <div>
              <label>Status</label>
              <select value={form.verification_status} onChange={(e) => setForm({ ...form, verification_status: e.target.value })}>
                <option value="unverified">unverified</option>
                <option value="submitted">submitted</option>
                {canVerify && <option value="verified">verified</option>}
                <option value="needs_review">needs_review</option>
                {canVerify && <option value="inactive">inactive</option>}
              </select>
            </div>
            {form.category === 'police_station' && (
              <>
                <div>
                  <label>SI Official / CUG Contact (official duty only)</label>
                  <input
                    value={form.extra_metadata?.si_official_contact || ''}
                    placeholder="Not published"
                    onChange={(e) =>
                      setForm({
                        ...form,
                        extra_metadata: { ...(form.extra_metadata || {}), si_official_contact: e.target.value }
                      })
                    }
                  />
                </div>
                <div>
                  <label>Head Constable / Duty Desk Contact (official only)</label>
                  <input
                    value={form.extra_metadata?.head_constable_contact || ''}
                    placeholder="Not published"
                    onChange={(e) =>
                      setForm({
                        ...form,
                        extra_metadata: { ...(form.extra_metadata || {}), head_constable_contact: e.target.value }
                      })
                    }
                  />
                </div>
              </>
            )}
            {form.category === 'hospital' && (
              <div>
                <label>Hospital Head / Superintendent Contact (official only)</label>
                <input
                  value={form.extra_metadata?.hospital_head_contact || ''}
                  placeholder="Not published"
                  onChange={(e) =>
                    setForm({
                      ...form,
                      extra_metadata: { ...(form.extra_metadata || {}), hospital_head_contact: e.target.value }
                    })
                  }
                />
              </div>
            )}
            <div style={{ gridColumn: '1 / -1' }}>
              <label>Services / Notes</label>
              <textarea rows={2} value={form.services || ''} onChange={(e) => setForm({ ...form, services: e.target.value })} />
            </div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '0.5rem' }}>
              <button type="submit" className="btn btn-primary">
                {editingId ? 'Save Changes' : 'Create Institution'}
              </button>
              {editingId && (
                <button type="button" className="btn" onClick={() => { setEditingId(null); setForm(EMPTY_FORM); }}>
                  Cancel Edit
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {tab === 'import' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Bulk Import from CSV Template</h3>
          <p className="muted">
            Use columns from <code>data/templates/institutions_template.csv</code>. Duplicates by official code or mandal+category+name are automatically skipped.
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            style={{ marginBottom: '0.75rem' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              file.text().then((txt) => setCsvText(txt));
            }}
          />
          <form onSubmit={handleCsvImport}>
            <textarea
              rows={8}
              placeholder="Paste CSV content or choose a .csv file above..."
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" style={{ marginTop: '0.75rem' }}>
              Import CSV Rows
            </button>
          </form>
        </div>
      )}

      {tab === 'corrections' && (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Institution</th>
                <th>Field</th>
                <th>Suggested Value</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {corrections.map((c) => (
                <tr key={c.report_id}>
                  <td>
                    <strong>{c.institution_name_en}</strong>
                    <div className="muted">{c.mandal_name_en}</div>
                  </td>
                  <td>{c.field_name}</td>
                  <td>
                    {c.suggested_value}
                    {c.evidence_note && <div className="muted">Evidence: {c.evidence_note}</div>}
                  </td>
                  <td><span className="badge badge-submitted">{c.status}</span></td>
                  <td style={{ display: 'flex', gap: '0.35rem' }}>
                    {canVerify && c.status === 'pending' && (
                      <>
                        <button type="button" className="btn btn-sm btn-accent" onClick={() => handleResolveCorrection(c.report_id, 'accepted')}>Accept</button>
                        <button type="button" className="btn btn-sm btn-danger" onClick={() => handleResolveCorrection(c.report_id, 'rejected')}>Reject</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {corrections.length === 0 && (
                <tr><td colSpan={5} className="muted">No correction reports submitted yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'completeness' && completeness && (
        <div>
          <div className="grid grid-3">
            <div className="card"><strong>Active Records</strong><h2>{completeness.summary.total_active}</h2></div>
            <div className="card"><strong>Verified</strong><h2>{completeness.summary.verified_count}</h2></div>
            <div className="card"><strong>With GPS Pins</strong><h2>{completeness.summary.with_coordinates}</h2></div>
          </div>
          <div className="card table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Mandal</th>
                  {categories.map((c) => <th key={c.id}>{c.name_en}</th>)}
                </tr>
              </thead>
              <tbody>
                {completeness.matrix.map((row) => (
                  <tr key={row.mandal_id}>
                    <td><strong>{row.official_name_en}</strong></td>
                    {categories.map((c) => {
                      const cell = row.categories[c.id];
                      return (
                        <td key={c.id}>
                          {cell.total} ({cell.verified} verified)
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((l) => (
                <tr key={l.log_id}>
                  <td>{new Date(l.created_at).toLocaleString()}</td>
                  <td>{l.actor_name || l.actor_id} ({l.actor_role})</td>
                  <td>{l.action}</td>
                  <td>{l.entity_type}: {l.entity_id}</td>
                  <td>{l.reason || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'users' && (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.user_id}>
                  <td>{u.full_name}</td>
                  <td>{u.email}</td>
                  <td><span className="badge badge-submitted">{u.role}</span></td>
                  <td>{u.is_active ? 'Active' : 'Inactive'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
