import env from '../config/env.js';
import userModel from '../models/user.model.js';
import sessionModel from '../models/session.model.js';
import { AppError } from '../middleware/error.middleware.js';
import { extractSessionToken } from '../middleware/auth.middleware.js';

const ALLOWED_ROLES = new Set(['admin', 'operator']);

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
        role: user.role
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
      throw new AppError('No puedes eliminar tu propio usuario con sesión activa.', 409, 'SELF_DELETE_FORBIDDEN');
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
  listUsers,
  createUser,
  updateUser,
  deleteUser
};
