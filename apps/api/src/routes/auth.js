import crypto from 'node:crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { requireAppAuth, requireAuth, signAppUserToken, signAuthToken } from '../middleware/auth.js';
import { OtpDeliveryError, sendRealOtp } from '../utils/otpSender.js';

export function createAuthRouter(db, { sendOtp = sendRealOtp } = {}) {
  const router = express.Router();

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many login attempts. Please wait and try again.' }
  });

  router.post('/login', loginLimiter, (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = db.prepare(
      'SELECT * FROM users WHERE LOWER(email) = LOWER(?) AND is_active = 1'
    ).get(String(email).trim());

    if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    db.prepare('UPDATE users SET last_login_at = ? WHERE user_id = ?').run(
      new Date().toISOString(),
      user.user_id
    );

    const token = signAuthToken(user);
    return res.json({
      token,
      user: {
        user_id: user.user_id,
        email: user.email,
        full_name: user.full_name,
        role: user.role
      }
    });
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  function formatAccount(account) {
    return {
      account_id: account.account_id,
      username: account.username,
      email: account.email || null,
      phone: account.phone || null,
      full_name: account.full_name
    };
  }

  function findAccountByIdentifier(identifier) {
    const clean = String(identifier || '').trim();
    if (!clean) return null;
    return db.prepare(`
      SELECT * FROM app_accounts
      WHERE is_active = 1
        AND (LOWER(username) = LOWER(?) OR LOWER(COALESCE(email, '')) = LOWER(?) OR COALESCE(phone, '') = ?)
      LIMIT 1
    `).get(clean, clean, clean);
  }

  router.post('/app-login', loginLimiter, (req, res) => {
    const { identifier, username, password } = req.body || {};
    const lookup = String(identifier || username || '').trim();
    if (!lookup || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const account = findAccountByIdentifier(lookup);
    if (!account || !bcrypt.compareSync(String(password), account.password_hash)) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    db.prepare('UPDATE app_accounts SET last_login_at = ? WHERE account_id = ?').run(
      new Date().toISOString(),
      account.account_id
    );

    const token = signAppUserToken(account);
    return res.json({ token, account: formatAccount(account) });
  });

  router.post('/register', loginLimiter, (req, res) => {
    const { username, fullName, contact, email, phone, password } = req.body || {};
    const cleanUsername = String(username || '').trim();
    const cleanPassword = String(password || '');
    const cleanContact = String(contact || '').trim();
    const cleanEmail = String(email || (cleanContact.includes('@') ? cleanContact : '')).trim() || null;
    const cleanPhone = String(phone || (!cleanContact.includes('@') ? cleanContact : '')).trim() || null;
    const cleanFullName = String(fullName || cleanUsername).trim();

    if (cleanUsername.length < 2 || !/^[a-zA-Z0-9._-]+$/.test(cleanUsername)) {
      return res.status(400).json({
        error: 'Username must be at least 2 characters (letters, numbers, dot, underscore, or hyphen).'
      });
    }
    if (cleanPassword.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existingUsername = db.prepare(
      'SELECT account_id FROM app_accounts WHERE LOWER(username) = LOWER(?)'
    ).get(cleanUsername);
    if (existingUsername) {
      return res.status(409).json({ error: 'That username is already registered.' });
    }

    if (cleanEmail) {
      const existingEmail = db.prepare(
        "SELECT account_id FROM app_accounts WHERE LOWER(COALESCE(email, '')) = LOWER(?)"
      ).get(cleanEmail);
      if (existingEmail) {
        return res.status(409).json({ error: 'That email is already registered.' });
      }
    }

    if (cleanPhone) {
      const existingPhone = db.prepare(
        "SELECT account_id FROM app_accounts WHERE COALESCE(phone, '') = ?"
      ).get(cleanPhone);
      if (existingPhone) {
        return res.status(409).json({ error: 'That phone number is already registered.' });
      }
    }

    const now = new Date().toISOString();
    const accountId = `acc-${crypto.randomUUID().slice(0, 12)}`;
    const hash = bcrypt.hashSync(cleanPassword, 10);

    db.prepare(`
      INSERT INTO app_accounts (
        account_id, username, email, phone, full_name, password_hash, is_active, created_at, last_login_at
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(accountId, cleanUsername, cleanEmail, cleanPhone, cleanFullName, hash, now, now);

    const created = db.prepare('SELECT * FROM app_accounts WHERE account_id = ?').get(accountId);
    const token = signAppUserToken(created);
    return res.status(201).json({ token, account: formatAccount(created) });
  });

  router.post('/otp/request', loginLimiter, async (req, res) => {
    const { identifier } = req.body || {};
    const clean = String(identifier || '').trim();
    if (!clean) {
      return res.status(400).json({ error: 'Enter your username, email, or phone number.' });
    }

    const account = findAccountByIdentifier(clean);
    if (!account) {
      return res.status(404).json({ error: 'Account not found. Please register as a new user first.' });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000).toISOString();
    const otpId = `otp-${crypto.randomUUID().slice(0, 12)}`;

    try {
      const delivery = await sendOtp({ account, identifier: clean, otp });
      db.prepare('UPDATE otp_codes SET used = 1 WHERE account_id = ? AND used = 0').run(account.account_id);
      db.prepare(`
        INSERT INTO otp_codes (otp_id, account_id, identifier, code_hash, expires_at, used, created_at)
        VALUES (?, ?, ?, ?, ?, 0, ?)
      `).run(otpId, account.account_id, clean, bcrypt.hashSync(otp, 8), expiresAt, now.toISOString());

      return res.json({
        message: `6-digit OTP sent to ${delivery.destination} via ${delivery.channel.toUpperCase()} (valid for 5 minutes).`,
        channel: delivery.channel,
        destination: delivery.destination,
        accountLabel: account.username,
        expiresInSeconds: 300
      });
    } catch (err) {
      if (err instanceof OtpDeliveryError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      console.error('OTP send failed:', err);
      return res.status(502).json({ error: 'Failed to send OTP. Please check OTP provider settings.' });
    }
  });

  router.post('/otp/verify', loginLimiter, (req, res) => {
    const { identifier, otp } = req.body || {};
    const cleanIdentifier = String(identifier || '').trim();
    const cleanOtp = String(otp || '').trim();

    if (!cleanIdentifier || !cleanOtp) {
      return res.status(400).json({ error: 'Username/contact and 6-digit OTP are required.' });
    }

    const account = findAccountByIdentifier(cleanIdentifier);
    if (!account) {
      return res.status(401).json({ error: 'Invalid account or OTP.' });
    }

    const nowIso = new Date().toISOString();
    const otpRow = db.prepare(`
      SELECT * FROM otp_codes
      WHERE account_id = ? AND used = 0 AND expires_at > ?
      ORDER BY created_at DESC
      LIMIT 1
    `).get(account.account_id, nowIso);

    if (!otpRow || !bcrypt.compareSync(cleanOtp, otpRow.code_hash)) {
      return res.status(401).json({ error: 'Invalid or expired OTP.' });
    }

    db.prepare('UPDATE otp_codes SET used = 1 WHERE otp_id = ?').run(otpRow.otp_id);
    db.prepare('UPDATE app_accounts SET last_login_at = ? WHERE account_id = ?').run(nowIso, account.account_id);

    const token = signAppUserToken(account);
    return res.json({ token, account: formatAccount(account) });
  });

  router.get('/app-me', requireAppAuth, (req, res) => {
    res.json({ account: req.appAccount });
  });

  return router;
}
