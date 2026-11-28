// Explicit opt-in integration test. Uses temporary records, existing roles and
// permissions, and an ephemeral HTTP server. Never changes schema or grants.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

if (!process.argv.includes('--integration')) {
  throw new Error('Run with --integration to test against the configured database using temporary records.');
}

const { default: app } = await import('../index.js');
const { User, Role, UserRole, sequelize } = await import('../models/userModel.js');
const { default: Worker } = await import('../models/workforce/Worker.js');
const { default: WorkSchedule } = await import('../models/workforce/WorkSchedule.js');
const { default: bcrypt } = await import('bcryptjs');
const { Op, QueryTypes } = await import('sequelize');
const prefix = 'account-test-' + crypto.randomBytes(10).toString('hex');
const password = crypto.randomBytes(18).toString('hex') + '!';
const workerIds = [];
let server;
let passed = 0;
const check = label => { passed++; console.log('PASS:', label); };

try {
  const [adminGrant] = await sequelize.query(
    `SELECT r.id FROM roles r JOIN role_permissions rp ON rp.role_id=r.id
     JOIN permissions p ON p.id=rp.permission_id
     WHERE r.role_name='System Administrator' AND p.permission_name='users.manage'`,
    { type: QueryTypes.SELECT }
  );
  assert.ok(adminGrant, 'System Administrator must already hold users.manage; no grants will be added.');
  const roles = await Role.findAll({ raw: true });
  const roleId = name => { const role = roles.find(r => r.role_name === name); assert.ok(role); return role.id; };
  const fixture = async (label, names) => {
    const email = `${prefix}-${label}@example.test`;
    const user = await User.create({ name: 'Temporary account test', email, password: await bcrypt.hash(password, 12) });
    for (const name of names) await UserRole.create({ user_id: user.id, role_id: roleId(name) });
    return { id: user.id, email };
  };
  const admin = await fixture('admin', ['HR Manager', 'System Administrator']);
  const hr = await fixture('hr', ['HR Manager']);
  const supervisor = await fixture('supervisor', ['Site Supervisor']);
  const unlinked = await fixture('unlinked', ['Worker']);
  for (let i = 0; i < 4; i++) {
    const w = await Worker.create({ worker_code: prefix.slice(0, 24) + '-' + i, first_name: 'Temporary', last_name: 'Account Test', hire_date: '2026-01-01', employment_type: 'Daily', employment_status: 'Active' });
    workerIds.push(w.id);
  }
  server = await new Promise(resolve => {
    const http = app.listen(0, '127.0.0.1', () => resolve(http));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  async function client() {
    let cookie = '';
    const request = async (path, method = 'GET', data) => {
      const response = await fetch(base + path, {
        method, redirect: 'manual', headers: { Accept: 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}) },
        ...(data ? { body: JSON.stringify(data) } : {})
      });
      const setCookie = response.headers.get('set-cookie');
      if (setCookie) cookie = setCookie.split(';')[0];
      const text = await response.text();
      const json = response.headers.get('content-type')?.includes('application/json') ? JSON.parse(text) : null;
      return { status: response.status, location: response.headers.get('location'), text, json };
    };
    const loginPage = await request('/login');
    let csrf = loginPage.text.match(/name="_csrf" value="([a-f0-9]{64})"/)?.[1];
    assert.ok(csrf, 'Login page must contain a saved session CSRF token.');
    return {
      request,
      get csrf() { return csrf; },
      async login(email, expected) {
        const result = await request('/login', 'POST', { email, password, _csrf: csrf });
        assert.equal(result.status, 302);
        assert.equal(result.location, expected);
        const dashboard = await request(expected);
        assert.equal(dashboard.status, 200);
        csrf = dashboard.text.match(/(?:id="csrf"|name="_csrf")[^>]*value="([a-f0-9]{64})"/)?.[1];
        assert.ok(csrf, 'Dashboard must provide the new authenticated session CSRF token.');
      }
    };
  }
  const adminClient = await client(); await adminClient.login(admin.email, '/admin');
  const hrClient = await client(); await hrClient.login(hr.email, '/workforce/hr-manager');
  const supervisorClient = await client(); await supervisorClient.login(supervisor.email, '/workforce/site-supervisor');
  const body = email => ({ email, password, password_confirmation: password });
  const endpoint = id => `/workforce/api/workers/${id}/account`;
  const create = (c, id, email) => c.request(endpoint(id), 'POST', { ...body(email), _csrf: c.csrf });
  const primaryEmail = `${prefix}-primary@example.test`;
  const anonymous = await client();
  assert.equal((await create(anonymous, workerIds[0], primaryEmail)).status, 302);
  assert.equal((await create(hrClient, workerIds[0], primaryEmail)).status, 403);
  assert.equal((await create(supervisorClient, workerIds[0], primaryEmail)).status, 403);
  assert.equal((await adminClient.request(endpoint(workerIds[0]), 'POST', { ...body(primaryEmail), _csrf: '0'.repeat(64) })).status, 403);
  check('Unauthenticated, HR-only, Supervisor, and invalid-CSRF creation rejected');

  for (const invalid of [
    { ...body('not-an-email') },
    { ...body(primaryEmail), password: 'short', password_confirmation: 'short' },
    { ...body(primaryEmail), password_confirmation: 'different' },
    { ...body(primaryEmail), role: 'HR Manager' },
    { ...body(primaryEmail), password: '界'.repeat(25), password_confirmation: '界'.repeat(25) }
  ]) assert.equal((await adminClient.request(endpoint(workerIds[0]), 'POST', { ...invalid, _csrf: adminClient.csrf })).status, 400);
  check('Email, password length/byte limit, confirmation, and role-injection validation');

  const before = await Worker.count();
  const created = await create(adminClient, workerIds[0], primaryEmail.toUpperCase());
  assert.equal(created.status, 201);
  assert.equal(await Worker.count(), before);
  assert.ok(!created.text.includes(password) && !created.text.includes('"password"'));
  const user = await User.findOne({ where: { email: primaryEmail } });
  assert.ok(user && user.password !== password && await bcrypt.compare(password, user.password));
  const linked = await Worker.findByPk(workerIds[0]);
  assert.equal(linked.user_id, user.id);
  const assignedRoles = await user.getRoles();
  assert.deepEqual(assignedRoles.map(r => r.role_name), ['Worker']);
  check('Bcrypt account creation, Worker-only role, profile linking, no extra profile or response secret');

  assert.equal((await create(adminClient, workerIds[0], `${prefix}-duplicate@example.test`)).status, 409);
  assert.equal((await create(adminClient, workerIds[1], primaryEmail)).status, 409);
  assert.equal((await Worker.findByPk(workerIds[1])).user_id, null);
  check('Duplicate email and duplicate worker link rejected without overwrites');

  const raceEmail = `${prefix}-race@example.test`;
  const race = await Promise.all(workerIds.slice(2).map(id => create(adminClient, id, raceEmail)));
  assert.deepEqual(race.map(r => r.status).sort(), [201, 409]);
  assert.equal(await User.count({ where: { email: raceEmail } }), 1);
  check('Concurrent duplicate email creates exactly one account and rolls back the loser');

  const linkEmails = ['link-a', 'link-b'].map(label => `${prefix}-${label}@example.test`);
  const linkRace = await Promise.all(linkEmails.map(email => create(adminClient, workerIds[1], email)));
  assert.deepEqual(linkRace.map(r => r.status).sort(), [201, 409]);
  assert.equal(await User.count({ where: { email: linkEmails } }), 1);
  check('Concurrent requests for one worker create only one link and no orphan account');

  const workerClient = await client(); await workerClient.login(primaryEmail, '/workforce/worker');
  const profile = await workerClient.request('/workforce/api/me/profile');
  assert.equal(profile.json.data.profile.id, workerIds[0]);
  await WorkSchedule.bulkCreate(workerIds.slice(0, 2).map((id, i) => ({ worker_id: id, work_date: '2026-01-02', start_time: '08:00:00', end_time: '17:00:00', shift_type: 'Morning', schedule_status: 'Scheduled', notes: `${prefix}-${i}` })));
  const schedules = await workerClient.request('/workforce/api/me/schedules');
  assert.equal(schedules.json.data.length, 1);
  assert.equal(schedules.json.data[0].notes, `${prefix}-0`);
  for (const path of ['dashboard', 'attendance', 'assignments', 'tasks', 'skills', 'qualifications', 'notifications']) {
    assert.equal((await workerClient.request('/workforce/api/me/' + path)).status, 200);
  }
  assert.equal((await workerClient.request('/workforce/api/me/schedules?worker_id=' + workerIds[1])).status, 400);
  assert.equal((await workerClient.request('/workforce/api/me/attendance', 'POST', { _csrf: workerClient.csrf })).status, 405);
  assert.equal((await create(workerClient, workerIds[1], `${prefix}-forbidden@example.test`)).status, 403);
  assert.equal((await workerClient.request('/workforce/api/workers')).status, 403);
  check('Real login redirects to Worker dashboard; personal records isolated; Worker remains read-only');

  const unlinkedClient = await client(); await unlinkedClient.login(unlinked.email, '/workforce/worker');
  const missing = await unlinkedClient.request('/workforce/api/me/dashboard');
  assert.equal(missing.status, 409); assert.equal(missing.json.code, 'PROFILE_NOT_LINKED');
  assert.equal((await anonymous.request('/register', 'POST', {})).status, 404);
  const list = await hrClient.request('/workforce/api/workers?search=' + prefix.slice(0, 24));
  assert.equal(list.json.capabilities.createWorkerAccount, false);
  assert.equal(list.json.data.find(w => w.id === workerIds[0]).account_linked, true);
  const adminList = await adminClient.request('/workforce/api/workers');
  assert.equal(adminList.json.capabilities.createWorkerAccount, true);
  check('Missing-profile error, disabled registration, linked status, and permission-based UI capability');

} finally {
  if (server) await new Promise(resolve => server.close(resolve));
  try {
    await sequelize.transaction(async transaction => {
      const users = await User.findAll({ where: { email: { [Op.like]: `${prefix}%@example.test` } }, attributes: ['id'], transaction });
      const ids = users.map(u => u.id);
      if (ids.length) await sequelize.query("DELETE FROM audit_logs WHERE module_name='Workforce Administration' AND user_id IN (:ids)", { replacements: { ids }, transaction });
      if (workerIds.length) {
        await WorkSchedule.destroy({ where: { worker_id: workerIds }, transaction });
        await Worker.destroy({ where: { id: workerIds }, transaction });
      }
      if (ids.length) {
        await UserRole.destroy({ where: { user_id: ids }, transaction });
        await User.destroy({ where: { id: ids }, transaction });
      }
    });
    console.log('Temporary accounts, links, roles, profiles, and schedules cleaned up.');
  } finally { await sequelize.close(); }
}
console.log(`${passed} integration test groups passed.`);
