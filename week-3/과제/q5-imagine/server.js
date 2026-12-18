// ── Module imports ───────────────────────────
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Anthropic } = require('@anthropic-ai/sdk');

// 로컬 실행 시 .env 에서 FAL_API_KEY, ANTHROPIC_API_KEY 를 읽는다.
// 이 폴더부터 상위 폴더로 올라가며 만나는 .env 를 모두 읽는다 (예: q5-imagine/.env → AI Study/.env).
// 이미 정해진 값은 덮어쓰지 않으므로 가까운 폴더의 .env 가 우선한다.
// Vercel 에서는 .env 가 없으므로 대시보드 환경변수를 사용한다.
for (let dir = __dirname; ; dir = path.dirname(dir)) {
  try { process.loadEnvFile(path.join(dir, '.env')); } catch { /* 없으면 상위로 */ }
  if (path.dirname(dir) === dir) break; // 드라이브 루트까지 왔으면 중단
}

// ── App init & config ────────────────────────
const app = express();
// 3000번은 부산갈매기 챗봇(q4-chat-ui) 서버가 쓰므로 이미지 앱은 3005번을 기본으로 쓴다
const PORT = process.env.PORT || 3005;
const FAL_KEY = (process.env.FAL_API_KEY || process.env.FAL_KEY || '').trim();
const FAL_MODEL = 'fal-ai/flux/schnell';   // 빠르고 저렴한 텍스트→이미지 모델 (보통 몇 초 안에 끝남)
const FAL_URL = `https://fal.run/${FAL_MODEL}`;

// FLUX 는 한국어를 거의 못 알아듣는다 (한글을 "그려야 할 글자"로 보고 가짜 간판·붓글씨를 그림).
// 그래서 영어가 아닌 프롬프트는 Claude 가 먼저 영어 이미지 프롬프트로 바꿔 준 뒤 FLUX 에 보낸다.
// 키는 ANTHROPIC_API_KEY(또는 ant auth login)에서 SDK 가 알아서 찾는다. 코드에 키를 적지 않는다.
const CLAUDE_MODEL = 'claude-opus-5-5';
const claude = new Anthropic();
const PROMPT_WRITER_SYSTEM = `You turn a user's request (often in Korean) into one English prompt for the FLUX text-to-image model.

- Keep every subject, action, setting and relationship the user asked for; add nothing that changes their meaning.
- Drop request wording such as "그려줘", "이미지를", "please draw" and describe the picture itself.
- Add concrete visual detail that helps FLUX: composition, camera angle, lighting, time of day, mood. If the user asks for something realistic (사실적으로, 실사, 진짜 같은), describe it as a photograph with camera and lens details.
- Write proper nouns and Korean places in English (e.g. 부산 → Busan, South Korea).
- Never ask for text, letters or signs unless the user explicitly wants written words.
- Reply with the prompt only: one paragraph, under 70 words, no quotes, no preface.`;

const NUM_IMAGES = 4;          // Imagine 한 번에 4장 (화면의 격자 4칸과 맞춤)
const MAX_PROMPT_LENGTH = 200; // 화면 입력창 maxLength 와 같게
const MAX_GALLERY = 200;       // 메모리에 보관할 최대 그림 수 (넘으면 오래된 것부터 버림)

// 화면의 비율 칩(1:1, 3:2, 2:3, 16:9) → 실제 픽셀 크기 (FLUX 는 16의 배수가 안전)
const ASPECT_SIZES = {
  '1:1': { width: 1024, height: 1024 },
  '3:2': { width: 1152, height: 768 },
  '2:3': { width: 768, height: 1152 },
  '16:9': { width: 1024, height: 576 },
};

// 화면의 스타일 버튼 → 프롬프트 뒤에 붙일 영어 문구
// ⚠️ index.html 의 STYLES 와 id·문구를 똑같이 맞춘다 (화면은 이 문구를 미리보기로 보여 준다)
const STYLE_SUFFIX = {
  none: '',
  watercolor: ', watercolor painting, soft wet brush strokes, pigment bleeding, textured paper',
  pixel: ', pixel art, 16-bit retro game style, crisp pixels, limited color palette',
  '3d': ', 3D animated movie style, cute stylized characters, soft global illumination, Pixar-like render',
  sketch: ', black and white pencil sketch, graphite hatching, monochrome line drawing on paper',
};

// ── Data store (메모리 + gallery.json) ───────
// 갤러리는 메모리에 두고, 바뀔 때마다 같은 폴더의 gallery.json 에도 저장해 서버를 다시 켜도 남게 한다.
// 그림 파일 자체가 아니라 그림 주소(fal.media)와 프롬프트 같은 정보만 저장한다.
// Vercel 처럼 파일을 쓸 수 없는 곳에서는 저장이 실패해도 메모리로만 계속 동작한다.
const GALLERY_FILE = path.join(__dirname, 'gallery.json');

function loadGallery() {
  try {
    const data = JSON.parse(fs.readFileSync(GALLERY_FILE, 'utf8'));
    return Array.isArray(data) ? data.slice(0, MAX_GALLERY) : [];
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn('[gallery] gallery.json 을 읽지 못해 빈 갤러리로 시작합니다:', err.message);
    return [];
  }
}

// 저장 요청이 겹쳐도 순서대로 쓰고, 쓰다 멈춰도 파일이 깨지지 않게 임시 파일에 쓴 뒤 바꿔 넣는다
let saveQueue = Promise.resolve();
function saveGallery() {
  const json = JSON.stringify(gallery, null, 2);
  const tmp = `${GALLERY_FILE}.tmp`;
  saveQueue = saveQueue
    .then(() => fs.promises.writeFile(tmp, json, 'utf8'))
    .then(() => fs.promises.rename(tmp, GALLERY_FILE))
    .catch((err) => console.warn('[gallery] 파일 저장 실패 (메모리에만 보관):', err.message));
}

let gallery = loadGallery();   // 최신 그림이 앞에 온다

// ── Middleware ───────────────────────────────
app.use(express.json({ limit: '100kb' }));
// dotfiles 는 기본값('ignore')이라 .env 는 서빙되지 않는다
app.use(express.static(path.join(__dirname)));

// ── Fal helpers ──────────────────────────────
class UpstreamError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function generateImages({ prompt, aspect, style }) {
  let res;
  try {
    res = await fetch(FAL_URL, {
      method: 'POST',
      headers: { Authorization: `Key ${FAL_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: prompt + STYLE_SUFFIX[style],
        image_size: ASPECT_SIZES[aspect],
        num_images: NUM_IMAGES,
        num_inference_steps: 4,
        enable_safety_checker: true,
        output_format: 'jpeg',
      }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    console.error('[fal] 연결 실패:', err.message);
    throw new UpstreamError(502, '이미지 생성 서버에 연결하지 못했어요.');
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('[fal]', res.status, JSON.stringify(body).slice(0, 500));
    if (res.status === 401 || res.status === 403) throw new UpstreamError(502, '서버의 Fal API 키가 올바르지 않아요.');
    if (res.status === 422) throw new UpstreamError(400, '이 프롬프트로는 그림을 만들 수 없어요. 다르게 적어 보세요.');
    if (res.status === 429) throw new UpstreamError(429, '요청이 많아요. 잠시 후 다시 시도해 주세요.');
    throw new UpstreamError(502, '이미지 생성 서버에 문제가 생겼어요.');
  }

  const images = Array.isArray(body.images) ? body.images : [];
  const nsfw = Array.isArray(body.has_nsfw_concepts) ? body.has_nsfw_concepts : [];
  // 안전 필터에 걸린 그림은 빼고 돌려준다
  const safe = images.filter((img, i) => img && img.url && !nsfw[i]);
  if (safe.length === 0) {
    throw new UpstreamError(images.length ? 422 : 502,
      images.length ? '안전 필터에 걸려 보여줄 수 있는 그림이 없어요.' : '생성 결과를 받지 못했어요.');
  }
  return { images: safe, seed: body.seed ?? null };
}

// ── Claude helpers ───────────────────────────
// 영어(ASCII)만으로 된 프롬프트는 그대로 쓰고, 그 밖의 언어는 Claude 로 영어 이미지 프롬프트를 만든다.
// 실패하면 원래 프롬프트를 그대로 쓰고 translated: false 로 알려 준다 (그림 생성 자체는 막지 않음).
async function toImagePrompt(prompt) {
  if (/^[\x20-\x7E]+$/.test(prompt)) return { imagePrompt: prompt, translated: false };

  try {
    const response = await claude.beta.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 16000,
      system: PROMPT_WRITER_SYSTEM,
      output_config: { effort: 'low' },          // 짧은 번역·묘사라 빠르게
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',                      // 안전 정책으로 거절되면 다른 모델이 이어 받음
      messages: [{ role: 'user', content: prompt }],
    }, { timeout: 30_000 });

    if (response.stop_reason === 'refusal') {
      console.warn('[claude] 프롬프트 변환 거절:', response.stop_details?.category);
      return { imagePrompt: prompt, translated: false };
    }
    const text = response.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    return text ? { imagePrompt: text, translated: true } : { imagePrompt: prompt, translated: false };
  } catch (err) {
    // 가장 구체적인 오류부터 차례로 기록한다 (어느 경우든 원래 프롬프트로 계속 진행)
    if (err instanceof Anthropic.AuthenticationError) console.error('[claude] 인증 실패 — ANTHROPIC_API_KEY 를 확인하세요:', err.message);
    else if (err instanceof Anthropic.RateLimitError) console.error('[claude] 요청 한도 초과:', err.message);
    else if (err instanceof Anthropic.APIConnectionError) console.error('[claude] 연결 실패:', err.message);
    else if (err instanceof Anthropic.APIError) console.error(`[claude] API 오류 ${err.status}:`, err.message);
    else console.error('[claude] 키를 찾지 못했거나 알 수 없는 오류:', err.message);
    return { imagePrompt: prompt, translated: false };
  }
}

// 요청 본문 검사 → 문제가 있으면 { error } 반환
function validateImagine(body) {
  const { prompt, aspect = '1:1', style = 'none' } = body || {};
  if (typeof prompt !== 'string' || !prompt.trim()) return { error: 'prompt(그릴 장면)가 비어 있어요.' };
  if (prompt.trim().length > MAX_PROMPT_LENGTH) return { error: `prompt 는 ${MAX_PROMPT_LENGTH}자까지 보낼 수 있어요.` };
  if (!ASPECT_SIZES[aspect]) return { error: `aspect 는 ${Object.keys(ASPECT_SIZES).join(', ')} 중 하나여야 해요.` };
  if (!(style in STYLE_SUFFIX)) return { error: `style 은 ${Object.keys(STYLE_SUFFIX).join(', ')} 중 하나여야 해요.` };
  return { value: { prompt: prompt.trim(), aspect, style } };
}

// ── API routes: GET ──────────────────────────
// AI 생성 가능 여부 (키가 없으면 화면은 브라우저 그림 모드로 동작하면 된다)
app.get('/api/health', (_req, res) => {
  res.json({ success: true, data: { aiEnabled: Boolean(FAL_KEY), model: FAL_MODEL, promptModel: CLAUDE_MODEL, count: gallery.length } });
});

// 지금까지 만든 그림 목록 (최신순). ?limit=20 처럼 개수 제한 가능
app.get('/api/gallery', (req, res) => {
  const limit = Number.parseInt(req.query.limit, 10);
  const data = Number.isInteger(limit) && limit > 0 ? gallery.slice(0, limit) : gallery;
  res.json({ success: true, data, total: gallery.length });
});

// ── API routes: POST ─────────────────────────
// POST /api/imagine  { prompt: "부산 바다 위로 지는 노을", aspect?: "1:1", style?: "none"|"watercolor"|"pixel"|"3d"|"sketch" }
// → Fal 에 그림 4장을 요청하고, 받은 그림을 갤러리에 쌓은 뒤 이번에 만든 그림들을 돌려준다
app.post('/api/imagine', async (req, res, next) => {
  try {
    const { value, error } = validateImagine(req.body);
    if (error) return res.status(400).json({ success: false, message: error });
    if (!FAL_KEY) {
      return res.status(503).json({ success: false, message: '서버에 FAL_API_KEY 가 설정되지 않았어요.' });
    }

    // 유료 API 를 부르는 곳은 여기 한 곳뿐이다. 누가 언제 무엇을 요청했는지 터미널에 남긴다.
    const from = req.get('referer') ? '화면' : '직접 호출';
    console.log(`[imagine] ${new Date().toLocaleString('ko-KR')} · ${from} · ${value.aspect} · ${value.style} · "${value.prompt}"`);

    // 1) 한국어 등은 Claude 로 영어 이미지 프롬프트로 바꾸고  2) 그 프롬프트로 FLUX 에 그림을 요청한다
    const { imagePrompt, translated } = await toImagePrompt(value.prompt);
    const { images, seed } = await generateImages({ ...value, prompt: imagePrompt });
    console.log(`[imagine] 완료 · ${images.length}장 · 번역 ${translated ? '함' : '안 함'}`);
    // gallery.json 이 없어져도 터미널 기록만으로 그림을 되찾을 수 있게 주소도 남긴다
    images.forEach((img) => console.log(`[imagine]   ${img.url}`));
    const createdAt = Date.now();
    const batchId = crypto.randomUUID();
    const items = images.map((img, i) => ({
      id: `${batchId}-${i}`,
      batchId,
      prompt: value.prompt,       // 사용자가 쓴 원래 문장
      imagePrompt,                // 실제로 FLUX 에 보낸 영어 프롬프트 (스타일 문구는 뒤에 따로 붙음)
      translated,
      aspect: value.aspect,
      style: value.style,
      seed: seed === null ? null : seed + i,
      src: img.url,
      width: img.width ?? ASPECT_SIZES[value.aspect].width,
      height: img.height ?? ASPECT_SIZES[value.aspect].height,
      createdAt,
    }));

    gallery = [...items, ...gallery].slice(0, MAX_GALLERY);
    saveGallery();
    res.status(201).json({ success: true, data: items });
  } catch (err) { next(err); }
});

// ── API routes: DELETE ───────────────────────
// 그림 한 장 지우기
app.delete('/api/gallery/:id', (req, res) => {
  const before = gallery.length;
  gallery = gallery.filter((item) => item.id !== req.params.id);
  if (gallery.length === before) {
    return res.status(404).json({ success: false, message: '그 그림을 찾지 못했어요.' });
  }
  saveGallery();
  res.json({ success: true, data: { id: req.params.id } });
});

// 갤러리 전체 비우기
app.delete('/api/gallery', (_req, res) => {
  const removed = gallery.length;
  gallery = [];
  saveGallery();
  res.json({ success: true, data: { removed } });
});

// ── SPA fallback (Express 5 문법) ─────────────
// /api 로 시작하는 없는 경로는 index.html 대신 JSON 404
app.all('/api/{*splat}', (_req, res) => {
  res.status(404).json({ success: false, message: '없는 API 경로예요.' });
});
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ── Error handler ────────────────────────────
app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: '요청 본문이 올바른 JSON이 아니에요.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: '요청 본문이 너무 커요.' });
  }
  if (err instanceof UpstreamError) {
    return res.status(err.status).json({ success: false, message: err.message });
  }
  console.error(err);
  res.status(500).json({ success: false, message: '서버 오류가 발생했어요.' });
});

// ── Startup & export ─────────────────────────
// Local: 서버 시작 / Vercel: app export
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`이미지 개 잘만드는 AI 서버 실행 중: http://localhost:${PORT}`);
    console.log(FAL_KEY ? `AI 모드: ${FAL_MODEL}` : '⚠️ FAL_API_KEY 없음 → /api/imagine 은 503 을 돌려줍니다');
    console.log('그림은 화면에서 Imagine 이나 "다시 그리기"를 누를 때만 만들어집니다. 서버를 켜는 것만으로는 API 를 부르지 않습니다.');
  });
}
module.exports = app;
