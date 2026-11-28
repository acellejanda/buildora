import { mkdir, writeFile } from 'node:fs/promises';
import { sequelize } from '../models/db.js';

// One-time conversion for attendance clock fields only; other modules stay UTC.
const quote = name => '`' + name.replaceAll('`', '``') + '`';
try {
  const [columns] = await sequelize.query(`SELECT c.TABLE_NAME, c.COLUMN_NAME, t.ENGINE
    FROM information_schema.COLUMNS c
    JOIN information_schema.TABLES t ON t.TABLE_SCHEMA=c.TABLE_SCHEMA AND t.TABLE_NAME=c.TABLE_NAME
    WHERE c.TABLE_SCHEMA=DATABASE() AND c.TABLE_NAME='attendance'
      AND c.COLUMN_NAME IN ('time_in','time_out') AND c.DATA_TYPE='datetime'`);
  const [sample] = await sequelize.query('SELECT id, attendance_date, CAST(time_in AS CHAR) AS time_in, CAST(time_out AS CHAR) AS time_out FROM attendance ORDER BY id DESC LIMIT 3');
  console.log(JSON.stringify({ columns, sample }, null, 2));
  if (process.argv.includes('--schema')) {
    const [schema] = await sequelize.query('SHOW COLUMNS FROM buildora_schema_migrations');
    console.log(JSON.stringify(schema));
  }
  if (!process.argv.includes('--apply')) process.exitCode = 0;
  else {
    if (columns.some(c => c.ENGINE !== 'InnoDB')) throw new Error('All affected tables must support transactions.');
    await sequelize.transaction(async transaction => {
      const [done] = await sequelize.query("SELECT version FROM buildora_schema_migrations WHERE version='attendance_clock_manila_v1' FOR UPDATE", { transaction });
      if (done.length) { console.log('Already converted; no changes.'); return; }
      const grouped = Map.groupBy(columns, c => c.TABLE_NAME);
      const backup = {};
      for (const [table] of grouped) {
        const [rows] = await sequelize.query(`SELECT id, CAST(time_in AS CHAR) AS time_in, CAST(time_out AS CHAR) AS time_out, CAST(updated_at AS CHAR) AS updated_at FROM ${quote(table)} FOR UPDATE`, { transaction, raw: true });
        backup[table] = rows;
      }
      await mkdir('backups', { recursive: true });
      const path = `backups/before-manila-storage-${Date.now()}.json`;
      await writeFile(path, JSON.stringify(backup, null, 2), { flag: 'wx' });
      for (const [table, fields] of grouped) {
        await sequelize.query(`UPDATE ${quote(table)} SET ${fields.map(c => `${quote(c.COLUMN_NAME)}=DATE_ADD(${quote(c.COLUMN_NAME)}, INTERVAL 8 HOUR)`).join(', ')}, updated_at=updated_at`, { transaction });
      }
      await sequelize.query("INSERT INTO buildora_schema_migrations (version) VALUES ('attendance_clock_manila_v1')", { transaction });
      console.log(`Converted UTC DATETIME values to Manila time. Backup: ${path}`);
    });
  }
} finally {
  await sequelize.close();
}
