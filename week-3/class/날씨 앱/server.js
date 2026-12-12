// ── Module imports ───────────────────────────
const express = require('express');
const path = require('path');

// 로컬 실행 시 .env 파일에서 OPENWEATHER_API_KEY 를 읽는다 (Vercel 에서는 대시보드 환경변수 사용)
try { process.loadEnvFile(path.join(__dirname, '.env')); } catch { /* .env 없으면 무시 */ }

// ── App init & config ────────────────────────
const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = (process.env.OPENWEATHER_API_KEY || '').trim();
const OWM_BASE = 'https://api.openweathermap.org';
const CACHE_TTL_MS = 10 * 60 * 1000; // 같은 도시는 10분 동안 캐시 (무료 요금제 호출 수 절약)

// ── In-memory data stores ────────────────────
const CITIES = [
  { id: 'seoul',     name: '서울', region: '서울특별시',     lat: 37.5665, lon: 126.9780 },
  { id: 'incheon',   name: '인천', region: '인천광역시',     lat: 37.4563, lon: 126.7052 },
  { id: 'gangneung', name: '강릉', region: '강원특별자치도', lat: 37.7519, lon: 128.8761 },
  { id: 'daejeon',   name: '대전', region: '대전광역시',     lat: 36.3504, lon: 127.3845 },
  { id: 'daegu',     name: '대구', region: '대구광역시',     lat: 35.8714, lon: 128.6014 },
  { id: 'gwangju',   name: '광주', region: '광주광역시',     lat: 35.1595, lon: 126.8526 },
  { id: 'busan',     name: '부산', region: '부산광역시',     lat: 35.1796, lon: 129.0756 },
  { id: 'jeju',      name: '제주', region: '제주특별자치도', lat: 33.4996, lon: 126.5312 },
];
const weatherCache = new Map(); // cityId → { at, data }

// ── Middleware ───────────────────────────────
app.use(express.json());
// dotfiles 는 기본값('ignore')으로 서빙되지 않으므로 .env 는 노출되지 않는다
app.use(express.static(path.join(__dirname)));

// ── OpenWeather helpers ──────────────────────
class UpstreamError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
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

// OpenWeather 날씨 코드 → 클라이언트 날씨 종류 (clear·partly·cloudy·rain·snow)
function condFromId(id) {
  if (id >= 200 && id < 600) return 'rain'; // 뇌우·이슬비·비
  if (id >= 600 && id < 700) return 'snow';
  if (id >= 700 && id < 800) return 'cloudy'; // 안개·황사 등
  if (id === 800) return 'clear';
  if (id === 801 || id === 802) return 'partly';
  return 'cloudy';
}

// 초미세먼지(PM2.5, ㎍/㎥) 한국 환경부 기준 등급
function dustGrade(pm25) {
  if (pm25 == null) return null;
  if (pm25 <= 15) return '좋음';
  if (pm25 <= 35) return '보통';
  if (pm25 <= 75) return '나쁨';
  return '매우 나쁨';
}

// 도시 현지 시각 기준 문자열 (tz: UTC 와의 차이, 초)
const localDate = (unix, tz) => new Date((unix + tz) * 1000);
const pad = (n) => String(n).padStart(2, '0');
const formatHM = (unix, tz) => {
  const d = localDate(unix, tz);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
};
const dateKey = (unix, tz) => localDate(unix, tz).toISOString().slice(0, 10);
const round1 = (n) => Math.round(n * 10) / 10;

function mostFrequent(values) {
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

function buildWeather(city, cur, fc, air) {
  const tz = cur.timezone;
  const curCond = condFromId(cur.weather[0].id);
  const isNight = cur.dt < cur.sys.sunrise || cur.dt >= cur.sys.sunset;
  const pm25 = air?.list?.[0]?.components?.pm2_5 ?? null;
  const pm10 = air?.list?.[0]?.components?.pm10 ?? null;

  // 시간별: 지금 + 3시간 간격 8개 (무료 5일/3시간 예보 기준 24시간)
  const hourly = [
    {
      time: new Date(cur.dt * 1000).toISOString(),
      temp: Math.round(cur.main.temp),
      cond: curCond,
      night: isNight,
      precip: Math.round((fc.list[0]?.pop ?? 0) * 100),
    },
    ...fc.list.slice(0, 8).map((e) => ({
      time: new Date(e.dt * 1000).toISOString(),
      temp: Math.round(e.main.temp),
      cond: condFromId(e.weather[0].id),
      night: e.sys.pod === 'n',
      precip: Math.round((e.pop ?? 0) * 100),
    })),
  ];

  // 일별: 현지 날짜로 묶어서 최고·최저·강수확률·대표 날씨 계산
  const groups = new Map();
  const addToDay = (key, entry) => {
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  };
  addToDay(dateKey(cur.dt, tz), {
    hi: cur.main.temp, lo: cur.main.temp, pop: fc.list[0]?.pop ?? 0, cond: curCond, day: !isNight,
  });
  for (const e of fc.list) {
    addToDay(dateKey(e.dt, tz), {
      hi: e.main.temp_max, lo: e.main.temp_min, pop: e.pop ?? 0, cond: condFromId(e.weather[0].id), day: e.sys.pod === 'd',
    });
  }
  const daily = [...groups.entries()].slice(0, 6).map(([date, list]) => {
    const dayConds = list.filter((x) => x.day).map((x) => x.cond);
    return {
      date,
      cond: mostFrequent(dayConds.length ? dayConds : list.map((x) => x.cond)),
      hi: Math.round(Math.max(...list.map((x) => x.hi))),
      lo: Math.round(Math.min(...list.map((x) => x.lo))),
      precip: Math.round(Math.max(...list.map((x) => x.pop)) * 100),
    };
  });

  return {
    city: { id: city.id, name: city.name, region: city.region },
    source: 'OpenWeather',
    updatedAt: new Date(cur.dt * 1000).toISOString(),
    current: {
      temp: Math.round(cur.main.temp),
      feelsLike: Math.round(cur.main.feels_like),
      cond: curCond,
      description: cur.weather[0].description,
      night: isNight,
      humidity: cur.main.humidity,
      wind: round1(cur.wind.speed),
      uv: null, // 무료 API 에는 자외선 지수가 없다
      dust: dustGrade(pm25),
      pm25: pm25 == null ? null : Math.round(pm25),
      pm10: pm10 == null ? null : Math.round(pm10),
      sunrise: formatHM(cur.sys.sunrise, tz),
      sunset: formatHM(cur.sys.sunset, tz),
      hi: daily[0].hi,
      lo: daily[0].lo,
    },
    hourly,
    daily,
  };
}

// ── API routes ───────────────────────────────
app.get('/api/cities', (_req, res) => {
  res.json({ success: true, data: CITIES.map(({ id, name, region }) => ({ id, name, region })) });
});

app.get('/api/weather', async (req, res, next) => {
  try {
    const cityId = String(req.query.city || '').trim();
    if (!cityId) {
      return res.status(400).json({ success: false, message: 'city 쿼리가 필요해요. 예: /api/weather?city=seoul' });
    }
    const city = CITIES.find((c) => c.id === cityId);
    if (!city) {
      return res.status(404).json({ success: false, message: `'${cityId}' 도시는 지원하지 않아요.` });
    }
    if (!API_KEY) {
      return res.status(500).json({ success: false, message: '서버에 OPENWEATHER_API_KEY 가 설정되지 않았어요.' });
    }

    const cached = weatherCache.get(city.id);
    const fresh = req.query.refresh !== '1';
    if (fresh && cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return res.json({ success: true, data: cached.data, cached: true });
    }

    const params = { lat: city.lat, lon: city.lon };
    const [cur, fc, air] = await Promise.all([
      owm('/data/2.5/weather', { ...params, units: 'metric', lang: 'kr' }),
      owm('/data/2.5/forecast', { ...params, units: 'metric', lang: 'kr' }),
      owm('/data/2.5/air_pollution', params).catch(() => null), // 미세먼지는 실패해도 나머지는 보여준다
    ]);

    const data = buildWeather(city, cur, fc, air);
    weatherCache.set(city.id, { at: Date.now(), data });
    res.json({ success: true, data, cached: false });
  } catch (err) {
    if (err instanceof UpstreamError) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    next(err);
  }
});

// 정의되지 않은 API 경로는 index.html 대신 JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ success: false, message: 'API 경로를 찾을 수 없어요.' });
});

// ── SPA fallback (Express 5 문법) ─────────────
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ── Error handler ────────────────────────────
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ success: false, message: '서버 내부 오류가 발생했어요.' });
});

// ── Startup & export ─────────────────────────
// Local: 서버 시작 / Vercel: app export
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    if (!API_KEY) console.warn('⚠️  OPENWEATHER_API_KEY 가 없어요. .env 파일을 확인해 주세요.');
  });
}
module.exports = app;
