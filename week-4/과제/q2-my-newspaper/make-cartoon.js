// 사용법: node make-cartoon.js  (상위 폴더 .env 의 FAL_API_KEY 사용)
const fs = require('fs'), path = require('path');
const envPath = path.join(__dirname, '../../../.env');
const key = fs.readFileSync(envPath, 'utf8').match(/^FAL_API_KEY=(.+)$/m)[1].trim();
const prompt = 'Black and white editorial newspaper cartoon, pen and ink cross-hatching, humorous caricature style. ' +
  'A tiny chubby street-food stall owner in an apron and headband, seen from behind, holding a pot of spicy rice cakes, ' +
  'standing in a narrow Korean market alley and staring up at an absurdly gigantic luxury mansion under construction, ' +
  'a glass cube stacked on top of an old brick restaurant building, scaffolding, a huge dangling price tag with dollar signs and many zeros, ' +
  'tiny cranes, the owner\'s little stall looks microscopic next to it. Exaggerated scale, funny, witty. ' +
  'No faces visible, no real people, no words, no letters, no text.';
(async () => {
  const res = await fetch('https://fal.run/fal-ai/flux/dev', {
    method: 'POST', headers: { Authorization: 'Key ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, image_size: 'landscape_4_3', num_images: 1, enable_safety_checker: true }),
  });
  const data = await res.json();
  if (!data.images) { console.error(data); process.exit(1); }
  const img = await fetch(data.images[0].url);
  fs.writeFileSync(path.join(__dirname, '만평.png'), Buffer.from(await img.arrayBuffer()));
  console.log('saved 만평.png', data.images[0].content_type);
})();
