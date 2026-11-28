import express from 'express';
import session from 'express-session';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import hbs from 'hbs';
import env from './config/env.js';
import { sequelize } from './models/db.js';
import { ensureSafetyArchive } from './migrate.js';
import routes from './routes/index.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const app = express();
if (env.NODE_ENV === 'production') app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(express.static(path.join(root, 'public'), { index: false }));
app.use(session({
  name: 'buildora.sid', secret: env.SESSION_SECRET, resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000 }
}));
app.engine('xian', hbs.__express);
app.set('views', path.join(root, 'views'));
app.set('view engine', 'xian');
app.use(routes);
app.use((_req, res) => res.status(404).json({ message: 'Page not found.' }));
app.use((err, req, res, _next) => {
  console.error(err);
  const status = err.status || 500;
  if (req.path.startsWith('/api/')) return res.status(status).json({ message: status === 500 ? 'Server error. Check terminal logs.' : err.message });
  res.status(status).send('Something went wrong. Check the terminal log.');
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await sequelize.authenticate();
    await ensureSafetyArchive();
    app.listen(env.PORT, () => console.log(`BUILDORA Safety running at http://localhost:${env.PORT}`));
  } catch (e) {
    console.error('Cannot start. Check MySQL and import database/buildora_system.sql first:', e.message);
    process.exitCode = 1;
  }
}
export default app;
