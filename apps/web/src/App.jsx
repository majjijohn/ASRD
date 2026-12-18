import { useCallback, useEffect, useState } from 'react';
import {
  apiRequest,
  filterOfflineInstitutions,
  getSavedAppToken,
  getSavedAppUser,
  loadOfflineBundle,
  saveOfflineBundle,
  setSavedAppToken,
  setSavedAppUser
} from './api.js';
import { AdminDashboard } from './components/AdminDashboard.jsx';
import { AnimatedBackground } from './components/AnimatedBackground.jsx';
import { CorrectionModal } from './components/CorrectionModal.jsx';
import { CategoryIcon, GovtEmblem, NavIcon } from './components/Icons.jsx';
import { LoginPage } from './components/LoginPage.jsx';
import { MapView } from './components/MapView.jsx';
import { pickText, translations } from './i18n.js';
import { getTimingStatus } from './utils/timings.js';

export function App() {
  const [lang, setLang] = useState('en');
  const [appToken, setAppToken] = useState(getSavedAppToken);
  const [appUser, setAppUser] = useState(getSavedAppUser);
  const [authChecking, setAuthChecking] = useState(() => Boolean(getSavedAppToken()));
  const [view, setView] = useState('home'); // home | mandals | mandalDetails | gramPanchayats | schools | directory | details | map | admin
  const [returnView, setReturnView] = useState('directory');
  const [meta, setMeta] = useState(null);
  const [mandals, setMandals] = useState([]);
  const [institutions, setInstitutions] = useState([]);
  const [gramPanchayats, setGramPanchayats] = useState([]);
  const [schools, setSchools] = useState([]);
  const [districtOffices, setDistrictOffices] = useState([]);
  const [mandalDetail, setMandalDetail] = useState(null);
  const [gpSideSearch, setGpSideSearch] = useState('');
  const [gpPageSearch, setGpPageSearch] = useState('');
  const [schoolPageSearch, setSchoolPageSearch] = useState('');
  const [selectedInstitution, setSelectedInstitution] = useState(null);
  const [correctionTarget, setCorrectionTarget] = useState(null);

  const [selectedMandal, setSelectedMandal] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [mandalFilter, setMandalFilter] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  const [offlineMode, setOfflineMode] = useState(false);
  const [syncStatus, setSyncStatus] = useState('');

  const t = translations[lang];

  const loadDirectoryData = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (selectedMandal) params.set('mandal_id', selectedMandal);
      if (selectedCategory) params.set('category', selectedCategory);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (verifiedOnly) params.set('verified_only', 'true');

      const [metaRes, mandalsRes, instRes, gpRes, schoolRes, mdoRes] = await Promise.all([
        apiRequest('/meta'),
        apiRequest('/mandals'),
        apiRequest(`/institutions?${params.toString()}`),
        apiRequest('/institutions?category=gram_panchayat'),
        apiRequest('/institutions?category=school'),
        apiRequest('/institutions?mandal_id=mdl-paderu&category=mandal_office')
      ]);
      setMeta(metaRes);
      setMandals(mandalsRes.mandals || []);
      setInstitutions(instRes.institutions || []);
      setGramPanchayats(gpRes.institutions || []);
      setSchools(schoolRes.institutions || []);
      setDistrictOffices(
        (mdoRes.institutions || []).filter((item) =>
          /collector|itda/i.test(item.subcategory || item.official_name_en)
        )
      );
      setOfflineMode(false);
    } catch {
      const cached = loadOfflineBundle();
      if (cached) {
        setMeta({
          district: cached.district,
          categories: cached.categories,
          emergency_numbers: cached.emergency_numbers,
          disclaimer: cached.disclaimer,
          notices: cached.notices
        });
        setMandals(cached.mandals || []);
        setInstitutions(
          filterOfflineInstitutions(cached, {
            mandalId: selectedMandal,
            category: selectedCategory,
            q: searchQuery,
            verifiedOnly
          })
        );
        setGramPanchayats(
          filterOfflineInstitutions(cached, { category: 'gram_panchayat' })
        );
        setSchools(
          filterOfflineInstitutions(cached, { category: 'school' })
        );
        setDistrictOffices(
          filterOfflineInstitutions(cached, { mandalId: 'mdl-paderu', category: 'mandal_office' }).filter((item) =>
            /collector|itda/i.test(item.subcategory || item.official_name_en)
          )
        );
        setOfflineMode(true);
      }
    }
  }, [selectedMandal, selectedCategory, searchQuery, verifiedOnly]);

  useEffect(() => {
    if (!appToken) {
      setAppUser(null);
      setSavedAppUser(null);
      setAuthChecking(false);
      return;
    }
    let cancelled = false;
    setAuthChecking(true);
    apiRequest('/auth/app-me', { token: appToken })
      .then((res) => {
        if (cancelled) return;
        const acct = res.account;
        setAppUser(acct);
        setSavedAppUser(acct);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.message && (err.message.includes('Invalid') || err.message.includes('Authentication'))) {
          setSavedAppToken('');
          setSavedAppUser(null);
          setAppToken('');
          setAppUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [appToken]);

  function handleAppLoginSuccess(token, account) {
    setSavedAppToken(token);
    setSavedAppUser(account);
    setAppToken(token);
    setAppUser(account);
  }

  function handleAppLogout() {
    setSavedAppToken('');
    setSavedAppUser(null);
    setAppToken('');
    setAppUser(null);
    setView('home');
  }

  useEffect(() => {
    if (!appUser) return;
    loadDirectoryData();
  }, [appUser, loadDirectoryData]);

  async function handleSyncOffline() {
    try {
      const bundle = await apiRequest('/sync');
      saveOfflineBundle(bundle);
      setSyncStatus(`${t.offlineReady} (${bundle.institutions.length} ${t.institutionsCount})`);
    } catch {
      setSyncStatus('Sync failed — check network connection.');
    }
  }

  function openInstitutionDetails(inst) {
    setReturnView(view === 'details' ? returnView : view);
    setSelectedInstitution(inst);
    setView('details');
  }

  function renderTiming(officeHours) {
    const status = getTimingStatus(officeHours);
    return (
      <div className="timing-row">
        <span>
          <strong>{t.officeHours}:</strong> {officeHours || t.notYetVerified}
        </span>
        {status.kind !== 'unknown' && (
          <span className={`timing-pill timing-pill-${status.kind}`}>
            {pickText(lang, status.label_en, status.label_te)}
          </span>
        )}
      </div>
    );
  }

  async function openMandalDetails(mandal) {
    setGpSideSearch('');
    setSelectedMandal(mandal.mandal_id);
    try {
      const detail = await apiRequest(`/mandals/${mandal.mandal_id}`);
      setMandalDetail(detail);
    } catch {
      const cached = loadOfflineBundle();
      const gps = cached
        ? filterOfflineInstitutions(cached, { mandalId: mandal.mandal_id, category: 'gram_panchayat' })
        : gramPanchayats.filter((g) => g.mandal_id === mandal.mandal_id);
      setMandalDetail({
        mandal,
        gram_panchayats: gps,
        category_counts: []
      });
    }
    setView('mandalDetails');
  }

  const categories = meta?.categories || [];
  const emergencyNumbers = meta?.emergency_numbers || [];

  if (!appUser) {
    return (
      <div className="app-root">
        <AnimatedBackground />
        <div className="app-shell">
          {authChecking ? (
            <div className="login-page-wrap">
              <div className="card login-card" style={{ textAlign: 'center' }}>
                {t.pleaseWait}
              </div>
            </div>
          ) : (
            <LoginPage
              onLoginSuccess={handleAppLoginSuccess}
              lang={lang}
              setLang={setLang}
              t={t}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="app-root app-root-portal">
      <div className="app-shell">
        <div className="govt-tricolor-strip" aria-hidden="true" />
        <div className="govt-utility-bar">
          <div className="govt-utility-inner">
            <div className="govt-utility-left">
              <a href="#main-content" className="skip-link">
                {t.skipToContent}
              </a>
              <span className="utility-sep" aria-hidden="true">|</span>
              <span>{t.portalTopRegion}</span>
            </div>
            <div className="govt-utility-right">
              <span className="portal-badge-pill">{t.portalBadge}</span>
              <button
                type="button"
                className="utility-lang-btn"
                onClick={() => setLang(lang === 'en' ? 'te' : 'en')}
              >
                {lang === 'en' ? 'తెలుగు' : 'English'}
              </button>
            </div>
          </div>
        </div>

        <div className="disclaimer-bar">
          {lang === 'te' ? meta?.disclaimer?.te : meta?.disclaimer?.en || 'Independent civic information directory.'}
        </div>

        {offlineMode && <div className="offline-bar">{t.offlineModeBanner}</div>}

        <header className="topbar">
          <div className="topbar-inner">
            <div className="topbar-brand">
              <GovtEmblem size={60} className="topbar-emblem" />
              <div className="topbar-brand-text">
                <h1 className="brand-title">{t.appName}</h1>
                <p className="brand-sub">{t.appSubtitle}</p>
              </div>
            </div>
            <div className="topbar-actions">
              <span className="user-pill">{appUser.username || appUser.fullName}</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleSyncOffline}
              >
                {t.syncOffline}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setLang(lang === 'en' ? 'te' : 'en')}
              >
                {lang === 'en' ? 'తెలుగు' : 'English'}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={handleAppLogout}
              >
                {t.logoutBtn}
              </button>
            </div>
          </div>
        </header>

        <nav className="nav-tabs" aria-label="Primary">
          <div className="nav-tabs-inner">
            {[
              ['home', t.home],
              ['mandals', t.mandals],
              ['gramPanchayats', t.gramPanchayats],
              ['schools', t.schools],
              ['directory', t.directory],
              ['map', t.mapView],
              ['admin', t.adminPortal]
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`nav-btn ${view === key ? 'active' : ''}`}
                onClick={() => setView(key)}
              >
                <span className="nav-icon">
                  <NavIcon name={key} />
                </span>
                <span>{label}</span>
              </button>
            ))}
          </div>
        </nav>

        <main id="main-content" className="container">
        {syncStatus && (
          <div className="card" style={{ padding: '0.6rem 1rem', background: '#edf9f1', borderColor: '#8ad4a9' }}>
            {syncStatus}
          </div>
        )}

        {view === 'home' && (
          <div>
            <div className="card">
              <form
                className="search-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  setView('directory');
                }}
              >
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                />
                <button type="submit" className="btn btn-primary">
                  {t.searchBtn}
                </button>
              </form>
            </div>

            <div className="emergency-box">
              <strong>{t.emergencyTitle}</strong>
              <div className="muted">{t.emergencySub}</div>
              <div className="emergency-pills">
                {emergencyNumbers.map((em) => (
                  <a key={em.number} className="emergency-pill" href={`tel:${em.number}`}>
                    {pickText(lang, em.label_en, em.label_te)}: {em.number}
                  </a>
                ))}
              </div>
            </div>

            {districtOffices.length > 0 && (
              <div style={{ marginBottom: '1rem' }}>
                <h3>{t.districtOfficesTitle}</h3>
                <div className="grid grid-2">
                  {districtOffices.map((office) => (
                    <div key={office.institution_id} className="card" style={{ marginBottom: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                        <div className="cat-card-header" style={{ marginBottom: 0 }}>
                          <span className="cat-icon">
                            <CategoryIcon category={office.category} subcategory={office.subcategory} />
                          </span>
                          <h4 style={{ margin: 0 }}>{pickText(lang, office.official_name_en, office.official_name_te)}</h4>
                        </div>
                        <span className={`badge badge-${office.verification_status}`}>
                          {t.statusLabels[office.verification_status] || office.verification_status}
                        </span>
                      </div>
                      <p className="muted" style={{ margin: '0.45rem 0 0.25rem' }}>{office.address}</p>
                      {renderTiming(office.office_hours)}
                      <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.6rem' }}>
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => openInstitutionDetails(office)}>
                          {t.viewDetails}
                        </button>
                        {office.public_phone && office.public_phone !== 'Not published' && (
                          <a className="btn btn-sm btn-accent" href={`tel:${office.public_phone}`}>
                            {t.callNow}: {office.public_phone}
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <h3>{t.categoriesTitle}</h3>
            <div className="grid grid-3" style={{ marginBottom: '1rem' }}>
              {categories.map((cat) => (
                <div key={cat.id} className="card" style={{ marginBottom: 0 }}>
                  <div className="cat-card-header">
                    <span className="cat-icon">
                      <CategoryIcon category={cat.id} />
                    </span>
                    <h4 style={{ margin: 0 }}>{pickText(lang, cat.name_en, cat.name_te)}</h4>
                  </div>
                  <p className="muted" style={{ margin: '0 0 0.75rem' }}>
                    {pickText(lang, cat.description_en, cat.description_te)}
                  </p>
                  <button
                    type="button"
                    className="btn btn-sm btn-accent"
                    onClick={() => {
                      if (cat.id === 'school') {
                        setView('schools');
                      } else if (cat.id === 'gram_panchayat') {
                        setView('gramPanchayats');
                      } else {
                        setSelectedCategory(cat.id);
                        setView('directory');
                      }
                    }}
                  >
                    {t.directory} →
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {view === 'mandals' && (
          <div>
            <div className="card">
              <h2 style={{ marginTop: 0 }}>{t.selectMandal}</h2>
              <input
                type="search"
                value={mandalFilter}
                onChange={(e) => setMandalFilter(e.target.value)}
                placeholder={t.searchPlaceholder}
              />
            </div>
            <div className="grid grid-3">
              {mandals
                .filter((m) => {
                  const q = mandalFilter.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    m.official_name_en.toLowerCase().includes(q) ||
                    (m.official_name_te || '').toLowerCase().includes(q) ||
                    (m.pincode || '').includes(q)
                  );
                })
                .map((m) => (
                  <div key={m.mandal_id} className="card" style={{ marginBottom: 0 }}>
                    <h4 style={{ margin: '0 0 0.25rem' }}>{pickText(lang, m.official_name_en, m.official_name_te)}</h4>
                    <div className="muted">
                      HQ: {pickText(lang, m.headquarters_en, m.headquarters_te)} • {t.pincode}: <strong>{m.pincode || t.notPublished}</strong>
                    </div>
                    <div className="muted" style={{ marginTop: '0.2rem' }}>
                      {m.institution_count ?? 0} {t.institutionsCount} • {m.gram_panchayat_count ?? 0} {t.gramPanchayats}
                    </div>
                    <div style={{ marginTop: '0.65rem' }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => openMandalDetails(m)}
                      >
                        {t.mandalDetails} & {t.gramPanchayats} →
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {view === 'mandalDetails' && mandalDetail?.mandal && (
          <div>
            <button type="button" className="btn btn-sm" onClick={() => setView('mandals')} style={{ marginBottom: '0.75rem' }}>
              ← {t.backToMandals}
            </button>
            <div className="mandal-split">
              <div className="card" style={{ marginBottom: 0 }}>
                <h2 style={{ margin: '0 0 0.25rem' }}>
                  {pickText(lang, mandalDetail.mandal.official_name_en, mandalDetail.mandal.official_name_te)}
                </h2>
                <p className="muted" style={{ marginTop: 0 }}>
                  HQ: {pickText(lang, mandalDetail.mandal.headquarters_en, mandalDetail.mandal.headquarters_te)} • {t.pincode}:{' '}
                  <strong>{mandalDetail.mandal.pincode || t.notPublished}</strong>
                </p>
                <div className="grid" style={{ gap: '0.5rem', marginTop: '1rem' }}>
                  {categories.map((cat) => {
                    const countObj = (mandalDetail.category_counts || []).find((c) => c.category === cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        className="btn"
                        style={{ justifyContent: 'space-between' }}
                        onClick={() => {
                          setSelectedMandal(mandalDetail.mandal.mandal_id);
                          setSelectedCategory(cat.id);
                          setView(
                            cat.id === 'gram_panchayat'
                              ? 'gramPanchayats'
                              : cat.id === 'school'
                                ? 'schools'
                                : 'directory'
                          );
                        }}
                      >
                        <span>{pickText(lang, cat.name_en, cat.name_te)}</span>
                        <span className="badge badge-submitted">{countObj?.count ?? 0}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="card" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <h3 style={{ margin: 0 }}>
                    {pickText(lang, mandalDetail.mandal.official_name_en, mandalDetail.mandal.official_name_te)} {t.gpSideTitle}{' '}
                    <span className="badge badge-submitted">{(mandalDetail.gram_panchayats || []).length}</span>
                  </h3>
                  <button
                    type="button"
                    className="btn btn-sm btn-accent"
                    onClick={() => {
                      setSelectedMandal(mandalDetail.mandal.mandal_id);
                      setView('gramPanchayats');
                    }}
                  >
                    {t.viewAllGPs}
                  </button>
                </div>
                <input
                  type="search"
                  value={gpSideSearch}
                  onChange={(e) => setGpSideSearch(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  style={{ margin: '0.75rem 0' }}
                />
                <div className="grid" style={{ gap: '0.6rem' }}>
                  {(mandalDetail.gram_panchayats || [])
                    .filter((gp) => {
                      const q = gpSideSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        gp.official_name_en.toLowerCase().includes(q) ||
                        (gp.official_name_te || '').toLowerCase().includes(q) ||
                        (gp.village_name_en || '').toLowerCase().includes(q)
                      );
                    })
                    .map((gp) => (
                      <div key={gp.institution_id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.75rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'flex-start' }}>
                          <strong>{pickText(lang, gp.official_name_en, gp.official_name_te)}</strong>
                          <span className={`badge badge-${gp.verification_status}`}>
                            {t.statusLabels[gp.verification_status] || gp.verification_status}
                          </span>
                        </div>
                        <div className="muted" style={{ marginTop: '0.25rem' }}>{gp.address}</div>
                        <div className="muted" style={{ marginTop: '0.2rem' }}>Phone: {gp.public_phone}</div>
                        {renderTiming(gp.office_hours)}
                        <div style={{ marginTop: '0.5rem' }}>
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => openInstitutionDetails(gp)}>
                            {t.viewDetails}
                          </button>
                        </div>
                      </div>
                    ))}
                  {(mandalDetail.gram_panchayats || []).length === 0 && (
                    <p className="muted">No Gram Panchayats recorded yet for this mandal.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {view === 'gramPanchayats' && (
          <div>
            <div className="card">
              <h2 style={{ marginTop: 0 }}>
                {selectedMandal
                  ? `${pickText(
                      lang,
                      mandals.find((m) => m.mandal_id === selectedMandal)?.official_name_en || '',
                      mandals.find((m) => m.mandal_id === selectedMandal)?.official_name_te || ''
                    )} ${t.gpSideTitle}`
                  : t.gramPanchayats}
              </h2>
              <div className="search-row">
                <input
                  type="search"
                  value={gpPageSearch}
                  onChange={(e) => setGpPageSearch(e.target.value)}
                  placeholder={t.searchPlaceholder}
                />
                <select
                  value={selectedMandal}
                  onChange={(e) => setSelectedMandal(e.target.value)}
                  style={{ flex: '1 1 200px' }}
                >
                  <option value="">{t.allMandals}</option>
                  {mandals.map((m) => (
                    <option key={m.mandal_id} value={m.mandal_id}>
                      {pickText(lang, m.official_name_en, m.official_name_te)} ({m.pincode || '-'})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-2">
              {gramPanchayats
                .filter((gp) => {
                  if (selectedMandal && gp.mandal_id !== selectedMandal) return false;
                  const q = gpPageSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    gp.official_name_en.toLowerCase().includes(q) ||
                    (gp.official_name_te || '').toLowerCase().includes(q) ||
                    (gp.mandal_name_en || '').toLowerCase().includes(q) ||
                    (gp.village_name_en || '').toLowerCase().includes(q)
                  );
                })
                .map((gp) => (
                  <div key={gp.institution_id} className="card" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                      <h4 style={{ margin: 0 }}>{pickText(lang, gp.official_name_en, gp.official_name_te)}</h4>
                      <span className={`badge badge-${gp.verification_status}`}>
                        {t.statusLabels[gp.verification_status] || gp.verification_status}
                      </span>
                    </div>
                    <p className="muted" style={{ margin: '0.35rem 0' }}>
                      {pickText(lang, gp.mandal_name_en, gp.mandal_name_te)} • {t.pincode}: {gp.mandal_pincode || t.notPublished}
                    </p>
                    <p style={{ margin: '0.35rem 0', fontSize: '0.9rem' }}>{gp.address}</p>
                    {renderTiming(gp.office_hours)}
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => openInstitutionDetails(gp)}>
                      {t.viewDetails}
                    </button>
                  </div>
                ))}
            </div>
          </div>
        )}

        {view === 'schools' && (() => {
          const q = schoolPageSearch.trim().toLowerCase();
          const baseFilteredSchools = schools.filter((sch) => {
            if (verifiedOnly && sch.verification_status !== 'verified') return false;
            if (!q) return true;
            return (
              sch.official_name_en.toLowerCase().includes(q) ||
              (sch.official_name_te || '').toLowerCase().includes(q) ||
              (sch.official_code || '').toLowerCase().includes(q) ||
              (sch.subcategory || '').toLowerCase().includes(q) ||
              (sch.mandal_name_en || '').toLowerCase().includes(q)
            );
          });

          const mandalCountsMap = new Map();
          for (const sch of baseFilteredSchools) {
            mandalCountsMap.set(sch.mandal_id, (mandalCountsMap.get(sch.mandal_id) || 0) + 1);
          }

          const mandalsWithSchools = mandals
            .filter((m) => (mandalCountsMap.get(m.mandal_id) || 0) > 0)
            .sort((a, b) => a.official_name_en.localeCompare(b.official_name_en));

          const visibleGroups = mandalsWithSchools
            .filter((m) => !selectedMandal || m.mandal_id === selectedMandal)
            .map((m) => ({
              mandal: m,
              items: baseFilteredSchools.filter((s) => s.mandal_id === m.mandal_id)
            }));

          const totalVisibleCount = visibleGroups.reduce((sum, g) => sum + g.items.length, 0);

          return (
            <div>
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                  <h2 style={{ margin: 0 }}>{t.schoolsMandalWiseTitle}</h2>
                  <span className="badge badge-submitted">
                    {totalVisibleCount} {t.schoolsCountLabel} • {visibleGroups.length} {t.mandalsCountLabel}
                  </span>
                </div>
                <div className="search-row">
                  <input
                    type="search"
                    value={schoolPageSearch}
                    onChange={(e) => setSchoolPageSearch(e.target.value)}
                    placeholder={t.searchPlaceholder}
                  />
                  <select
                    value={selectedMandal}
                    onChange={(e) => setSelectedMandal(e.target.value)}
                    style={{ flex: '1 1 210px' }}
                  >
                    <option value="">{t.allMandals}</option>
                    {mandalsWithSchools.map((m) => (
                      <option key={m.mandal_id} value={m.mandal_id}>
                        {pickText(lang, m.official_name_en, m.official_name_te)} ({mandalCountsMap.get(m.mandal_id) || 0})
                      </option>
                    ))}
                  </select>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.6rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={verifiedOnly}
                    onChange={(e) => setVerifiedOnly(e.target.checked)}
                    style={{ width: 'auto' }}
                  />
                  <span>{t.verifiedOnly}</span>
                </label>

                <div className="mandal-chip-bar">
                  <button
                    type="button"
                    className={`mandal-chip ${selectedMandal === '' ? 'active' : ''}`}
                    onClick={() => setSelectedMandal('')}
                  >
                    {t.allMandals} ({baseFilteredSchools.length})
                  </button>
                  {mandalsWithSchools.map((m) => (
                    <button
                      key={m.mandal_id}
                      type="button"
                      className={`mandal-chip ${selectedMandal === m.mandal_id ? 'active' : ''}`}
                      onClick={() => setSelectedMandal(m.mandal_id)}
                    >
                      {pickText(lang, m.official_name_en, m.official_name_te)} ({mandalCountsMap.get(m.mandal_id) || 0})
                    </button>
                  ))}
                </div>
              </div>

              {visibleGroups.map(({ mandal, items }) => (
                <section key={mandal.mandal_id} style={{ marginBottom: '1.25rem' }}>
                  <div className="card mandal-section-header">
                    <div>
                      <h3 style={{ margin: 0 }}>{pickText(lang, mandal.official_name_en, mandal.official_name_te)}</h3>
                      <div className="muted">
                        {t.pincode}: <strong>{mandal.pincode || t.notPublished}</strong>
                      </div>
                    </div>
                    <span className="badge badge-submitted">
                      {items.length} {t.schoolsCountLabel}
                    </span>
                  </div>
                  <div className="grid grid-2">
                    {items.map((sch) => (
                      <div key={sch.institution_id} className="card" style={{ marginBottom: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                          <h4 style={{ margin: 0 }}>{pickText(lang, sch.official_name_en, sch.official_name_te)}</h4>
                          <span className={`badge badge-${sch.verification_status}`}>
                            {t.statusLabels[sch.verification_status] || sch.verification_status}
                          </span>
                        </div>
                        <p className="muted" style={{ margin: '0.35rem 0' }}>
                          {sch.subcategory || sch.category}
                          {sch.official_code ? ` • ${t.udiseCode}: ${sch.official_code}` : ''}
                        </p>
                        <p style={{ margin: '0.35rem 0', fontSize: '0.9rem' }}>{sch.address}</p>
                        {renderTiming(sch.office_hours)}
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => openInstitutionDetails(sch)}>
                          {t.viewDetails}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              ))}

              {visibleGroups.length === 0 && (
                <div className="card">No matching schools found for the current filters.</div>
              )}
            </div>
          );
        })()}

        {view === 'directory' && (
          <div>
            <div className="card">
              <div className="search-row">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                />
                <select
                  value={selectedMandal}
                  onChange={(e) => setSelectedMandal(e.target.value)}
                  style={{ flex: '1 1 180px' }}
                >
                  <option value="">{t.allMandals}</option>
                  {mandals.map((m) => (
                    <option key={m.mandal_id} value={m.mandal_id}>
                      {pickText(lang, m.official_name_en, m.official_name_te)}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedCategory}
                  onChange={(e) => {
                    const category = e.target.value;
                    setSelectedCategory(category);
                    if (category === 'gram_panchayat') {
                      setGpPageSearch('');
                      setView('gramPanchayats');
                    }
                  }}
                  style={{ flex: '1 1 180px' }}
                >
                  <option value="">{t.allCategories}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {pickText(lang, c.name_en, c.name_te)}
                    </option>
                  ))}
                </select>
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.6rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                  style={{ width: 'auto' }}
                />
                <span>{t.verifiedOnly}</span>
              </label>
            </div>

            <div className="grid grid-2">
              {institutions.map((inst) => (
                <div key={inst.institution_id} className="card" style={{ marginBottom: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                    <div className="cat-card-header" style={{ marginBottom: 0 }}>
                      <span className="cat-icon">
                        <CategoryIcon category={inst.category} subcategory={inst.subcategory} />
                      </span>
                      <h4 style={{ margin: 0 }}>{pickText(lang, inst.official_name_en, inst.official_name_te)}</h4>
                    </div>
                    <span className={`badge badge-${inst.verification_status}`}>
                      {t.statusLabels[inst.verification_status] || inst.verification_status}
                    </span>
                  </div>
                  <p className="muted" style={{ margin: '0.35rem 0' }}>
                    {pickText(lang, inst.mandal_name_en, inst.mandal_name_te)} • {inst.subcategory || inst.category}
                  </p>
                  <p style={{ margin: '0.35rem 0', fontSize: '0.9rem' }}>{inst.address}</p>
                  {renderTiming(inst.office_hours)}
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.7rem' }}>
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => openInstitutionDetails(inst)}>
                      {t.viewDetails}
                    </button>
                    {inst.public_phone && inst.public_phone !== 'Not published' && (
                      <a className="btn btn-sm btn-accent" href={`tel:${inst.public_phone}`}>
                        {t.callNow}: {inst.public_phone}
                      </a>
                    )}
                  </div>
                </div>
              ))}
              {institutions.length === 0 && (
                <div className="card">No matching institutions found for the current filters.</div>
              )}
            </div>
          </div>
        )}

        {view === 'details' && selectedInstitution && (
          <div className="card">
            <button type="button" className="btn btn-sm" onClick={() => setView(returnView || 'directory')} style={{ marginBottom: '0.75rem' }}>
              ← {t.backToDirectory}
            </button>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'flex-start' }}>
              <div className="cat-card-header" style={{ marginBottom: 0 }}>
                <span className="cat-icon" style={{ width: 40, height: 40 }}>
                  <CategoryIcon category={selectedInstitution.category} subcategory={selectedInstitution.subcategory} />
                </span>
                <div>
                  <h2 style={{ margin: '0 0 0.25rem' }}>
                    {pickText(lang, selectedInstitution.official_name_en, selectedInstitution.official_name_te)}
                  </h2>
                  {selectedInstitution.official_name_te && lang === 'en' && (
                    <div className="muted">{selectedInstitution.official_name_te}</div>
                  )}
                </div>
              </div>
              <span className={`badge badge-${selectedInstitution.verification_status}`}>
                {t.statusLabels[selectedInstitution.verification_status] || selectedInstitution.verification_status}
              </span>
            </div>

            <div className="grid grid-2" style={{ marginTop: '1rem' }}>
              <div>
                <p><strong>{t.mandal}:</strong> {pickText(lang, selectedInstitution.mandal_name_en, selectedInstitution.mandal_name_te)}</p>
                {selectedInstitution.official_code && (
                  <p>
                    <strong>{selectedInstitution.category === 'school' ? t.udiseCode : 'Official Code'}:</strong>{' '}
                    {selectedInstitution.official_code}
                  </p>
                )}
                {selectedInstitution.subcategory && (
                  <p><strong>{t.managementType}:</strong> {selectedInstitution.subcategory}</p>
                )}
                <p><strong>{t.pincode}:</strong> {selectedInstitution.mandal_pincode || t.notPublished}</p>
                <p><strong>{t.village}:</strong> {selectedInstitution.village_name_en || t.notPublished}</p>
                <p><strong>{t.address}:</strong> {selectedInstitution.address || t.notPublished}</p>
                <p><strong>Phone:</strong> {selectedInstitution.public_phone || t.notPublished}</p>
                {selectedInstitution.category === 'police_station' && (
                  <>
                    <p>
                      <strong>{t.siOfficialContact}:</strong>{' '}
                      {selectedInstitution.extra_metadata?.si_official_contact || t.notPublished}
                    </p>
                    <p>
                      <strong>{t.headConstableContact}:</strong>{' '}
                      {selectedInstitution.extra_metadata?.head_constable_contact || t.notPublished}
                    </p>
                  </>
                )}
                {selectedInstitution.category === 'hospital' && (
                  <p>
                    <strong>{t.hospitalHeadContact}:</strong>{' '}
                    {selectedInstitution.extra_metadata?.hospital_head_contact || t.notPublished}
                  </p>
                )}
              </div>
              <div>
                {renderTiming(selectedInstitution.office_hours)}
                <p><strong>{t.services}:</strong> {selectedInstitution.services || t.notYetVerified}</p>
                <p>
                  <strong>{t.lastVerified}:</strong>{' '}
                  {selectedInstitution.last_verified_at
                    ? new Date(selectedInstitution.last_verified_at).toLocaleDateString()
                    : t.notYetVerified}
                </p>
                <p>
                  <strong>{t.source}:</strong>{' '}
                  {selectedInstitution.source_url ? (
                    <a href={selectedInstitution.source_url} target="_blank" rel="noreferrer">
                      {selectedInstitution.source_url}
                    </a>
                  ) : (
                    t.notPublished
                  )}
                </p>
              </div>
            </div>

            {selectedInstitution.notes && (
              <p className="muted" style={{ borderTop: '1px solid var(--border)', paddingTop: '0.65rem' }}>
                {selectedInstitution.notes}
              </p>
            )}

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '1rem' }}>
              {selectedInstitution.public_phone && selectedInstitution.public_phone !== 'Not published' && (
                <a className="btn btn-primary" href={`tel:${selectedInstitution.public_phone}`}>
                  {t.callNow}
                </a>
              )}
              {Number.isFinite(selectedInstitution.latitude) && Number.isFinite(selectedInstitution.longitude) && (
                <a
                  className="btn btn-accent"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://www.openstreetmap.org/?mlat=${selectedInstitution.latitude}&mlon=${selectedInstitution.longitude}#map=16/${selectedInstitution.latitude}/${selectedInstitution.longitude}`}
                >
                  {t.directions} ({selectedInstitution.latitude.toFixed(4)}, {selectedInstitution.longitude.toFixed(4)})
                </a>
              )}
              <button
                type="button"
                className="btn"
                onClick={() => setCorrectionTarget(selectedInstitution)}
              >
                {t.suggestCorrection}
              </button>
            </div>
          </div>
        )}

        {view === 'map' && (
          <MapView
            institutions={institutions}
            mandals={mandals}
            categories={categories}
            selectedMandal={selectedMandal}
            selectedCategory={selectedCategory}
            onMandalChange={setSelectedMandal}
            onCategoryChange={setSelectedCategory}
            onSelectInstitution={openInstitutionDetails}
            lang={lang}
            t={t}
          />
        )}

        {view === 'admin' && (
          <AdminDashboard
            mandals={mandals}
            categories={categories}
            onDataChanged={loadDirectoryData}
          />
        )}
      </main>

      <footer className="govt-footer">
        <div className="govt-footer-inner">
          <div className="govt-footer-brand">
            <GovtEmblem size={44} />
            <div>
              <strong>{t.appName}</strong>
              <p>{t.footerPortalNote}</p>
            </div>
          </div>
          <div className="govt-footer-meta">
            <div>
              {t.officialRefLabel}{' '}
              <a href="https://allurisitharamaraju.ap.gov.in" target="_blank" rel="noreferrer">
                allurisitharamaraju.ap.gov.in
              </a>
            </div>
            <div className="govt-footer-disclaimer">
              {lang === 'te' ? meta?.disclaimer?.te : meta?.disclaimer?.en || 'Independent civic information directory.'}
            </div>
          </div>
        </div>
      </footer>

      {correctionTarget && (
        <CorrectionModal
          institution={correctionTarget}
          lang={lang}
          t={t}
          onClose={() => setCorrectionTarget(null)}
        />
      )}
      </div>
    </div>
  );
}
