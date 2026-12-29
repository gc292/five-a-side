// Run on a fresh local stack (--fresh) or the isolated season demo.
const fresh = process.argv.includes('--fresh');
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
      await page.waitForSelector('.player-card');
      assert.equal(await page.locator('#sort,#search,#generate,#remake,#save-option').count(),0);
      if (fresh) {
        const cards = page.locator('.player-card');
        for (let i = 0; i < 12; i++) await cards.nth(i).click();
        await page.waitForSelector('[data-option]');
        await page.reload();
        await page.waitForSelector('[data-option]');
        assert.equal(await page.locator('.player-card.selected').count(), 12);
        assert.equal(await page.locator('[data-option]').count(), 3);
        for (const view of ['matchday', 'players', 'history']) {
          await page.click('[data-view=' + view + ']');
          await page.waitForSelector('#view-' + view);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        }
        assert.deepEqual(errors, []);
        console.log('PASS fresh roster', width);
        continue;
      }
      await page.click('#form-toggle');
      const form = await page.locator('.player-card .ticks').first().textContent();
      assert.match(form,/[WDL]/);
      await page.click('#select-all');
      await page.waitForSelector('[data-option]');
      assert.equal(await page.locator('[data-option]').count(),3);
      await page.click('[data-option="1"]');
      assert.equal(await page.locator('[data-option="1"]').getAttribute('aria-pressed'),'true');
      await page.click('#clear');
      assert.equal(await page.locator('#results').isVisible(),false);
      await page.click('[data-view=players]');
      await page.waitForSelector('#catalogue th a');
      assert.equal(await page.inputValue('#season'),'all');
      assert.equal(await page.locator('#cycle-progress').isVisible(),true);
      assert.equal(await page.locator('#cycle-progress').getAttribute('value'),'0');
      await page.locator('#catalogue th a').first().click();
      await page.waitForSelector('[data-report]');
      await page.click('[data-rank="1"]');
      assert.match(await page.innerText('.values'),/#/);
      await page.click('[data-rank="0"]');
      await page.click('#open-matrix');
      await page.click('[data-side="1"]');
      await page.locator('[data-duo]').first().click();
      assert.ok(await page.locator('#pair-info button').isVisible());
      await page.keyboard.press('Escape');
      await page.click('#edit-profile');
      assert.ok(await page.locator('#profile-password').isVisible());
      await page.keyboard.press('Escape');
      for (const selector of ['[data-report] small','.connections .pair b']) {
        const offsets=await page.locator(selector).evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().left));
        assert.equal(new Set(offsets).size,1);
      }
      await page.click('[data-view=players]');
      await page.selectOption('#season','2027');
      await page.waitForSelector('#season:enabled');
      assert.equal(await page.locator('#catalogue .ticks').first().textContent(),form);
      await page.locator('#catalogue th a').first().click();
      await page.waitForSelector('.numbers .ticks');
      assert.equal(await page.textContent('.numbers .ticks'),form);
      assert.equal(await page.locator('[data-report]').count(),0);
      await page.click('[data-view=players]');
      assert.equal(await page.textContent('#countdown'),'Next rating update in 10 games');
      assert.ok(await page.locator('.delta.gain').count()>0);
      assert.ok(await page.locator('.delta.loss').count()>0);
      for(const direction of [-1,1]){
        await page.click('[data-sort=winRate]');
        const rows=await page.locator('#catalogue tr').evaluateAll(rows=>rows.map(row=>{
          const games=Number(row.cells[3].textContent);
          const wins=parseInt(row.cells[4].textContent,10);
          return {games,rate:games?wins/games:null};
        }));
        assert.deepEqual(rows,[...rows].sort((a,b)=>
          (b.games>=6)-(a.games>=6) || (a.rate==null)-(b.rate==null) ||
          direction*(a.rate-b.rate) || b.games-a.games));
      }
      await page.click('[data-sort=delta]');
      assert.equal(await page.locator('[aria-sort]').getAttribute('aria-sort'),'descending');
      await page.click('[data-sort=delta]');
      assert.equal(await page.locator('[aria-sort]').getAttribute('aria-sort'),'ascending');
      await page.screenshot({path:'players-'+width+'.png'});
      await page.locator('#catalogue th a').first().click();
      await page.waitForSelector('#partner');
      assert.doesNotMatch(await page.textContent('#view-profile'),/Period start|Previous season end/);
      await page.selectOption('#partner',{index:1});
      assert.equal(await page.locator('.values b').count(),2);
      await page.click('[data-view=players]');
      await page.selectOption('#season','2026');
      await page.waitForSelector('#generation:enabled');
      assert.ok(await page.locator('.delta.gain').count()>0);
      assert.ok(await page.locator('.delta.loss').count()>0);
      assert.equal(await page.locator('text="-0.0"').count(),0);
      await page.selectOption('#generation','1');
      await page.waitForSelector('#generation:enabled');
      assert.equal(await page.textContent('#countdown'),'');
      assert.equal(await page.locator('#cycle-progress').isVisible(),false);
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
      assert.equal(await page.locator('#cycle-progress').getAttribute('value'),'9');
      assert.deepEqual(errors,[]);
      console.log('PASS',width);
    }
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
