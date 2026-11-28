import assert from 'node:assert/strict';
import Attendance from '../models/workforce/Attendance.js';
import { sequelize } from '../models/db.js';
import { formatManilaTime } from '../public/js/date-time.js';

try {
  for (const instant of ['2026-11-12T00:00:00Z', '2026-11-12T08:42:00Z', '2026-11-11T16:05:00Z']) {
    const row = Attendance.build({ time_in: new Date(instant), time_out: new Date(instant) });
    assert.equal(+row.getDataValue('time_in'), +new Date(instant) + 8 * 3600000);
    assert.equal(+row.time_in, +new Date(instant));
    assert.equal(+row.toJSON().time_out, +new Date(instant));
    const loaded = Attendance.build({ time_in: row.getDataValue('time_in') }, { raw: true, isNewRecord: false });
    assert.equal(+loaded.time_in, +new Date(instant));
  }
  assert.equal(Attendance.build({ time_in: null }).time_in, null);
  if (process.argv.includes('--database')) {
    const rows = await Attendance.findAll();
    for (const row of rows) {
      const [raw] = await sequelize.query('SELECT CAST(time_in AS CHAR) AS time_in, CAST(time_out AS CHAR) AS time_out, DATE_SUB(time_in, INTERVAL 8 HOUR) AS api_time FROM attendance WHERE id=:id', { replacements: { id: row.id } });
      assert.equal(formatManilaTime(raw[0].time_in), formatManilaTime(row.time_in));
      assert.equal(formatManilaTime(raw[0].time_out), formatManilaTime(row.time_out));
      assert.equal(+raw[0].api_time, +row.time_in);
    }
    // Verify writes and reads using a transaction that is always rolled back.
    const transaction = await sequelize.transaction();
    try {
      if (rows.length) {
        const row = await Attendance.findByPk(rows[0].id, { transaction });
        await row.update({ time_in: row.time_in, time_out: row.time_out }, { transaction });
        await row.reload({ transaction });
        assert.equal(+row.time_in, +rows[0].time_in);
        assert.equal(+row.time_out, +rows[0].time_out);
      }
    } finally { await transaction.rollback(); }
    console.log(`PASS: ${rows.length} database records, raw SQL display, and update round trip.`);
  }
  console.log('PASS: Philippine storage, UTC API, midnight, and null values.');
} finally { await sequelize.close(); }
