import bcrypt from 'bcryptjs';
import validator from 'validator';
import { QueryTypes } from 'sequelize';
import { sequelize, User, Role, UserRole } from '../models/userModel.js';
import Worker from '../models/workforce/Worker.js';

export const WORKFORCE_ROLES = ['HR Manager', 'Site Supervisor', 'Worker'];
export const adminProblem = (message, status = 400) => Object.assign(new Error(message), { status });
export const accountEmail = value => {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 255 || !validator.isEmail(email)) throw adminProblem('Enter a valid email address.');
  return email;
};
export const accountPassword = (password, confirmation) => {
  if (typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password, 'utf8') > 72) throw adminProblem('Use at least 6 characters and no more than 72 UTF-8 bytes.');
  if (password !== confirmation) throw adminProblem('Password confirmation does not match.');
  return password;
};
export const accountId = value => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw adminProblem('Invalid account or worker ID.');
  return id;
};
export const auditAdmin = (actor, action, record, description, transaction, ip = null) => sequelize.query(
  `INSERT INTO audit_logs (user_id, action, module_name, record_id, description, ip_address)
   VALUES (:actor, :action, 'Workforce Administration', :record, :description, :ip)`,
  { replacements: { actor, action, record, description, ip: ip?.slice(0, 45) || null }, transaction }
);

export async function confirmAdmin(req, transaction) {
  // Recheck the database grant inside every write, and require reauthentication.
  const actor = await User.findByPk(req.currentUser.id, { transaction, lock: transaction.LOCK.UPDATE });
  const rows = await sequelize.query(
    `SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id
     JOIN role_permissions rp ON rp.role_id=r.id JOIN permissions p ON p.id=rp.permission_id
     WHERE ur.user_id=:id AND r.role_name='System Administrator' AND p.permission_name='users.manage' LIMIT 1`,
    { replacements: { id: req.currentUser.id }, type: QueryTypes.SELECT, transaction }
  );
  if (!actor || !rows.length) throw adminProblem('Administrator access is no longer available.', 403);
  if (typeof req.body?.current_password !== 'string' || !await bcrypt.compare(req.body.current_password, actor.password)) throw adminProblem('Your administrator password is incorrect.', 403);
  return actor;
}

export async function managedUser(id, transaction) {
  const user = await User.findByPk(accountId(id), { attributes: ['id', 'name', 'email'], transaction, lock: transaction.LOCK.UPDATE });
  if (!user) throw adminProblem('User account not found.', 404);
  const roles = await user.getRoles({ transaction });
  if (roles.some(r => !WORKFORCE_ROLES.includes(r.role_name))) throw adminProblem('This account has shared-system roles and cannot be changed in the Workforce console.', 403);
  return user;
}

export async function linkWorker(user, workerId, transaction) {
  const roles = await user.getRoles({ transaction });
  if (roles.length !== 1 || roles[0].role_name !== 'Worker') throw adminProblem('Select an account with only the Worker role.', 409);
  // Lock the account as well as the worker so concurrent links serialize even
  // when different worker profiles are selected for the same user.
  const profile = await Worker.findByPk(accountId(workerId), { transaction, lock: transaction.LOCK.UPDATE });
  if (!profile) throw adminProblem('Worker profile not found.', 404);
  if (profile.user_id !== null) throw adminProblem('This worker already has a login account. Existing links cannot be overwritten.', 409);
  const existing = await Worker.findOne({ where: { user_id: user.id }, transaction, lock: transaction.LOCK.UPDATE });
  if (existing) throw adminProblem('This account is already linked to a worker profile.', 409);
  await profile.update({ user_id: user.id }, { transaction });
  return profile;
}

// Called only by the opt-in, interactive CLI. There is no bootstrap web route.
export async function provisionInitialAdmin({ name, email, password, confirmation, authorized = false }) {
  if (authorized !== true) throw adminProblem('Initial administrator provisioning must be explicitly authorized.', 403);
  const displayName = typeof name === 'string' ? name.trim() : '';
  if (!displayName || displayName.length > 255) throw adminProblem('A name of up to 255 characters is required.');
  email = accountEmail(email); accountPassword(password, confirmation);
  return sequelize.transaction(async transaction => {
    const role = await Role.findOne({ where: { role_name: 'System Administrator' }, transaction, lock: transaction.LOCK.UPDATE });
    if (!role) throw adminProblem('The existing System Administrator role is missing. No roles or grants were created.', 409);
    const [grant] = await sequelize.query(
      `SELECT COUNT(*) AS total FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id
       WHERE rp.role_id=:id AND p.permission_name IN ('users.manage','roles.manage','workers.manage','audit.view')`,
      { replacements: { id: role.id }, type: QueryTypes.SELECT, transaction }
    );
    if (Number(grant.total) !== 4) throw adminProblem('Required existing administrator grants are missing. No permissions were changed.', 409);
    if (await UserRole.findOne({ where: { role_id: role.id }, transaction, lock: transaction.LOCK.UPDATE })) throw adminProblem('An administrator already exists. Initial setup is disabled; use your existing account-management process.', 409);
    if (await User.findOne({ where: { email }, attributes: ['id'], transaction })) throw adminProblem('This email already exists. Existing accounts cannot be promoted or overwritten by initial setup.', 409);
    const user = await User.create({ name: displayName, email, password: await bcrypt.hash(password, 12) }, { transaction });
    await UserRole.create({ user_id: user.id, role_id: role.id }, { transaction });
    await auditAdmin(user.id, 'ADMIN_BOOTSTRAP', user.id, 'Initial administrator provisioned through explicitly authorized local CLI.', transaction);
    return { id: user.id, email: user.email };
  });
}
