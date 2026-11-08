
import "dotenv/config";
import inquirer from "inquirer";
import bcrypt from "bcrypt";
import { sequelize } from "../models/db.js";

try {
  const answers = await inquirer.prompt([
    {
      name: "name",
      message: "Safety Officer name:",
      validate: (v) => !!v.trim()
    },
    {
      name: "email",
      message: "Email:",
      validate: (v) =>
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())
    },
    {
      name: "password",
      type: "password",
      mask: "*",
      message: "New password (12+ characters):",
      validate: (v) => v.length >= 12
    }
  ]);

  const name = answers.name.trim();
  const email = answers.email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(answers.password, 12);

  await sequelize.transaction(async (transaction) => {
    // Check if email already exists
    const [existingUsers] = await sequelize.query(
      "SELECT id FROM users WHERE email = :email",
      {
        replacements: { email },
        transaction
      }
    );

    if (existingUsers.length > 0) {
      throw new Error(
        "Account already exists. No changes made."
      );
    }

    // Check Safety Officer role
    const [roles] = await sequelize.query(
      "SELECT id FROM roles WHERE role_name = :role",
      {
        replacements: { role: "Safety Officer" },
        transaction
      }
    );

    if (roles.length === 0) {
      throw new Error(
        "Safety Officer role missing in database."
      );
    }

    // Create new Safety Officer account
    await sequelize.query(
      `INSERT INTO users
       (name, email, password, createdAt, updatedAt)
       VALUES
       (:name, :email, :password, NOW(), NOW())`,
      {
        replacements: {
          name,
          email,
          password: passwordHash
        },
        transaction
      }
    );

    // Retrieve newly created user ID
    const [newUsers] = await sequelize.query(
      "SELECT id FROM users WHERE email = :email",
      {
        replacements: { email },
        transaction
      }
    );

    if (newUsers.length === 0) {
      throw new Error("Failed to retrieve new user.");
    }

    // Assign Safety Officer role
    await sequelize.query(
      `INSERT INTO user_roles (user_id, role_id)
       VALUES (:userId, :roleId)`,
      {
        replacements: {
          userId: newUsers[0].id,
          roleId: roles[0].id
        },
        transaction
      }
    );
  });

  console.log("Safety Officer account created successfully.");
  console.log("Login at: http://localhost:3000/safety");

} catch (error) {
  console.error("Error:", error.message);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
