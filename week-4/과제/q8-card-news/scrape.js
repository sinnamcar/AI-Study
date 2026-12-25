// 사용법: NODE_PATH=$(npm root -g) node scrape.js
// 네이버 뉴스에서 "전기차 판매 순위" 관련 기사를 찾아 raw.json 으로 저장한다.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const QUERIES = ['전기차 판매 순위', '전기차 인기 순위', '11월 전기차 판매량', '수입 전기차 판매 1위'];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, locale: 'ko-KR' });
  const out = { fetchedAt: new Date().toISOString(), searches: [] };
  fs.mkdirSync(path.join(__dirname, 'shots'), { recursive: true });

  for (const [i, q] of QUERIES.entries()) {
    const url = 'https://search.naver.com/search.naver?where=news&sort=1&query=' + encodeURIComponent(q);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(2500);
    const items = await page.evaluate(() => {
      const seen = new Set();
      const res = [];
      for (const a of document.querySelectorAll('a')) {
        const t = a.innerText.trim();
        const h = a.href;
        if (t.length < 15 || t.length > 120 || seen.has(t)) continue;
        if (!h.startsWith('http') || /search\.naver|help\.naver|nid\.naver/.test(h)) continue;
        seen.add(t);
        res.push({ title: t, href: h });
      }
      return res.slice(0, 30);
    });
    out.searches.push({ query: q, url, items });
    await page.screenshot({ path: path.join(__dirname, 'shots', `search${i + 1}.png`) });
    console.log('ok', q, items.length);
  }

  fs.writeFileSync(path.join(__dirname, 'raw.json'), JSON.stringify(out, null, 2));
  await browser.close();
})();
