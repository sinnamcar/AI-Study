// 인스타그램을 프로필별로 여는 스크립트
// 사용법: node open-insta.js insta1   (또는 insta2)
// 로그인 정보(쿠키)는 프로필 폴더에 저장돼서, 다음에 열어도 로그인이 유지돼요.
// 프로필 폴더는 OneDrive/깃 밖인 C:\Users\<사용자>\playwright-profiles\ 에 둬요.
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');

const name = process.argv[2] || 'insta1';
const profileDir = path.join(os.homedir(), 'playwright-profiles', name);

(async () => {
  const context = await chromium.launchPersistentContext(profileDir, {
    channel: 'chrome',      // 설치된 Chrome 사용 (Playwright 전용 Chromium은 이 PC에서 실행이 막혀 있음)
    headless: false,
    viewport: null,         // 창 크기에 맞춰 화면 사용
    args: ['--start-maximized'],
  });
  const page = context.pages()[0] || (await context.newPage());
  await page.goto('https://www.instagram.com/');
  console.log(`[${name}] 열림 · 프로필 폴더: ${profileDir}`);
  // 창을 닫을 때까지 기다렸다가 종료
  context.on('close', () => process.exit(0));
})();
