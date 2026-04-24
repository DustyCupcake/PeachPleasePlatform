import jwt from 'jsonwebtoken';
import { query } from './db.js';

export function verifyToken(req) {
  const authHeader = req.headers.authorization || req.headers.Authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) {
    const err = new Error('Missing authorization token');
    err.status = 401;
    throw err;
  }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (!payload.email) {
      const err = new Error('Token missing email claim');
      err.status = 401;
      throw err;
    }
    return { email: payload.email, sub: payload.sub };
  } catch {
    const err = new Error('Invalid or expired token');
    err.status = 401;
    throw err;
  }
}

export async function getUserByEmail(email) {
  const result = await query(
    'SELECT * FROM users WHERE email = $1 AND is_approved = true',
    [email.toLowerCase().trim()]
  );
  return result.rows[0] || null;
}

export function isAdmin(user) {
  return user?.is_admin === true;
}

export async function authenticateRequest(req) {
  const tokenPayload = verifyToken(req);
  const user = await getUserByEmail(tokenPayload.email);
  if (!user) {
    const err = new Error('User not found or not approved');
    err.status = 403;
    throw err;
  }
  return {
    email: user.email,
    sub: tokenPayload.sub,
    user,
    admin: isAdmin(user),
  };
}
