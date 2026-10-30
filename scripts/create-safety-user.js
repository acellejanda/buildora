// Local setup only. Never expose this script as a public route.
import 'dotenv/config';
import inquirer from 'inquirer';
import bcrypt from 'bcrypt';
import { sequelize } from '../models/db.js';
try {
 const a=await inquirer.prompt([{name:'name',message:'Safety Officer name:',validate:v=>!!v.trim()},{name:'email',message:'Email:',validate:v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)},{name:'password',type:'password',mask:'*',message:'New password (12+ characters):',validate:v=>v.length>=12}]);
 const hash=await bcrypt.hash(a.password,12);
 await sequelize.transaction(async transaction=>{
  const [users]=await sequelize.query('SELECT id FROM users WHERE email=:email',{replacements:{email:a.email.trim().toLowerCase()},transaction});
  if(users.length)throw Error('Account already exists. Ask the owner to assign its role; no changes made.');
  const [roles]=await sequelize.query("SELECT id FROM roles WHERE role_name='Safety Officer'",{transaction});
  if(!roles.length)throw Error('Safety Officer role missing. Import the group SQL first.');
  const [id]=await sequelize.query('INSERT INTO users (name,email,password,createdAt,updatedAt) VALUES (:name,:email,:password,NOW(),NOW())',{replacements:{name:a.name.trim(),email:a.email.trim().toLowerCase(),password:hash},transaction});
  await sequelize.query('INSERT INTO user_roles (user_id,role_id) VALUES (:user,:role)',{replacements:{user:id,role:roles[0].id},transaction});
 });
 console.log('Safety Officer created. Sign in at http://localhost:3000/safety');
}catch(e){console.error(e.message);process.exitCode=1;}finally{await sequelize.close();}
