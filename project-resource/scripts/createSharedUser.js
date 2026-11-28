
import "dotenv/config";
import mysql from "mysql2/promise";
import bcrypt from "bcrypt";

// =========================================
// BUILDORA SHARED WEBSITE ACCOUNT CREATOR
// =========================================

const [fullNameArg, emailArg, roleArg] =
  process.argv.slice(2);

const fullName = String(fullNameArg || "").trim();

const email = String(emailArg || "")
  .trim()
  .toLowerCase();

const roleName = String(roleArg || "").trim();

const password =
  process.env.BUILDORA_SETUP_PASSWORD || "";

// Existing roles in buildora_system

const allowedRoles = new Set([
  "System Administrator",
  "Project Manager",
  "Resource Manager",
  "Site Supervisor",
  "Safety Officer",
  "Payroll / Finance Officer",
  "Worker",
  "HR Manager",
  "Productivity Manager",
  "Finance Manager"
]);


async function main() {
  // Validate account information
  if (
    !fullName ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new Error(
      'Usage: node scripts/createSharedUser.js "Full Name" "email@example.com" "Exact Role Name"'
    );
  }

  if (!allowedRoles.has(roleName)) {
    throw new Error(
      "Invalid role. Use an existing BUILDORA role name exactly."
    );
  }

  // bcrypt uses a maximum of 72 password bytes
  if (
    password.length < 10 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    throw new Error(
      "Set BUILDORA_SETUP_PASSWORD to 10–72 UTF-8 bytes."
    );
  }

  const dbName =
    process.env.DB_DATABASE ||
    process.env.DB_NAME;

  const dbUser =
    process.env.DB_USER ||
    process.env.DB_USERNAME;

  // Prevent accidental use of another database
  if (
    !process.env.DB_HOST ||
    !dbUser ||
    !process.env.DB_PASSWORD ||
    dbName !== "buildora_system"
  ) {
    throw new Error(
      "Check your .env DB_HOST, DB_USER, DB_PASSWORD, and DB_NAME/DB_DATABASE=buildora_system."
    );
  }

  let connection;
  let inTransaction = false;

  try {
    // Connect to the shared database
    connection = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: dbUser,
      password: process.env.DB_PASSWORD,
      database: dbName,
      connectTimeout: 10000
    });

    // Find the corresponding existing role
    const [roles] = await connection.execute(
      "SELECT id FROM roles WHERE role_name = ? LIMIT 1",
      [roleName]
    );

    if (!roles.length) {
      throw new Error(
        "Role not found in buildora_system: " + roleName
      );
    }

    // Never overwrite an existing user
    const [existing] = await connection.execute(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [email]
    );

    if (existing.length) {
      throw new Error(
        "Email already exists. No account was changed: " +
        email
      );
    }

    // Securely hash website login password
    const hashedPassword = await bcrypt.hash(
      password,
      12
    );

    // Start database transaction
    await connection.beginTransaction();
    inTransaction = true;

    // Create website user
    const [inserted] = await connection.execute(
      `INSERT INTO users
        (name, email, password, createdAt, updatedAt)
       VALUES (?, ?, ?, NOW(), NOW())`,
      [
        fullName,
        email,
        hashedPassword
      ]
    );

    // Assign selected role
    await connection.execute(
      `INSERT INTO user_roles
        (user_id, role_id)
       VALUES (?, ?)`,
      [
        inserted.insertId,
        roles[0].id
      ]
    );

    // Save both changes together
    await connection.commit();
    inTransaction = false;

    console.log("✅ BUILDORA ACCOUNT CREATED");
    console.log("User ID:", inserted.insertId);
    console.log("Name:", fullName);
    console.log("Email:", email);
    console.log("Role:", roleName);
    console.log(
      "Password: saved as bcrypt hash (not displayed)"
    );

  } catch (error) {
    // Undo incomplete account creation
    if (connection && inTransaction) {
      await connection.rollback().catch(() => {});
    }

    throw error;

  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

main().catch(error => {
  console.error(
    "❌ Account creation failed:",
    error.message
  );

  process.exitCode = 1;
});
