import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import { sequelize } from './models/db.js';
import { Role, User, UserRole } from './models/associations.js';

const accounts = [
  {
    name: 'Buildora Admin',
    email: 'admin@buildora.local',
    legacyEmail: 'admin@buildora.test',
    role: 'System Administrator'
  },
  {
    name: 'Project Manager',
    email: 'manager@buildora.local',
    legacyEmail: 'pm@buildora.test',
    role: 'Project Manager'
  },
  {
    name: 'Site Supervisor',
    email: 'supervisor@buildora.local',
    legacyEmail: 'supervisor@buildora.test',
    role: 'Site Supervisor'
  }
];
const configuredPassword = process.env.WORKFORCE_ACCOUNT_PASSWORD;

try {
  await sequelize.authenticate();
  const issuedCredentials = [];

  await sequelize.transaction(async transaction => {
    for (const account of accounts) {
      const [role] = await Role.findOrCreate({
        where: { role_name: account.role },
        defaults: { role_name: account.role, description: `Workforce access: ${account.role}` },
        transaction
      });

      let user = await User.findOne({ where: { email: account.email }, transaction });
      let password;

      if (!user) {
        user = await User.findOne({ where: { email: account.legacyEmail }, transaction });
        password = configuredPassword || randomBytes(24).toString('base64url');
        const hashedPassword = await bcrypt.hash(password, 12);

        if (user) {
          await user.update({ name: account.name, email: account.email, password: hashedPassword }, { transaction });
        } else {
          user = await User.create({
            name: account.name,
            email: account.email,
            password: hashedPassword
          }, { transaction });
        }
        issuedCredentials.push({ email: account.email, password, role: account.role });
      } else if (configuredPassword) {
        password = configuredPassword;
        await user.update({
          name: account.name,
          password: await bcrypt.hash(password, 12)
        }, { transaction });
        issuedCredentials.push({ email: account.email, password, role: account.role });
      } else {
        await user.update({ name: account.name }, { transaction });
      }

      await UserRole.findOrCreate({
        where: { user_id: user.id, role_id: role.id },
        defaults: { user_id: user.id, role_id: role.id },
        transaction
      });
    }
  });

  console.log('Final Buildora workforce accounts are ready.');
  if (issuedCredentials.length) {
    console.log(configuredPassword
      ? 'The configured password was applied to all three accounts:'
      : 'Save these one-time credentials now:');
    for (const account of issuedCredentials) {
      console.log(`${account.role}: ${account.email} | Password: ${account.password}`);
    }
  } else {
    console.log('All three accounts already exist; their passwords were not changed. Set WORKFORCE_ACCOUNT_PASSWORD to reset them.');
  }
} catch (error) {
  console.error('Could not prepare workforce accounts:', error.message);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
