// ── Module imports ───────────────────────────
const express = require('express');
const path = require('path');

// 로컬 실행 시 .env 에서 FAL_API_KEY 를 읽는다.
// 이 폴더부터 상위 폴더로 올라가며 처음 만나는 .env 를 쓴다 (예: 프로젝트 루트 AI Study/.env).
// Vercel 에서는 .env 가 없으므로 대시보드 환경변수를 사용한다.
for (let dir = __dirname; ; dir = path.dirname(dir)) {
  try { process.loadEnvFile(path.join(dir, '.env')); break; } catch { /* 없으면 상위로 */ }
  if (path.dirname(dir) === dir) break; // 드라이브 루트까지 왔으면 중단
}

// ── App init & config ────────────────────────
const app = express();
const PORT = process.env.PORT || 3000;
const FAL_KEY = (process.env.FAL_API_KEY || process.env.FAL_KEY || '').trim();
const FAL_MODEL = 'fal-ai/flux-pro/kontext';            // 제출은 전체 모델 ID 로
const FAL_APP = 'fal-ai/flux-pro';                       // 상태/결과 조회는 owner/app 까지만
const FAL_QUEUE = 'https://queue.fal.run';

// ── In-memory data stores ────────────────────
// 스타일별 프롬프트 (클라이언트 STYLES 의 id 와 맞춘다)
const STYLE_PROMPTS = {
  classic: 'Transform this photo into a handmade claymation 3D figure sculpted from soft modeling clay. Warm terracotta and cream tones, rounded chunky shapes, subtle fingerprint texture, soft studio lighting, shallow depth of field.',
  pastel: 'Transform this photo into a cute 3D clay figure made of soft pastel polymer clay. Pastel pink, mint and baby blue palette, smooth squishy rounded forms, matte surface, bright soft lighting, dreamy and adorable.',
  stopmotion: 'Transform this photo into a stop-motion animation clay scene like a handcrafted plasticine film set. Visible thumbprints and tool marks on the clay, slightly imperfect handmade shapes, miniature set, warm cinematic lighting.',
  toy: 'Transform this photo into a glossy 3D vinyl toy figure with a clay-like sculpted look. Shiny smooth surfaces with specular highlights, vivid saturated colors, rounded proportions, product photography on a clean background.',
};
const KEEP_IDENTITY = ' Keep the same subject, identity, facial features, pose and composition as the original photo.';
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // data URL 기준 4MB (Vercel 요청 본문 한도 4.5MB 아래)

// ── Middleware ───────────────────────────────
app.use(express.json({ limit: '5mb' }));
// dotfiles 는 기본값('ignore')이라 .env 는 서빙되지 않는다
app.use(express.static(path.join(__dirname)));

// ── Fal helpers ──────────────────────────────
class UpstreamError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function falFetch(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { Authorization: `Key ${FAL_KEY}`, 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('[fal]', res.status, JSON.stringify(body).slice(0, 500));
    if (res.status === 401 || res.status === 403) throw new UpstreamError(502, 'Fal API 키가 올바르지 않아요.');
    if (res.status === 422) throw new UpstreamError(400, '이 사진은 처리할 수 없어요. 다른 사진으로 시도해주세요.');
    if (res.status === 429) throw new UpstreamError(429, '요청이 많아요. 잠시 후 다시 시도해주세요.');
    throw new UpstreamError(502, '이미지 생성 서버에 문제가 생겼어요.');
  }
  return body;
}

function requireKey(res) {
  if (FAL_KEY) return true;
  res.status(503).json({ success: false, message: '서버에 FAL_API_KEY 가 설정되지 않았어요.' });
  return false;
}

// ── API routes: GET ──────────────────────────
// AI 생성 가능 여부 (키가 없으면 클라이언트는 데모 모드로 동작)
app.get('/api/health', (_req, res) => {
  res.json({ success: true, data: { aiEnabled: Boolean(FAL_KEY), model: FAL_MODEL } });
});

// 생성 상태 조회 → 완료되면 결과 이미지 URL 까지 함께 반환
app.get('/api/generate/:id', async (req, res, next) => {
  try {
    if (!requireKey(res)) return;
    const { id } = req.params;
    if (!/^[0-9a-f-]{20,64}$/i.test(id)) {
      return res.status(400).json({ success: false, message: '잘못된 요청 ID예요.' });
    }
    const base = `${FAL_QUEUE}/${FAL_APP}/requests/${id}`;
    const status = await falFetch(`${base}/status`);

    if (status.status !== 'COMPLETED') {
      return res.json({ success: true, data: { status: status.status, queuePosition: status.queue_position ?? null } });
    }
    if (status.error) {
      console.error('[fal] job error', status.error_type, status.error);
      return res.status(502).json({ success: false, message: '이미지 생성에 실패했어요. 다시 시도해주세요.' });
    }

    const result = await falFetch(base);
    const image = result.images && result.images[0];
    if (!image || !image.url) {
      return res.status(502).json({ success: false, message: '생성 결과를 받지 못했어요.' });
    }
    if (Array.isArray(result.has_nsfw_concepts) && result.has_nsfw_concepts[0]) {
      return res.status(422).json({ success: false, message: '안전 필터에 걸려 결과를 보여줄 수 없어요.' });
    }
    res.json({ success: true, data: { status: 'COMPLETED', imageUrl: image.url, width: image.width, height: image.height } });
  } catch (err) { next(err); }
});

// ── API routes: POST ─────────────────────────
// 생성 요청 제출 (Fal 큐) → requestId 반환. 서버리스 시간 제한을 피하려고 결과는 폴링으로 받는다.
app.post('/api/generate', async (req, res, next) => {
  try {
    if (!requireKey(res)) return;
    const { image, style } = req.body || {};

    if (typeof image !== 'string' || !/^data:image\/(png|jpe?g|webp);base64,/.test(image)) {
      return res.status(400).json({ success: false, message: 'image 는 JPG/PNG/WEBP data URL 이어야 해요.' });
    }
    if (image.length > MAX_IMAGE_BYTES) {
      return res.status(413).json({ success: false, message: '사진 용량이 너무 커요. (최대 약 3MB)' });
    }
    if (!STYLE_PROMPTS[style]) {
      return res.status(400).json({ success: false, message: `style 은 ${Object.keys(STYLE_PROMPTS).join(', ')} 중 하나여야 해요.` });
    }

    const job = await falFetch(`${FAL_QUEUE}/${FAL_MODEL}`, {
      method: 'POST',
      body: JSON.stringify({
        prompt: STYLE_PROMPTS[style] + KEEP_IDENTITY,
        image_url: image,
        guidance_scale: 3.5,
        num_images: 1,
        output_format: 'jpeg',
        safety_tolerance: '2',
      }),
    });
    res.status(201).json({ success: true, data: { requestId: job.request_id, status: 'IN_QUEUE' } });
  } catch (err) { next(err); }
});

// ── SPA fallback (Express 5 문법) ─────────────
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ── Error handler ────────────────────────────
app.use((err, _req, res, _next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: '사진 용량이 너무 커요.' });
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
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(FAL_KEY ? `AI 모드: ${FAL_MODEL}` : '⚠️ FAL_API_KEY 없음 → 데모 모드로 동작');
  });
}
module.exports = app;
