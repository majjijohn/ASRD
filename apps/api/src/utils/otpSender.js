import nodemailer from 'nodemailer';
import { config } from '../config.js';

export class OtpDeliveryError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = 'OtpDeliveryError';
    this.statusCode = statusCode;
  }
}

export function maskDestination(channel, target) {
  const raw = String(target || '').trim();
  if (!raw) return '';
  if (channel === 'email' && raw.includes('@')) {
    const [local, domain] = raw.split('@');
    const prefix = local.slice(0, Math.min(2, local.length));
    return `${prefix}***@${domain}`;
  }
  const digits = raw.replace(/\s+/g, '');
  if (digits.length <= 4) return '****';
  return `${'*'.repeat(digits.length - 4)}${digits.slice(-4)}`;
}

function isSmtpConfigured() {
  return Boolean(config.smtp.host && config.smtp.user && config.smtp.pass);
}

function isTwilioConfigured() {
  return Boolean(
    config.sms.twilioAccountSid && config.sms.twilioAuthToken && config.sms.twilioFromNumber
  );
}

function isFast2SmsConfigured() {
  return Boolean(config.sms.fast2smsApiKey);
}

function isSmsConfigured() {
  return isTwilioConfigured() || isFast2SmsConfigured();
}

async function sendEmailOtp({ to, otp, username }) {
  const transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: {
      user: config.smtp.user,
      pass: config.smtp.pass
    }
  });

  const fromAddress = config.smtp.from || config.smtp.user;
  await transporter.sendMail({
    from: `"ASR Public Directory" <${fromAddress}>`,
    to,
    subject: 'Your ASR Public Directory Login OTP',
    text: `Hello ${username || 'User'},\n\nYour 6-digit login OTP is: ${otp}\n\nThis code is valid for 5 minutes. Do not share this code with anyone.\n\n— ASR Public Directory`,
    html: `
      <div style="font-family: system-ui, -apple-system, Segoe UI, sans-serif; max-width: 480px; margin: 0 auto; padding: 20px; border: 1px solid #d8e1ea; border-radius: 10px;">
        <h2 style="margin-top: 0; color: #0f3d5e;">ASR Public Directory</h2>
        <p>Hello <strong>${username || 'User'}</strong>,</p>
        <p>Use the following 6-digit OTP to sign in to your account:</p>
        <div style="font-size: 28px; font-weight: 700; letter-spacing: 6px; text-align: center; padding: 14px; background: #eef6fa; color: #092840; border-radius: 8px; margin: 16px 0;">
          ${otp}
        </div>
        <p style="color: #526477; font-size: 13px;">This OTP expires in 5 minutes. If you did not request this login, please ignore this email.</p>
      </div>
    `
  });
}

async function sendSmsOtp({ to, otp }) {
  const cleanPhone = String(to || '').replace(/\s+/g, '');
  if (isTwilioConfigured()) {
    const normalizedTo = cleanPhone.startsWith('+') ? cleanPhone : `+91${cleanPhone.replace(/^0+/, '')}`;
    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.sms.twilioAccountSid)}/Messages.json`;
    const authHeader = Buffer.from(
      `${config.sms.twilioAccountSid}:${config.sms.twilioAuthToken}`
    ).toString('base64');

    const body = new URLSearchParams({
      To: normalizedTo,
      From: config.sms.twilioFromNumber,
      Body: `Your ASR Public Directory login OTP is ${otp}. Valid for 5 minutes.`
    });

    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: body.toString()
    });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new OtpDeliveryError(`SMS gateway error: ${errText.slice(0, 180)}`, 502);
    }
    return;
  }

  if (isFast2SmsConfigured()) {
    const localDigits = cleanPhone.replace(/^\+?91/, '').replace(/\D/g, '');
    const resp = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: config.sms.fast2smsApiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        route: 'otp',
        variables_values: otp,
        numbers: localDigits
      })
    });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new OtpDeliveryError(`Fast2SMS error: ${errText.slice(0, 180)}`, 502);
    }
  }
}

/**
 * Send a real 6-digit OTP via Email (SMTP) or SMS (Twilio / Fast2SMS).
 * Never returns or logs a demo OTP.
 */
export async function sendRealOtp({ account, identifier, otp }) {
  const cleanIdentifier = String(identifier || '').trim();
  const prefersSms = Boolean(account.phone && cleanIdentifier === account.phone);

  if (prefersSms && isSmsConfigured()) {
    await sendSmsOtp({ to: account.phone, otp });
    return {
      channel: 'sms',
      destination: maskDestination('sms', account.phone)
    };
  }

  if (account.email && isSmtpConfigured()) {
    try {
      await sendEmailOtp({ to: account.email, otp, username: account.username });
    } catch (err) {
      throw new OtpDeliveryError(
        `Failed to send OTP email via SMTP: ${err.message || 'Check SMTP configuration.'}`,
        502
      );
    }
    return {
      channel: 'email',
      destination: maskDestination('email', account.email)
    };
  }

  if (account.phone && isSmsConfigured()) {
    await sendSmsOtp({ to: account.phone, otp });
    return {
      channel: 'sms',
      destination: maskDestination('sms', account.phone)
    };
  }

  if (!account.email && !account.phone) {
    throw new OtpDeliveryError(
      'No email or phone number is saved on this account. Register with a valid email or phone to receive real OTPs.',
      400
    );
  }

  if (account.email && !isSmtpConfigured()) {
    throw new OtpDeliveryError(
      'Real Email OTP is not configured yet. Set SMTP_HOST, SMTP_USER, and SMTP_PASS (e.g. Gmail App Password) in .env and restart the server.',
      503
    );
  }

  throw new OtpDeliveryError(
    'Real SMS OTP is not configured yet. Set TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN/TWILIO_FROM_NUMBER or FAST2SMS_API_KEY in .env and restart the server.',
    503
  );
}
