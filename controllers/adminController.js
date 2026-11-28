import bcrypt from 'bcryptjs';
import { Op, QueryTypes, literal } from 'sequelize';
import { User, Role, UserRole, sequelize } from '../models/userModel.js';
import Worker from '../models/workforce/Worker.js';
import { getCsrfToken } from '../middleware/auth.js';
import { WORKFORCE_ROLES, adminProblem, accountEmail, accountPassword, accountId, auditAdmin, confirmAdmin, managedUser, linkWorker } from '../services/adminAccounts.js';

const select = (sql, replacements = {}, transaction) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT, transaction });
const pageFor = req => Math.max(1, Math.min(100000, Number.parseInt(req.query.page, 10) || 1));
const paged = (res, data, total, page) => res.json({ success: true, data, pagination: { page, total: Number(total), limit: 15, totalPages: Math.ceil(Number(total) / 15) } });
const safeUser = user => ({ id: user.id, name: user.name, email: user.email });
const nameFor = value => { if (typeof value !== 'string' || !value.trim() || value.trim().length > 255) throw adminProblem('Enter a name of up to 255 characters.'); return value.trim(); };
const roleFor = async (name, transaction) => {
  if (!WORKFORCE_ROLES.includes(name)) throw adminProblem('Select HR Manager, Site Supervisor, or Worker. Administrator and unrelated roles cannot be assigned here.', 403);
  const role = await Role.findOne({ where: { role_name: name }, transaction });
  if (!role) throw adminProblem('The selected existing role is unavailable.', 409);
  return role;
};
const onlyFields = (body, fields) => { if (Object.keys(body || {}).some(key => !['_csrf', 'current_password', ...fields].includes(key))) throw adminProblem('Unsupported account field.'); };
export const adminEndpoint = fn => async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try { await fn(req, res); } catch (error) {
    // Do not log Sequelize errors, SQL bindings, password hashes or credentials.
    const conflict = ['SequelizeUniqueConstraintError', 'SequelizeForeignKeyConstraintError'].includes(error.name);
    const status = error.status || (conflict ? 409 : 503);
    res.status(status).json({ success: false, message: error.status ? error.message : conflict ? 'The email or profile link already exists. Refresh and try again.' : 'The operation could not be completed. Account changes and their audit entry were rolled back.' });
  }
};

export const adminPage = (req, res, next) => {
  try {
    const csrfToken = getCsrfToken(req);
    const welcomeMessage = req.session.welcomeMessage || null;
    delete req.session.welcomeMessage;
    req.session.save(error => error ? next(error) : res.set('Cache-Control', 'no-store').render('workforce/admin', { name: req.currentUser.name, csrfToken, welcomeMessage }));
  } catch (e) { next(e); }
};

export const adminStats = adminEndpoint(async (req, res) => {
  const [counts] = await select(`SELECT (SELECT COUNT(*) FROM users) AS users,
    (SELECT COUNT(*) FROM workers WHERE user_id IS NOT NULL) AS linked,
    (SELECT COUNT(*) FROM workers WHERE user_id IS NULL) AS unlinked,
    (SELECT COUNT(*) FROM audit_logs WHERE module_name='Workforce Administration') AS activity`);
  const roles = await select(`SELECT r.role_name, COUNT(ur.user_id) AS total FROM roles r LEFT JOIN user_roles ur ON ur.role_id=r.id
    WHERE r.role_name IN ('System Administrator','HR Manager','Site Supervisor','Worker') GROUP BY r.id,r.role_name ORDER BY r.role_name`);
  res.json({ success: true, data: { ...counts, roles, accountStatusSupported: false, assignableRoles: WORKFORCE_ROLES } });
});

export const listAdminUsers = adminEndpoint(async (req, res) => {
  const page = pageFor(req), search = String(req.query.search || '').trim().slice(0, 100);
  const where = search ? { [Op.or]: [{ name: { [Op.like]: `%${search}%` } }, { email: { [Op.like]: `%${search}%` } }] } : {};
  const group=req.query.group;
  if(group!==undefined&&!['staff','workers'].includes(group))throw adminProblem('Choose staff or workers for the account group.');
  if(group)where[Op.and]=literal((group==='staff'?'NOT ':'')+"EXISTS (SELECT 1 FROM user_roles group_ur JOIN roles group_r ON group_r.id=group_ur.role_id WHERE group_ur.user_id=`User`.`id` AND group_r.role_name='Worker')");
  const { rows, count } = await User.findAndCountAll({ where, attributes: ['id', 'name', 'email', 'createdAt', 'updatedAt'], order: [['id', 'DESC']], limit: 15, offset: (page - 1) * 15 });
  const data = await Promise.all(rows.map(async user => {
    const roles = (await user.getRoles({ attributes: ['role_name'] })).map(r => r.role_name);
    const profile = await Worker.findOne({ where: { user_id: user.id }, attributes: ['id', 'worker_code'] });
    return { ...user.toJSON(), roles, worker: profile, manageable: roles.every(r => WORKFORCE_ROLES.includes(r)) };
  }));
  paged(res, data, count, page);
});

export const createAdminUser = adminEndpoint(async (req, res) => {
  onlyFields(req.body, ['name', 'email', 'password', 'password_confirmation', 'role_name', 'worker_id']);
  const name = nameFor(req.body.name), email = accountEmail(req.body.email);
  const password = accountPassword(req.body.password, req.body.password_confirmation);
  const result = await sequelize.transaction(async transaction => {
    await confirmAdmin(req, transaction);
    const role = await roleFor(req.body.role_name, transaction);
    if (req.body.worker_id && role.role_name !== 'Worker') throw adminProblem('Only Worker accounts can link to a worker profile.');
    if (await User.findOne({ where: { email }, attributes: ['id'], transaction })) throw adminProblem('This email already belongs to an account.', 409);
    const user = await User.create({ name, email, password: await bcrypt.hash(password, 12) }, { transaction });
    await UserRole.create({ user_id: user.id, role_id: role.id }, { transaction });
    if (req.body.worker_id) await linkWorker(user, req.body.worker_id, transaction);
    await auditAdmin(req.currentUser.id, 'USER_CREATED', user.id, `Created ${role.role_name} login${req.body.worker_id ? ' and linked worker profile ' + accountId(req.body.worker_id) : ''}.`, transaction, req.ip);
    return safeUser(user);
  });
  res.status(201).json({ success: true, message: 'Account created successfully.', data: result });
});

export const updateAdminUser = adminEndpoint(async (req, res) => {
  onlyFields(req.body, ['name', 'email', 'role_name']);
  const name = nameFor(req.body.name), email = accountEmail(req.body.email);
  const result = await sequelize.transaction(async transaction => {
    await confirmAdmin(req, transaction);
    const user = await managedUser(req.params.id, transaction);
    const role = await roleFor(req.body.role_name, transaction);
    const profile = await Worker.findOne({ where: { user_id: user.id }, transaction });
    if (profile && role.role_name !== 'Worker') throw adminProblem('This account is linked to a worker. Its Worker role must be preserved.', 409);
    if (await User.findOne({ where: { email, id: { [Op.ne]: user.id } }, attributes: ['id'], transaction })) throw adminProblem('This email already belongs to another account.', 409);
    await user.update({ name, email }, { transaction });
    await UserRole.destroy({ where: { user_id: user.id }, transaction });
    await UserRole.create({ user_id: user.id, role_id: role.id }, { transaction });
    await auditAdmin(req.currentUser.id, 'USER_UPDATED', user.id, `Updated account name/email and assigned ${role.role_name}.`, transaction, req.ip);
    return safeUser(user);
  });
  res.json({ success: true, message: 'Account updated. Roles are rechecked on the next request.', data: result });
});

export const resetAdminPassword = adminEndpoint(async (req, res) => {
  onlyFields(req.body, ['password', 'password_confirmation']);
  const password = accountPassword(req.body.password, req.body.password_confirmation);
  const userId = await sequelize.transaction(async transaction => {
    await confirmAdmin(req, transaction);
    const user = await managedUser(req.params.id, transaction);
    await User.update({ password: await bcrypt.hash(password, 12) }, { where: { id: user.id }, transaction });
    await auditAdmin(req.currentUser.id, 'PASSWORD_RESET', user.id, 'Administrator reset a Workforce account password.', transaction, req.ip);
    return user.id;
  });
  let sessionsRevoked = false;
  if (typeof req.sessionStore?.all === 'function' && typeof req.sessionStore?.destroy === 'function') {
    try {
      const sessions = await new Promise((resolve, reject) => req.sessionStore.all((error, value) => error ? reject(error) : resolve(value)));
      for (const [sid, session] of Object.entries(sessions || {})) {
        if (Number(session.userId) === userId) await new Promise((resolve, reject) => req.sessionStore.destroy(sid, error => error ? reject(error) : resolve()));
      }
      sessionsRevoked = true;
    } catch { /* Password and audit entry are committed; report revocation limits. */ }
  }
  res.json({ success: true, sessionsRevoked, message: sessionsRevoked ? 'Password reset and existing sessions signed out.' : 'Password reset. The session store could not revoke existing sessions; they remain active until logout or expiry.' });
});

export const listAdminWorkers = adminEndpoint(async (req, res) => {
  const page = pageFor(req), search = '%' + String(req.query.search || '').trim().slice(0, 100) + '%';
  const replacements = { search, offset: (page - 1) * 15 };
  const where = `w.first_name LIKE :search OR w.last_name LIKE :search OR w.worker_code LIKE :search`;
  const data = await select(`SELECT w.id,w.worker_code,w.first_name,w.last_name,w.user_id,u.email FROM workers w LEFT JOIN users u ON u.id=w.user_id WHERE ${where} ORDER BY w.id DESC LIMIT 15 OFFSET :offset`, replacements);
  const [count] = await select(`SELECT COUNT(*) AS total FROM workers w WHERE ${where}`, replacements);
  paged(res, data, count.total, page);
});

export const availableWorkerUsers = adminEndpoint(async (req, res) => {
  const search = '%' + String(req.query.search || '').trim().slice(0, 100) + '%';
  const data = await select(`SELECT u.id,u.name,u.email FROM users u
    WHERE (u.email LIKE :search OR u.name LIKE :search)
    AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND r.role_name='Worker')
    AND NOT EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND r.role_name<>'Worker')
    AND NOT EXISTS (SELECT 1 FROM workers w WHERE w.user_id=u.id) ORDER BY u.name,u.id LIMIT 51`, { search });
  res.json({ success: true, data: data.slice(0, 50), hasMore: data.length > 50 });
});

export const linkAdminWorker = adminEndpoint(async (req, res) => {
  onlyFields(req.body, ['user_id']);
  const result = await sequelize.transaction(async transaction => {
    await confirmAdmin(req, transaction);
    const user = await managedUser(req.body.user_id, transaction);
    const worker = await linkWorker(user, req.params.id, transaction);
    await auditAdmin(req.currentUser.id, 'WORKER_LINKED', user.id, `Linked existing worker profile ${worker.id} to the existing Worker account.`, transaction, req.ip);
    return { worker_id: worker.id, user_id: user.id };
  });
  res.json({ success: true, message: 'Worker profile linked successfully.', data: result });
});

export const listAdminRoles = adminEndpoint(async (req, res) => {
  const roles = await select('SELECT id,role_name,description FROM roles ORDER BY role_name');
  const grants = await select(`SELECT rp.role_id,p.permission_name,p.module_name FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id ORDER BY p.module_name,p.permission_name`);
  res.json({ success: true, data: roles.map(role => ({ ...role, permissions: grants.filter(p => p.role_id === role.id) })) });
});

export const listAdminActivity = adminEndpoint(async (req, res) => {
  const page = pageFor(req), search = '%' + String(req.query.search || '').trim().slice(0, 100) + '%';
  const where = `a.module_name='Workforce Administration' AND (a.action LIKE :search OR a.description LIKE :search OR u.name LIKE :search)`;
  const data = await select(`SELECT a.id,a.action,a.record_id,a.description,a.ip_address,a.created_at,u.name AS actor FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE ${where} ORDER BY a.created_at DESC,a.id DESC LIMIT 15 OFFSET :offset`, { search, offset: (page - 1) * 15 });
  const [count] = await select(`SELECT COUNT(*) AS total FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE ${where}`, { search });
  paged(res, data, count.total, page);
});

export const adminNotifications = adminEndpoint(async(req,res)=>{
 const page=pageFor(req);
 const where="a.module_name='Workforce Administration'";
 const data=await select(`SELECT a.id,a.action,a.description,a.created_at,u.name AS actor FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE ${where} ORDER BY a.id DESC LIMIT 15 OFFSET :offset`,{offset:(page-1)*15});
 const [count]=await select(`SELECT COUNT(*) AS total,COALESCE(MAX(a.id),0) AS newest_id FROM audit_logs a WHERE ${where}`);
 res.json({success:true,data:data.map(r=>({id:r.id,detail:(r.actor||'Administrator')+': '+r.description,destination:'activity'})),newest_id:Number(count.newest_id),pagination:{page,total:Number(count.total),totalPages:Math.ceil(count.total/15)}});
});
