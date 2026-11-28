
import "dotenv/config";
import mysql from "mysql2/promise";
import bcrypt from "bcrypt";

// BUILDORA - SAFETY OFFICER PASSWORD RESET

const email = "safety@buildora.local";
const newPassword = process.env.BUILDORA_NEW_PASSWORD;

async function resetSafetyPassword() {
  if (
    !newPassword ||
    newPassword.length < 12 ||
    Buffer.byteLength(newPassword, "utf8") > 72
  ) {
    throw new Error(
      "New password must have at least 12 characters and at most 72 UTF-8 bytes."
    );
  }

  const dbName = process.env.DB_DATABASE || process.env.DB_NAME;

  if (dbName !== "buildora_system") {
    throw new Error("Database must be buildora_system.");
  }

  let connection;

  try {
    connection = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
      database: dbName
    });

    const [users] = await connection.execute(
      `SELECT u.id, u.email
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id
       WHERE u.email = ?
       AND r.role_name = 'Safety Officer'
       LIMIT 1`,
      [email]
    );

    if (users.length === 0) {
      throw new Error(
        "Safety Officer account not found or role is incorrect."
      );
    }

    const hashedPassword = await bcrypt.hash(
      newPassword,
      12
    );

    await connection.execute(
      `UPDATE users
       SET password = ?, updatedAt = NOW()
       WHERE id = ?`,
      [hashedPassword, users[0].id]
    );

    console.log("✅ SAFETY PASSWORD UPDATED!");
    console.log("Email:", email);
    console.log("Role: Safety Officer");
    console.log("Password saved securely using bcrypt.");

  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

resetSafetyPassword().catch((error) => {
  console.error("❌", error.message);
  process.exitCode = 1;
});
