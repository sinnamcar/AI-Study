// 날씨 캐릭터 그림 3장(sunny/rain/snow.png)을 ChatGPT(OpenAI 이미지 모델)로 images 폴더에 만든다.
// 실행: node make-images.js
// 키는 AI Study 맨 위 .env 의 OPENAI_API_KEY 를 쓴다. (이 파일에 키를 적지 않는다)
// 맑음 그림을 먼저 만들고, 그 그림을 바탕으로 비·눈 그림을 고쳐 그려서 같은 캐릭터로 맞춘다.
const fs = require('fs');
const path = require('path');

try { process.loadEnvFile(path.join(__dirname, '..', '..', '..', '.env')); } catch { /* 없으면 아래에서 안내 */ }
const KEY = (process.env.OPENAI_API_KEY || '').trim();
if (!KEY) {
  console.error('AI Study 맨 위 .env 에 OPENAI_API_KEY=... 를 넣어 주세요.');
  process.exit(1);
}
const MODEL = 'gpt-image-1';
const OUT = path.join(__dirname, 'images');
fs.mkdirSync(OUT, { recursive: true });

const BASE = 'A cute chubby round chibi weather mascot: a small fluffy cloud character with big sparkly eyes and rosy cheeks, soft pastel 3D clay style, plain soft background, centered, full body, no text.';

async function check(res) {
  const body = await res.json();
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${body.error?.message || 'unknown error'}`);
  return Buffer.from(body.data[0].b64_json, 'base64');
}

async function generate(prompt) {
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: MODEL, prompt, size: '1024x1024', n: 1 }),
  });
  return check(res);
}

async function edit(imageBuf, prompt) {
  const form = new FormData();
  form.append('model', MODEL);
  form.append('prompt', prompt);
  form.append('size', '1024x1024');
  form.append('image', new Blob([imageBuf], { type: 'image/png' }), 'sunny.png');
  const res = await fetch('https://api.openai.com/v1/images/edits', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}` },
    body: form,
  });
  return check(res);
}

function save(name, buf) {
  fs.writeFileSync(path.join(OUT, name), buf);
  console.log('저장:', name, `${Math.round(buf.length / 1024)}KB`);
}

(async () => {
  const sunny = await generate(`${BASE} Sunny day: wearing tiny sunglasses, big happy smile, warm sunshine glowing behind it, pale yellow background.`);
  save('sunny.png', sunny);
  save('rain.png', await edit(sunny, 'Keep exactly the same character and art style. Make it a rainy day: the character holds a small yellow umbrella and wears yellow rain boots, raindrops falling, soft blue-gray background. Remove the sunglasses.'));
  save('snow.png', await edit(sunny, 'Keep exactly the same character and art style. Make it a snowy day: the character wears a red knitted scarf and beanie, snowflakes falling, soft pale blue background. Remove the sunglasses.'));
})().catch((e) => { console.error(e.message); process.exit(1); });
