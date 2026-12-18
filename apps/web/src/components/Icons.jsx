/**
 * Original district civic emblem SVG for the ASR Public Directory portal.
 * Depicts a civic dome & pillars, a 12-spoke wheel motif, and Eastern Ghats hills.
 */
export function GovtEmblem({ size = 54, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="ASR District Civic Portal Emblem"
    >
      {/* Outer tricolor-inspired civic ring */}
      <circle cx="32" cy="32" r="30" fill="#FFFFFF" stroke="#0B2E59" strokeWidth="2.4" />
      <path d="M9 17 A27 27 0 0 1 55 17" stroke="#FF9933" strokeWidth="3" strokeLinecap="round" />
      <path d="M9 47 A27 27 0 0 0 55 47" stroke="#138808" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="32" r="24" fill="#F8FAFC" stroke="#D97706" strokeWidth="1.2" strokeDasharray="2.5 2" />

      {/* 12-spoke civic wheel motif at crown */}
      <circle cx="32" cy="17.5" r="5.5" stroke="#0B2E59" strokeWidth="1.5" fill="#EFF6FF" />
      <circle cx="32" cy="17.5" r="1.3" fill="#0B2E59" />
      <path
        d="M32 12V23M26.5 17.5H37.5M28.1 13.6L35.9 21.4M35.9 13.6L28.1 21.4"
        stroke="#0B2E59"
        strokeWidth="0.95"
      />

      {/* Civic Secretariat / District Bhavan facade */}
      <path d="M21 29.5L32 24.5L43 29.5H21Z" fill="#0B2E59" />
      <rect x="20" y="29.5" width="24" height="2.2" rx="0.8" fill="#D97706" />
      <rect x="22.5" y="32" width="2.5" height="9" fill="#0B2E59" />
      <rect x="28" y="32" width="2.5" height="9" fill="#0B2E59" />
      <rect x="33.5" y="32" width="2.5" height="9" fill="#0B2E59" />
      <rect x="39" y="32" width="2.5" height="9" fill="#0B2E59" />
      <rect x="18.5" y="41" width="27" height="2.6" rx="1" fill="#0B2E59" />

      {/* Eastern Ghats hills & valley base */}
      <path d="M13 47C18 42.5 23 42.5 28 46C33 49 38 42.5 44 44.5C47 45.5 49.5 47 51 47.5" stroke="#138808" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M17 50.5C22 48.5 27 51.5 32 49.5C37 47.5 42 51 47 49.5" stroke="#0284C7" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Uniform inline SVG icons for primary navigation tabs and civic categories.
 */
function SvgFrame({ size = 16, children }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function NavIcon({ name }) {
  switch (name) {
    case 'home':
      return (
        <SvgFrame>
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9.5V20h14V9.5" />
          <path d="M9.5 20v-6h5v6" />
        </SvgFrame>
      );
    case 'mandals':
      return (
        <SvgFrame>
          <path d="M3 21h18" />
          <path d="M5 21V9l7-4 7 4v12" />
          <path d="M9 21v-5h6v5" />
          <path d="M9 11h1" />
          <path d="M14 11h1" />
        </SvgFrame>
      );
    case 'gramPanchayats':
      return (
        <SvgFrame>
          <path d="M2 20h20" />
          <path d="M4 20v-7l5-3.5L14 13v7" />
          <path d="M14 20v-4.5l4-2.5 3 2v5" />
          <circle cx="17.5" cy="7.5" r="2.5" />
        </SvgFrame>
      );
    case 'schools':
      return (
        <SvgFrame>
          <path d="M2 10 12 4l10 6-10 6-10-6z" />
          <path d="M6 12.5V18c0 1.5 2.7 3 6 3s6-1.5 6-3v-5.5" />
        </SvgFrame>
      );
    case 'directory':
      return (
        <SvgFrame>
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
          <path d="M9 7h7" />
          <path d="M9 11h7" />
        </SvgFrame>
      );
    case 'map':
      return (
        <SvgFrame>
          <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
          <line x1="9" y1="3" x2="9" y2="18" />
          <line x1="15" y1="6" x2="15" y2="21" />
        </SvgFrame>
      );
    case 'admin':
      return (
        <SvgFrame>
          <path d="M12 2 4 5.5v6.5c0 5 3.4 9.4 8 10.5 4.6-1.1 8-5.5 8-10.5V5.5L12 2z" />
          <path d="m9 12 2 2 4-4" />
        </SvgFrame>
      );
    default:
      return null;
  }
}

export function CategoryIcon({ category, subcategory }) {
  const sub = String(subcategory || '').toLowerCase();
  if (sub.includes('collector')) {
    return (
      <SvgFrame size={18}>
        <path d="M3 21h18" />
        <path d="M5 21V11h14v10" />
        <path d="M4 11h16" />
        <path d="M7 11a5 5 0 0 1 10 0" />
        <path d="M12 3v3" />
        <path d="M9 21v-5h6v5" />
      </SvgFrame>
    );
  }
  if (sub.includes('itda')) {
    return (
      <SvgFrame size={18}>
        <path d="M3 20h18" />
        <path d="M6 20v-7l6-4 6 4v7" />
        <path d="M10 20v-4h4v4" />
        <path d="M12 3c2 2 2.5 4 0 5.5C9.5 7 10 5 12 3z" />
      </SvgFrame>
    );
  }
  switch (category) {
    case 'mandal_office':
      return <NavIcon name="mandals" />;
    case 'gram_panchayat':
      return <NavIcon name="gramPanchayats" />;
    case 'police_station':
      return (
        <SvgFrame size={18}>
          <path d="M12 2 4 5.5v6.5c0 5 3.4 9.4 8 10.5 4.6-1.1 8-5.5 8-10.5V5.5L12 2z" />
          <path d="M12 8v5" />
          <path d="M9.5 10.5h5" />
        </SvgFrame>
      );
    case 'hospital':
      return (
        <SvgFrame size={18}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M12 8v8" />
          <path d="M8 12h8" />
        </SvgFrame>
      );
    case 'school':
      return (
        <SvgFrame size={18}>
          <path d="M2 10 12 4l10 6-10 6-10-6z" />
          <path d="M6 12.5V18c0 1.5 2.7 3 6 3s6-1.5 6-3v-5.5" />
        </SvgFrame>
      );
    case 'degree_college':
    case 'intermediate_college':
      return (
        <SvgFrame size={18}>
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
          <path d="M12 6v6" />
          <path d="M9 9h6" />
        </SvgFrame>
      );
    default:
      return <NavIcon name="directory" />;
  }
}
