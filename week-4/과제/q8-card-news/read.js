// 사용법: NODE_PATH=$(npm root -g) node read.js URL1 URL2 ...
// 기사 페이지를 열어 본문 텍스트를 articles/ 폴더에 저장하고 앞부분을 출력한다.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ locale: 'ko-KR' });
  fs.mkdirSync(path.join(__dirname, 'articles'), { recursive: true });
  for (const [i, url] of process.argv.slice(2).entries()) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(2000);
      const text = await page.evaluate(() => {
        const el = document.querySelector('article, #articleBody, #article-view-content-div, .article_body, #newsct_article, .news_cnt_detail_wrap, #dic_area, .article-body, .art_txt, #article_txt') || document.body;
        return document.title + '\n\n' + el.innerText.replace(/\n{2,}/g, '\n');
      });
      fs.writeFileSync(path.join(__dirname, 'articles', `a${Date.now()}_${i}.txt`), url + '\n' + text);
      console.log('\n=========', url, '\n' + text.slice(0, 2500));
    } catch (e) { console.log('\n=========', url, 'FAIL', e.message); }
  }
  await browser.close();
})();
