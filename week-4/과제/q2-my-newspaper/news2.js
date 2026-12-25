const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ locale: 'ko-KR' });
  await p.goto('https://search.naver.com/search.naver?where=news&sort=1&query=' + encodeURIComponent('부동산'), { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2500);
  const r = await p.evaluate(() => [...document.querySelectorAll('a')].filter(a => /n\.news\.naver\.com/.test(a.href)).map(a => {
    // find nearest container text title
    let c = a; for (let i = 0; i < 8 && c; i++) { c = c.parentElement; if (c && c.innerText.length > 80) break; }
    return { href: a.href, ctx: (c ? c.innerText : '').replace(/\s+/g, ' ').slice(0, 260) };
  }));
  console.log(JSON.stringify(r, null, 1)); await b.close();
})();
