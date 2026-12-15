import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..', '..', '..');

const envPath = path.join(ROOT_DIR, '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const smtpUser = process.env.SMTP_USER || '';
const inferredSmtpHost =
  process.env.SMTP_HOST || (smtpUser.toLowerCase().endsWith('@gmail.com') ? 'smtp.gmail.com' : '');
const smtpPort = Number(process.env.SMTP_PORT || 587);

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'asr-dev-only-change-before-production-secret',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  sqlitePath: process.env.SQLITE_PATH
    ? path.resolve(ROOT_DIR, process.env.SQLITE_PATH)
    : path.join(ROOT_DIR, 'database', 'sqlite', 'asr_directory.db'),
  seedDemoData: process.env.SEED_DEMO_DATA !== 'false',
  smtp: {
    host: inferredSmtpHost,
    port: smtpPort,
    secure: process.env.SMTP_SECURE === 'true' || smtpPort === 465,
    user: smtpUser,
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || smtpUser
  },
  sms: {
    twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || '',
    twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || '',
    twilioFromNumber: process.env.TWILIO_FROM_NUMBER || '',
    fast2smsApiKey: process.env.FAST2SMS_API_KEY || ''
  }
};

export const CATEGORIES = [
  {
    id: 'mandal_office',
    name_en: 'Mandal Government Offices',
    name_te: 'మండల ప్రభుత్వ కార్యాలయాలు',
    description_en: 'MRO / Tahsildar, MPDO, MEO and mandal-level public offices',
    description_te: 'తహశీల్దార్ (MRO), ఎంపీడీఓ, ఎంఈఓ మరియు మండల కార్యాలయాలు'
  },
  {
    id: 'police_station',
    name_en: 'Police Stations',
    name_te: 'పోలీస్ స్టేషన్లు',
    description_en: 'Station address, jurisdiction and published public desk numbers',
    description_te: 'పోలీస్ స్టేషన్ చిరునామా, పరిధి మరియు ప్రజా సంప్రదింపు నంబర్లు'
  },
  {
    id: 'hospital',
    name_en: 'Government Hospitals',
    name_te: 'ప్రభుత్వ ఆసుపత్రులు',
    description_en: 'Area Hospitals, CHCs and Primary Health Centres (PHC)',
    description_te: 'ఏరియా ఆసుపత్రులు, సీహెచ్‌సీలు మరియు ప్రాథమిక ఆరోగ్య కేంద్రాలు'
  },
  {
    id: 'school',
    name_en: 'Government Schools',
    name_te: 'ప్రభుత్వ పాఠశాలలు',
    description_en: 'Primary, Upper Primary, High Schools and Residential Schools',
    description_te: 'ప్రాథమిక, ఉన్నత పాఠశాలలు మరియు గురుకుల పాఠశాలలు'
  },
  {
    id: 'degree_college',
    name_en: 'Government Degree Colleges',
    name_te: 'ప్రభుత్వ డిగ్రీ కళాశాలలు',
    description_en: 'Undergraduate programmes, management and contact details',
    description_te: 'డిగ్రీ కోర్సులు, యాజమాన్యం మరియు చిరునామా వివరాలు'
  },
  {
    id: 'intermediate_college',
    name_en: 'Government Intermediate Colleges',
    name_te: 'ప్రభుత్వ జూనియర్ కళాశాలలు',
    description_en: 'Junior colleges, verified streams and admissions information',
    description_te: 'జూనియర్ కళాశాలలు మరియు కోర్సుల వివరాలు'
  },
  {
    id: 'gram_panchayat',
    name_en: 'Gram Panchayats',
    name_te: 'గ్రామ పంచాయతీలు',
    description_en: 'Gram Panchayat offices, village coverage and public contacts',
    description_te: 'గ్రామ పంచాయతీ కార్యాలయాలు మరియు గ్రామాల పరిధి'
  }
];

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);

export const VERIFICATION_STATUSES = [
  'unverified',
  'submitted',
  'verified',
  'needs_review',
  'inactive'
];

export const ROLES = ['administrator', 'reviewer', 'data_entry'];

export const EMERGENCY_NUMBERS = [
  { label_en: 'National Emergency', label_te: 'జాతీయ అత్యవసర సేవ', number: '112' },
  { label_en: 'Police Control', label_te: 'పోలీస్ సహాయం', number: '100' },
  { label_en: 'Ambulance / Health', label_te: 'అంబులెన్స్', number: '108' },
  { label_en: 'Fire Service', label_te: 'అగ్నిమాపక సేవ', number: '101' },
  { label_en: 'Women Helpline', label_te: 'మహిళా హెల్ప్‌లైన్', number: '181' }
];

export const DISCLAIMER = {
  en: 'Independent civic directory prototype — not issued, approved, or endorsed by the Government of Andhra Pradesh or ASR District Administration. Verify records with official sources. Not an emergency-response system.',
  te: 'ఇది స్వతంత్ర పౌర సమాచార డైరెక్టరీ — ఆంధ్రప్రదేశ్ ప్రభుత్వం లేదా అల్లూరి సీతారామరాజు జిల్లా యంత్రాంగం ద్వారా అధికారికంగా జారీ చేయబడినది కాదు. అత్యవసర పరిస్థితుల్లో నేరుగా 112 / 100 / 108 నంబర్లకు కాల్ చేయండి.'
};
