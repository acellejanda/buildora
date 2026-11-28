
/*
MIT License

Copyright (c) 2025 Christian I. Cabrera || XianFire Framework
Mindoro State University - Philippines

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject
to the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES
OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE
OR OTHER DEALINGS IN THE SOFTWARE.
*/

// ========================================
// BUILDORA WORKFORCE MANAGEMENT
// XIANFIRE APPLICATION ENTRY POINT
// ========================================

import './config/env.js';

import express from "express";
import path from "node:path";
import session from "express-session";
import flash from "connect-flash";
import hbs from "hbs";

import {
  fileURLToPath,
  pathToFileURL
} from "node:url";

import router from "./routes/index.js";
import { isDatabaseUnavailable } from "./models/db.js";

// ========================================
// APPLICATION DIRECTORY
// ========================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "";

const isProduction =
  process.env.NODE_ENV === "production";

// ========================================
// VALIDATE CONFIGURATION
// ========================================

if (
  !Number.isInteger(PORT) ||
  PORT < 1 ||
  PORT > 65535
) {
  throw new Error("Invalid PORT in .env");
}

if (
  !process.env.SESSION_SECRET ||
  process.env.SESSION_SECRET.length < 32
) {
  throw new Error(
    "SESSION_SECRET must contain at least 32 characters."
  );
}

// ========================================
// EXPRESS CONFIGURATION
// ========================================

app.disable("x-powered-by");

if (isProduction) {
  // Enable only behind a correctly configured
  // trusted reverse proxy with HTTPS.
  app.set("trust proxy", 1);
}

// Parse incoming forms before CSRF verification.
app.use(express.json({
  limit: "1mb"
}));

app.use(express.urlencoded({
  extended: true,
  limit: "1mb"
}));

// ========================================
// STATIC FILES
// ========================================

app.use(
  express.static(
    path.join(__dirname, "public")
  )
);

// ========================================
// SECURE SESSION CONFIGURATION
// ========================================

// Use only ONE session middleware.
// It must execute before authentication routes.

app.use(session({
  name: "buildora.sid",

  secret: process.env.SESSION_SECRET,

  resave: false,
  saveUninitialized: false,
  rolling: false,

  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: 8 * 60 * 60 * 1000
  }
}));

// ========================================
// FLASH MESSAGES
// ========================================

app.use(flash());

app.use((req, res, next) => {
  res.locals.success_msg =
    req.flash("success_msg");

  res.locals.error_msg =
    req.flash("error_msg");

  next();
});

// ========================================
// XIANFIRE VIEW ENGINE
// ========================================

const viewsDirectory = path.join(
  __dirname,
  "views"
);

app.set("views", viewsDirectory);

app.engine(
  "xian",
  (filePath, options, callback) => {
    hbs.__express(
      filePath,
      options,
      callback
    );
  }
);

app.set("view engine", "xian");

// ========================================
// DISABLE PUBLIC REGISTRATION
// ========================================

app.all("/register", (req, res) => {
  return res.status(404).send(
    "BUILDORA: Registration is disabled."
  );
});

// ========================================
// MAIN APPLICATION ROUTES
// ========================================

// routes/index.js handles authentication
// and role-based Workforce routes.

app.use("/", router);

// ========================================
// 404 HANDLER
// ========================================

app.use((req, res) => {
  return res.status(404).send(
    "BUILDORA: Page not found."
  );
});

// ========================================
// GLOBAL ERROR HANDLER
// ========================================

app.use((error, req, res, next) => {
  if (isDatabaseUnavailable(error)) {
    console.error("[BUILDORA DATABASE] Database connection unavailable:", error.original?.code || error.parent?.code || error.code || error.name);
    if (res.headersSent) return next(error);
    res.set("Cache-Control", "no-store");
    res.set("Retry-After", "15");
    const message = "The database server is currently unavailable. Please try again shortly or contact your system administrator.";
    if (req.path.startsWith("/workforce/api/") || req.get("Accept")?.includes("application/json")) {
      return res.status(503).json({ success: false, code: "DATABASE_UNAVAILABLE", message });
    }
    return res.status(503).send("BUILDORA: " + message);
  }
  console.error(
    "[BUILDORA ERROR]",
    error
  );

  if (res.headersSent) {
    return next(error);
  }

  return res.status(500).send(
    "BUILDORA: An internal server error occurred."
  );
});

// ========================================
// EXPORT EXPRESS APPLICATION
// ========================================

export default app;

// ========================================
// START XIANFIRE SERVER
// ========================================

export const startServer = (port = PORT) => {
  return new Promise((resolve, reject) => {

    // If HOST is not specified, Node listens
    // on the system's default interfaces.
    const server = HOST
      ? app.listen(port, HOST)
      : app.listen(port);

    // A listening HTTP server normally
    // keeps the Node.js process active.

    server.once("listening", () => {
      const address = server.address();

      const actualPort =
        typeof address === "object"
          ? address.port
          : port;

      console.log(`🔥 XianFire running at http://localhost:${actualPort}`);

      resolve(server);
    });

    server.once("error", (error) => {
      console.error(
        "[BUILDORA SERVER ERROR]",
        error.message
      );

      reject(error);
    });
  });
};

// ========================================
// DIRECT EXECUTION / ELECTRON SUPPORT
// ========================================

const isDirectRun =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(
    path.resolve(process.argv[1])
  ).href;

// Automatically start when running:
// node index.js
//
// Electron can import this application
// and control server startup separately.

if (
  isDirectRun &&
  !process.env.XIAN_ELECTRON
) {
  startServer().catch((error) => {
    console.error(
      "Failed to start BUILDORA:",
      error.message
    );

    process.exitCode = 1;
  });
}
