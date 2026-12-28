// Exercises the static homepage without the CMS. Run with `npm run test:landing`.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {chromium} from 'playwright';

const root = new URL('../landing-site/', import.meta.url);
const types = {html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp',png:'image/png',woff2:'font/woff2'};
// Keep the one-hour-ahead fixtures on the same Tehran date even during late-night runs.
const day = 86400000, now = Date.UTC(2026, 11, 28, 9);
const event = (i, title, category, extra = {}) => ({
  id:'event-'+String(i).padStart(4,'0'),title,category,city:'تهران',venue:i%2?'انقلاب - تهران':'تجریش - تهران',address:'',
  starts_at:now+3600000,ends_at:now+20*day,created_at:now-i*day,price:0,minimum_price:0,schedule:null,...extra,
});
const events = [
  ...Array.from({length:24},(_,i)=>event(i,'نمایش شمارهٔ '+(i+1),'art',{price:i<4?0:100000*(i+1)})),
  ...Array.from({length:8},(_,i)=>event(100+i,'کنسرت شمارهٔ '+(i+1),'music')),
  event(200,'گردش در بازار','art'),
  event(201,'شب بازی رایگان','games'),
  event(202,'نمایش هفتهٔ بعد','art',{starts_at:now+30*day,ends_at:now+31*day}),
  event(203,'نمایش <img src=x onerror=window.injected=1>','art'),
  event(204,'برنامهٔ شیراز','music',{city:'شیراز'}),
];
const server = createServer(async (request, response) => {
  const path = new URL(request.url,'http://localhost').pathname;
  if (path === '/hamghadam-landing/events.json') return response.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({events}));
  try {
    const file = path.endsWith('/') ? path+'index.html' : path;
    const body = await readFile(new URL('.'+file,root));
    response.writeHead(200,{'content-type':types[file.split('.').pop()]||'text/plain'}).end(body);
  } catch { response.writeHead(404).end(); }
}).listen(0);
await new Promise(resolve => server.once('listening',resolve));
const origin = 'http://localhost:'+server.address().port;
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE} : {});
const errors = [];
async function open(options, path='/') {
  const context = await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',...options});
  const page = await context.newPage();
  await page.clock.setFixedTime(now);
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://**',route=>route.abort());
  await page.goto(origin+path);
  await page.waitForSelector('#events .card, #events .empty, #events .compact');
  return page;
}
const digits = text => Number(text.replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).match(/\d+/)[0]);
const count = async page => digits(await page.locator('#num-events').innerText());
try {
  for (const width of [360,390,430,768,1024,1440]) for (const colorScheme of ['light','dark']) {
    const page = await open({viewport:{width,height:900},colorScheme});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,`${width} ${colorScheme}: page scrolls sideways`);
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),colorScheme);
    const covered = await page.evaluate(()=>[...document.querySelectorAll('.invite')].filter(panel=>{
      const box=panel.getBoundingClientRect(), text=[...panel.children].filter(e=>e.tagName!=='IMG').map(e=>e.getBoundingClientRect());
      return text.some(r=>r.left<box.left||r.right>box.right||r.bottom>box.bottom);
    }).length);
    assert.equal(covered,0,`${width}: banner text leaves its panel`);
    await page.context().close();
  }

  let page = await open();
  assert.equal(await page.locator('.event-row').count(),4,'Each present topic gets one row');
  assert.equal(await page.evaluate(()=>window.injected),undefined);
  assert.equal(await page.locator('.polaroid[aria-pressed=true]').getAttribute('data-slide'),'cinema');
  assert.equal(await page.locator('.polaroid:not([aria-hidden])').count(),5);

  // One shared choice across the fan, its button, the tiles and the results.
  await page.locator('.polaroid[aria-pressed=true]').focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.locator('#poster-go').innerText(),'دیدن بازی و دورهمی');
  await page.keyboard.press('Home');
  await page.click('#poster-go');
  assert.equal(await page.locator('#topics [aria-pressed=true]').getAttribute('data-topic'),'cinema');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'timing-heading');
  const today = digits(await page.locator('[data-time=today]').innerText());
  assert.equal(today,25);
  await page.click('[data-action=change-topic]');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.topic),'cinema');
  await page.click('#topics [data-topic=cinema]');
  await page.click('[data-time=today]');
  assert.equal(await count(page),today,'The time label matches its results');
  assert.match(page.url(),/cat=cinema&from=\d+&to=\d+/);
  await page.reload();
  await page.waitForSelector('.event-grid .card');
  assert.equal(await count(page),today,'Reload keeps the selection');
  assert.equal(await page.locator('.event-grid .card').count(),20);
  await page.click('[data-action=more]');
  assert.equal(await page.locator('.event-grid .card').count(),25);

  // Drafts change the count, and only Apply changes the page.
  await page.click('.filters-btn');
  await page.locator('.map-filter-choice',{hasText:'موسیقی'}).click();
  assert.equal(digits(await page.locator('.map-filter-apply').innerText()),8);
  await page.keyboard.press('Escape');
  assert.equal(await count(page),today,'Escape keeps the current results');
  await page.click('.filters-btn');
  await page.locator('.map-filter-choice',{hasText:'کمترین قیمت'}).click();
  await page.click('.map-filter-apply');
  await page.waitForSelector('.map-filter-dialog',{state:'detached'});
  assert.equal(await page.locator('.event-grid .card small').first().innerText(),'۵۰۰٬۰۰۰ تومان');
  await page.goBack();
  assert.doesNotMatch(page.url(),/sort=/);
  await page.click('#free');
  await page.locator('.empty').waitFor();
  await page.click('.empty [data-action=reset]');
  assert.equal(await page.locator('.event-row').count(),4);

  // Area, saved events and the installation guide.
  await page.click('.city');
  await page.locator('.area-list label',{hasText:'تجریش'}).click();
  const area = digits(await page.locator('#area-info').innerText());
  await page.click('[data-action=area-apply]');
  assert.equal(await count(page),area);
  assert.equal(await page.locator('#current-area').innerText(),'تجریش');
  await page.locator('#events [data-save]').first().click();
  await page.click('.tools .saved');
  assert.equal(await page.locator('.compact-list .compact').count(),1);
  await page.keyboard.press('Escape');
  await page.click('.invite-app [data-action=install]');
  await page.locator('.steps').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.action),'install','Focus returns to the opener');
  await page.context().close();

  // Links shared from the previous homepage still open the matching topic.
  for (const [path,topic] of [['/?cat=2#experiences','cinema'],['/?kind=live','music'],['/#topic-games','games']]) {
    page = await open({},path);
    await page.locator('#applied [data-clear=topic]').waitFor();
    await page.locator('.event-grid').waitFor();
    assert.equal(await count(page),{cinema:26,music:8,games:1}[topic],path);
    await page.context().close();
  }
} finally {
  await browser.close();
  server.close();
}
assert.deepEqual(errors,[]);
console.log('PASS landing: responsive themes, topic and time, filters, history, area, saved items and old links');
