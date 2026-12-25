// 사용법: NODE_PATH=$(npm root -g) node capture.js
// cards.html 의 카드 5장을 1080×1350 으로 한 장씩 캡처해 cards/01.png ~ 05.png 로 저장한다.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

(async () => {
  const out = path.join(__dirname, 'cards');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(path.join(__dirname, 'cards.html')).href);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  for (let i = 1; i <= 5; i++) {
    const file = path.join(out, String(i).padStart(2, '0') + '.png');
    await page.locator('#c' + i).screenshot({ path: file });
    console.log('saved', file);
  }
  await browser.close();
})();
