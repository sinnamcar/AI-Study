// cartoon.svg 를 만평.png 로 렌더링
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 2 });
  await p.goto('file:///' + path.join(__dirname, 'cartoon.svg').replace(/\\/g, '/'));
  await p.screenshot({ path: path.join(__dirname, '만평.png') }); await b.close(); console.log('saved');
})();
