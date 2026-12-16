import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import env from '../config/env.js';
import userModel from '../models/user.model.js';
import sessionModel from '../models/session.model.js';
import { AppError } from '../middleware/error.middleware.js';
import { extractSessionToken } from '../middleware/auth.middleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_AVATARS_DIR = path.resolve(__dirname, '..', '..', 'public', 'uploads', 'avatars');

const ALLOWED_ROLES = new Set(['admin', 'operator']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};

function parsePositiveId(value, label = 'ID de usuario') {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(`${label} inválido.`, 400, 'INVALID_ID');
  }
  return parsed;
}

function getCookieOptions(expiresAt) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.session.cookieSecure,
    path: '/',
    expires: expiresAt
  };
}

async function deleteAvatarFile(avatarUrl) {
  if (!avatarUrl || typeof avatarUrl !== 'string' || !avatarUrl.startsWith('/uploads/avatars/')) {
    return;
  }
  const filename = path.basename(avatarUrl);
  const fullPath = path.join(UPLOADS_AVATARS_DIR, filename);
  try {
    await fs.unlink(fullPath);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.warn('[AVATAR] No se pudo eliminar foto de perfil anterior:', error.message);
    }
  }
}

async function saveAvatarBase64(userId, dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') {
    throw new AppError('Debes seleccionar una imagen válida.', 400, 'VALIDATION_ERROR');
  }

  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    throw new AppError(
      'Formato de imagen no soportado. Usa JPG, PNG o WEBP.',
      400,
      'INVALID_IMAGE_FORMAT'
    );
  }

  const mime = match[1].toLowerCase();
  const ext = MIME_TO_EXT[mime];
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');

  if (buffer.length === 0) {
    throw new AppError('La imagen está vacía.', 400, 'EMPTY_IMAGE');
  }
  if (buffer.length > MAX_AVATAR_BYTES) {
    throw new AppError('La imagen supera el máximo permitido (5 MB).', 400, 'IMAGE_TOO_LARGE');
  }

  await fs.mkdir(UPLOADS_AVATARS_DIR, { recursive: true });
  const filename = `user-${userId}-${Date.now()}.${ext}`;
  const fullPath = path.join(UPLOADS_AVATARS_DIR, filename);
  await fs.writeFile(fullPath, buffer);

  return `/uploads/avatars/${filename}`;
}

export async function login(req, res, next) {
  try {
    const { username, password } = req.body || {};

    if (!username || !String(username).trim() || !password || !String(password)) {
      throw new AppError('Debes ingresar usuario y contraseña.', 400, 'VALIDATION_ERROR');
    }

    const user = await userModel.findByUsernameWithPassword(String(username).trim());
    if (!user || !user.is_active) {
      throw new AppError('Credenciales inválidas o usuario inactivo.', 401, 'INVALID_CREDENTIALS');
    }

    const validPassword = userModel.verifyPassword(String(password), user.password_hash);
    if (!validPassword) {
      throw new AppError('Credenciales inválidas o usuario inactivo.', 401, 'INVALID_CREDENTIALS');
    }

    const session = await sessionModel.createSession({
      userId: user.id,
      userAgent: req.get('user-agent') || null,
      ipAddress: req.ip || null
    });

    res.cookie(env.session.cookieName, session.token, getCookieOptions(session.expiresAt));

    return res.status(200).json({
      user: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
        avatar_url: user.avatar_url
      },
      expiresAt: session.expiresAt
    });
  } catch (error) {
    return next(error);
  }
}

export async function logout(req, res, next) {
  try {
    const token = req.sessionToken || extractSessionToken(req);
    if (token) {
      await sessionModel.deleteSessionByToken(token);
    }

    res.clearCookie(env.session.cookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.session.cookieSecure,
      path: '/'
    });

    return res.status(200).json({ message: 'Sesión cerrada correctamente.' });
  } catch (error) {
    return next(error);
  }
}

export async function me(req, res) {
  return res.status(200).json({
    user: req.user,
    expiresAt: req.sessionExpiresAt
  });
}

export async function updateProfile(req, res, next) {
  try {
    const body = req.body || {};

    // Nombre y rol solo pueden ser modificados por un administrador desde gestión de usuarios
    if (
      (body.full_name !== undefined && String(body.full_name).trim() !== req.user.full_name) ||
      (body.role !== undefined && String(body.role).trim() !== req.user.role) ||
      (body.username !== undefined && String(body.username).trim() !== req.user.username)
    ) {
      throw new AppError(
        'Solo un administrador puede cambiar el nombre, usuario o rol.',
        403,
        'PROFILE_FIELD_FORBIDDEN'
      );
    }

    const rawEmail = body.email !== undefined ? String(body.email || '').trim() : req.user.email || '';
    if (rawEmail && !EMAIL_REGEX.test(rawEmail)) {
      throw new AppError('El formato del correo electrónico no es válido.', 400, 'VALIDATION_ERROR');
    }

    const currentPassword = String(body.current_password || '');
    const newPassword = String(body.new_password || '');
    const confirmPassword = body.confirm_password !== undefined ? String(body.confirm_password) : null;

    if (newPassword) {
      if (!currentPassword) {
        throw new AppError(
          'Debes ingresar tu contraseña actual para cambiar la clave.',
          400,
          'VALIDATION_ERROR'
        );
      }
      if (newPassword.length < 6) {
        throw new AppError(
          'La nueva contraseña debe tener al menos 6 caracteres.',
          400,
          'VALIDATION_ERROR'
        );
      }
      if (confirmPassword !== null && newPassword !== confirmPassword) {
        throw new AppError('La confirmación de la nueva contraseña no coincide.', 400, 'VALIDATION_ERROR');
      }

      const fullUser = await userModel.findByIdWithPassword(req.user.id);
      if (!fullUser || !userModel.verifyPassword(currentPassword, fullUser.password_hash)) {
        throw new AppError('La contraseña actual es incorrecta.', 400, 'INVALID_CURRENT_PASSWORD');
      }
    }

    const updated = await userModel.updateProfile(req.user.id, {
      email: rawEmail || null,
      newPassword: newPassword || null
    });

    return res.status(200).json({
      message: newPassword
        ? 'Perfil y contraseña actualizados correctamente.'
        : 'Perfil actualizado correctamente.',
      user: {
        id: updated.id,
        username: updated.username,
        full_name: updated.full_name,
        email: updated.email,
        role: updated.role,
        avatar_url: updated.avatar_url
      }
    });
  } catch (error) {
    return next(error);
  }
}

export async function uploadProfileAvatar(req, res, next) {
  try {
    const existing = await userModel.findById(req.user.id);
    if (!existing) {
      throw new AppError('Usuario no encontrado.', 404, 'NOT_FOUND');
    }

    const avatarUrl = await saveAvatarBase64(req.user.id, req.body?.dataUrl);
    await deleteAvatarFile(existing.avatar_url);
    const updated = await userModel.updateAvatar(req.user.id, avatarUrl);

    return res.status(200).json({
      message: 'Foto de perfil actualizada correctamente.',
      user: {
        id: updated.id,
        username: updated.username,
        full_name: updated.full_name,
        email: updated.email,
        role: updated.role,
        avatar_url: updated.avatar_url
      }
    });
  } catch (error) {
    return next(error);
  }
}

export async function deleteProfileAvatar(req, res, next) {
  try {
    const existing = await userModel.findById(req.user.id);
    if (!existing) {
      throw new AppError('Usuario no encontrado.', 404, 'NOT_FOUND');
    }

    await deleteAvatarFile(existing.avatar_url);
    const updated = await userModel.updateAvatar(req.user.id, null);

    return res.status(200).json({
      message: 'Foto de perfil eliminada.',
      user: {
        id: updated.id,
        username: updated.username,
        full_name: updated.full_name,
        email: updated.email,
        role: updated.role,
        avatar_url: updated.avatar_url
      }
    });
  } catch (error) {
    return next(error);
  }
}

export async function listUsers(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const role = typeof req.query.role === 'string' ? req.query.role : '';
    let isActive = null;

    if (role && !ALLOWED_ROLES.has(role)) {
      throw new AppError('Filtro de rol inválido.', 400, 'VALIDATION_ERROR');
    }

    if (req.query.is_active === 'true') {
      isActive = true;
    } else if (req.query.is_active === 'false') {
      isActive = false;
    }

    const users = await userModel.listUsers({ search, role, isActive });
    return res.status(200).json({ data: users });
  } catch (error) {
    return next(error);
  }
}

export async function createUser(req, res, next) {
  try {
    const {
      username,
      full_name,
      email = null,
      password,
      role = 'operator',
      is_active = true
    } = req.body || {};

    if (!username || String(username).trim().length < 3) {
      throw new AppError(
        'El nombre de usuario debe tener al menos 3 caracteres.',
        400,
        'VALIDATION_ERROR'
      );
    }
    if (!full_name || String(full_name).trim().length < 3) {
      throw new AppError('El nombre completo es obligatorio.', 400, 'VALIDATION_ERROR');
    }
    if (!password || String(password).length < 6) {
      throw new AppError('La contraseña debe tener al menos 6 caracteres.', 400, 'VALIDATION_ERROR');
    }
    if (!ALLOWED_ROLES.has(role)) {
      throw new AppError('El rol debe ser "admin" u "operator".', 400, 'VALIDATION_ERROR');
    }

    const created = await userModel.createUser({
      username: String(username),
      fullName: String(full_name),
      email: email && String(email).trim() ? String(email) : null,
      password: String(password),
      role,
      isActive: Boolean(is_active)
    });

    return res.status(201).json({ data: created });
  } catch (error) {
    return next(error);
  }
}

export async function updateUser(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const existing = await userModel.findById(id);
    if (!existing) {
      throw new AppError('Usuario no encontrado.', 404, 'NOT_FOUND');
    }

    const {
      username = existing.username,
      full_name = existing.full_name,
      email = existing.email,
      role = existing.role,
      is_active = existing.is_active,
      password = null
    } = req.body || {};

    if (!username || String(username).trim().length < 3) {
      throw new AppError(
        'El nombre de usuario debe tener al menos 3 caracteres.',
        400,
        'VALIDATION_ERROR'
      );
    }
    if (!full_name || String(full_name).trim().length < 3) {
      throw new AppError('El nombre completo es obligatorio.', 400, 'VALIDATION_ERROR');
    }
    if (!ALLOWED_ROLES.has(role)) {
      throw new AppError('El rol debe ser "admin" u "operator".', 400, 'VALIDATION_ERROR');
    }
    if (password && String(password).length < 6) {
      throw new AppError(
        'La nueva contraseña debe tener al menos 6 caracteres.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const nextActive = Boolean(is_active);
    const wasActiveAdmin = existing.role === 'admin' && existing.is_active;
    const remainsActiveAdmin = role === 'admin' && nextActive;

    if (wasActiveAdmin && !remainsActiveAdmin) {
      const activeAdmins = await userModel.countActiveAdmins();
      if (activeAdmins <= 1) {
        throw new AppError(
          'No puedes quitar el rol o desactivar al único administrador activo del sistema.',
          409,
          'LAST_ADMIN_PROTECTED'
        );
      }
    }

    const updated = await userModel.updateUser(id, {
      username: String(username),
      fullName: String(full_name),
      email: email && String(email).trim() ? String(email) : null,
      role,
      isActive: nextActive,
      password: password ? String(password) : null
    });

    if (!nextActive) {
      await sessionModel.deleteUserSessions(id);
    }

    return res.status(200).json({ data: updated });
  } catch (error) {
    return next(error);
  }
}

export async function deleteUser(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);

    if (req.user.id === id) {
      throw new AppError(
        'No puedes eliminar tu propio usuario con sesión activa.',
        409,
        'SELF_DELETE_FORBIDDEN'
      );
    }

    const existing = await userModel.findById(id);
    if (!existing) {
      throw new AppError('Usuario no encontrado.', 404, 'NOT_FOUND');
    }

    if (existing.role === 'admin' && existing.is_active) {
      const activeAdmins = await userModel.countActiveAdmins();
      if (activeAdmins <= 1) {
        throw new AppError(
          'No puedes eliminar al único administrador activo del sistema.',
          409,
          'LAST_ADMIN_PROTECTED'
        );
      }
    }

    const deleted = await userModel.deleteUser(id);
    await deleteAvatarFile(deleted?.avatar_url);

    return res.status(200).json({
      message: `Usuario "${deleted.username}" eliminado correctamente.`,
      data: deleted
    });
  } catch (error) {
    return next(error);
  }
}

export default {
  login,
  logout,
  me,
  updateProfile,
  uploadProfileAvatar,
  deleteProfileAvatar,
  listUsers,
  createUser,
  updateUser,
  deleteUser
};
