#!/usr/bin/env node
/*
MIT License

Copyright (c) 2025 Christian I. Cabrera || XianFire Framework
Mindoro State University - Philippines

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(projectRoot);
const [command = 'start', ...rest] = process.argv.slice(2);
const commands = {
  'create:model': args => generate(['model', ...args]),
  'create:controller': args => generate(['controller', ...args]),
  'create:add-middleware': args => generate(['middleware', ...args]),
  'create:upload-middleware': args => generate(['upload-middleware', ...args]),
  'route:list': listRoutes, 'route:cache': configureRouteCache,
  'seed:workforce': seedWorkforce, 'admin:setup': setupInitialAdmin, check: checkProject
};
if (['help','--help','-h'].includes(command)) {
  console.log('BUILDORA / XianFire CLI\n\nCommands:\n  start, dev, migrate\n  create:model <Name>\n  create:controller <Name>\n  create:add-middleware <Name>\n  create:upload-middleware <Name>\n  route:list\n  route:cache\n  seed:workforce --seed\n  admin:setup --authorize-initial-admin\n  check');
} else if (commands[command]) {
  try { await commands[command](rest); } catch (error) { console.error(error.message); process.exitCode=1; }
} else {
  const scripts={start:['index.js'],s:['index.js'],dev:['node_modules/nodemon/bin/nodemon.js','index.js'],d:['node_modules/nodemon/bin/nodemon.js','index.js'],migrate:['migrate.js'],m:['migrate.js']};
  if(!scripts[command]) { console.error('Unknown command. Use xian help.'); process.exitCode=1; }
  else { const child=spawnSync(process.execPath,[...scripts[command],...rest],{cwd:projectRoot,stdio:'inherit',windowsHide:true}); if(child.error)throw child.error;process.exitCode=child.status??1; }
}

async function setupInitialAdmin(args = []) {
  if (!args.includes('--authorize-initial-admin') || !process.stdin.isTTY) {
    throw new Error('Use an interactive terminal: npm run admin:setup -- --authorize-initial-admin. Passwords must be entered privately at the prompt, never as command arguments.');
  }
  const { default: inquirer } = await import('inquirer');
  const { provisionInitialAdmin } = await import('../services/adminAccounts.js');
  const { sequelize } = await import('../models/db.js');
  try {
    const answer = await inquirer.prompt([
      { type: 'input', name: 'name', message: 'Initial administrator name:' },
      { type: 'input', name: 'email', message: 'Initial administrator email:' },
      { type: 'password', mask: '*', name: 'password', message: 'Password (12+ characters, up to 72 UTF-8 bytes):' },
      { type: 'password', mask: '*', name: 'confirmation', message: 'Confirm password:' },
      { type: 'confirm', name: 'authorized', default: false, message: 'Are you authorized to create the FIRST System Administrator in this database?' }
    ]);
    const user = await provisionInitialAdmin(answer);
    console.log(`Initial administrator created: ${user.email}. Sign in at /login; your dashboard is /admin.`);
  } finally { await sequelize.close(); }
}

async function generate(cliArgs=[]) {
const {default:fs} = await import("fs/promises");
const {default:path} = await import("path");
const args = cliArgs;

if (args.length < 2) {
  console.log(`
🚀 XianFire Model, Express Controller & Middleware Generator

Usage:
  xian create:model <ModelName>
  xian create:controller <ControllerName>
  xian create:add-middleware <MiddlewareName>
  xian create:upload-middleware <MiddlewareName>

Or with npm directly:
  npm run create:model User
  npm run create:controller userController
  npm run create:add-middleware auth
  npm run create:upload-middleware upload

Examples:
  xian create:model User
  xian create:controller userController
  xian create:add-middleware auth
  xian create:upload-middleware upload

Note: Controller names are typically camelCase (e.g., userController, productController)
Note: Middleware names are typically camelCase (e.g., auth, admin, guest) and are
      written to middleware/<name>.js. Generating the first auth middleware also
      makes sure models/userModel.js has a "role" ENUM column (MySQL/Sequelize only).
`);
  process.exit(0);
}

const type = args[0]; // 'model' or 'controller'
const name = args[1]; // e.g., 'User' or 'userController'

// Ensure directories exist
const ensureDir = async (dir) => {
  try {
    await fs.access(dir);
  } catch {
    await fs.mkdir(dir, { recursive: true });
  }
};

// PascalCase for model names
const toPascalCase = (str) => {
  return str
    .replace(/[^a-zA-Z0-9]/g, ' ')
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join('');
};

// camelCase for controller names
const toCamelCase = (str) => {
  const pascal = toPascalCase(str);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
};

// Generate Model (Sequelize for MySQL, Mongoose for MongoDB, Firestore helpers for Firebase)
const createModel = async (modelName) => {
  const modelDir = path.join(process.cwd(), 'models');
  await ensureDir(modelDir);

  const pascalName = toPascalCase(modelName);
  const modelPath = path.join(modelDir, `${pascalName}.js`);

  let modelContent = `
  /*
    MIT License
    
    Copyright (c) 2025 Christian I. Cabrera || XianFire Framework
    Mindoro State University - Philippines

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.
    */
  // Firebase doesn't require predefined models.
  // Use Firestore directly in controllers or create helper functions here.
  // Collection name: "${pascalName.toLowerCase()}"

  import { DataTypes } from "sequelize";
import { sequelize } from "./db.js";


export const ${pascalName} = sequelize.define("${pascalName.toLowerCase()}", {

  FirstName: { type: DataTypes.STRING, allowNull: false },
  LastName: { type: DataTypes.STRING, allowNull: false },
  MiddleName: { type: DataTypes.STRING, allowNull: false },
  Program: { type: DataTypes.STRING, allowNull: false },
  YearLevel: { type: DataTypes.STRING, allowNull: false },
  Section: { type: DataTypes.STRING, allowNull: false },
});
export { sequelize }; 
  `.trim();

  await fs.writeFile(modelPath, modelContent);
  console.log(`✅ Model created: ${modelPath}`);
};

// Generate Express Controller (named exports)
const createController = async (controllerName) => {
  const controllerDir = path.join(process.cwd(), 'controllers');
  await ensureDir(controllerDir);

  const camelName = toCamelCase(controllerName); // e.g., userController
  const pascalModelName = toPascalCase(camelName.replace(/controller$/, '')); // e.g., User
  const controllerPath = path.join(controllerDir, `${camelName}.js`);

  const controllerContent = `
/*
    MIT License
    
    Copyright (c) 2025 Christian I. Cabrera || XianFire Framework
    Mindoro State University - Philippines

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.
    */
import { ${pascalModelName}, sequelize } from "../models/${pascalModelName}.js";
await sequelize.sync();
const ${camelName} ={
  index: async (req, res) => {
    res.send("Index Page");
  },
};
export { ${camelName} };
`.trim();

  await fs.writeFile(controllerPath, controllerContent);
  console.log(`✅ Express Controller created: ${controllerPath}`);
};

// ─── Middleware (auth / role guards) ────────────────────────────────────────
const USER_ROLE_FIELD = 'role: { type: DataTypes.ENUM("admin", "staff", "visitors"), allowNull: false, defaultValue: "visitors" }';

// Ensure models/userModel.js declares the "role" ENUM column (Sequelize models only).
// Idempotent: an existing "role" field is never duplicated or overwritten.
const ensureUserRole = async () => {
  const userModelPath = path.join(process.cwd(), 'models', 'userModel.js');

  let source;
  try {
    source = await fs.readFile(userModelPath, 'utf-8');
  } catch {
    console.log('⚠️  models/userModel.js not found — skipped the "role" column. Generate the model first: npm run create:model User');
    return;
  }

  if (/^[ \t]*role[ \t]*:/m.test(source)) {
    console.log('ℹ️  models/userModel.js already has a "role" field — left untouched.');
    return;
  }

  const defineIndex = source.indexOf('sequelize.define(');
  if (defineIndex === -1) {
    console.log('ℹ️  models/userModel.js is not a Sequelize model — add the "role" column manually.');
    return;
  }

  // Walk from the attributes object's opening brace to its matching close brace.
  const openIndex = source.indexOf('{', defineIndex);
  if (openIndex === -1) {
    console.log('⚠️  Could not parse models/userModel.js — add the "role" column manually.');
    return;
  }

  let closeIndex = -1;
  let depth = 0;
  for (let i = openIndex; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) {
        closeIndex = i;
        break;
      }
    }
  }

  if (closeIndex === -1) {
    console.log('⚠️  Could not parse models/userModel.js — add the "role" column manually.');
    return;
  }

  const before = source.slice(0, closeIndex).replace(/\s+$/, '');
  const after = source.slice(closeIndex);
  const separator = before.endsWith(',') ? '' : ',';

  let updated = before + separator + '\n  ' + USER_ROLE_FIELD + '\n' + after;

  // ENUM needs DataTypes in scope.
  if (!/import[^\n]*\bDataTypes\b[^\n]*sequelize/.test(updated)) {
    updated = 'import { DataTypes } from "sequelize";\n' + updated;
  }

  await fs.writeFile(userModelPath, updated);
  console.log('✅ Added "role" ENUM (admin / staff / visitors) to models/userModel.js');
};

const createMiddleware = async (middlewareName) => {
  const middlewareDir = path.join(process.cwd(), 'middleware');
  await ensureDir(middlewareDir);

  const camelName = toCamelCase(middlewareName); // e.g., auth
  // "auth" -> requireAuth, "admin" -> requireAdmin,
  // and an already-prefixed "requireAdmin" -> requireAdmin (never requireRequireAdmin)
  const guardBase = toPascalCase(middlewareName.replace(/^require/i, '')) || toPascalCase(middlewareName);
  const guardName = 'require' + guardBase;
  const middlewarePath = path.join(middlewareDir, `${camelName}.js`);

  const authMiddleware = `
/*
    MIT License

    Copyright (c) 2025 Christian I. Cabrera || XianFire Framework
    Mindoro State University - Philippines

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.
    */

import { User } from "../models/userModel.js";

export const ${guardName} = async (req, res, next) => {
  if (!req.session.userId) return res.redirect("/login");

  try {
    const user = await User.findByPk(req.session.userId);
    if (!user) {
      req.session.userId = null;
      return res.redirect("/login");
    }

    req.user = user;
    res.locals.currentUser = user;
    next();
  } catch (error) {
    next(error);
  }
};

export const requireRole = (role) => [
  ${guardName},
  (req, res, next) => {
    const allowed = Array.isArray(role) ? role : [role];

    if (!req.user || !allowed.includes(req.user.role)) {
      req.session.success = "You do not have permission to perform this action.";
      return res.redirect("/login");
    }

    next();
  },
];

// Usage in routes/index.js:
//   import { ${guardName}, requireRole } from "../middleware/${camelName}.js";
//
//   router.get("/dashboard", ${guardName}, dashboardPage);
//   router.get("/admin", requireRole("admin"), adminPage);
//   router.get("/staff", requireRole(["admin", "staff"]), staffPage);
`.trim();

  await fs.writeFile(middlewarePath, authMiddleware);
  console.log(`✅ Middleware created: ${middlewarePath}`);

  await ensureUserRole();
};

const createUploadMiddleware = async (middlewareName) => {
  const middlewareDir = path.join(process.cwd(), 'middleware');
  await ensureDir(middlewareDir);

  const camelName = toCamelCase(middlewareName);
  const middlewarePath = path.join(middlewareDir, `${camelName}.js`);
  const uploadMiddleware = `
import multer from "multer";
import path from "node:path";
import crypto from "node:crypto";
import fs from "node:fs";

const uploadDir = path.resolve("public/uploads");

fs.mkdirSync(uploadDir, { recursive: true });

const allowedTypes = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },

  filename: (req, file, cb) => {
    const extension = allowedTypes[file.mimetype];

    cb(null, crypto.randomUUID() + extension);
  },
});

export const upload = multer({
  storage,
  limits: {
    fileSize: 2 * 2048 * 2048,
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    if (!allowedTypes[file.mimetype]) {
      return cb(new Error("Unsupported image format."));
    }

    cb(null, true);
  },
});
`.trim();

  await fs.writeFile(middlewarePath, uploadMiddleware);
  console.log(`✅ Upload middleware created: ${middlewarePath}`);
};

// Run based on type
(async () => {
  try {
    if (type === 'model') {
      await createModel(name);
    } else if (type === 'controller') {
      await createController(name);
    } else if (type === 'middleware') {
      await createMiddleware(name);
    } else if (type === 'upload-middleware') {
      await createUploadMiddleware(name);
    } else {
      console.error('❌ Unknown type. Use "model", "controller", "middleware", or "upload-middleware".');
      process.exit(1);
    }
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
})();
}

async function configureRouteCache() {
  // Workforce responses contain private session-scoped data.
  console.log('Workforce routes use Cache-Control: no-store. Shared response caching is disabled.');
}

async function seedWorkforce(cliArgs=[]) {
const {User,Role,UserRole}=await import('../models/userModel.js');
await import("dotenv/config");
const {default:bcrypt} = await import("bcryptjs");
const { sequelize } = await import("../models/db.js");
// BUILDORA WORKFORCE TEST ACCOUNTS
const accounts = [
  {
    name: "Workforce HR Manager",
    email: "hr@buildora.local",
    role: "HR Manager"
  },
  {
    name: "Site Supervisor",
    email: "supervisor@buildora.local",
    role: "Site Supervisor"
  },
  {
    name: "Construction Worker",
    email: "worker@buildora.local",
    role: "Worker"
  }
];

const password = process.env.DEV_SEED_PASSWORD;
const resetExisting = process.argv.includes("--reset-existing");

// Development only
if (
  process.env.NODE_ENV !== "development" ||
  process.env.DB_NAME !== "buildora_system" ||
  !process.argv.includes("--seed") ||
  password !== "buildora123"
) {
  console.error("Development seeding only.");
  process.exit(1);
}

try {
  await sequelize.authenticate();

  console.log("BUILDORA DATABASE CONNECTED");

  for (const account of accounts) {

    const role = await Role.findOne({
      where: {
        role_name: account.role
      }
    });

    if (!role) {
      throw new Error(`Role not found: ${account.role}`);
    }

    const existing = await User.findOne({
      where: {
        email: account.email
      }
    });

    if (existing) {

      const assignment = await UserRole.findOne({
        where: {
          user_id: existing.id,
          role_id: role.id
        }
      });

      if (!assignment) {
        console.log(
          `SKIPPED: ${account.email} has no ${account.role} role.`
        );
        continue;
      }

      if (!resetExisting) {
        console.log(`ALREADY EXISTS: ${account.email}`);
        continue;
      }

      const hash = await bcrypt.hash(password, 12);

      await existing.update({
        password: hash
      });

      console.log(`PASSWORD UPDATED: ${account.email}`);
      continue;
    }

    const hash = await bcrypt.hash(password, 12);

    await sequelize.transaction(async (transaction) => {

      const user = await User.create({
        name: account.name,
        email: account.email,
        password: hash
      }, { transaction });

      await UserRole.create({
        user_id: user.id,
        role_id: role.id
      }, { transaction });

    });

    console.log(`ACCOUNT CREATED: ${account.email}`);
  }

  console.log("-------------------------------");
  console.log("WORKFORCE ACCOUNT SETUP COMPLETE");

} catch (error) {
  console.error("ERROR:", error.message);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}

}

async function listRoutes() {
  const {default: router} = await import('../routes/index.js');
  const rows=[];
  function walk(stack,prefix='') {
    for(const layer of stack) {
      if(layer.route) rows.push({method:Object.keys(layer.route.methods).join(',').toUpperCase(),path:prefix+layer.route.path});
      else if(layer.handle?.stack) {
        const source=layer.regexp.source;
        const mount=source.split('\\/?')[0].replace(/^\^/,'').replace(/\\\//g,'/');
        walk(layer.handle.stack,prefix+(mount==='/'?'':mount));
      }
    }
  }
  walk(router.stack);console.table(rows);console.log(rows.length+' registered routes');
  const {sequelize}=await import('../models/db.js');await sequelize.close();
}
async function checkProject() {
  const files=[];
  function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){if(entry.name==='node_modules'||entry.name==='.git')continue;const file=path.join(dir,entry.name);if(entry.isDirectory())walk(file);else files.push(file);}}
  walk(projectRoot);
  for(const file of files.filter(file=>file.endsWith('.js'))) {
    const result=spawnSync(process.execPath,['--check',file],{encoding:'utf8',windowsHide:true});
    if(result.status!==0)throw Error(result.stderr);
  }
  const {default:hbs}=await import('hbs');
  for(const file of files.filter(file=>file.endsWith('.xian'))) hbs.compile(fs.readFileSync(file,'utf8'))({name:'Check',csrfToken:'a'.repeat(64)});
  await import('../routes/index.js');
  const {sequelize}=await import('../models/db.js');
  try { await sequelize.authenticate();console.log('JavaScript syntax, Xian views, route imports, authentication models, and database connectivity: PASS'); }
  finally { await sequelize.close(); }
}
