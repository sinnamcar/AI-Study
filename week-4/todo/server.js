// ── Module imports ───────────────────────────
const express = require('express');
const path = require('path');
const { Pool } = require('pg');

// ── Env (.env in this folder, then the repo root) ──
for (const file of [path.join(__dirname, '.env'), path.join(__dirname, '..', '..', '.env')]) {
  try { process.loadEnvFile(file); } catch { /* file missing: skip */ }
}

// ── App init & config ────────────────────────
const app = express();
const PORT = process.env.PORT || 3000;
const DATABASE_URL = (process.env.DATABASE_URL_01 || process.env.database_url || '').trim();

// ── Database (Supabase Postgres) ─────────────
const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 3,
});

let dbInitialized = false;
async function initDB() {
  if (dbInitialized) return;
  if (!DATABASE_URL) throw new Error('DATABASE_URL_01 is not set');
  await pool.query(`
    CREATE TABLE IF NOT EXISTS todos (
      id         SERIAL PRIMARY KEY,
      text       TEXT NOT NULL,
      done       BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  dbInitialized = true;
}

// ── Middleware ───────────────────────────────
app.use(express.json());
app.use(express.static(path.join(__dirname)));

app.use('/api', async (_req, res, next) => {
  try {
    await initDB();
    next();
  } catch (err) {
    console.error('DB init failed:', err.message);
    res.status(500).json({ success: false, message: 'Database initialization failed' });
  }
});

// ── Helpers ──────────────────────────────────
function parseId(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ success: false, message: 'Invalid id' });
    return null;
  }
  return id;
}

// ── API routes: todos ────────────────────────
app.get('/api/todos', async (_req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT id, text, done FROM todos ORDER BY id');
    res.json({ success: true, data: rows });
  } catch (err) { next(err); }
});

app.post('/api/todos', async (req, res, next) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) return res.status(400).json({ success: false, message: 'text is required' });
    if (text.length > 500) return res.status(400).json({ success: false, message: 'text is too long (max 500)' });
    const { rows } = await pool.query(
      'INSERT INTO todos (text) VALUES ($1) RETURNING id, text, done',
      [text]
    );
    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) { next(err); }
});

app.patch('/api/todos/:id', async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;
    const { text, done } = req.body || {};
    if (text !== undefined && (typeof text !== 'string' || !text.trim() || text.trim().length > 500)) {
      return res.status(400).json({ success: false, message: 'text must be 1–500 characters' });
    }
    if (done !== undefined && typeof done !== 'boolean') {
      return res.status(400).json({ success: false, message: 'done must be a boolean' });
    }
    if (text === undefined && done === undefined) {
      return res.status(400).json({ success: false, message: 'Nothing to update' });
    }
    const { rows } = await pool.query(
      `UPDATE todos
          SET text = COALESCE($2, text),
              done = COALESCE($3, done)
        WHERE id = $1
        RETURNING id, text, done`,
      [id, text === undefined ? null : text.trim(), done === undefined ? null : done]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Todo not found' });
    res.json({ success: true, data: rows[0] });
  } catch (err) { next(err); }
});

app.delete('/api/todos/done', async (_req, res, next) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM todos WHERE done = true');
    res.json({ success: true, data: { deleted: rowCount } });
  } catch (err) { next(err); }
});

app.delete('/api/todos/:id', async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;
    const { rowCount } = await pool.query('DELETE FROM todos WHERE id = $1', [id]);
    if (!rowCount) return res.status(404).json({ success: false, message: 'Todo not found' });
    res.json({ success: true, data: { id } });
  } catch (err) { next(err); }
});

// ── API 404 ──────────────────────────────────
app.use('/api', (_req, res) => {
  res.status(404).json({ success: false, message: 'Not found' });
});

// ── SPA fallback (Express 5 문법) ─────────────
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ── Error handler ────────────────────────────
app.use((err, _req, res, _next) => {
  console.error(err.message);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

// ── Startup & export ─────────────────────────
if (require.main === module) {
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
}
module.exports = app;
