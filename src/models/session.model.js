import crypto from 'node:crypto';
import env from '../config/env.js';
import { query } from '../db/pool.js';

function hashSessionToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export async function createSession({
  userId,
  userAgent = null,
  ipAddress = null,
  ttlHours = env.session.ttlHours
}) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

  await query(
    `INSERT INTO sessions (id, user_id, user_agent, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [tokenHash, userId, userAgent, ipAddress, expiresAt]
  );

  return {
    token: rawToken,
    expiresAt
  };
}

export async function findValidSessionByToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') {
    return null;
  }
  const tokenHash = hashSessionToken(rawToken);

  const { rows } = await query(
    `SELECT
       s.id AS session_id,
       s.expires_at,
       s.created_at AS session_created_at,
       u.id,
       u.username,
       u.full_name,
       u.email,
       u.role,
       u.avatar_url,
       u.is_active
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.id = $1
       AND s.expires_at > NOW()
       AND u.is_active = TRUE`,
    [tokenHash]
  );

  const row = rows[0];
  if (!row) {
    return null;
  }

  await query('UPDATE sessions SET last_seen_at = NOW() WHERE id = $1', [tokenHash]);

  return {
    sessionId: row.session_id,
    expiresAt: row.expires_at,
    user: {
      id: row.id,
      username: row.username,
      full_name: row.full_name,
      email: row.email,
      role: row.role,
      avatar_url: row.avatar_url,
      is_active: row.is_active
    }
  };
}

export async function deleteSessionByToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') {
    return false;
  }
  const tokenHash = hashSessionToken(rawToken);
  const res = await query('DELETE FROM sessions WHERE id = $1', [tokenHash]);
  return res.rowCount > 0;
}

export async function deleteUserSessions(userId) {
  const res = await query('DELETE FROM sessions WHERE user_id = $1', [userId]);
  return res.rowCount;
}

export async function purgeExpiredSessions() {
  const res = await query('DELETE FROM sessions WHERE expires_at <= NOW()');
  return res.rowCount;
}

export default {
  createSession,
  findValidSessionByToken,
  deleteSessionByToken,
  deleteUserSessions,
  purgeExpiredSessions
};
