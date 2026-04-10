const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
  await page.screenshot({ path: '/tmp/apartment-analyzer-screenshot.png' });
  await browser.close();
  console.log('Screenshot saved to /tmp/apartment-analyzer-screenshot.png');
})();
