// 사용법: NODE_PATH=$(npm root -g) node scrape.js
// 네이버에서 날씨·시세·부동산 뉴스를 직접 읽어 raw.json 으로 저장한다.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const SEARCH = q => 'https://search.naver.com/search.naver?query=' + encodeURIComponent(q);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, locale: 'ko-KR' });
  const out = { fetchedAt: new Date().toISOString() };

  async function grab(name, url, wait = 2500) {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(wait);
    const text = await page.evaluate(() => document.body.innerText);
    out[name] = { url, text: text.slice(0, 6000) };
    await page.screenshot({ path: path.join(__dirname, 'shots', name + '.png') });
    console.log('ok', name);
  }

  fs.mkdirSync(path.join(__dirname, 'shots'), { recursive: true });

  await grab('weather', SEARCH('영등포구 날씨'));
  await grab('samsung', 'https://finance.naver.com/item/main.naver?code=005930');
  await grab('hynix', 'https://finance.naver.com/item/main.naver?code=000660');
  await grab('tesla', 'https://m.stock.naver.com/worldstock/stock/TSLA.O/total', 4000);

  // 부동산 뉴스: 네이버 뉴스 검색 (최신순)
  const newsUrl = 'https://search.naver.com/search.naver?where=news&sort=1&query=' + encodeURIComponent('부동산');
  await page.goto(newsUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  out.newsSearchUrl = newsUrl;
  out.news = await page.evaluate(() => {
    const seen = new Set();
    const items = [];
    for (const a of document.querySelectorAll('a')) {
      const t = a.innerText.trim();
      const h = a.href;
      if (t.length < 15 || t.length > 120 || seen.has(t)) continue;
      if (!/n\.news\.naver\.com|news\.naver\.com\/main|\/article\//.test(h) && !a.closest('[class*="news"], .list_news, .group_news')) continue;
      seen.add(t);
      items.push({ title: t, href: h });
    }
    return items.slice(0, 40);
  });
  await page.screenshot({ path: path.join(__dirname, 'shots', 'news.png') });

  fs.writeFileSync(path.join(__dirname, 'raw.json'), JSON.stringify(out, null, 2));
  await browser.close();
})();
