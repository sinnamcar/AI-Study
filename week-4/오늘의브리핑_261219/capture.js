// 사용법: node capture.js <저장폴더>
const { chromium } = require('playwright');
const path = require('path');

const outDir = process.argv[2];
const targets = [
  ['raw_weather', 'https://www.weather.go.kr/w/index.do'],
  ['raw_stock_kr', 'https://finance.daum.net/domestic'],
  ['raw_stock_global', 'https://finance.daum.net/global'],
  ['raw_news', 'https://news.daum.net/'],
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
  for (const [name, url] of targets) {
    try {
      await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });
    } catch (e) {
      console.log(`${name}: networkidle 대기 시간 초과, 그대로 진행`);
    }
    // 지연 로딩 이미지를 불러오도록 끝까지 천천히 스크롤
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) {
        window.scrollTo(0, y);
        await new Promise(r => setTimeout(r, 150));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(1500);
    const file = path.join(outDir, `${name}.png`);
    await page.screenshot({ path: file, fullPage: true });
    console.log(`saved ${file}`);
  }
  await browser.close();
})();
