#!/usr/bin/env node
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import bcrypt from 'bcrypt';
import { QueryTypes } from 'sequelize';
import { sequelize } from '../models/db.js';
const rl = createInterface({ input, output });
const ask = async q => (await rl.question(q)).trim();

async function userCreate() {
  const name = await ask('Full name: ');
  const email = (await ask('Email: ')).toLowerCase();
  const password = await ask('Password (min 10 characters; terminal input visible): ');
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10) throw new Error('Invalid name/email or password is too short.');
  const roles = await sequelize.query('SELECT id,role_name FROM roles WHERE role_name IN (\'Safety Officer\',\'Site Supervisor\',\'Worker\',\'System Administrator\') ORDER BY id', {type:QueryTypes.SELECT});
  console.log('Available roles:', roles.map(r=>`${r.id} ${r.role_name}`).join(' | '));
  const roleId = Number(await ask('Role ID: '));
  if (!roles.some(r=>r.id===roleId)) throw new Error('Choose a listed role ID.');
  const selectedRole = roles.find(r=>r.id===roleId).role_name;
  const workerCode = selectedRole==='Worker' ? await ask('Worker code (unique, max 30): ') : null;
  if(selectedRole==='Worker' && (!workerCode || workerCode.length>30)) throw new Error('Worker code is required (1–30 characters).');
  const tx = await sequelize.transaction();
  try {
    const [created] = await sequelize.query('INSERT INTO users(name,email,password,createdAt,updatedAt) VALUES (:name,:email,:password,NOW(),NOW())',{
      replacements:{name,email,password:await bcrypt.hash(password,12)}, transaction:tx
    });
    const userId = typeof created === 'number' ? created : created?.insertId;
    await sequelize.query('INSERT INTO user_roles(user_id,role_id) VALUES (:userId,:roleId)',{replacements:{userId,roleId},transaction:tx});
    if(selectedRole==='Worker') {
      const parts=name.trim().split(/\s+/);
      const firstName=parts.slice(0,-1).join(' ') || parts[0];
      const lastName=parts.length>1 ? parts.at(-1) : parts[0];
      await sequelize.query(`INSERT INTO workers(user_id,worker_code,first_name,last_name,hire_date)
        VALUES (:userId,:workerCode,:firstName,:lastName,CURDATE())`,
        {replacements:{userId,workerCode,firstName,lastName},transaction:tx});
    }
    await tx.commit();console.log(`Created account ID ${userId} with role ${roles.find(r=>r.id===roleId).role_name}.`);
  } catch(e) { await tx.rollback();throw e; }
}

async function projectCreate() {
  const users = await sequelize.query('SELECT id,name FROM users ORDER BY id LIMIT 50',{type:QueryTypes.SELECT});
  if (!users.length) throw new Error('Create a user first: npm run user:create');
  console.log('Existing users:',users.map(u=>`${u.id} ${u.name}`).join(' | '));
  const projectManagerId=Number(await ask('Project manager user ID (existing user): '));
  if (!users.some(u=>u.id===projectManagerId)) throw new Error('Manager user ID does not exist.');
  const projectCode=await ask('Project code (unique, max 30): ');
  const projectName=await ask('Project name: ');
  const location=await ask('Location (optional): ');
  const startDate=await ask('Start date YYYY-MM-DD: ');
  const endDate=await ask('Expected end date YYYY-MM-DD: ');
  if (!projectCode || projectCode.length>30 || !projectName || projectName.length>150 || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate<startDate) throw new Error('Invalid project details or date range.');
  const [result]=await sequelize.query(`INSERT INTO projects (project_code,project_name,location,start_date,expected_end_date,project_manager_id)
    VALUES (:projectCode,:projectName,:location,:startDate,:endDate,:projectManagerId)`,{
    replacements:{projectCode,projectName,location:location||null,startDate,endDate,projectManagerId}
  });
  console.log('Created project ID:', typeof result==='number'?result:result?.insertId);
}

async function projectAssign() {
  const p=Number(await ask('Existing project ID: '));
  const u=Number(await ask('Existing user ID: '));
  const kind=await ask('Assign (s)ite supervisor or (w)orker: ');
  if (!Number.isSafeInteger(p) || p<=0 || !Number.isSafeInteger(u) || u<=0) throw new Error('IDs must be positive integers.');
  if (kind.toLowerCase()==='s') {
    await sequelize.query(`INSERT INTO project_supervisors(project_id,supervisor_id,assigned_date)
      VALUES (:p,:u,CURDATE()) ON DUPLICATE KEY UPDATE assignment_status='Active',end_date=NULL`,{replacements:{p,u}});
  } else if (kind.toLowerCase()==='w') {
    const workers=await sequelize.query('SELECT id FROM workers WHERE user_id=:u',{replacements:{u},type:QueryTypes.SELECT});
    if (!workers.length) throw new Error('User must also have a workers record (created by Workforce module).');
    await sequelize.query(`INSERT INTO worker_assignments(worker_id,project_id,assigned_date,start_date)
      VALUES (:workerId,:p,CURDATE(),CURDATE())`,{replacements:{workerId:workers[0].id,p}});
  } else throw new Error('Choose s or w.');
  console.log('Project assignment saved.');
}

try {
  await sequelize.authenticate();
  const command=process.argv[2];
  if (command==='user:create') await userCreate();
  else if(command==='project:create') await projectCreate();
  else if(command==='project:assign') await projectAssign();
  else console.log('Commands: user:create | project:create | project:assign');
} catch(e) { console.error('Command failed:',e.message);process.exitCode=1; }
finally { rl.close();await sequelize.close(); }
