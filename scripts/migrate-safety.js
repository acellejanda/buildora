/** Additive migration: no existing safety data is deleted or renamed. */
import 'dotenv/config';
import { sequelize } from '../models/db.js';
import { records } from '../models/safety/records.js';

try {
  await sequelize.authenticate();
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS safety_certifications (
      id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      worker_id INT NOT NULL,
      certificate_name VARCHAR(150) NOT NULL,
      certificate_number VARCHAR(120) NOT NULL,
      issued_on DATE NOT NULL,
      expires_on DATE NOT NULL,
      issuer VARCHAR(150) NULL,
      remarks TEXT NULL,
      recorded_by INT NOT NULL,
      archived_at DATETIME NULL DEFAULT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_safety_cert_worker (worker_id),
      INDEX idx_safety_cert_expiry (expires_on)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  const tableNames = [...new Set(Object.values(records).map(r => r.table))];
  for (const table of tableNames) {
    const [exists] = await sequelize.query('SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :name', { replacements: { name: table } });
    if (!exists.length) throw Error(`Table ${table} is missing. Import the original Buildora database first.`);
    const [columns] = await sequelize.query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :name AND COLUMN_NAME = 'archived_at'", { replacements: { name: table } });
    if (!columns.length) {
      await sequelize.query(`ALTER TABLE \`${table}\` ADD COLUMN archived_at DATETIME NULL DEFAULT NULL`);
      console.log(`Added archived_at to ${table}`);
    } else console.log(`Already up to date: ${table}`);
  }
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS safety_audit_events (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      record_type VARCHAR(40) NOT NULL,
      record_id BIGINT UNSIGNED NOT NULL,
      operation ENUM('create','update','archive') NOT NULL,
      actor_id BIGINT UNSIGNED NOT NULL,
      occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_safety_audit_record (record_type, record_id),
      INDEX idx_safety_audit_actor (actor_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('Safety archive columns and audit table are ready.');
} catch (error) {
  console.error('Safety migration failed:', error.message);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
