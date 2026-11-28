// Explicit opt-in integration suite. Uses and cleans up temporary fixtures only.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
if (!process.argv.includes('--integration')) throw Error('Use --integration to allow temporary test records in the configured database.');
const { default: app } = await import('../index.js');
const { User, Role, UserRole, sequelize } = await import('../models/userModel.js');
const { default: Worker } = await import('../models/workforce/Worker.js');
const { default: bcrypt } = await import('bcryptjs');
const { Op, QueryTypes } = await import('sequelize');
const { provisionInitialAdmin } = await import('../services/adminAccounts.js');
const prefix = 'admin-test-' + crypto.randomBytes(9).toString('hex');
const password = crypto.randomBytes(18).toString('hex') + '!';
const replacement = crypto.randomBytes(18).toString('hex') + '!';
const workerIds = [];
let server, count = 0;
const pass = text => { count++; console.log('PASS:', text); };
try {
  await assert.rejects(() => provisionInitialAdmin({ authorized: false }), e => e.status === 403);
  const initialCount = await UserRole.count({ include: undefined, where: { role_id: (await Role.findOne({ where: { role_name: 'System Administrator' } })).id } });
  if (initialCount === 0) {
    const originalTransaction = sequelize.transaction.bind(sequelize);
    const rollback = new Error('Intentional bootstrap test rollback');
    sequelize.transaction = async fn => originalTransaction(async transaction => {
      const result = await fn(transaction);
      const user = await User.findByPk(result.id, { transaction });
      assert.ok(await bcrypt.compare(password, user.password));
      assert.equal((await user.getRoles({ transaction }))[0].role_name, 'System Administrator');
      const [audit] = await sequelize.query("SELECT COUNT(*) AS total FROM audit_logs WHERE user_id=:id AND action='ADMIN_BOOTSTRAP'", { replacements: { id: user.id }, transaction, type: QueryTypes.SELECT });
      assert.equal(Number(audit.total), 1);
      throw rollback;
    });
    try {
      await assert.rejects(() => provisionInitialAdmin({ name: 'Temporary Bootstrap Test', email: prefix + '-bootstrap@example.test', password, confirmation: password, authorized: true }), e => e === rollback);
    } finally { sequelize.transaction = originalTransaction; }
    assert.equal(await User.count({ where: { email: prefix + '-bootstrap@example.test' } }), 0);
  }
  pass('Initial setup requires explicit authorization; first-admin transaction/audit checked with rollback and no persistent administrator');
  const roles = await Role.findAll();
  const role = name => { const r = roles.find(r => r.role_name === name); assert.ok(r); return r; };
  async function fixture(label, names) {
    const user = await User.create({ name: 'Temporary ' + label, email: `${prefix}-${label}@example.test`, password: await bcrypt.hash(password, 12) });
    for (const name of names) await UserRole.create({ user_id: user.id, role_id: role(name).id });
    return user;
  }
  const admin = await fixture('administrator', ['System Administrator']);
  const hr = await fixture('hr', ['HR Manager']);
  const supervisor = await fixture('supervisor', ['Site Supervisor']);
  const noRole = await fixture('no-role', []);
  await assert.rejects(() => provisionInitialAdmin({ name: 'Unauthorized second admin', email: prefix + '-second@example.test', password, confirmation: password, authorized: true }), e => e.status === 409);
  pass('Initial setup refuses a second administrator and cannot promote an existing account');
  for (let i = 0; i < 4; i++) {
    const w = await Worker.create({ worker_code: prefix.slice(0, 25) + '-' + i, first_name: 'Temporary', last_name: 'Admin Test', hire_date: '2026-01-01', employment_type: 'Daily', employment_status: 'Active' }); workerIds.push(w.id);
  }
  server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  async function client() {
    let cookie = '', csrf;
    const request = async (url, method = 'GET', data) => {
      const res = await fetch(base + url, { method, redirect: 'manual', headers: { Cookie: cookie, Accept: 'application/json', ...(data ? { 'Content-Type': 'application/json' } : {}) }, ...(data ? { body: JSON.stringify(data) } : {}) });
      if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
      const text = await res.text(); return { status: res.status, location: res.headers.get('location'), text, json: res.headers.get('content-type')?.includes('application/json') ? JSON.parse(text) : null };
    };
    csrf = (await request('/login')).text.match(/name="_csrf" value="([a-f0-9]{64})"/)[1];
    return { request, get csrf() { return csrf; }, async login(email, expected, pw = password) {
      const result = await request('/login', 'POST', { email, password: pw, _csrf: csrf }); assert.equal(result.status, 302); assert.equal(result.location, expected);
      const dashboard = await request(expected); assert.equal(dashboard.status, 200); csrf = dashboard.text.match(/id="csrf"[^>]*value="([a-f0-9]{64})"/)[1];
    } };
  }
  const adminClient = await client(); await adminClient.login(admin.email, '/admin');
  const hrClient = await client(); await hrClient.login(hr.email, '/workforce/hr-manager');
  const supervisorClient = await client(); await supervisorClient.login(supervisor.email, '/workforce/site-supervisor');
  const anonymous = await client();
  const write = (url, body, method = 'POST', actor = adminClient) => actor.request('/admin/api/' + url, method, { ...body, current_password: password, _csrf: actor.csrf });
  const accountBody = (label, role_name, worker_id) => ({ name: 'Temporary ' + label, email: `${prefix}-${label}@example.test`, password, password_confirmation: password, role_name, ...(worker_id ? { worker_id } : {}) });
  assert.equal((await anonymous.request('/admin/api/users')).status, 401);
  for (const actor of [hrClient, supervisorClient]) {
    assert.equal((await actor.request('/admin')).status, 403);
    assert.equal((await write('users', accountBody('forbidden', 'Worker'), 'POST', actor)).status, 403);
  }
  assert.equal((await adminClient.request('/admin/api/users', 'POST', { ...accountBody('csrf', 'Worker'), current_password: password, _csrf: '0'.repeat(64) })).status, 403);
  assert.equal((await adminClient.request('/admin/api/users', 'POST', { ...accountBody('reauth', 'Worker'), current_password: 'wrong', _csrf: adminClient.csrf })).status, 403);
  assert.equal((await write('users', accountBody('escalation', 'System Administrator'))).status, 403);
  pass('Admin login/redirect, session authorization, HR/Supervisor rejection, CSRF, reauthentication and Admin-role escalation prevention');
  const workersBefore = await Worker.count();
  const created = await write('users', accountBody('linked-worker', 'Worker', workerIds[0])); assert.equal(created.status, 201);
  const linkedUser = await User.findOne({ where: { email: accountBody('linked-worker').email } });
  assert.equal((await Worker.findByPk(workerIds[0])).user_id, linkedUser.id);
  assert.equal(await Worker.count(), workersBefore);
  assert.deepEqual((await linkedUser.getRoles()).map(r => r.role_name), ['Worker']);
  assert.ok(await bcrypt.compare(password, linkedUser.password));
  assert.ok(!created.text.includes(password) && !created.text.includes('"password"'));
  for (const roleName of ['HR Manager', 'Site Supervisor']) assert.equal((await write('users', accountBody(roleName === 'HR Manager' ? 'created-hr' : 'created-supervisor', roleName))).status, 201);
  assert.equal((await write('users', accountBody('linked-worker', 'Worker'))).status, 409);
  assert.equal((await write('users', accountBody('duplicate-profile', 'Worker', workerIds[0]))).status, 409);
  assert.equal(await User.count({ where: { email: accountBody('duplicate-profile').email } }), 0);
  pass('Create all three Workforce roles, bcrypt, no password disclosure, atomic profile link, duplicate prevention and rollback');
  const unlinkedResult = await write('users', accountBody('unlinked-worker', 'Worker')); assert.equal(unlinkedResult.status, 201);
  const unlinkedId = unlinkedResult.json.data.id;
  assert.equal((await write(`workers/${workerIds[1]}/link`, { user_id: unlinkedId })).status, 200);
  assert.equal((await write(`workers/${workerIds[2]}/link`, { user_id: unlinkedId })).status, 409);
  assert.equal((await write(`workers/${workerIds[0]}/link`, { user_id: unlinkedId })).status, 409);
  assert.equal((await write(`workers/${workerIds[2]}/link`, { user_id: hr.id })).status, 409);
  assert.equal((await write(`users/${linkedUser.id}`, { name: linkedUser.name, email: linkedUser.email, role_name: 'HR Manager' }, 'PUT')).status, 409);
  assert.equal((await write(`users/${admin.id}/password`, { password: replacement, password_confirmation: replacement })).status, 403);
  assert.equal((await write(`users/${admin.id}`, { name: 'Forbidden', email: admin.email, role_name: 'Worker' }, 'PUT')).status, 403);
  pass('Existing account linking, one-profile-per-user, no link overwrites, linked Worker-role preservation and shared-admin protection');
  const oldWorker = await client(); await oldWorker.login(linkedUser.email, '/workforce/worker');
  assert.equal((await oldWorker.request('/workforce/api/me/profile')).json.data.profile.id, workerIds[0]);
  assert.equal((await oldWorker.request('/workforce/api/me/attendance?worker_id=' + workerIds[1])).status, 400);
  assert.equal((await oldWorker.request('/workforce/api/me/attendance', 'POST', { _csrf: oldWorker.csrf })).status, 405);
  assert.equal((await oldWorker.request('/admin/api/users')).status, 403);
  assert.equal((await write(`users/${linkedUser.id}/password`, { password: replacement, password_confirmation: replacement })).status, 200);
  assert.equal((await oldWorker.request('/workforce/api/me/profile')).status, 401);
  const newWorker = await client(); await newWorker.login(linkedUser.email, '/workforce/worker', replacement);
  const invalidOld = await client(); assert.equal((await invalidOld.request('/login', 'POST', { email: linkedUser.email, password, _csrf: invalidOld.csrf })).status, 401);
  pass('Worker login/profile isolation/read-only access, password reset, old-password rejection and existing-session sign-out');
  const hrCreated = await User.findOne({ where: { email: accountBody('created-hr').email } });
  assert.equal((await write(`users/${hrCreated.id}`, { name: 'Updated Workforce User', email: hrCreated.email, role_name: 'Site Supervisor' }, 'PUT')).status, 200);
  assert.deepEqual((await hrCreated.getRoles()).map(r => r.role_name), ['Site Supervisor']);
  const stats = await adminClient.request('/admin/api/stats'); assert.equal(Number(stats.json.data.users), await User.count()); assert.equal(stats.json.data.accountStatusSupported, false);
  const activity = await adminClient.request('/admin/api/activity?search=PASSWORD_RESET'); assert.equal(activity.status, 200); assert.ok(activity.json.data.some(a => a.record_id === linkedUser.id)); assert.ok(!activity.text.includes(password) && !activity.text.includes(replacement));
  for (const url of ['users?search=' + prefix, 'workers?search=' + prefix.slice(0, 25), 'roles', 'available-worker-users', 'activity']) assert.equal((await adminClient.request('/admin/api/' + url)).status, 200);
  assert.equal((await anonymous.request('/register', 'POST', {})).status, 404);
  pass('Role updates, real statistics, all read endpoints, existing audit entries without secrets, and disabled public registration');
  assert.equal((await write(`users/${noRole.id}`, { name: noRole.name, email: noRole.email, role_name: 'Worker' }, 'PUT')).status, 200);
  assert.deepEqual((await noRole.getRoles()).map(r => r.role_name), ['Worker']);
  pass('Administrator can repair an existing account with no roles by assigning an allowed Workforce role');
} finally {
  if (server) await new Promise(resolve => server.close(resolve));
  try {
    await sequelize.transaction(async transaction => {
      const users = await User.findAll({ where: { email: { [Op.like]: `${prefix}%@example.test` } }, attributes: ['id'], transaction });
      const ids = users.map(u => u.id);
      if (ids.length) await sequelize.query("DELETE FROM audit_logs WHERE module_name='Workforce Administration' AND user_id IN (:ids)", { replacements: { ids }, transaction });
      if (workerIds.length) await Worker.destroy({ where: { id: workerIds }, transaction });
      if (ids.length) { await UserRole.destroy({ where: { user_id: ids }, transaction }); await User.destroy({ where: { id: ids }, transaction }); }
    });
    console.log('Temporary accounts, profiles, role assignments and test audit entries cleaned up.');
  } finally { await sequelize.close(); }
}
console.log(`${count} Admin integration test groups passed.`);
