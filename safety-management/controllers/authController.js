import bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { sequelize } from '../models/db.js';
const failures = new Map();

export function csrf(req, res) {
  if (!req.session.csrf) req.session.csrf = randomBytes(32).toString('hex');
  res.json({ token: req.session.csrf });
}

export async function login(req, res, next) {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) return res.status(400).json({ message: 'Enter a valid email and password.' });
    const key = `${req.ip}:${email}`;
    const entry = failures.get(key);
    if (entry && entry.until > Date.now() && entry.count >= 5) return res.status(429).json({ message: 'Too many attempts. Try again in 15 minutes.' });
    const u = await sequelize.query('SELECT id,name,email,password FROM users WHERE email=:email LIMIT 1', { replacements: { email }, type: QueryTypes.SELECT });
    const good = u[0] && await bcrypt.compare(password, u[0].password);
    if (!good) {
      const prior = entry?.until > Date.now() ? entry.count : 0;
      failures.set(key, { count: prior + 1, until: Date.now() + 15 * 60 * 1000 });
      return res.status(401).json({ message: 'Incorrect email or password.' });
    }
    const roles = await sequelize.query('SELECT r.role_name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=:id', { replacements: { id: u[0].id }, type: QueryTypes.SELECT });
    const names = roles.map(x => x.role_name);
    if (!names.some(r => ['Safety Officer', 'Site Supervisor', 'Worker', 'System Administrator'].includes(r))) return res.status(403).json({ message: 'Account has no Safety module access.' });
    failures.delete(key);
    req.session.regenerate(e => {
      if (e) return next(e);
      req.session.userId = u[0].id;
      req.session.csrf = randomBytes(32).toString('hex');
      req.session.save(err => err ? next(err) : res.json({ message: 'Login successful', redirect: '/safety' }));
    });
  } catch (e) { next(e); }
}

export function logout(req, res, next) {
  req.session.destroy(err => {
    if (err) return next(err);
    res.clearCookie('buildora.sid');
    res.json({ message: 'Signed out successfully' });
  });
}
