import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import app from '../index.js';
import { User } from '../models/userModel.js';
import { sequelize, isDatabaseUnavailable } from '../models/db.js';

// No database writes or connections: inject model failures to exercise the
// real session, CSRF, login rendering, and global error-handling paths.
const originalFindOne = User.findOne;
const originalFindByPk = User.findByPk;
const outage = Object.assign(new Error('Internal database diagnostic'), { original: { code: 'ETIMEDOUT' } });
let server;
try {
  assert.ok(isDatabaseUnavailable(outage));
  assert.ok(isDatabaseUnavailable({ name: 'SequelizeConnectionAcquireTimeoutError' }));
  assert.ok(isDatabaseUnavailable({ parent: { code: 'ECONNREFUSED' } }));
  assert.ok(!isDatabaseUnavailable(new Error('Other failure')));
  server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  async function request(url, data) {
    const res = await fetch(base + url, { redirect: 'manual', method: data ? 'POST' : 'GET', headers: { Cookie: cookie, Accept: url.includes('/api/') ? 'application/json' : 'text/html', ...(data ? { 'Content-Type': 'application/json' } : {}) }, ...(data ? { body: JSON.stringify(data) } : {}) });
    if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    return { status: res.status, retry: res.headers.get('retry-after'), location: res.headers.get('location'), text: await res.text() };
  }
  const login = await request('/login');
  const csrf = login.text.match(/name="_csrf" value="([a-f0-9]{64})"/)[1];
  User.findOne = async () => { throw outage; };
  const unavailable = await request('/login', { email: 'test@example.test', password: 'not-logged-or-returned', _csrf: csrf });
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.retry, '15');
  assert.ok(unavailable.text.includes('database server is currently unavailable'));
  assert.ok(unavailable.text.includes('value="test@example.test"'));
  assert.ok(!unavailable.text.includes('Internal database diagnostic'));
  assert.ok(!unavailable.text.includes('not-logged-or-returned'));
  User.findOne = async () => null;
  assert.equal((await request('/login', { email: 'test@example.test', password: 'invalid', _csrf: csrf })).status, 401);
  assert.equal((await request('/login', { email: 'test@example.test', password: 'invalid', _csrf: '0'.repeat(64) })).status, 303);
  const password = crypto.randomBytes(16).toString('hex');
  const hash = await bcrypt.hash(password, 4);
  User.findOne = async () => ({ id: 987654321, email: 'test@example.test', password: hash, roles: [{ role_name: 'Worker' }] });
  const success = await request('/login', { email: 'test@example.test', password, _csrf: csrf });
  assert.equal(success.status, 302);
  assert.equal(success.location, '/workforce/worker');
  User.findByPk = async () => { throw outage; };
  const api = await request('/workforce/api/me/profile');
  assert.equal(api.status, 503);
  assert.equal(JSON.parse(api.text).code, 'DATABASE_UNAVAILABLE');
  assert.ok(!api.text.includes('Internal database diagnostic'));
  console.log('PASS: Database outage classification, login 503 and safe retry, retained email, hidden diagnostics/password, unchanged invalid-password/CSRF behavior, normal login redirect, and authenticated API 503. No database writes.');
} finally {
  User.findOne = originalFindOne;
  User.findByPk = originalFindByPk;
  if (server) await new Promise(resolve => server.close(resolve));
  await sequelize.close();
}
