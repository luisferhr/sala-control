import env from '../config/env.js';
import sessionModel from '../models/session.model.js';
import { AppError } from './error.middleware.js';

export function extractSessionToken(req) {
  const cookieToken = req.cookies?.[env.session.cookieName];
  if (cookieToken && typeof cookieToken === 'string') {
    return cookieToken.trim();
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  return null;
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractSessionToken(req);
    if (!token) {
      return next(new AppError('Sesión no iniciada o expirada.', 401, 'UNAUTHORIZED'));
    }

    const session = await sessionModel.findValidSessionByToken(token);
    if (!session) {
      res.clearCookie(env.session.cookieName, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.session.cookieSecure,
        path: '/'
      });
      return next(new AppError('Sesión inválida o expirada. Inicia sesión nuevamente.', 401, 'SESSION_EXPIRED'));
    }

    req.user = session.user;
    req.sessionToken = token;
    req.sessionExpiresAt = session.expiresAt;
    return next();
  } catch (error) {
    return next(error);
  }
}

export default {
  extractSessionToken,
  requireAuth
};
