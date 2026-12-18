// 결과 유형 10개의 캐릭터 그림을 Fal(FLUX dev)로 만들어 images/A.jpg ~ J.jpg 로 저장한다.
// 모든 그림이 같은 그림체가 되도록
//   1) 그림체 문장(STYLE)을 모든 프롬프트에 똑같이 붙이고
//   2) 같은 seed, 같은 크기, 같은 설정을 쓴다.
//
// 사용법 (프로젝트 루트 .env 의 FAL_API_KEY 를 읽음):
//   node generate-characters.js          → 10장 전부
//   node generate-characters.js C H      → 고르고 싶은 유형만 다시
const fs = require('fs');
const path = require('path');

const envPath = path.resolve(__dirname, '../../../.env');
const env = Object.fromEntries(
  fs.readFileSync(envPath, 'utf8').split(/\r?\n/)
    .filter(l => l.includes('=') && !l.trim().startsWith('#'))
    .map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
);
const FAL_KEY = env.FAL_API_KEY || env.FAL_KEY;
if (!FAL_KEY) { console.error('FAL_API_KEY 가 .env 에 없어요.'); process.exit(1); }

const MODEL = 'fal-ai/flux/dev';
const SEED = 20261218;

// 모든 그림에 공통으로 들어가는 그림체
const STYLE = [
  'cute chibi car mascot character, a small rounded toy car with big friendly cartoon eyes on the windshield and a small smiling mouth on the front bumper',
  'soft 3D clay render, matte plasticine texture, rounded chunky proportions, gentle studio lighting, soft shadow under the car',
  'three-quarter front view, the car centered in the frame and fully visible',
  'plain solid pastel background with a single soft circle behind the character',
  'no text, no letters, no logos, no badges, no license plate text',
].join(', ');

// 유형마다 차의 생김새 + 성격을 보여 주는 소품·표정
const CHARACTERS = {
  A: 'a sleek low red sports coupe with a rounded sloping rear and round headlights, confident winking expression, little speed lines and a tiny checkered flag, warm coral background',
  B: 'a big tall boxy navy blue family SUV with roof rails, worried but kind expression with slightly raised eyebrows, the car itself wears a small yellow safety helmet on its roof, a small umbrella and a first-aid kit sit on the roof rails, no people, no animals, light sky blue background',
  C: 'a tiny tall boxy yellow city microcar with a big sliding door, cheerful sparkling eyes, roof piled neatly with small packages and a discount coupon tag, pale lemon background',
  D: 'a rugged green off-road jeep with big chunky tires, round headlights and a spare tire on the back, adventurous grin, splashed with mud, a little tent and backpack on the roof rack, light mint background with a big pale circle behind the jeep',
  E: 'a long elegant black luxury sedan, calm dignified half-closed eyes, wearing a tiny top hat and a small bow tie on the front, smooth blank front bumper without any plate, soft lavender grey background',
  F: 'a smooth white electric crossover with no front grille, curious bright eyes glowing slightly cyan, a small lightning bolt and a tiny download progress bar floating above, pale cyan background',
  G: 'a sturdy blue small cab-over pickup truck with a flat front and an open cargo bed full of boxes and a broom, humble hardworking smile, wearing work gloves, soft periwinkle background',
  H: 'a small round two-tone pink and white hatchback with racing stripes, playful sparkly expression, wearing heart-shaped sunglasses, little stickers and stars around it, pastel pink background',
  I: 'a tall long orange minivan with sliding doors, warm caring smile, many tiny happy passengers waving from the windows, holding a small clipboard, light peach background',
  J: 'a classic round vintage beetle-shaped car in cream and mint, dreamy gentle eyes, a tiny film camera and a vinyl record on the roof, little musical notes floating, warm beige background',
};

async function generate(key) {
  const res = await fetch(`https://fal.run/${MODEL}`, {
    method: 'POST',
    headers: { Authorization: `Key ${FAL_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: `${CHARACTERS[key]}. ${STYLE}`,
      image_size: 'square_hd',
      num_inference_steps: 28,
      guidance_scale: 3.5,
      seed: SEED,
      num_images: 1,
      output_format: 'jpeg',
      enable_safety_checker: true,
    }),
  });
  if (!res.ok) throw new Error(`${key}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const img = await fetch(data.images[0].url);
  const out = path.join(__dirname, 'images', `${key}.jpg`);
  fs.writeFileSync(out, Buffer.from(await img.arrayBuffer()));
  console.log(`${key} 저장 → ${path.relative(__dirname, out)}`);
}

(async () => {
  const keys = process.argv.slice(2).map(s => s.toUpperCase()).filter(k => CHARACTERS[k]);
  const todo = keys.length ? keys : Object.keys(CHARACTERS);
  fs.mkdirSync(path.join(__dirname, 'images'), { recursive: true });
  const results = await Promise.allSettled(todo.map(generate));
  results.forEach(r => r.status === 'rejected' && console.error('실패:', r.reason.message));
})();
