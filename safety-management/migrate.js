import { sequelize } from './models/db.js';

export async function ensureSafetyArchive() {
  // Extension table: leaves all 46 tables from the supplied SQL intact.
  await sequelize.query(`CREATE TABLE IF NOT EXISTS safety_archives (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    record_type VARCHAR(40) NOT NULL,
    record_id INT NOT NULL,
    archived_by INT NULL,
    archived_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_safety_archived_record (record_type, record_id),
    KEY idx_safety_archive_time (archived_at),
    CONSTRAINT fk_safety_archived_by FOREIGN KEY (archived_by) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/migrate.js')) {
  try {
    await sequelize.authenticate();
    await ensureSafetyArchive();
    console.log('Safety archive table is ready. Original 46 Buildora tables remain unchanged.');
  } catch (e) {
    console.error('Migration failed:', e.message);
    process.exitCode = 1;
  } finally { await sequelize.close(); }
}
