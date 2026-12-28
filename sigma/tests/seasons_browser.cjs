// Run with playwright-core against the isolated 2027 preview only.
const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const url = process.argv[2];
assert.equal(new URL(url).hostname,'127.0.0.1');
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
  try {
    for (const width of [1366,390]) {
      const page = await browser.newPage({viewport:{width,height:900}});
      const errors = [];
      page.on('pageerror', e=>errors.push(e.message));
      page.setDefaultTimeout(5000);
      await page.goto(url);
      await page.click('[data-view=players]');
      await page.waitForSelector('#catalogue details');
      assert.equal(await page.inputValue('#season'),'2027');
      assert.equal(await page.textContent('#countdown'),'Next rating update in 10 games');
      assert.ok(await page.locator('.delta.gain').count()>0);
      assert.ok(await page.locator('.delta.loss').count()>0);
      assert.match(await page.locator('#catalogue details').first().textContent(),/Previous season end/);
      await page.screenshot({path:'players-'+width+'.png'});
      await page.locator('summary').first().click();
      await page.selectOption('#season','2026');
      await page.waitForSelector('#generation:enabled');
      assert.ok(await page.locator('.delta.gain').count()>0);
      assert.ok(await page.locator('.delta.loss').count()>0);
      assert.equal(await page.locator('text="-0.0"').count(),0);
      await page.selectOption('#generation','1');
      await page.waitForSelector('#generation:enabled');
      assert.equal(await page.textContent('#countdown'),'');
      await page.click('[data-view=history]');
      await page.waitForFunction(()=>document.querySelectorAll('.history-card').length===5);
      assert.ok(await page.locator('.history-teams small').count()===50);
      await page.selectOption('#generation','2');
      await page.waitForFunction(()=>document.querySelectorAll('.history-card').length===8);
      await page.screenshot({path:'games-'+width+'.png'});
      await page.selectOption('#season','all');
      await page.waitForFunction(()=>document.querySelectorAll('.history-card').length===12);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.click('[data-view=matchday]');
      assert.equal(await page.locator('#period').isVisible(),false);
      await page.evaluate(()=>{ setView('players'); $('season').value=currentSeason; remaining=1; showPeriod(); });
      assert.equal(await page.textContent('#countdown'),'Next rating update in 1 game');
      assert.deepEqual(errors,[]);
      console.log('PASS',width);
    }
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
