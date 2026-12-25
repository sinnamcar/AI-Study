// 사용법: NODE_PATH=$(npm root -g) node search2.js "검색어1" "검색어2" ...
// 네이버 뉴스 검색(관련도순) 결과의 기사 제목과 링크를 출력한다.
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ locale: 'ko-KR' });
  for (const q of process.argv.slice(2)) {
    const url = 'https://search.naver.com/search.naver?where=news&query=' + encodeURIComponent(q);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(2500);
    const items = await page.evaluate(() => {
      const seen = new Set(), res = [];
      for (const a of document.querySelectorAll('a')) {
        const t = a.innerText.trim().replace(/\s+/g, ' '), h = a.href;
        if (t.length < 15 || t.length > 120 || seen.has(t)) continue;
        if (!h.startsWith('http') || /naver\.com/.test(h) && !/n\.news\.naver/.test(h)) continue;
        seen.add(t); res.push(t + ' | ' + h);
      }
      return res.slice(0, 15);
    });
    console.log('\n## ' + q + '\n' + items.join('\n'));
  }
  await browser.close();
})();
