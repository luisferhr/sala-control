import crypto from 'node:crypto';
import { query } from '../db/pool.js';

const SCRYPT_KEY_LENGTH = 64;

export function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plainPassword), salt, SCRYPT_KEY_LENGTH).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plainPassword, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, originalHex] = parts;
  const derivedBuffer = crypto.scryptSync(String(plainPassword), salt, SCRYPT_KEY_LENGTH);
  const originalBuffer = Buffer.from(originalHex, 'hex');
  if (derivedBuffer.length !== originalBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(derivedBuffer, originalBuffer);
}

export async function findById(id) {
  const { rows } = await query(
    `SELECT id, username, full_name, email, role, avatar_url, is_active, created_at, updated_at
     FROM users
     WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
}

export async function findByIdWithPassword(id) {
  const { rows } = await query(
    `SELECT id, username, full_name, email, password_hash, role, avatar_url, is_active, created_at, updated_at
     FROM users
     WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
}

export async function findByUsernameWithPassword(username) {
  const { rows } = await query(
    `SELECT id, username, full_name, email, password_hash, role, avatar_url, is_active, created_at, updated_at
     FROM users
     WHERE LOWER(username) = LOWER($1)`,
    [username]
  );
  return rows[0] || null;
}

export async function listUsers({ search = '', role = '', isActive = null } = {}) {
  const conditions = [];
  const params = [];

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conditions.push(`(username ILIKE ${p} OR full_name ILIKE ${p} OR COALESCE(email, '') ILIKE ${p})`);
  }

  if (role && role.trim()) {
    params.push(role.trim());
    conditions.push(`role = $${params.length}`);
  }

  if (typeof isActive === 'boolean') {
    params.push(isActive);
    conditions.push(`is_active = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows } = await query(
    `SELECT id, username, full_name, email, role, avatar_url, is_active, created_at, updated_at
     FROM users
     ${whereClause}
     ORDER BY
       CASE role WHEN 'admin' THEN 1 ELSE 2 END,
       id ASC`,
    params
  );
  return rows;
}

export async function countActiveAdmins() {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS total
     FROM users
     WHERE role = 'admin' AND is_active = TRUE`
  );
  return rows[0]?.total ?? 0;
}

export async function createUser({
  username,
  fullName,
  email = null,
  password,
  role = 'operator',
  isActive = true
}) {
  const passwordHash = hashPassword(password);
  const { rows } = await query(
    `INSERT INTO users (username, full_name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, username, full_name, email, role, avatar_url, is_active, created_at, updated_at`,
    [username.trim(), fullName.trim(), email ? email.trim() : null, passwordHash, role, isActive]
  );
  return rows[0];
}

export async function updateUser(
  id,
  { username, fullName, email = null, role, isActive, password = null }
) {
  if (password && String(password).length > 0) {
    const passwordHash = hashPassword(password);
    const { rows } = await query(
      `UPDATE users
       SET
         username = $1,
         full_name = $2,
         email = $3,
         role = $4,
         is_active = $5,
         password_hash = $6,
         updated_at = NOW()
       WHERE id = $7
       RETURNING id, username, full_name, email, role, avatar_url, is_active, created_at, updated_at`,
      [
        username.trim(),
        fullName.trim(),
        email ? email.trim() : null,
        role,
        isActive,
        passwordHash,
        id
      ]
    );
    return rows[0] || null;
  }

  const { rows } = await query(
    `UPDATE users
     SET
       username = $1,
       full_name = $2,
       email = $3,
       role = $4,
       is_active = $5,
       updated_at = NOW()
     WHERE id = $6
     RETURNING id, username, full_name, email, role, avatar_url, is_active, created_at, updated_at`,
    [username.trim(), fullName.trim(), email ? email.trim() : null, role, isActive, id]
  );
  return rows[0] || null;
}

export async function updateProfile(id, { email = null, newPassword = null }) {
  if (newPassword && String(newPassword).length > 0) {
    const passwordHash = hashPassword(newPassword);
    const { rows } = await query(
      `UPDATE users
       SET
         email = $1,
         password_hash = $2,
         updated_at = NOW()
       WHERE id = $3
       RETURNING id, username, full_name, email, role, avatar_url, is_active, created_at, updated_at`,
      [email ? email.trim() : null, passwordHash, id]
    );
    return rows[0] || null;
  }

  const { rows } = await query(
    `UPDATE users
     SET
       email = $1,
       updated_at = NOW()
     WHERE id = $2
     RETURNING id, username, full_name, email, role, avatar_url, is_active, created_at, updated_at`,
    [email ? email.trim() : null, id]
  );
  return rows[0] || null;
}

export async function updateAvatar(id, avatarUrl) {
  const { rows } = await query(
    `UPDATE users
     SET avatar_url = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING id, username, full_name, email, role, avatar_url, is_active, created_at, updated_at`,
    [avatarUrl || null, id]
  );
  return rows[0] || null;
}

export async function deleteUser(id) {
  const { rows } = await query(
    `DELETE FROM users
     WHERE id = $1
     RETURNING id, username, full_name, role, avatar_url`,
    [id]
  );
  return rows[0] || null;
}

export default {
  hashPassword,
  verifyPassword,
  findById,
  findByIdWithPassword,
  findByUsernameWithPassword,
  listUsers,
  countActiveAdmins,
  createUser,
  updateUser,
  updateProfile,
  updateAvatar,
  deleteUser
};
