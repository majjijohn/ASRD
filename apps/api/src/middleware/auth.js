import jwt from 'jsonwebtoken';
import { config, ROLES } from '../config.js';

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.user_id,
      email: user.email,
      fullName: user.full_name,
      role: user.role
    },
    config.jwtSecret,
    { expiresIn: '12h' }
  );
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    if (!ROLES.includes(payload.role)) {
      return res.status(403).json({ error: 'Invalid role' });
    }
    req.user = payload;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

export function signAppUserToken(account) {
  return jwt.sign(
    {
      tokenType: 'app_user',
      sub: account.account_id,
      username: account.username,
      email: account.email || null,
      phone: account.phone || null,
      fullName: account.full_name
    },
    config.jwtSecret,
    { expiresIn: '24h' }
  );
}

export function requireAppAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    if (payload.tokenType !== 'app_user') {
      return res.status(403).json({ error: 'Invalid app session token' });
    }
    req.appAccount = payload;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}`
      });
    }
    return next();
  };
}
