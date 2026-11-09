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
    
import express from "express";
import path from "path";
import session from "express-session";
import router from "./routes/index.js";
import fs from 'fs';
import hbs from "hbs";
import { fileURLToPath } from "url";
import { dirname } from "path";
import "dotenv/config";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(process.cwd(), "public")));


if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET is missing in .env");
}

app.use(session({
  name: "buildora.sid",
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 24 * 60 * 60 * 1000
  }
}));


app.engine("xian", async (filePath, options, callback) => {
  try {
     const originalPartialsDir = hbs.partialsDir;
    hbs.partialsDir = path.join(__dirname, 'views');

    const result = await new Promise((resolve, reject) => {
      hbs.__express(filePath, options, (err, html) => {
        if (err) return reject(err);
        resolve(html);
      });
    });

    hbs.partialsDir = originalPartialsDir;
    callback(null, result);
  } catch (err) {
    callback(err);
  }
});

app.set("views", path.join(__dirname, "views"));
app.set("view engine", "xian");
hbs.registerPartial("workforce-top", fs.readFileSync(path.join(__dirname, "views/workforce/partials/top.xian"), "utf8"));
hbs.registerPartial("workforce-bottom", fs.readFileSync(path.join(__dirname, "views/workforce/partials/bottom.xian"), "utf8"));
hbs.registerHelper("eq", (a, b) => String(a) === String(b));
hbs.registerHelper("hasRole", (roles, role) => Array.isArray(roles) && roles.includes(role));
hbs.registerHelper("isActive", (target, currentPath) => currentPath === target || currentPath.startsWith(`${target}/`));
hbs.registerHelper("navClass", (target, currentPath) => {
  const active = currentPath === target || currentPath.startsWith(`${target}/`);
  return `min-w-fit rounded-md border-l-4 px-3 py-3 text-sm ${active ? "border-amber-400 bg-white/10 font-bold text-white" : "border-transparent text-slate-300 hover:bg-white/10 hover:text-white"}`;
});
hbs.registerHelper("contains", (items, value) => Array.isArray(items) && items.map(String).includes(String(value)));
hbs.registerHelper("time", (value) => {
  if (!value) return "-";
  if (value instanceof Date) return new Intl.DateTimeFormat("en-PH", { hour: "2-digit", minute: "2-digit" }).format(value);
  return String(value).slice(0, 5);
});
hbs.registerHelper("array", (...items) => items.slice(0, -1));
app.use((req, res, next) => { res.locals.currentPath = req.path; next(); });
const partialsDir = path.join(__dirname, "views/partials");
fs.readdir(partialsDir, (err, files) => {
  if (err) {
    console.error("âŒ Could not read partials directory:", err);
    return;
  }

   files
    .filter(file => file.endsWith('.xian'))
    .forEach(file => {
      const partialName = file.replace('.xian', ''); 
      const fullPath = path.join(partialsDir, file);

      fs.readFile(fullPath, 'utf8', (err, content) => {
        if (err) {
          console.error(`âŒ Failed to read partial: ${file}`, err);
          return;
        }
        hbs.registerPartial(partialName, content);
        
      });
    });
});

app.use("/", router);

export default app;

if (!process.env.ELECTRON) {
  const server = app.listen(PORT, () => {
    console.log(`\u{1F525} XianFire running at http://localhost:${PORT}`);
  });

  server.on("error", (error) => {
    if (error.code === "EADDRINUSE") {
      console.error(`Port ${PORT} is already in use. Stop the other server, then start Buildora again.`);
      return;
    }

    console.error("Failed to start XianFire:", error);
    process.exitCode = 1;
  });
}






