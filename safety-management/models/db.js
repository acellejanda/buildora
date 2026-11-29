
import "dotenv/config";
import { Sequelize } from "sequelize";

// ==========================================
// BUILDORA SAFETY MANAGEMENT
// SHARED MYSQL DATABASE CONNECTION
// ==========================================

const DB_HOST = process.env.DB_HOST;

const DB_PORT = Number(
  process.env.DB_PORT || 3306
);

const DB_NAME =
  process.env.DB_DATABASE || process.env.DB_NAME;

const DB_USER =
  process.env.DB_USER || process.env.DB_USERNAME;

const DB_PASSWORD = process.env.DB_PASSWORD;

// ==========================================
// DATABASE CONFIGURATION VALIDATION
// ==========================================

if (
  !DB_HOST ||
  !DB_NAME ||
  !DB_USER ||
  !DB_PASSWORD ||
  !Number.isInteger(DB_PORT) ||
  DB_PORT < 1 ||
  DB_PORT > 65535
) {
  throw new Error(
    "[SAFETY] Missing or invalid database configuration. " +
    "Please check the .env file."
  );
}

// ==========================================
// SEQUELIZE DATABASE CONNECTION
// ==========================================

export const sequelize = new Sequelize(
  DB_NAME,
  DB_USER,
  DB_PASSWORD,
  {
    host: DB_HOST,
    port: DB_PORT,
    dialect: "mysql",
    logging: false,

    dialectOptions: {
      dateStrings: true,
      connectTimeout: 10000
    },

    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000
    },

    define: {
      freezeTableName: true
    }
  }
);

// ==========================================
// TEST DATABASE CONNECTION
// ==========================================

export const testDatabase = async () => {
  try {
    await sequelize.authenticate();

    console.log("✅ BUILDORA SAFETY MYSQL CONNECTED");
    console.log("Database:", DB_NAME);
    console.log("Host:", DB_HOST);
    console.log("User:", DB_USER);

    return true;
  } catch (error) {
    console.error(
      "❌ [SAFETY] Database connection failed:",
      error.message
    );

    throw error;
  }
};

// ==========================================
// EXPORTS
// ==========================================

export { Sequelize };

export default sequelize;