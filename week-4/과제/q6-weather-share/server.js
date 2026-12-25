// ── 경주 날씨 + 「오늘 뭐 입지?」 서버 ─────────
// 날씨 API 키(OPENWEATHER_API_KEY)는 여기 서버에서만 환경변수로 읽는다. index.html 에는 절대 넣지 않는다.
const express = require('express');
const fs = require('fs');
const path = require('path');

// 로컬 실행 시 .env 파일에서 키를 읽는다 (Vercel 에서는 대시보드 환경변수 사용)
try { process.loadEnvFile(path.join(__dirname, '.env')); } catch { /* .env 없으면 무시 */ }

const app = express();
const PORT = process.env.PORT || 3011;
const API_KEY = (process.env.OPENWEATHER_API_KEY || '').trim();
const OWM_BASE = 'https://api.openweathermap.org';
const CACHE_TTL_MS = 10 * 60 * 1000; // 10분 캐시 (무료 요금제 호출 수 절약)
const WARDROBE_FILE = path.join(__dirname, '내옷장.md');

const CITY = { name: '경주', region: '경상북도 경주시', lat: 35.8562, lon: 129.2247 };
let cache = null; // { at, weather }

// 화면(index.html)과 그림(images)만 공개한다. server.js·.env 같은 파일은 밖에서 못 본다
app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.use('/images', express.static(path.join(__dirname, 'images')));

// ── OpenWeather ─────────────────────────────
class UpstreamError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function owm(pathname, params) {
  const url = new URL(pathname, OWM_BASE);
  for (const [k, v] of Object.entries({ ...params, appid: API_KEY })) url.searchParams.set(k, v);
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  } catch {
    throw new UpstreamError(502, '날씨 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
  if (res.status === 401) throw new UpstreamError(502, 'OpenWeather API 키가 올바르지 않거나 아직 활성화되지 않았어요.');
  if (res.status === 429) throw new UpstreamError(503, '날씨 요청이 너무 많아요. 잠시 후 다시 시도해 주세요.');
  if (!res.ok) throw new UpstreamError(502, `날씨 서버 오류가 발생했어요. (${res.status})`);
  return res.json();
}

// OpenWeather 날씨 코드 → clear·partly·cloudy·rain·snow
function condFromId(id) {
  if (id >= 200 && id < 600) return 'rain';
  if (id >= 600 && id < 700) return 'snow';
  if (id >= 700 && id < 800) return 'cloudy';
  if (id === 800) return 'clear';
  if (id === 801 || id === 802) return 'partly';
  return 'cloudy';
}

const dateKey = (unix, tz) => new Date((unix + tz) * 1000).toISOString().slice(0, 10);

async function getWeather(force) {
  if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.weather;
  const params = { lat: CITY.lat, lon: CITY.lon, units: 'metric', lang: 'kr' };
  const [cur, fc] = await Promise.all([
    owm('/data/2.5/weather', params),
    owm('/data/2.5/forecast', params),
  ]);
  const tz = cur.timezone;
  const today = dateKey(cur.dt, tz);
  // 오늘(경주 현지 날짜) 남은 3시간 예보 + 지금 관측값으로 최고·최저·강수확률 계산
  const todayList = fc.list.filter((e) => dateKey(e.dt, tz) === today);
  const hiTemps = [cur.main.temp, ...todayList.map((e) => e.main.temp_max)];
  const loTemps = [cur.main.temp, ...todayList.map((e) => e.main.temp_min)];
  const pops = [fc.list[0]?.pop ?? 0, ...todayList.map((e) => e.pop ?? 0)];
  const conds = todayList.map((e) => condFromId(e.weather[0].id));

  const weather = {
    city: CITY.name,
    region: CITY.region,
    updatedAt: new Date(cur.dt * 1000).toISOString(),
    temp: Math.round(cur.main.temp),
    feelsLike: Math.round(cur.main.feels_like),
    cond: condFromId(cur.weather[0].id),
    description: cur.weather[0].description,
    night: cur.dt < cur.sys.sunrise || cur.dt >= cur.sys.sunset,
    humidity: cur.main.humidity,
    wind: Math.round(cur.wind.speed * 10) / 10,
    hi: Math.round(Math.max(...hiTemps)),
    lo: Math.round(Math.min(...loTemps)),
    rainChance: Math.round(Math.max(...pops) * 100),
    snowLater: conds.includes('snow'),
  };
  cache = { at: Date.now(), weather };
  return weather;
}

// ── 내옷장.md 읽기 ───────────────────────────
// 한 줄 형식: "- 옷 이름 | 종류 | 최저~최고"
const KINDS = ['겉옷', '상의', '하의', '신발', '소품'];

function readWardrobe() {
  const text = fs.readFileSync(WARDROBE_FILE, 'utf8');
  const items = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*[-*]\s*(.+?)\s*\|\s*(.+?)\s*\|\s*(-?\d+)\s*~\s*(-?\d+)\s*$/);
    if (!m || !KINDS.includes(m[2])) continue;
    items.push({ name: m[1], kind: m[2], min: Number(m[3]), max: Number(m[4]) });
  }
  return items;
}

// 기온 범위 안에 드는 옷 중, 범위 가운데가 기온과 가장 가까운 것
function pick(items, kind, t) {
  const fits = items.filter((i) => i.kind === kind && i.min <= t && t <= i.max);
  fits.sort((a, b) => Math.abs((a.min + a.max) / 2 - t) - Math.abs((b.min + b.max) / 2 - t));
  return fits[0] || null;
}

function recommend(w) {
  const items = readWardrobe();
  const avg = Math.round((w.hi + w.lo) / 2);
  const coldest = Math.min(w.lo, w.feelsLike); // 겉옷·소품은 가장 추울 때 기준
  const outer = pick(items, '겉옷', coldest);
  const top = pick(items, '상의', avg);
  const bottom = pick(items, '하의', avg);
  const shoes = pick(items, '신발', avg);
  const extra = pick(items, '소품', coldest);

  const wear = [top, bottom, shoes].filter(Boolean).map((i) => i.name);
  let line = outer ? `${outer.name} 안에 ${wear.join(', ')}` : wear.join(', ');
  if (extra) line += ` + ${extra.name}`;
  line = line ? `오늘은 ${line} 추천!` : '내옷장.md 에서 오늘 기온에 맞는 옷을 찾지 못했어요.';

  const wet = w.cond === 'rain' || w.cond === 'snow';
  let umbrella;
  if (wet || w.rainChance >= 60) umbrella = { need: true, text: `☂️ 우산 꼭 챙기세요 (강수확률 ${w.rainChance}%)` };
  else if (w.rainChance >= 30) umbrella = { need: true, text: `🌂 작은 우산 하나 챙기면 안심 (강수확률 ${w.rainChance}%)` };
  else umbrella = { need: false, text: `🙆 우산은 필요 없어요 (강수확률 ${w.rainChance}%)` };

  return { line, umbrella, basis: { avg, coldest } };
}

// 날씨 캐릭터: 그림은 맑음·비·눈 3장만 있다
const characterFor = (cond) => (cond === 'rain' ? 'rain' : cond === 'snow' ? 'snow' : 'sunny');

// ── API ─────────────────────────────────────
app.get('/api/today', async (req, res) => {
  try {
    if (!API_KEY) {
      return res.status(500).json({ success: false, message: '서버에 OPENWEATHER_API_KEY 가 설정되지 않았어요.' });
    }
    const weather = await getWeather(req.query.refresh === '1');
    let outfit;
    try {
      outfit = recommend(weather);
    } catch {
      outfit = { line: '내옷장.md 를 읽지 못했어요.', umbrella: null };
    }
    res.json({ success: true, data: { weather, outfit, character: characterFor(weather.cond) } });
  } catch (err) {
    const status = err instanceof UpstreamError ? err.status : 500;
    if (!(err instanceof UpstreamError)) console.error(err);
    res.status(status).json({ success: false, message: err instanceof UpstreamError ? err.message : '서버 내부 오류가 발생했어요.' });
  }
});

app.use('/api', (_req, res) => res.status(404).json({ success: false, message: 'API 경로를 찾을 수 없어요.' }));

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    if (!API_KEY) console.warn('⚠️  OPENWEATHER_API_KEY 가 없어요. .env 파일을 확인해 주세요.');
  });
}
module.exports = app;
