import assert from 'node:assert/strict';
import { sequelize } from '../models/db.js';
import { assignments } from '../controllers/workforce/assignmentController.js';
import Assignment from '../models/workforce/WorkerAssignment.js';
import Worker from '../models/workforce/Worker.js';
import { assignmentEligibilityIssue } from '../services/assignmentEligibility.js';

const valid = { certification_name: 'Safety Training', certification_status: 'Active', issue_date: '2026-01-01', expiration_date: '2026-12-31' };
const base = { inspection: { inspection_status: 'Passed' }, certifications: [valid], today: '2026-11-17', startDate: '2026-11-18' };
assert.equal(assignmentEligibilityIssue(base), null);
for (const status of ['Pending', 'Failed', 'Needs Improvement']) {
  assert.match(assignmentEligibilityIssue({ ...base, inspection: { inspection_status: status } }), /inspection/);
}
assert.match(assignmentEligibilityIssue({ ...base, inspection: null }), /inspection/);
assert.match(assignmentEligibilityIssue({ ...base, certifications: [] }), /valid worker certificate/);
for (const certification_status of ['Expired', 'Revoked']) {
  assert.match(assignmentEligibilityIssue({ ...base, certifications: [{ ...valid, certification_status }] }), /certificate/);
}
for (const certificate of [
  { ...valid, expiration_date: '2026-11-16' },
  { ...valid, expiration_date: '2026-11-17' },
  { ...valid, issue_date: '2026-11-18' },
  { ...valid, issue_date: null }
]) assert.match(assignmentEligibilityIssue({ ...base, certifications: [certificate] }), /certificate/);
assert.equal(assignmentEligibilityIssue({ ...base, certifications: [{ ...valid, expiration_date: null }] }), null);
assert.equal(assignmentEligibilityIssue({ ...base, startDate: '2026-12-31' }), null);
assert.match(assignmentEligibilityIssue({ ...base, certifications: [valid, { ...valid, certification_status: 'Revoked' }] }), /certificate/);

// Exercise the real assignment save handler using persistence doubles.
const restore = [];
function stub(object, key, replacement) {
  const original = object[key]; restore.push(() => { object[key] = original; }); object[key] = replacement;
}
let inspection = 'Passed', certificates = [valid], duplicateAssignment = false, writes = 0, lastQuery = '';
const transaction = { LOCK: { UPDATE: 'UPDATE' } };
const record = { id: 1, worker_id: 2, async update(data) { writes++; return { toJSON: () => data }; } };
const response = () => ({ code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
async function save(status = 'Assigned', editing = false) {
  const res = response();
  await assignments.save({ params: editing ? { id: '1' } : {}, currentUser: { id: 3 }, body: {
    worker_id: 2, project_id: 4, assignment_date: '2026-01-01', start_date: '2026-01-01',
    end_date: '', assignment_status: status, notes: ''
  } }, res);
  return res;
}
try {
  stub(sequelize, 'transaction', async callback => callback(transaction));
  stub(Worker, 'findByPk', async () => ({ id: 2, employment_status: 'Active' }));
  stub(Assignment, 'findByPk', async () => record);
  stub(Assignment, 'create', async data => { writes++; return { toJSON: () => data }; });
  stub(sequelize, 'query', async (sql, options) => {
    assert.equal(options.transaction, transaction);
    if (sql.includes('FROM projects')) return [{ id: 4, project_status: 'Ongoing' }];
    if (sql.includes('FROM safety_inspections')) { lastQuery = sql; return inspection ? [{ inspection_status: inspection }] : []; }
    if (sql.includes('FROM worker_certifications')) return certificates;
    if (sql.includes('FROM worker_assignments')) return duplicateAssignment ? [{ id: 9 }] : [];
    throw Error('Unexpected query');
  });
  // Use non-expiring certificates so the controller test is independent of today's date.
  certificates = [{ ...valid, issue_date: '2020-01-01', expiration_date: null }];
  assert.equal((await save()).body.success, true);
  assert.match(lastQuery, /ORDER BY inspection_date DESC, id DESC LIMIT 1 FOR UPDATE/);
  duplicateAssignment = true;
  const writesBeforeDuplicate = writes;
  const duplicate = await save();
  assert.equal(duplicate.code, 409);
  assert.match(duplicate.body.message, /active assignment to this project/);
  assert.equal(writes, writesBeforeDuplicate);
  duplicateAssignment = false;
  for (const failed of [null, 'Pending', 'Failed', 'Needs Improvement']) {
    inspection = failed;
    assert.equal((await save()).code, 409);
    assert.equal((await save('In Progress', true)).code, 409);
  }
  inspection = 'Passed'; certificates = [];
  assert.equal((await save()).code, 409);
  certificates = [{ ...valid, certification_status: 'Revoked' }];
  assert.equal((await save()).code, 409);
  assert.equal(writes, 1);
  assert.equal((await save('Cancelled', true)).body.success, true);
  assert.equal((await save('Completed', true)).body.success, true);
  console.log('PASS: inspection and certificate validation, latest inspection locking, blocked create/update without writes, and closing existing assignments. No database records changed.');
} finally { restore.reverse().forEach(callback => callback()); }
