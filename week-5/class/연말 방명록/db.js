// ── Supabase DB 연결 (server.js 와 db-setup.js 가 함께 쓴다) ──
const fs = require('fs');
const path = require('path');
const { Pool, types } = require('pg');

// 내 컴퓨터에서는 .env 를 읽고, Vercel 에서는 Vercel 에 등록한 환경 변수를 쓴다
const envFile = path.join(__dirname, '.env');
if (!process.env.DATABASE_URL && fs.existsSync(envFile)) process.loadEnvFile(envFile);
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL 이 없어요. .env 파일이나 Vercel 환경 변수를 확인해 주세요.');

// 번호(bigint)를 글자가 아니라 숫자로 받는다
types.setTypeParser(20, Number);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // 통신은 암호화한다. Supabase 자체 인증서라서 발급 기관 확인만 건너뛴다
  ssl: { rejectUnauthorized: false },
  max: 5,
  connectionTimeoutMillis: 10000,
});
// 쉬고 있던 연결이 끊겨도 서버가 꺼지지 않게 한다
pool.on('error', (err) => console.error('DB 연결이 끊겼어요:', err.message));

module.exports = pool;
