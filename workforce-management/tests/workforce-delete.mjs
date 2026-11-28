import assert from 'node:assert/strict';
import Attendance from '../models/workforce/Attendance.js';
import WorkSchedule from '../models/workforce/WorkSchedule.js';
import { deleteAttendance } from '../controllers/workforce/attendanceController.js';
import { schedules } from '../controllers/workforce/scheduleController.js';

const restores = [];
function stub(object, key, value) {
  const original = object[key];
  restores.push(() => { object[key] = original; });
  object[key] = value;
}
const response = () => ({ code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
async function call(handler, id = '1') {
  const res = response();
  await handler({ params: { id } }, res);
  return res;
}

try {
  let attendance = { id: 1, verification_status: 'Pending' }, deleted = 0;
  stub(Attendance, 'findByPk', async () => attendance);
  stub(Attendance, 'destroy', async ({ where }) => {
    assert.equal(where.id, 1);
    assert.equal(where.verification_status, 'Pending');
    if (attendance.verification_status !== 'Pending') return 0;
    deleted++;
    return 1;
  });
  assert.equal((await call(deleteAttendance, 'invalid')).code, 400);
  assert.equal((await call(deleteAttendance)).body.success, true);
  assert.equal(deleted, 1);
  for (const status of ['Verified', 'Rejected']) {
    attendance.verification_status = status;
    assert.equal((await call(deleteAttendance)).code, 409);
  }
  assert.equal(deleted, 1);
  attendance = null;
  assert.equal((await call(deleteAttendance)).code, 404);

  // Simulate a review finishing between the initial read and conditional delete.
  attendance = { id: 1, verification_status: 'Pending' };
  stub(Attendance, 'destroy', async () => 0);
  assert.equal((await call(deleteAttendance)).code, 409);

  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  let linked = false, scheduleDeleted = 0, exists = true;
  stub(WorkSchedule.sequelize, 'transaction', async callback => callback(transaction));
  stub(WorkSchedule, 'findByPk', async (id, options) => {
    assert.equal(options.lock, 'UPDATE');
    return exists ? { id, async destroy(options) { assert.equal(options.transaction, transaction); scheduleDeleted++; } } : null;
  });
  stub(Attendance, 'findOne', async ({ where, transaction: active }) => {
    assert.equal(where.schedule_id, 1);
    assert.equal(active, transaction);
    return linked ? { id: 9 } : null;
  });
  assert.equal((await call(schedules.remove)).body.success, true);
  assert.equal(scheduleDeleted, 1);
  linked = true;
  assert.equal((await call(schedules.remove)).code, 409);
  assert.equal(scheduleDeleted, 1);
  exists = false;
  assert.equal((await call(schedules.remove)).code, 404);
  assert.equal((await call(schedules.remove, 'invalid')).code, 400);
  console.log('PASS: pending attendance deletion; reviewed/missing/invalid/concurrently reviewed attendance blocked; unlinked schedule deletion; linked/missing/invalid schedules blocked. No database records modified.');
} finally {
  restores.reverse().forEach(restore => restore());
}
