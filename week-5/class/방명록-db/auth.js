// ── 회원가입·로그인 (JWT) ─────────────────────
// 로그인하면 서버가 서명한 증표(JWT)를 쿠키에 담아 주고, 다음 요청부터 그 증표로 누구인지 알아본다.
const crypto = require('crypto');
const { promisify } = require('util');
const express = require('express');
const jwt = require('jsonwebtoken');
const pool = require('./db'); // .env 도 여기서 읽는다

const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.length < 32) throw new Error('JWT_SECRET 이 없거나 너무 짧아요. .env 파일이나 Vercel 환경 변수를 확인해 주세요.');

const COOKIE = 'guestbook_token';
const DAYS = 7;
const cookieOptions = {
  httpOnly: true,                    // 화면의 자바스크립트가 증표를 읽지 못하게 한다
  sameSite: 'lax',                   // 다른 사이트가 몰래 보내는 글쓰기 요청에는 증표가 붙지 않는다
  secure: Boolean(process.env.VERCEL), // 배포된 곳에서는 https 로만 주고받는다
  path: '/',
};

// ── 비밀번호: 원래 글자로 되돌릴 수 없는 값(해시)만 저장한다 ──
const scrypt = promisify(crypto.scrypt);

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

async function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':').map((part) => Buffer.from(part, 'hex'));
  return crypto.timingSafeEqual(await scrypt(password, salt, 64), hash);
}
// 없는 아이디도 똑같이 계산해서, 걸린 시간으로 아이디가 있는지 알아낼 수 없게 한다
const dummyHash = hashPassword(crypto.randomBytes(16).toString('hex'));

// ── 증표 만들기와 확인 ────────────────────────
function giveToken(res, user) {
  const token = jwt.sign({ username: user.username }, SECRET, { algorithm: 'HS256', subject: String(user.id), expiresIn: `${DAYS}d` });
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: DAYS * 24 * 60 * 60 * 1000 });
}

// 모든 요청에서 쿠키를 확인한다. 증표가 올바르면 req.user, 아니면 null
function readUser(req, _res, next) {
  req.user = null;
  const cookie = (req.headers.cookie || '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  if (cookie) {
    try {
      const payload = jwt.verify(cookie.slice(COOKIE.length + 1), SECRET, { algorithms: ['HS256'] });
      req.user = { id: Number(payload.sub), username: payload.username };
    } catch { /* 기한이 지났거나 고친 증표는 로그인 안 한 것으로 본다 */ }
  }
  next();
}

const fail = (res, status, message) => res.status(status).json({ success: false, message });
const NEED_LOGIN = '로그인한 사람만 인사를 남길 수 있어요. 다시 로그인해 주세요.';

function requireUser(req, res, next) {
  if (!req.user) return fail(res, 401, NEED_LOGIN);
  next();
}

// ── API: /api/auth/... ────────────────────────
const router = express.Router();

function readForm(body) {
  const text = (value) => (typeof value === 'string' ? value : '');
  return { username: text(body?.username).trim().toLowerCase(), password: text(body?.password) };
}

router.post('/signup', async (req, res) => {
  const { username, password } = readForm(req.body);
  if (!/^[a-z0-9_]{4,20}$/.test(username)) return fail(res, 400, '아이디는 영문, 숫자, 밑줄(_)로 4~20자여야 해요.');
  if (password.length < 8 || password.length > 100) return fail(res, 400, '비밀번호는 8~100자로 정해 주세요.');

  const { rows: [user] } = await pool.query(
    `INSERT INTO users (username, password_hash) VALUES ($1, $2)
     ON CONFLICT (username) DO NOTHING RETURNING id, username`,
    [username, await hashPassword(password)],
  );
  if (!user) return fail(res, 409, '이미 있는 아이디예요. 다른 아이디를 골라 주세요.');
  giveToken(res, user);
  res.status(201).json({ success: true, data: { username: user.username } });
});

router.post('/login', async (req, res) => {
  const { username, password } = readForm(req.body);
  const wrong = () => fail(res, 401, '아이디나 비밀번호가 맞지 않아요.');
  if (!username || !password || password.length > 100) return wrong();

  const { rows: [user] } = await pool.query('SELECT id, username, password_hash FROM users WHERE username = $1', [username]);
  const matches = await checkPassword(password, user ? user.password_hash : await dummyHash);
  if (!user || !matches) return wrong();
  giveToken(res, user);
  res.json({ success: true, data: { username: user.username } });
});

router.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE, cookieOptions);
  res.json({ success: true, data: null });
});

// 지금 로그인한 사람. 로그인 전이면 null
router.get('/me', (req, res) => {
  res.set('Cache-Control', 'no-store').json({ success: true, data: req.user && { username: req.user.username } });
});

module.exports = { router, readUser, requireUser, NEED_LOGIN };
