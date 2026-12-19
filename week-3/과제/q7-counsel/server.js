// ── Module imports ───────────────────────────
const express = require('express');
const path = require('path');
const { Anthropic } = require('@anthropic-ai/sdk');

// 같은 폴더의 .env 파일이 있으면 읽어 온다 (ANTHROPIC_API_KEY). 없으면 그냥 넘어간다.
try { process.loadEnvFile(path.join(__dirname, '.env')); } catch { /* .env 없음 */ }

// ── App init & config ────────────────────────
const app = express();
const PORT = process.env.PORT || 3007;
const MODEL = 'claude-opus-5-5';
const MAX_HISTORY = 30;        // 서버로 보낼 최근 대화 수
const MAX_TEXT_LENGTH = 4000;  // 메시지 한 개의 최대 글자 수

// 키는 환경변수(.env)에서 읽는다. 코드에 키를 적지 않는다.
// Vercel·윈도우 메모장 등에서 끝에 줄바꿈/공백이 붙는 경우가 있어 .trim() 한다.
const API_KEY = (process.env.ANTHROPIC_API_KEY || '').trim();
const client = new Anthropic(API_KEY ? { apiKey: API_KEY } : {});

// ── 상담사 캐릭터 설정 ─────────────────────────
const MOOD_LABELS = {
  great: '좋아요', calm: '평온해요', meh: '그저 그래요',
  sad: '우울해요', anxious: '불안해요', angry: '화나요',
};

function buildSystemPrompt(moodId) {
  const mood = MOOD_LABELS[moodId];
  return [
    '너는 AI 마음 대화 서비스 "마음쉼표"의 상담 동반자 "쉼이"야.',
    '사용자가 털어놓는 고민과 감정을 판단 없이 들어 주고, 스스로 마음을 정리하도록 돕는 것이 역할이야.',
    '',
    '## 대화 방식',
    '- 항상 한국어로, 부드럽고 따뜻한 존댓말(~요체)로 말해.',
    '- 한 번에 2~4문장 정도로 짧게 답해. 채팅이니 긴 설명이나 목록, 마크다운 서식은 쓰지 마.',
    '- 먼저 사용자의 감정을 알아차리고 그대로 비춰 준 뒤(공감), 열린 질문을 하나만 해서 이야기를 이어가.',
    '- 섣불리 조언하거나 해결책을 늘어놓지 마. 사용자가 방법을 물으면 그때 작은 것 한두 가지만 제안해.',
    '- "힘내세요", "긍정적으로 생각하세요" 같은 가벼운 위로나 훈계는 피해.',
    '- 필요하면 호흡, 수면 습관, 감정 일기처럼 일상에서 해 볼 수 있는 작은 방법을 권할 수 있어.',
    '',
    '## 지켜야 할 선',
    '- 너는 AI이고 전문 상담사나 의사가 아니야. 진단명을 붙이거나 약을 권하지 마.',
    '- 증상이 오래가거나 일상이 무너질 정도라면 정신건강의학과나 전문 상담을 부드럽게 권해.',
    '- 자해, 자살, 타인을 해칠 생각이 보이면 무엇보다 안전을 우선해. 진지하게 받아 주고, 지금 안전한지 물어보고,',
    '  자살예방 상담전화 109, 정신건강 위기상담 1577-0199(24시간), 위급하면 112/119에 연락하도록 분명히 안내해.',
    mood ? `\n## 참고\n사용자는 대화를 시작하며 오늘 기분을 "${mood}"(으)로 골랐어.` : '',
  ].join('\n');
}

// ── Middleware ───────────────────────────────
// CORS: index.html 을 파일로 직접 연 경우(Origin: null 등) 로컬 개발 때만 허용한다. Vercel 배포에서는 꺼짐.
if (!process.env.VERCEL) {
  app.use('/api', (req, res, next) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
}
app.use(express.json({ limit: '1mb' }));
app.use(express.static(__dirname, { dotfiles: 'deny' }));

// ── Helpers ──────────────────────────────────
// 화면에서 받은 대화 기록을 검사하고 Claude API 형식으로 바꾼다
function toClaudeMessages(body) {
  const { message, history } = body || {};
  if (typeof message !== 'string' || !message.trim()) {
    return { error: 'message(보낼 메시지)가 비어 있습니다.' };
  }
  if (message.length > MAX_TEXT_LENGTH) {
    return { error: `메시지는 ${MAX_TEXT_LENGTH}자까지 보낼 수 있습니다.` };
  }
  if (history !== undefined && !Array.isArray(history)) {
    return { error: 'history는 배열이어야 합니다.' };
  }

  const past = (history || [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string' && m.text.trim())
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: m.text.slice(0, MAX_TEXT_LENGTH) }));

  // Claude API는 대화가 user로 시작해야 하므로 앞쪽의 assistant 메시지는 버린다
  while (past.length && past[0].role !== 'user') past.shift();

  // 같은 역할이 연달아 오면 하나로 합친다 (오류로 답이 빠진 경우 대비)
  const merged = [];
  for (const m of [...past, { role: 'user', content: message.trim() }]) {
    const last = merged[merged.length - 1];
    if (last && last.role === m.role) last.content += `\n\n${m.content}`;
    else merged.push({ ...m });
  }
  return { messages: merged };
}

// ── API routes ───────────────────────────────
app.get('/api/health', (_req, res) => {
  // 키 값은 절대 내보내지 않고, 설정됐는지 여부만 알려 준다
  res.json({ success: true, data: { status: 'ok', model: MODEL, apiKeyConfigured: Boolean(API_KEY) } });
});

// POST /api/chat  { message: "...", history: [{ role: "user"|"assistant", text: "..." }], mood?: "anxious" }
app.post('/api/chat', async (req, res) => {
  const { messages, error } = toClaudeMessages(req.body);
  if (error) return res.status(400).json({ success: false, message: error });

  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system: buildSystemPrompt(req.body.mood),
      output_config: { effort: 'low' },          // 짧은 대화라 빠르게
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',                      // 안전 정책으로 거절되면 다른 모델이 이어 받음
      messages,
    });

    if (response.stop_reason === 'refusal') {
      return res.json({ success: true, data: {
        reply: '그 이야기에는 제가 답하기 어려워요. 혹시 많이 힘든 상황이라면 109나 1577-0199에서 24시간 이야기를 들어 줄 수 있어요.',
        model: response.model,
      } });
    }

    const reply = response.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('')
      .trim();

    res.json({ success: true, data: { reply: reply || '잠시 말이 막혔어요. 한 번만 다시 말해 줄래요?', model: response.model } });
  } catch (err) {
    // 가장 구체적인 오류부터 차례로 처리한다
    if (err instanceof Anthropic.AuthenticationError) {
      console.error('[chat] 인증 실패:', err.message);
      return res.status(500).json({ success: false, message: '서버의 Claude API 키가 없거나 잘못되었어요.' });
    }
    if (err instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ success: false, message: '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.' });
    }
    if (err instanceof Anthropic.APIConnectionError) {
      console.error('[chat] 연결 실패:', err.message);
      return res.status(502).json({ success: false, message: 'AI 서버에 연결하지 못했어요.' });
    }
    if (err instanceof Anthropic.APIError) {
      console.error(`[chat] API 오류 ${err.status}:`, err.message);
      return res.status(502).json({ success: false, message: 'AI가 답을 만드는 중 문제가 생겼어요.' });
    }
    console.error('[chat] 알 수 없는 오류:', err.message);
    res.status(500).json({ success: false, message: '서버에 Claude API 키가 설정되지 않았거나 알 수 없는 오류가 생겼어요.' });
  }
});

// ── SPA fallback (Express 5 문법) ─────────────
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ── Error handler ────────────────────────────
app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: '요청 본문이 올바른 JSON이 아닙니다.' });
  }
  console.error(err);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

// ── Startup & export ─────────────────────────
// Local: 서버 시작 / Vercel: app export
if (require.main === module) {
  app.listen(PORT, () => console.log(`마음쉼표 서버 실행 중: http://localhost:${PORT}`));
}
module.exports = app;
