// ── 연말 방명록 서버 ─────────────────────────
// 인사를 Supabase DB(entries 표)에서 읽고, 새 인사·공감·지우기도 같은 표에 저장한다.
// 글은 로그인한 사람만 쓸 수 있다 (auth.js).
// 표를 처음 만들 때는 `npm run setup` 을 한 번 실행한다 (db-setup.js).
const express = require('express');
const pool = require('./db');
const auth = require('./auth');

const app = express();
const PORT = process.env.PORT || 3000;

const WINDOWS_PER_FLOOR = 4;
const MIN_FLOORS = 4;
const MAX_FLOORS = 100;
const MAX_NAME = 12;
const MAX_MESSAGE = 100;
const MAX_ENTRIES = 300;

const TOPICS = ['고마웠어요', '새해엔', '안부 전해요'];
const CURTAINS = ['red', 'green', 'blue', 'cream'];
const FIGURES = ['tree', 'cat', 'candle', 'snowman'];

// 화면에 보낼 칸만 고른다. 지우기 열쇠(delete_key)는 비밀이라 여기 넣지 않는다
const PUBLIC_COLUMNS = `id, slot, name, topic, message, curtain, figure, likes, to_char(date, 'YYYY-MM-DD') AS date, user_id`;
// 글쓴이의 회원 번호 대신, 보는 사람이 쓴 글인지(mine)만 알려 준다
const toPublic = ({ user_id: userId, ...entry }, user) => ({ ...entry, mine: Boolean(user) && userId === user.id });

// Vercel 서버는 외국 시간을 쓰므로 한국 날짜로 맞춘다 (예: 2026-12-26)
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
const isId = (value) => /^\d{1,9}$/.test(value);
const fail = (res, status, message) => res.status(status).json({ success: false, message });

// ── 미들웨어와 화면 ───────────────────────────
app.use(express.json({ limit: '10kb' }));
app.use(auth.readUser);

// 화면만 공개한다. .env 에 DB 비밀번호가 있어서 폴더 전체를 공개하지 않는다
app.get('/', (_req, res) => res.sendFile('index.html', { root: __dirname }));

// ── API: 회원가입·로그인 ───────────────────────
app.use('/api/auth', auth.router);

// ── API: 인사 ────────────────────────────────
app.get('/api/entries', async (req, res) => {
  const { rows } = await pool.query(`SELECT ${PUBLIC_COLUMNS} FROM entries ORDER BY id`);
  res.set('Cache-Control', 'no-store').json({ success: true, data: rows.map((row) => toPublic(row, req.user)) });
});

app.post('/api/entries', auth.requireUser, async (req, res) => {
  const body = req.body || {};
  const text = (value) => (typeof value === 'string' ? value : '');
  const name = text(body.name).replace(/\s+/g, ' ').trim();
  const message = text(body.message).replace(/\r\n?/g, '\n').trim();

  if (!name || name.length > MAX_NAME) return fail(res, 400, `이름은 1~${MAX_NAME}자로 적어 주세요.`);
  if (!message || message.length > MAX_MESSAGE) return fail(res, 400, `인사말은 1~${MAX_MESSAGE}자로 적어 주세요.`);
  if (!TOPICS.includes(body.topic) || !CURTAINS.includes(body.curtain) || !FIGURES.includes(body.figure)) {
    return fail(res, 400, '인사 종류, 커튼, 창가 장식을 다시 골라 주세요.');
  }

  const { rows: [stats] } = await pool.query(
    'SELECT count(*)::int AS count, coalesce(max(slot), -1) AS highest FROM entries',
  );
  if (stats.count >= MAX_ENTRIES) return fail(res, 409, '방명록이 가득 찼어요.');

  // 화면에 보이는 층까지만 쓸 수 있다 (index.html 의 층수 계산과 같음)
  const floors = Math.min(MAX_FLOORS, Math.max(
    MIN_FLOORS,
    Math.ceil((stats.highest + 1) / WINDOWS_PER_FLOOR),
    Math.ceil((stats.count + 2) / WINDOWS_PER_FLOOR),
  ));
  if (!Number.isInteger(body.slot) || body.slot < 0 || body.slot >= floors * WINDOWS_PER_FLOOR) {
    return fail(res, 400, '없는 창문이에요. 다른 빈 창문을 골라 주세요.');
  }

  // $1, $2 자리에 값을 따로 넣어야 인사말에 SQL 명령을 적어도 글자로만 저장된다.
  // 창문 하나에는 인사 하나만 (slot UNIQUE). 이미 있으면 아무것도 저장되지 않는다
  const { rows: [entry] } = await pool.query(
    `INSERT INTO entries (slot, name, topic, message, curtain, figure, date, user_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (slot) DO NOTHING
     RETURNING ${PUBLIC_COLUMNS}`,
    [body.slot, name, body.topic, message, body.curtain, body.figure, today(), req.user.id],
  );
  if (!entry) {
    return fail(res, 409, '그사이 다른 사람이 불을 켠 창문이에요. 새로고침하고 다른 빈 창문을 골라 주세요.');
  }
  res.status(201).json({ success: true, data: toPublic(entry, req.user) });
});

app.delete('/api/entries/:id', async (req, res) => {
  const { id } = req.params;
  const { rows: [found] } = isId(id)
    ? await pool.query('SELECT user_id, delete_key FROM entries WHERE id = $1', [id])
    : { rows: [] };
  if (!found) return fail(res, 404, '이미 지워진 인사예요.');
  // 내 아이디로 쓴 글이거나, 로그인이 생기기 전에 쓴 글의 지우기 열쇠가 맞아야 한다
  const isOwner = req.user && found.user_id === req.user.id;
  const hasKey = found.delete_key && req.get('X-Delete-Key') === found.delete_key;
  if (!isOwner && !hasKey) {
    return fail(res, 403, '내가 쓴 인사만 지울 수 있어요.');
  }
  await pool.query('DELETE FROM entries WHERE id = $1', [id]);
  res.json({ success: true, data: null });
});

// ── API: 공감 (POST 누르기, DELETE 취소) ───────
function changeLikes(amount) {
  return async (req, res) => {
    const { id } = req.params;
    const { rows: [entry] } = isId(id)
      ? await pool.query(
        `UPDATE entries SET likes = greatest(0, likes + $1) WHERE id = $2 RETURNING ${PUBLIC_COLUMNS}`,
        [amount, id],
      )
      : { rows: [] };
    if (!entry) return fail(res, 404, '이미 지워진 인사예요.');
    res.json({ success: true, data: toPublic(entry, req.user) });
  };
}
app.post('/api/entries/:id/like', changeLikes(1));
app.delete('/api/entries/:id/like', changeLikes(-1));

// ── 없는 주소와 오류 처리 ─────────────────────
app.use((_req, res) => fail(res, 404, '없는 주소예요.'));
app.use((err, _req, res, _next) => {
  if (err.status >= 400 && err.status < 500) return fail(res, err.status, '요청 내용을 읽을 수 없어요.');
  console.error(err);
  // 23503 = 증표는 있지만 그 회원이 DB 에서 지워졌다는 뜻
  if (err.code === '23503') return fail(res, 401, auth.NEED_LOGIN);
  // 42P01, 42703 = DB 에 표나 칸이 없다는 뜻
  if (['42P01', '42703'].includes(err.code)) return fail(res, 500, 'DB에 방명록 표가 없어요. npm run setup 을 먼저 실행해 주세요.');
  fail(res, 500, '서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.');
});

// ── 시작 (내 컴퓨터) / 내보내기 (Vercel) ───────
if (require.main === module) {
  app.listen(PORT, (err) => {
    if (err) {
      console.error(err.code === 'EADDRINUSE' ? `${PORT}번 포트를 다른 서버가 쓰고 있어요. 그 서버를 먼저 꺼 주세요.` : err);
      process.exit(1);
    }
    console.log(`방명록 서버: http://localhost:${PORT}`);
  });
}
module.exports = app;
