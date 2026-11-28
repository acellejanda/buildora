import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { manilaNow, to24Hour, to12Hour, formatClock, formatManilaTime, validCalendarDate, validateWorkTimes } from '../public/js/date-time.js';

assert.equal(to24Hour('12', '00', 'AM'), '00:00');
assert.equal(to24Hour('12', '00', 'PM'), '12:00');
assert.equal(to24Hour('01', '05', 'PM'), '13:05');
assert.equal(to24Hour('00', '05', 'AM'), '');
assert.equal(to24Hour('13', '00', 'PM'), '');
assert.equal(to24Hour('01', '60', 'AM'), '');
assert.equal(to24Hour('', '00', 'AM'), '');
for (let h = 0; h < 24; h++) for (let m = 0; m < 60; m++) {
  const value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const p = to12Hour(value);
  assert.equal(to24Hour(p.hour, p.minute, p.period), value);
}
assert.equal(formatClock('00:00:00'), '12:00 AM');
assert.equal(formatClock('12:00:00'), '12:00 PM');
assert.equal(formatClock('23:59:00'), '11:59 PM');
assert.equal(formatManilaTime('2026-01-14T16:05:00.000Z'), '12:05 AM');
assert.equal(formatManilaTime('2026-01-15 08:05:00'), '8:05 AM');
assert.deepEqual(manilaNow(new Date('2026-01-14T16:05:00Z')), { date: '2026-01-15', time: '00:05' });
assert.ok(validCalendarDate('2028-02-29'));
assert.ok(!validCalendarDate('2026-02-29'));
assert.ok(!validCalendarDate('2026-04-31'));
assert.throws(() => validateWorkTimes({ time_in: '17:00', time_out: '08:00' }, 'attendance'));
assert.throws(() => validateWorkTimes({ start_time: '22:00', end_time: '06:00', shift_type: 'Morning' }, 'schedule'));
assert.throws(() => validateWorkTimes({ start_time: '', end_time: '06:00', shift_type: 'Night' }, 'schedule'));
assert.doesNotThrow(() => validateWorkTimes({ start_time: '22:00', end_time: '06:00', shift_type: 'Night' }, 'schedule'));
console.log('PASS: all 1,440 minute conversions, midnight/noon, Manila date boundary, calendar and shift validation.');

// Run actual controller validation with in-memory persistence doubles when a
// database is unavailable. This checks payload handling, not MySQL persistence.
if (process.argv.includes('--controllers')) {
  const { createAttendance } = await import('../controllers/workforce/attendanceController.js');
  const { schedules } = await import('../controllers/workforce/scheduleController.js');
  const { default: Worker } = await import('../models/workforce/Worker.js');
  const { default: Attendance } = await import('../models/workforce/Attendance.js');
  const { default: WorkSchedule } = await import('../models/workforce/WorkSchedule.js');
  const { sequelize } = await import('../models/db.js');
  const restore = [];
  const stub = (object, key, replacement) => { const original = object[key]; restore.push(() => { object[key] = original; }); object[key] = replacement; };
  const response = () => ({ code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
  try {
    stub(Worker, 'findByPk', async () => ({ id: 1, employment_status: 'Active' }));
    stub(Attendance, 'findOne', async () => null);
    stub(Attendance, 'create', async data => data);
    const body = { worker_id: 1, attendance_date: '2026-01-15', attendance_status: 'Present', time_in: '2026-01-15T08:05', time_out: '2026-01-15T17:35' };
    const res = response(); await createAttendance({ body }, res);
    assert.equal(res.code, 201);
    assert.equal(res.body.data.time_in.toISOString(), '2026-01-15T00:05:00.000Z');
    assert.equal(res.body.data.time_out.toISOString(), '2026-01-15T09:35:00.000Z');
    assert.equal(res.body.data.attendance_date, '2026-01-15');
    assert.equal(res.body.data.total_work_hours, 9.5);
    const bad = response(); await createAttendance({ body: { ...body, time_out: '2026-01-15T07:00' } }, bad); assert.equal(bad.code, 400);
    stub(sequelize, 'transaction', async fn => fn({ LOCK: { UPDATE: 'UPDATE' } }));
    stub(WorkSchedule, 'findAll', async () => []);
    stub(WorkSchedule, 'create', async data => data);
    const night = response();
    await schedules.save({ body: { worker_id: 1, work_date: '2026-01-15', start_time: '22:30', end_time: '06:15', shift_type: 'Night', schedule_status: 'Scheduled' }, params: {} }, night);
    assert.equal(night.code, 201);
    assert.equal(night.body.data.work_date, '2026-01-15');
    assert.equal(night.body.data.start_time, '22:30:00');
    assert.equal(night.body.data.end_time, '06:15:00');
    const reversed = response();
    await schedules.save({ body: { worker_id: 1, work_date: '2026-01-15', start_time: '22:30', end_time: '06:15', shift_type: 'Morning', schedule_status: 'Scheduled' }, params: {} }, reversed);
    assert.equal(reversed.code, 400);
    console.log('PASS: Actual attendance/schedule controllers with persistence doubles: explicit Manila timestamps, hours, date/time payloads, and overnight rules.');
  } finally { restore.reverse().forEach(fn => fn()); await sequelize.close(); }
}

// Exercise the actual picker module in a headless browser without external CDNs.
if (process.argv.includes('--browser')) {
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/css/date-time.css"></head><body>
    <form id="form" style="width:280px"><label>Work date<input type="date" name="work_date" required></label><label>Start time<input type="time" name="start_time" required></label><button type="submit">Save</button></form><output id="result">RUNNING</output>
    <script type="module">
      import {initDateTimePickers,syncDateTimePickers,manilaNow} from '/js/date-time.js';
      const assert=(test,message)=>{if(!test)throw Error(message);};
      try {
        initDateTimePickers();
        const form=document.getElementById('form'),date=form.elements.work_date,time=form.elements.start_time;
        assert(form.querySelector('.dt-calendar svg'),'Calendar icon');
        assert(form.querySelector('.dt-time svg'),'Clock icon');
        assert(!form.checkValidity(),'Missing required selection');
        const choose=(values)=>{form.querySelectorAll('.dt-time select').forEach((s,i)=>{s.value=values[i];s.dispatchEvent(new Event('change',{bubbles:true}));});};
        choose(['12','00','AM']);assert(time.value==='00:00','Midnight conversion');
        choose(['12','00','PM']);assert(time.value==='12:00','Noon conversion');
        choose(['01','05','PM']);assert(time.value==='13:05','Afternoon conversion');
        form.querySelector('.dt-date .dt-shortcut').click();assert(date.value===manilaNow().date,'Today uses Manila');
        form.querySelector('.dt-calendar').click();await new Promise(r=>setTimeout(r,30));
        const calendar=form.querySelector('.dt-calendar-panel');assert(calendar.matches(':popover-open'),'Calendar opens');
        const month=calendar.querySelector('select'),year=calendar.querySelector('input');
        year.value='2028';year.dispatchEvent(new Event('change'));month.value='1';month.dispatchEvent(new Event('change'));
        assert(calendar.querySelector('[data-date="2028-02-29"]'),'Leap day available');
        calendar.querySelector('[data-date="2028-02-29"]').click();assert(date.value==='2028-02-29','Calendar selection uses ISO payload');
        assert(!calendar.matches(':popover-open'),'Calendar closes after selection');
        date.min='2028-02-15';date.max='2028-02-29';
        form.querySelector('.dt-calendar').click();await new Promise(r=>setTimeout(r,30));
        assert(calendar.querySelector('[data-date="2028-02-14"]').disabled,'Dates before minimum disabled');
        const rect=calendar.getBoundingClientRect();assert(rect.left>=0&&rect.right<=innerWidth&&rect.top>=0&&rect.bottom<=innerHeight,'Calendar fits mobile viewport');
        calendar.hidePopover();date.min='';date.max='';
        assert(form.checkValidity(),'Complete form valid');
        assert(new FormData(form).get('start_time')==='13:05','Canonical form payload');
        assert([...new FormData(form).keys()].length===2,'Helper selects do not add API fields');
        form.querySelector('.dt-time .dt-shortcut').click();assert(time.value===manilaNow().time,'Now uses Manila');
        time.disabled=true;syncDateTimePickers(form);assert([...form.querySelectorAll('.dt-time select')].every(s=>s.disabled),'Absent fields disabled');
        time.value='';time.disabled=false;syncDateTimePickers(form);assert(!form.checkValidity(),'Required restored');
        choose(['08','30','AM']);form.reset();await new Promise(r=>setTimeout(r,0));assert(time.value===''&&[...form.querySelectorAll('.dt-time select')].every(s=>s.value===''),'Reset clears helper state');
        const label=document.createElement('label');label.textContent='End time';const dynamic=document.createElement('input');dynamic.type='time';dynamic.name='end_time';dynamic.value='23:15:00';label.append(dynamic);form.append(label);await new Promise(r=>setTimeout(r,0));
        assert(form.querySelectorAll('.dt-time').length===2,'Dynamic form enhanced');
        assert([...dynamic.closest('.dt-time').querySelectorAll('select')].map(s=>s.value).join(',')==='11,15,PM','Editing retains time');
        assert([...form.querySelectorAll('.dt-picker')].every(w=>w.getBoundingClientRect().width<=282),'Mobile controls fit field width');
        document.getElementById('result').textContent='BROWSER_PASS';
      } catch(e) {document.getElementById('result').textContent='BROWSER_FAIL: '+e.message;}
    </script></body></html>`;
  const browserServer = createServer(async (req, res) => {
    const assets = { '/js/date-time.js': ['public/js/date-time.js', 'text/javascript'], '/css/date-time.css': ['public/css/date-time.css', 'text/css'] };
    if (assets[req.url]) { const [file, type] = assets[req.url]; res.setHeader('Content-Type', type); res.end(await readFile(file)); }
    else { res.setHeader('Content-Type', 'text/html'); res.end(html); }
  });
  await new Promise(resolve => browserServer.listen(0, '127.0.0.1', resolve));
  const tempRoot = path.resolve(os.tmpdir());
  const profile = await mkdtemp(path.join(tempRoot, 'buildora-picker-test-'));
  try {
    const browser = spawn('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
      '--user-data-dir=' + profile, '--dump-dom', '--virtual-time-budget=5000', '--window-size=375,812',
      `http://127.0.0.1:${browserServer.address().port}/`
    ], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = ''; browser.stdout.on('data', data => { output += data; });
    browser.stderr.resume();
    const timeout = setTimeout(() => browser.kill(), 30000);
    try {
      await new Promise((resolve, reject) => { browser.once('error', reject); browser.once('exit', resolve); });
      const result = output.match(/<output id="result">([^<]+)<\/output>/)?.[1];
      assert.equal(result, 'BROWSER_PASS', result || 'Browser did not complete picker checks.');
      console.log('PASS: Headless Edge picker interaction, required fields, Today/Now, reset, dynamic forms, payload, and mobile sizing.');
    } finally { clearTimeout(timeout); }
  } finally {
    await new Promise(resolve => browserServer.close(resolve));
    const resolved = path.resolve(profile);
    if (path.dirname(resolved) !== tempRoot || !path.basename(resolved).startsWith('buildora-picker-test-')) throw Error('Unexpected temporary browser profile path.');
    await rm(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
}

if (process.argv.includes('--integration')) {
  const { default: app } = await import('../index.js');
  const { User, Role, UserRole, sequelize } = await import('../models/userModel.js');
  const { default: Worker } = await import('../models/workforce/Worker.js');
  const { default: Attendance } = await import('../models/workforce/Attendance.js');
  const { default: WorkSchedule } = await import('../models/workforce/WorkSchedule.js');
  const { default: bcrypt } = await import('bcryptjs');
  const prefix = 'date-test-' + crypto.randomBytes(8).toString('hex');
  const password = crypto.randomBytes(18).toString('hex');
  let user, worker, server;
  try {
    const role = await Role.findOne({ where: { role_name: 'HR Manager' } }); assert.ok(role);
    user = await User.create({ name: 'Temporary date test', email: prefix + '@example.test', password: await bcrypt.hash(password, 12) });
    await UserRole.create({ user_id: user.id, role_id: role.id });
    worker = await Worker.create({ worker_code: prefix, first_name: 'Temporary', last_name: 'Date Test', hire_date: '2026-01-01', employment_type: 'Daily', employment_status: 'Active' });
    server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const base = `http://127.0.0.1:${server.address().port}`;
    let cookie = '', csrf;
    const request = async (url, method = 'GET', body) => {
      const response = await fetch(base + url, { method, redirect: 'manual', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify({ ...body, _csrf: csrf }) } : {}) });
      if (response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
      const text = await response.text();
      return { status: response.status, text, data: response.headers.get('content-type')?.includes('application/json') ? JSON.parse(text) : null };
    };
    csrf = (await request('/login')).text.match(/name="_csrf" value="([a-f0-9]{64})"/)[1];
    assert.equal((await request('/login', 'POST', { email: user.email, password })).status, 302);
    csrf = (await request('/workforce/hr-manager')).text.match(/id="csrf"[^>]*value="([a-f0-9]{64})"/)[1];
    const attendance = { worker_id: worker.id, attendance_date: '2026-01-15', attendance_status: 'Present', time_in: '2026-01-15T08:05', time_out: '2026-01-15T17:35' };
    const saved = await request('/workforce/api/attendance', 'POST', attendance);
    assert.equal(saved.status, 201);
    assert.equal(saved.data.data.attendance_date, '2026-01-15');
    assert.equal(formatManilaTime(saved.data.data.time_in), '8:05 AM');
    assert.equal(formatManilaTime(saved.data.data.time_out), '5:35 PM');
    assert.equal(Number(saved.data.data.total_work_hours), 9.5);
    const fetched = await request('/workforce/api/attendance?worker_id=' + worker.id + '&date=2026-01-15');
    assert.equal(fetched.data.data.length, 1);
    assert.equal(formatManilaTime(fetched.data.data[0].time_in), '8:05 AM');
    const invalidAttendance = await request('/workforce/api/attendance', 'POST', { ...attendance, time_out: '2026-01-15T07:00' });
    assert.equal(invalidAttendance.status, 400);
    assert.equal((await request('/workforce/api/attendance', 'POST', { ...attendance, attendance_date: '2026-02-29' })).status, 400);
    console.log('PASS: Attendance saved and fetched with exact Manila date/times and hours; reversed times and invalid date rejected.');
    const schedule = { worker_id: worker.id, work_date: '2026-01-15', start_time: '08:00', end_time: '17:00', shift_type: 'Morning', schedule_status: 'Scheduled' };
    const regular = await request('/workforce/api/schedules', 'POST', schedule);
    assert.equal(regular.status, 201);
    assert.equal(regular.data.data.work_date, schedule.work_date);
    assert.equal(formatClock(regular.data.data.start_time), '8:00 AM');
    const night = await request('/workforce/api/schedules', 'POST', { ...schedule, start_time: '22:30', end_time: '06:15', shift_type: 'Night' });
    assert.equal(night.status, 201);
    const roundTrip = await request('/workforce/api/schedules?worker_id=' + worker.id);
    const nightRow = roundTrip.data.data.find(r => r.id === night.data.data.id);
    assert.equal(nightRow.work_date, schedule.work_date);
    assert.equal(formatClock(nightRow.start_time), '10:30 PM');
    assert.equal(formatClock(nightRow.end_time), '6:15 AM');
    assert.equal((await request('/workforce/api/schedules', 'POST', { ...schedule, start_time: '22:30', end_time: '06:15' })).status, 400);
    assert.equal((await request('/workforce/api/schedules', 'POST', { ...schedule, work_date: '2026-01-16', start_time: '05:00', end_time: '07:00' })).status, 409);
    assert.equal((await request('/workforce/api/schedules', 'POST', { ...schedule, work_date: '' })).status, 400);
    assert.equal((await request('/workforce/api/schedules', 'POST', { ...schedule, work_date: '2026-02-29' })).status, 400);
    console.log('PASS: Schedule save/fetch preserves calendar date and wall time; overnight Night accepted; other reversed/overlapping/missing/invalid values rejected.');
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    try {
      if (worker || user) await sequelize.transaction(async transaction => {
        if (worker) {
          await Attendance.destroy({ where: { worker_id: worker.id }, transaction });
          await WorkSchedule.destroy({ where: { worker_id: worker.id }, transaction });
          await Worker.destroy({ where: { id: worker.id }, transaction });
        }
        if (user) {
          await UserRole.destroy({ where: { user_id: user.id }, transaction });
          await User.destroy({ where: { id: user.id }, transaction });
        }
      });
      console.log(worker || user ? 'Temporary attendance/schedules, worker, and test account cleaned up.' : 'No database test records were created.');
    } finally { await sequelize.close(); }
  }
}
