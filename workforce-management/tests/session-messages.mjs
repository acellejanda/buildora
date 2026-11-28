import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import {User,sequelize} from '../models/userModel.js';
import {loginUser,loginPage,logoutUser} from '../controllers/authController.js';
const originalFind=User.findOne,originalCompare=bcrypt.compare;
try{
 User.findOne=async()=>({id:7,name:'Test HR',password:'test-hash',roles:[{role_name:'HR Manager'}]});
 bcrypt.compare=async()=>true;
 const req={body:{email:'hr@example.test',password:'test'},session:{regenerate(fn){fn();},save(fn){fn();}}};
 let destination;
 await loginUser(req,{redirect(path){destination=path;}},error=>{throw error;});
 assert.equal(destination,'/workforce/hr-manager');assert.equal(req.session.userId,7);assert.ok(req.session.welcomeMessage.includes('Welcome back, Test HR!'));
 let rendered;
 loginPage({query:{signed_out:'1'},session:{save(fn){fn();}}},{set(){},status(){return this;},render(view,data){rendered=data;}},error=>{throw error;});
 assert.equal(rendered.signedOut,true);
 let cleared=false;
 logoutUser({session:{destroy(fn){fn();}}},{clearCookie(){cleared=true;},redirect(path){destination=path;}},error=>{throw error;});
 assert.ok(cleared);assert.equal(destination,'/login?signed_out=1');
 console.log('PASS: Personalized welcome after login; logout destroys session and clears cookie; signed-out feedback rendered.');
}finally{User.findOne=originalFind;bcrypt.compare=originalCompare;await sequelize.close();}
