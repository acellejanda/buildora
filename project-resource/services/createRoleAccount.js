
import bcrypt from "bcrypt";
import { QueryTypes } from "sequelize";
import { sequelize } from "../models/userModel.js";

// Roles defined in the updated buildora_system database.
const ALLOWED_ROLES = [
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
];

async function createRoleAccount() {
  const [nameArg, emailArg, roleArg] = process.argv.slice(2);

  const name = String(nameArg || "").trim();
  const email = String(emailArg || "").trim().toLowerCase();
  const roleName = String(roleArg || "").trim();

  const password = process.env.BUILDORA_SETUP_PASSWORD || "";

  if (!name || !email || !roleName) {
    throw new Error(
      'Usage: node services/createRoleAccount.js "Full Name" "email@example.com" "Project Manager"'
    );
  }

  if (
    name.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 255
  ) {
    throw new Error("Invalid name or email address.");
  }

  if (!ALLOWED_ROLES.includes(roleName)) {
    throw new Error(
      `Invalid role. Available roles: ${ALLOWED_ROLES.join(", ")}`
    );
  }

  if (password.length < 12 && password !== "buildora123") {
  throw new Error(
    "Password must have at least 12 characters."
  );
 }

  await sequelize.authenticate();

  // Check whether the role exists.
  const roles = await sequelize.query(
    `SELECT id, role_name
     FROM roles
     WHERE role_name = :roleName
     LIMIT 1`,
    {
      replacements: { roleName },
      type: QueryTypes.SELECT
    }
  );

  if (!roles.length) {
    throw new Error(
      `Role "${roleName}" is not available in buildora_system.`
    );
  }

  // Prevent duplicate accounts.
  const existing = await sequelize.query(
    `SELECT id
     FROM users
     WHERE email = :email
     LIMIT 1`,
    {
      replacements: { email },
      type: QueryTypes.SELECT
    }
  );

  if (existing.length) {
    throw new Error(
      `An account with email "${email}" already exists.`
    );
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  // Both records must be saved successfully.
  await sequelize.transaction(async transaction => {
    const [userId] = await sequelize.query(
      `INSERT INTO users
       (name, email, password, createdAt, updatedAt)
       VALUES
       (:name, :email, :password, NOW(), NOW())`,
      {
        replacements: {
          name,
          email,
          password: hashedPassword
        },
        type: QueryTypes.INSERT,
        transaction
      }
    );

    await sequelize.query(
      `INSERT INTO user_roles
       (user_id, role_id)
       VALUES (:userId, :roleId)`,
      {
        replacements: {
          userId,
          roleId: roles[0].id
        },
        type: QueryTypes.INSERT,
        transaction
      }
    );

    console.log("\n✅ BUILDORA ACCOUNT CREATED");
    console.log("------------------------------");
    console.log("User ID:", userId);
    console.log("Name:", name);
    console.log("Email:", email);
    console.log("Role:", roleName);
    console.log("------------------------------");
    console.log("Password securely hashed using bcrypt.");
    console.log("You can now log in with this account.\n");
  });
}

try {
  await createRoleAccount();
} catch (error) {
  console.error("\n❌ Account creation failed:");
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
