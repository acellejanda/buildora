import assert from 'node:assert/strict';
import { sequelize } from '../models/db.js';
import { notifications, safetyReviews } from '../controllers/workforce/notificationController.js';
const original = sequelize.query;
const calls = [];
const response = () => ({ code: 200, status(code) { this.code=code; return this; }, json(body) { this.body=body; return this; } });
try {
  sequelize.query = async (sql, options) => {
    calls.push({sql, options});
    assert.match(sql.trim(), /^SELECT/i);
    if (sql.includes('COUNT(*)')) return [{ total: 2, newest_id: '1794873600000' }];
    if (sql.includes('hr_feed')) return [{ id: 1, destination: 'safety-reviews', worker_id: 2, detail: 'Worker injury needs review.' }];
    return [{ id: 1, worker_id: 2, injury_severity: 'Moderate', medical_attention_required: 1, work_restrictions: 'Restricted duty' }];
  };
  let res=response();
  await notifications({query:{page:'2'}},res);
  assert.equal(res.body.success,true);
  assert.equal(res.body.data[0].destination,'safety-reviews');
  assert.equal(res.body.pagination.total,2);
  assert.equal(res.body.newest_id,1794873600000);
  assert.equal(calls[0].options.replacements.offset,15);
  assert.match(calls[0].sql,/UNION ALL/);
  assert.match(calls[0].sql,/verification_status='Pending'/);
  assert.match(calls[0].sql,/medical_attention_required=1/);
  assert.match(calls[0].sql,/incident_status IN \('Reported','Under Investigation'\)/);
  calls.length=0;
  res=response();await safetyReviews({query:{worker_id:'2',page:'1'}},res);
  assert.equal(res.body.data[0].work_restrictions,'Restricted duty');
  assert.equal(calls[0].options.replacements.workerId,2);
  assert.match(calls[0].sql,/iw.worker_id=:workerId/);
  assert.match(calls[0].sql,/r.status='Active'/);
  assert.match(calls[0].sql,/r.project_id=si.project_id OR r.project_id IS NULL/);
  res=response();await safetyReviews({query:{worker_id:'invalid'}},res);
  assert.equal(res.code,400);
  console.log('PASS: mixed HR alerts, pagination, open injury filtering, worker filters, scoped restrictions, invalid IDs, and read-only queries. No database records modified.');
} finally { sequelize.query=original; }
