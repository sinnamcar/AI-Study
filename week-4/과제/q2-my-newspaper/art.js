const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ locale: 'ko-KR' });
  for (const u of process.argv.slice(2)) {
    await p.goto(u, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1500);
    const t = await p.evaluate(() => { const a = document.querySelector('#dic_area, article'); const d = document.querySelector('.media_end_head_info_datestamp_time'); return (d ? d.innerText + ' | ' : '') + (a ? a.innerText : '').replace(/\s+/g, ' ').slice(0, 900); });
    console.log('=== ' + u + '\n' + t);
  }
  await b.close();
})();
