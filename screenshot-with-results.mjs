import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.setViewportSize({ width: 1400, height: 2000 });
  
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1000);
  
  // Take a screenshot of the initial state (empty state with features)
  await page.screenshot({ path: '/tmp/apartment-analyzer-initial.png', fullPage: true });
  
  // Fill in a Finn.no URL and analyze
  const urlInput = page.locator('.scraper-group input[type="url"]');
  await urlInput.fill('https://www.finn.no/realestate/homes/ad.html?finnkode=458010258');
  
  // Click analyze button
  const analyzeBtn = page.locator('.btn-primary');
  await analyzeBtn.click();
  
  // Wait for analysis to complete (wait for the financial analysis section)
  try {
    await page.waitForSelector('#financial-analysis', { timeout: 30000 });
    await page.waitForTimeout(2000); // Extra wait for rent estimate
  } catch (e) {
    console.log('Timeout waiting for analysis, taking screenshot anyway...');
  }
  
  await page.screenshot({ path: '/tmp/apartment-analyzer-results.png', fullPage: true });
  await browser.close();
  console.log('Screenshots saved!');
  console.log('  Initial: /tmp/apartment-analyzer-initial.png');
  console.log('  Results: /tmp/apartment-analyzer-results.png');
})();
