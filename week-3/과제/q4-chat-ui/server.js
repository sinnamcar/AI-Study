// ── Module imports ───────────────────────────
const express = require('express');
const path = require('path');
const { Anthropic } = require('@anthropic-ai/sdk');

// 같은 폴더의 .env 파일이 있으면 읽어 온다 (ANTHROPIC_API_KEY 등). 없으면 그냥 넘어간다.
try { process.loadEnvFile(path.join(__dirname, '.env')); } catch { /* .env 없음 */ }

// ── App init & config ────────────────────────
const app = express();
const PORT = process.env.PORT || 3000;
const MODEL = 'claude-opus-5-5';

// ── AI 캐릭터 설정 (saturi.json) ───────────────
// require로 읽으면 서버 시작 때 한 번만 읽는다. 파일을 고친 뒤에는 서버를 다시 켜야 한다.
const saturi = require('./saturi.json');
const characters = new Map(saturi.characters.map((c) => [c.id, c]));
if (!characters.has(saturi.defaultCharacter)) {
  throw new Error(`saturi.json의 defaultCharacter "${saturi.defaultCharacter}"가 characters에 없습니다.`);
}

// 캐릭터 설정을 Claude에게 줄 system 프롬프트 글로 바꾼다
function buildSystemPrompt(c) {
  const list = (items) => items.map((s) => `- ${s}`).join('\n');
  const words = Object.entries(c.speechStyle.expressions).map(([std, local]) => `- ${std} → ${local}`).join('\n');
  const examples = c.examples.map((e) => `사용자: ${e.user}\n${c.name}: ${e.assistant}`).join('\n\n');
  return [
    `너는 "부산갈매기 AI" 채팅 서비스의 캐릭터 "${c.name}"이야. ${c.description}`,
    `처음부터 끝까지 부산사투리로만 대답해. 사용자가 표준어로 말해도 말투를 바꾸지 마.`,
    `## 성격\n${list(c.personality)}`,
    `## 자주 쓰는 어미\n${c.speechStyle.endings.join(', ')}`,
    `## 표준어 → 부산사투리 예시\n${words}`,
    `## 말하기 규칙\n${list(c.speechStyle.rules)}`,
    `## 대화 예시\n${examples}`,
    `## 하지 않을 것\n${list(c.avoid)}`,
  ].join('\n\n');
}

function getCharacter(id) {
  return characters.get(id) || characters.get(saturi.defaultCharacter);
}
const MAX_HISTORY = 20;        // 서버로 보낼 최근 대화 수
const MAX_TEXT_LENGTH = 4000;  // 메시지 한 개의 최대 글자 수

// 키는 환경변수(또는 ant auth login)에서 자동으로 찾는다. 코드에 키를 적지 않는다.
const client = new Anthropic();

// ── Middleware ───────────────────────────────
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname)));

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

  return { messages: [...past, { role: 'user', content: message.trim() }] };
}

// ── API routes ───────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ success: true, data: { status: 'ok', model: MODEL } });
});

// 화면에서 고를 수 있는 캐릭터 목록 (프롬프트용 상세 설정은 빼고 보낸다)
app.get('/api/characters', (_req, res) => {
  const data = saturi.characters.map(({ id, name, emoji, description, greeting }) => ({ id, name, emoji, description, greeting }));
  res.json({ success: true, data: { defaultCharacter: saturi.defaultCharacter, characters: data } });
});

// POST /api/chat  { message: "안녕", history: [{ role: "user"|"assistant", text: "..." }], characterId?: "busan-dongsu" }
app.post('/api/chat', async (req, res) => {
  const { messages, error } = toClaudeMessages(req.body);
  if (error) return res.status(400).json({ success: false, message: error });
  const character = getCharacter(req.body.characterId);

  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system: buildSystemPrompt(character),
      output_config: { effort: 'low' },          // 가벼운 대화라 빠르게
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',                      // 안전 정책으로 거절되면 다른 모델이 이어 받음
      messages,
    });

    if (response.stop_reason === 'refusal') {
      return res.json({ success: true, data: { reply: '미안타, 그건 내가 대답 몬 하겠다.', character: character.id, model: response.model } });
    }

    const reply = response.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('')
      .trim();

    res.json({ success: true, data: { reply: reply || '(빈 답변이 왔어요)', character: character.id, model: response.model } });
  } catch (err) {
    // 가장 구체적인 오류부터 차례로 처리한다
    if (err instanceof Anthropic.AuthenticationError) {
      console.error('[chat] 인증 실패:', err.message);
      return res.status(500).json({ success: false, message: '서버에 Claude API 키가 설정되지 않았거나 잘못되었습니다.' });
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
    // 키를 전혀 찾지 못하면 SDK가 요청 전에 일반 Error를 던진다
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
  app.listen(PORT, () => console.log(`부산갈매기 AI 서버 실행 중: http://localhost:${PORT}`));
}
module.exports = app;
