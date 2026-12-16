import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { createDb } from './data/seed.js';
import { ensureBootstrapAdmins, openDb } from './connect/db.js';
import { authOptionsFromEnv } from './connect/auth.js';
import { loadSampleDistrict } from './connect/demo.js';

const auth = authOptionsFromEnv();
const sql = openDb();
ensureBootstrapAdmins(sql, (process.env.ADMIN_EMAILS ?? '').split(','));
if (process.env.SAMPLE_DATA === '1' && loadSampleDistrict(sql)) console.log('Loaded the sample district (synthetic roster and fall results).');

if (auth.devLogin) console.warn('WARNING: DEV_LOGIN=1 lets anyone sign in as any staff member. Use it only with sample data, never on a pilot server.');
if (!process.env.DATA_DIR) console.warn('DATA_DIR is not set, so district data is kept in memory and lost on restart.');
if (!auth.google && !auth.microsoft && !auth.devLogin) console.warn('No sign-in is set up. Set GOOGLE_CLIENT_ID/SECRET or MICROSOFT_CLIENT_ID/SECRET (see docs/deploy-ubuntu.md).');

const app = createApp(createDb(), { sql, auth });
const port = Number(process.env.PORT) || 3001;
const host = process.env.HOST ?? (process.env.NODE_ENV === 'production' ? '127.0.0.1' : 'localhost');
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

// In production, serve the built React app from the same port.
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(port, host, () => {
  console.log(`Ed Apps on http://${host}:${port}`);
});
