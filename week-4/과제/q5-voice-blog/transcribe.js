// voice.m4a 를 fal 의 Whisper 모델로 한국어 받아쓰기 해서 transcript.md 로 저장한다.
// 실행: node transcribe.js
// 키는 AI Study 맨 위 .env 의 FAL_API_KEY 를 쓴다. (이 파일에 키를 적지 않는다)
const fs = require('fs');
const path = require('path');

try { process.loadEnvFile(path.join(__dirname, '..', '..', '..', '.env')); } catch { /* 없으면 아래에서 안내 */ }
const KEY = (process.env.FAL_API_KEY || '').trim();
if (!KEY) {
  console.error('AI Study 맨 위 .env 에 FAL_API_KEY=... 를 넣어 주세요.');
  process.exit(1);
}

async function main() {
  // 음성 파일을 글자로 바꿔(base64) 요청 안에 바로 담는다. 따로 인터넷 주소에 올리지 않아도 된다.
  const audio = fs.readFileSync(path.join(__dirname, 'voice.m4a')).toString('base64');

  const res = await fetch('https://fal.run/fal-ai/whisper', {
    method: 'POST',
    headers: { Authorization: `Key ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio_url: `data:audio/mp4;base64,${audio}`, task: 'transcribe', language: 'ko' }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`fal ${res.status}: ${JSON.stringify(body.detail ?? body).slice(0, 300)}`);
  if (!body.text?.trim()) throw new Error('받아쓴 글이 비어 있습니다.');

  fs.writeFileSync(path.join(__dirname, 'transcript.md'), `# 음성 받아쓰기\n\n${body.text.trim()}\n`);
  console.log('transcript.md 저장 완료');
  for (const c of body.chunks || []) console.log(JSON.stringify(c.timestamp), c.text);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
