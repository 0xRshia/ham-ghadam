import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { organizerAgreement } from './legal-fixtures.mjs';
import { nodeSourceModules } from '../tests/node-source-module.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-browser-'));
const load = nodeSourceModules(path.join(temp, 'modules'));
const { hashPassword } = await load('lib/passwords.ts');
const { copy, venueFilterCopy } = await load('locales/fa.ts');
const password = randomBytes(20).toString('hex');
const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:5193';
assert(['127.0.0.1', 'localhost'].includes(new URL(origin).hostname), 'Browser tests must target loopback');
const env = { ...process.env, DATABASE_PATH: path.join(temp, 'test.sqlite'), MEDIA_PATH: path.join(temp, 'media'), APP_ORIGIN: origin, HOST: new URL(origin).hostname, PORT: new URL(origin).port, SEED_SAMPLE_EVENTS: 'false', TEMP_LOGIN_ENABLED: 'false', HOST_PHONES: '09990000002', FAST_ADMIN_USERNAME: 'browser-check', FAST_ADMIN_PASSWORD_HASH: await hashPassword(password), MAP_TILE_URL: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', MAP_ATTRIBUTION_URL: 'https://www.openstreetmap.org/copyright', MAP_ATTRIBUTION_LABEL: '© OpenStreetMap' };
assert.equal(spawnSync(process.execPath, ['scripts/migrate-node.mjs'], { env, encoding:'utf8' }).status, 0);
const server = spawn(process.execPath, ['dist/standalone/server.js'], {env, stdio:['ignore','pipe','pipe']});
let output = ''; for (const s of [server.stdout, server.stderr]) s.on('data', chunk => { output += chunk; });
const browser = await chromium.launch({headless:true, executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
const page = await browser.newPage({ viewport:{width:390,height:844}, timezoneId:'America/Los_Angeles' });
page.setDefaultTimeout(15000);
const db = new DatabaseSync(env.DATABASE_PATH);
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('BROWSER ERROR', e.message); });
page.on('response', async r => { if(r.status()>=400) console.log('HTTP ERROR',r.status(),r.url()); });
let creationRequests = 0;
page.on('request', request => { if (request.url() === origin+'/api/fast/events' && request.method() === 'POST') creationRequests++; });
// Exercise real marker rendering while preventing automated tile downloads.
await page.route('https://tile.openstreetmap.org/**', route => route.abort());
await page.route('https://media.invara.top/**', route => route.abort());
try {
  for(let i=0;i<60;i++) { try { if((await fetch(origin+'/api/health')).ok)break; }catch{} await new Promise(r=>setTimeout(r,250)); }
  await page.goto(origin+'/fast/login');
  await page.getByLabel('نام کاربری', {exact:true}).fill('browser-check');
  await page.getByLabel('رمز عبور', {exact:true}).fill(password);
  await page.getByRole('button', {name:'ورود',exact:true}).click();
  await page.waitForURL(origin+'/fast');
  await page.goto(origin+'/fast/events/new');
  await page.getByLabel('عنوان ایونت', {exact:true}).fill('آزمون واقعی ساخت رویداد با تصویر');
  await page.getByLabel('دربارهٔ ایونت', {exact:true}).fill('بررسی ثبت تصاویر در پنل مدیریت روی سرور محلی');
  await page.getByRole('combobox', {name:'برگزارکننده',exact:true}).fill('برگزارکنندهٔ آزمون مرورگر');
  await page.getByLabel('نام کافه / محل برگزاری', {exact:true}).fill('محل آزمون');
  await page.getByLabel('شهر', {exact:true}).fill('تهران');
  const venueUrl = 'https://maps.app.goo.gl/ExampleSharedPlace';
  await page.getByLabel(/^پیوند محل برگزاری/).fill(venueUrl);
  const coordinates = page.getByLabel('مختصات جغرافیایی (Latitude, Longitude)', {exact:true});
  assert.deepEqual(await page.locator('input[aria-describedby="event-location-hint"],input[name="coordinates"]').evaluateAll(inputs => inputs.map(input => input.name || input.type)), ['url','coordinates'], 'Coordinates follow the venue link');
  for (const value of ['35.7219', '35.7219,', '91, 51.3347', '35.7219, 181', '35.7219, 51.3347, 1', '35.7219 51.3347']) {
    await coordinates.fill(value);
    await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();
    await page.getByRole('alert').filter({hasText:'مختصات را به‌شکل «عرض, طول» وارد کنید'}).waitFor();
    assert.equal(creationRequests,0,'Invalid or incomplete coordinates are blocked before submission');
  }
  await coordinates.fill('۳۵٫۷۲۱۹، ۵۱٫۳۳۴۷');
  const cover = fs.readFileSync('public/banners/halloween.png');
  const webp = fs.readFileSync('tests/fixtures/event-sheet-poster.webp');
  await page.getByLabel('تصویر جلد', {exact:true}).setInputFiles({ name:'camera.png', mimeType:'application/octet-stream', buffer:cover });
  await page.getByLabel('گالری تصاویر', {exact:true}).setInputFiles({ name:'damaged.webp', mimeType:'image/webp', buffer:webp.subarray(0, webp.length - 2) });
  const rejected = page.waitForResponse(r=>r.url()===origin+'/api/fast/events' && r.request().method()==='POST');
  await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();
  assert.equal((await rejected).status(),400);
  await page.getByRole('alert').filter({hasText:'damaged.webp'}).waitFor();
  assert((await page.getByRole('alert').innerText()).includes('HTTP 400'));
  assert.equal(await page.locator('img[src^="blob:"]').count(),2,'Failed uploads preserve previews');
  assert.equal(db.prepare('SELECT COUNT(*) count FROM events').get().count,0,'A rejected image cannot create a partial event');
  await page.getByRole('button',{name:'حذف تصویر',exact:true}).nth(1).click();
  await page.getByLabel('گالری تصاویر', {exact:true}).setInputFiles([
    {name:'gallery.webp',mimeType:'application/octet-stream',buffer:webp},
    {name:'gallery.jpg',mimeType:'image/jpeg',buffer:fs.readFileSync('public/images/books.jpg')},
  ]);
  await page.getByLabel('ظرفیت (خالی = نامحدود)', {exact:true}).fill('-1');
  const invalidCapacity = page.waitForResponse(r=>r.url()===origin+'/api/fast/events' && r.request().method()==='POST');
  await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();
  assert.equal((await invalidCapacity).status(),400);
  await page.getByRole('alert').filter({hasText:'ظرفیت باید'}).waitFor();
  await page.getByLabel('ظرفیت (خالی = نامحدود)', {exact:true}).fill('');
  await page.getByLabel('قیمت هر نفر (تومان، اختیاری)', {exact:true}).fill('۴۵۰٬۰۰۰');
  await page.getByLabel('قیمت قبل از تخفیف (تومان، اختیاری)', {exact:true}).fill('۶۰۰٬۰۰۰');
  assert.equal(await page.locator('img[src^="blob:"]').count(),3);
  const responsePromise = page.waitForResponse(r=>r.url()===origin+'/api/fast/events' && r.request().method()==='POST', {timeout:15000});
  await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();
  const response = await responsePromise;
  const result = await response.json(); console.log('SAVE',response.status(),response.ok()? result.event.id:result);
  assert.equal(response.status(),201);
  await page.waitForURL(origin+'/fast/events/'+result.event.id);
  assert.equal(result.event.gallery.length,2);
  assert(result.event.image);
  assert.equal(result.event.maps_url,venueUrl,'Explicit coordinates preserve the original venue link');
  assert.equal(result.event.lat,35.7219);
  assert.equal(result.event.lng,51.3347);
  assert.equal(result.event.price,450000);
  assert.equal(result.event.original_price,600000);
  assert.deepEqual({...db.prepare('SELECT lat,lng FROM events WHERE id=?').get(result.event.id)},{lat:35.7219,lng:51.3347});
  await page.reload();
  assert.equal(await coordinates.inputValue(),'35.7219, 51.3347');
  assert.equal(await page.getByLabel('قیمت هر نفر (تومان، اختیاری)', {exact:true}).inputValue(),'450000');
  assert.equal(await page.getByLabel('قیمت قبل از تخفیف (تومان، اختیاری)', {exact:true}).inputValue(),'600000');
  await coordinates.fill('35.7319,51.3447');
  const edited = page.waitForResponse(r=>r.url()===origin+'/api/fast/events/'+result.event.id && r.request().method()==='PUT');
  await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();
  assert.equal((await edited).status(),200);
  await page.getByRole('status').filter({hasText:'تغییرات ذخیره شد.'}).waitFor();
  await page.reload();
  assert.equal(await coordinates.inputValue(),'35.7319, 51.3447');
  for (const width of [390, 1280]) {
    await page.setViewportSize({width,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth),false,'Event editor fits the viewport');
  }
  for (const image of await page.locator('figure img').all()) await image.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>[...document.querySelectorAll('figure img')].every(img=>img.complete && img.naturalWidth>0));
  if (process.env.BROWSER_SCREENSHOT) await page.screenshot({path:process.env.BROWSER_SCREENSHOT,fullPage:true});
  assert.equal(db.prepare('SELECT COUNT(*) count FROM event_media WHERE event_id=?').get(result.event.id).count,3);
  const published = page.waitForResponse(r=>r.url()===origin+'/api/fast/events/'+result.event.id && r.request().method()==='PATCH');
  await page.getByRole('button',{name:'انتشار رویداد',exact:true}).click();
  assert.equal((await published).status(),200);
  await page.getByRole('button',{name:'توقف انتشار',exact:true}).waitFor();
  const catalog = await (await fetch(origin+'/api/events')).json();
  const publicEvent = catalog.events.find(event=>event.id===result.event.id);
  assert(publicEvent,'Published event appears in the public catalog');
  assert.equal(publicEvent.lat,35.7319);
  assert.equal(publicEvent.lng,51.3447);
  await page.goto(origin+'/events/'+result.event.id);
  await page.locator('.el-detail-price .el-ticket-price-before del').waitFor();
  assert.match(await page.locator('.el-detail-price').innerText(),/۴۵۰٬۰۰۰/);
  assert.match(await page.locator('.el-detail-price .el-discount-badge').innerText(),/۲۵/);
  assert.equal(await page.locator('.el-inline-purchase').count(),1,'Priced events retain the purchase flow already enabled on stage');
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'/tmp/hamghadam-price-detail-mobile.png',fullPage:true});
  await page.goto(origin+'/events?view=all');
  const pricedCard=page.locator('.el-event-list').filter({hasText:result.event.title});
  await pricedCard.getByRole('link',{name:'جزئیات رویداد'}).waitFor();
  assert.doesNotMatch(await pricedCard.innerText(),/تومان|۴۵۰٬۰۰۰|۶۰۰٬۰۰۰/);
  assert.equal(await pricedCard.locator('.el-discount-badge').count(),0);
  for (const width of [320,390,1280]) {
    await page.setViewportSize({width,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth),false,'Event cards and navigation links fit the viewport');
    const city = pricedCard.locator('.el-location span');
    assert.ok(await city.evaluate(el=>el.clientWidth>0 && el.scrollWidth<=el.clientWidth+1),'City is visible alongside the details link');
    assert.equal(await pricedCard.locator('.el-event-image > img').evaluate(el=>getComputedStyle(el).objectFit),'cover');
    if(width===320)await pricedCard.screenshot({path:'/tmp/hamghadam-price-card-mobile.png'});
  }
  await page.goto(origin+'/cafes');
  const catalogResponse = await page.request.get(origin+'/data/venues.json',{headers:{'Accept-Encoding':'gzip'}});
  assert.equal(catalogResponse.headers()['content-encoding'],'gzip','Standalone serves the public venue snapshot compressed');
  const venueData = await catalogResponse.json();
  const allVenueCards = page.locator('.el-venue-results > [data-venue-id]');
  const quietVenueIds = new Set(venueData.venues.filter(venue => venue.tags?.includes('cozy')).map(venue => venue.id));
  assert(venueData.venues.length > 1000 && quietVenueIds.size > 0, 'The generated public dataset is included in the standalone build');
  await allVenueCards.first().waitFor();
  assert.equal(await allVenueCards.count(),24,'The directory shows one page of results initially');
  const favoritesToggle = page.getByRole('button',{name:venueFilterCopy.savedOnDevice,exact:true});
  const firstVenue = venueData.venues[0];
  await allVenueCards.first().getByRole('button',{name:`${copy.save}، ${firstVenue.name}`,exact:true}).click();
  await favoritesToggle.click();
  await page.waitForFunction(()=>document.querySelectorAll('.el-venue-results > li').length===1);
  assert.equal(await allVenueCards.first().getAttribute('data-venue-id'),firstVenue.id,'Saved places show just the selected venue');
  await favoritesToggle.click();
  await page.waitForFunction(()=>document.querySelectorAll('.el-venue-results > li').length===24);
  await allVenueCards.first().getByRole('button',{name:`${copy.saved}، ${firstVenue.name}`,exact:true}).click();
  await page.getByLabel(venueFilterCopy.area,{exact:true}).selectOption('تجریش');
  const areaHref = await page.getByRole('link',{name:copy.venueOpenMap,exact:true}).getAttribute('href');
  assert.equal(new URL(areaHref,origin).searchParams.get('area'),'تجریش','Area filtering carries over to the map');
  await page.getByLabel(venueFilterCopy.area,{exact:true}).selectOption('');
  await allVenueCards.first().getByRole('button',{name:`${copy.save}، ${firstVenue.name}`,exact:true}).waitFor();
  await page.getByRole('button',{name:copy.venueShowMore,exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll('.el-venue-results > li').length===48);
  const directorySearch = page.getByRole('searchbox',{name:venueFilterCopy.search,exact:true});
  const unrated = venueData.venues.find(venue => !venue.reviewRating);
  const zeroRated = venueData.venues.find(venue => venue.reviewRating?.likedPercent === 0);
  for (const venue of [unrated, zeroRated]) {
    await directorySearch.fill(venue.name);
    const card = page.locator(`[data-venue-id="${venue.id}"] .el-venue-card`);
    await card.waitFor();
    const badge = card.locator('.el-venue-rating');
    if (venue.reviewRating) assert.equal(await badge.locator('strong').innerText(), '۰٪');
    else assert.equal(await badge.count(), 0, 'An unrated photo has no rating overlay');
  }
  await directorySearch.fill('عمارت منشا');
  const manshaCard = page.locator('.el-venue-card').filter({has:page.getByRole('heading',{name:'عمارت منشا',exact:true})});
  await manshaCard.waitFor();
  assert.equal(await manshaCard.getByRole('link',{name:copy.venueMenu,exact:true}).getAttribute('href'),'/menu/mansha');
  await directorySearch.fill('');

  assert.equal(await page.locator('.el-navigation a').count(),4);
  assert.equal(await page.locator('header a[aria-label="پروفایل"]').getAttribute('href'),'/account');
  const navigation = page.locator('.el-navigation');
  assert.equal(await navigation.getByRole('link',{name:copy.searchTab,exact:true}).getAttribute('href'),'/?q=');
  assert.equal(await navigation.getByRole('link',{name:copy.profile,exact:true}).getAttribute('href'),'/account');
  assert.equal(await navigation.locator('a[href="/cafes"], a[href="/date-night"]').count(),0);
  assert.equal(await page.getByRole('link',{name:'نقشهٔ کافه‌ها و رستوران‌ها',exact:true}).getAttribute('href'),'/map?layer=places');
  await page.getByRole('button',{name:'فیلترها',exact:true}).click();
  await page.getByRole('checkbox',{name:'فضای دنج و خلوت',exact:true}).check();
  await page.waitForFunction(ids => {
    const allowed = new Set(ids);
    const cards = [...document.querySelectorAll('.el-venue-results > [data-venue-id]')];
    return cards.length > 0 && cards.every(card => allowed.has(card.dataset.venueId));
  }, [...quietVenueIds]);
  await page.getByRole('button',{name:'اعمال فیلترها',exact:true}).click();

  await directorySearch.fill('عبارت آزمایشی بدون مکان منطبق');
  await page.getByText(copy.noMatchingVenues,{exact:true}).waitFor();
  assert.equal(await allVenueCards.count(),0,'A nonmatching search hides all venue cards');
  const directoryVenue = venueData.venues.find(venue =>
    quietVenueIds.has(venue.id) && Number.isFinite(venue.lat) && Number.isFinite(venue.lng) && venue.name.trim().length >= 8);
  assert(directoryVenue,'The venue snapshot contains a searchable place with coordinates');
  await directorySearch.fill(directoryVenue.name);
  const venueId = encodeURIComponent(directoryVenue.id);
  const directoryCard = page.locator(`.el-venue-results > [data-venue-id="${directoryVenue.id}"] .el-event-list.el-venue-card`);
  await directoryCard.waitFor();
  assert.equal(await directoryCard.getByRole('heading',{name:directoryVenue.name,exact:true}).count(),1,'The matching result displays the catalog venue');

  const locationContext = page.context();
  await locationContext.setGeolocation({latitude:directoryVenue.lat + 0.005,longitude:directoryVenue.lng + 0.007,accuracy:10});
  await locationContext.grantPermissions(['geolocation'],{origin});
  try {
    const distance = directoryCard.locator('.el-venue-distance');
    assert.equal(await distance.count(),0,'Distance appears only after the visitor requests their location');
    await page.getByRole('button',{name:copy.locationShort,exact:true}).click();
    await distance.waitFor();
    assert.match(await distance.innerText(),/[۰-۹0-9].*کیلومتر/,'The location button calculates a real distance for the matching card');
  } finally {
    await locationContext.clearPermissions();
    await locationContext.setGeolocation(null);
  }

  const directoryDetailHref = `/cafes/${venueId}`;
  const expectedRating = directoryVenue.reviewRating;
  const expectedBadges = expectedRating ? [new Intl.NumberFormat('fa-IR').format(expectedRating.likedPercent) + '٪'] : [];
  assert.deepEqual(await directoryCard.locator('.el-venue-rating strong').allTextContents(),expectedBadges);
  assert.equal(await directoryCard.locator('h3 a').getAttribute('href'),directoryDetailHref);
  assert.equal(await directoryCard.getByRole('link',{name:copy.venueDetails,exact:true}).getAttribute('href'),directoryDetailHref);
  await directoryCard.locator('a.el-event-image').click();
  await page.waitForURL(origin+directoryDetailHref);
  await page.getByRole('heading',{name:directoryVenue.name,exact:true,level:1}).waitFor();
  const detailBack = page.getByRole('link',{name:copy.back,exact:true});
  assert.equal(await detailBack.getAttribute('href'),'/cafes','Directory detail returns to the directory');
  await detailBack.click();
  await page.waitForURL(origin+'/cafes');
  if (await directorySearch.inputValue() !== directoryVenue.name) await directorySearch.fill(directoryVenue.name);
  await directoryCard.waitFor();

  const venueMapHref = `/map?layer=places&venue=${venueId}`;
  await directoryCard.getByRole('link',{name:`${copy.venueShowOnMap}، ${directoryVenue.name}`,exact:true}).click();
  await page.waitForURL(origin+venueMapHref);
  const selectedDirectoryVenue = page.locator(`.el-map-selected[data-venue-id="${directoryVenue.id}"] .el-event-list.el-venue-card`);
  await selectedDirectoryVenue.waitFor();
  await page.setViewportSize({width:320,height:700});
  assert(await selectedDirectoryVenue.evaluate(card => {
    const row = card.getBoundingClientRect();
    const drawer = card.closest('.el-map-drawer-content').getBoundingClientRect();
    return row.left >= drawer.left - 1 && row.right <= drawer.right + 1;
  }), 'The café card and its details action fit inside the narrow map drawer');
  assert.deepEqual(await selectedDirectoryVenue.locator('.el-venue-rating strong').allTextContents(),expectedBadges);
  const mapDetailHref = `${directoryDetailHref}?from=map`;
  assert.equal(await selectedDirectoryVenue.locator('a.el-event-image').getAttribute('href'),mapDetailHref);
  await selectedDirectoryVenue.getByRole('heading',{name:directoryVenue.name,exact:true}).getByRole('link').click();
  await page.waitForURL(origin+mapDetailHref);
  await page.getByRole('heading',{name:directoryVenue.name,exact:true,level:1}).waitFor();
  assert.equal(await detailBack.getAttribute('href'),venueMapHref,'Map detail returns to the selected venue on the map');
  await detailBack.click();
  await page.waitForURL(origin+venueMapHref);
  await selectedDirectoryVenue.waitFor();
  console.log('PASS venue directory search, requested distance, and native details from the directory and map');

  const supplements = JSON.parse(fs.readFileSync(new URL('../public/data/venue-profiles.json', import.meta.url),'utf8')).profiles;
  const rich = venueData.venues.find(v => v.menuUrl && v.reviewRating && v.tags?.length && supplements[v.id]?.metro && supplements[v.id]?.photos?.length > 1);
  const sparse = venueData.venues.find(v => !v.image && !v.menuUrl && !v.tags?.length && !supplements[v.id] && v.address);
  assert(rich && sparse);
  for (const venue of [rich, sparse]) {
    const url = origin+'/cafes/'+encodeURIComponent(venue.id);
    const response = await page.request.get(url);
    assert.equal(response.status(),200);
    const html=await response.text();
    assert(html.includes('<bdi>'+venue.name+'</bdi>'), 'Direct venue HTML contains the selected venue before hydration');
    assert(html.includes(venue.address), 'Sparse and rich venue pages include their known address');
    if (venue === rich) assert(html.includes(supplements[rich.id].photos[1]), 'Gallery uses the actual originals for the selected venue');
    await page.goto(url);
    await page.getByRole('heading',{name:venue.name,level:1,exact:true}).waitFor();
    assert((await page.title()).includes(venue.name));
    assert.equal(await page.getByRole('link',{name:copy.venueShowOnMap,exact:true}).getAttribute('href'),`/map?layer=places&venue=${venue.id}`);
    assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').some(r => /\/data\/venue(?:s|-profiles)\.json/.test(r.name))),false,
      'A venue profile does not fetch either whole catalog in the browser');
    if (venue === rich) {
      await page.getByText(supplements[rich.id].metro.name,{exact:true}).waitFor();
      assert.equal(await page.getByRole('link',{name:'مشاهدهٔ منو',exact:true}).getAttribute('href'),rich.menuUrl);
    } else {
      assert.equal(await page.getByRole('heading',{name:venueFilterCopy.features,exact:true}).count(),0);
    }
  }
  const missing = await page.request.get(origin+'/cafes/unknown-test-venue');
  assert.equal(missing.status(),404);
  assert((await missing.text()).includes('این مکان پیدا نشد'));
  console.log('PASS individual server-rendered venue profiles, real gallery/metro/menu data, sparse venue display and 404');

  await page.goto(origin+'/cafes');
  await allVenueCards.first().waitFor();
  await page.screenshot({path:'/tmp/hamghadam-cafes.png',fullPage:true});
  await page.setViewportSize({width:320,height:700});
  await page.evaluate(()=>document.documentElement.classList.add('dark'));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth === document.documentElement.clientWidth),
    'The directory fits a narrow viewport without horizontal overflow');
  await page.screenshot({path:'/tmp/hamghadam-cafes-mobile-dark.png'});
  await page.evaluate(()=>document.documentElement.classList.remove('dark'));
  await page.goto(origin+'/map');
  const marker = page.locator('.el-map-category-pin[data-event-count]').filter({hasText:'کیلومتر'});
  await marker.waitFor();
  assert((await marker.getAttribute('aria-label')).includes(result.event.title));
  assert.equal(await marker.getAttribute('data-event-count'),'1');
  const markerPhoto = marker.locator('.el-map-category-badge img');
  await markerPhoto.waitFor();
  assert.equal(new URL(await markerPhoto.getAttribute('src'),origin).pathname,
    new URL(publicEvent.card_image || publicEvent.thumbnail || publicEvent.image,origin).pathname,
    'The event pin uses the cover or poster for its own event');
  await marker.click();
  await page.waitForFunction(()=>document.querySelector('.el-map-category-pin')?.getAttribute('aria-pressed')==='true');
  assert.equal(await marker.locator('.el-map-category-distance').innerText(),'۰ کیلومتر','Selecting the real event marker centers its saved coordinates');
  const layers = page.getByRole('group',{name:'نمای نقشه'});
  const eventsLayer = layers.getByRole('button',{name:'رویدادها',exact:true});
  const placesLayer = layers.getByRole('button',{name:'کافه‌ها و رستوران‌ها',exact:true});
  await placesLayer.click();
  assert.equal(await placesLayer.getAttribute('aria-pressed'),'true');
  const mapVenueRows = page.locator('.el-map-drawer .el-venue-results > [data-venue-id]');
  await mapVenueRows.first().waitFor();
  await marker.waitFor({state:'detached'});
  assert.equal(await page.locator('.el-map-result-list').count(),0,'Event cards stay out of the café and restaurant layer');
  await eventsLayer.click();
  assert.equal(await eventsLayer.getAttribute('aria-pressed'),'true');
  await marker.waitFor();
  assert.equal(await marker.locator('.el-map-category-distance').innerText(),'۰ کیلومتر','Switching map layers preserves the map center');
  await placesLayer.click();
  const venueMarkers = page.locator('.el-map-category-pin[data-venue-count]');
  await venueMarkers.first().waitFor();
  await page.getByRole('button',{name:'فیلتر کافه‌ها و رستوران‌ها',exact:true}).click();
  await page.getByRole('checkbox',{name:'فضای دنج و خلوت',exact:true}).check();
  await page.getByRole('combobox',{name:'نوع مکان',exact:true}).selectOption('restaurant');
  const quietRestaurants = new Set(venueData.venues.filter(venue => venue.kinds.includes('restaurant') && quietVenueIds.has(venue.id)).map(venue => venue.id));
  const filteredCardIds = await mapVenueRows.evaluateAll(cards => cards.map(card => card.dataset.venueId));
  assert(filteredCardIds.length > 0 && filteredCardIds.every(id => quietRestaurants.has(id)), 'The venue map list combines kind and quiet filters');
  await page.getByRole('button',{name:'اعمال فیلترها',exact:true}).click();
  await mapVenueRows.first().getByRole('button',{name:/^روی نقشه،/}).click();
  await venueMarkers.locator('xpath=self::*[@aria-pressed="true" and @data-venue-category="restaurant"]').waitFor();
  await eventsLayer.click();
  await page.getByRole('button',{name:'فیلترها',exact:true}).click();
  await page.getByRole('searchbox',{name:'جستجوی رویداد',exact:true}).fill('عبارت بدون نتیجه روی نقشه');
  await page.getByRole('button',{name:'اعمال',exact:true}).click();
  await page.getByRole('button',{name:'پاک کردن جستجو و فیلترها',exact:true}).click();
  await marker.waitFor();
  db.prepare("INSERT INTO users(id,phone,name,created_at) VALUES('legacy-reader','09990000001','خوانندهٔ آزمون',?)").run(Date.now());
  for (const [lat,lng,booked] of [[null,null,true],[35.75,null,false]]) {
    db.prepare("DELETE FROM reservations WHERE event_id=?").run(result.event.id);
    db.prepare('UPDATE events SET maps_url=?,lat=?,lng=? WHERE id=?').run('https://www.google.com/maps/search/?api=1&query=35.75%2C51.4',lat,lng,result.event.id);
    if (booked) db.prepare("INSERT INTO reservations(id,user_id,event_id,quantity,total,amount_rial,status,request_key,created_at,payment_state) VALUES('legacy-booking','legacy-reader',?,1,0,0,'cancelled','legacy-booking',?,'none')").run(result.event.id,Date.now());
    await page.goto(origin+'/fast/events/'+result.event.id);
    assert.equal(await coordinates.inputValue(),lat === null ? '' : `${lat}, `);
    assert.equal(await coordinates.isDisabled(),booked,'Any reservation history keeps location locked');
    await page.getByLabel('دربارهٔ ایونت',{exact:true}).fill(`اصلاح توضیح رویداد قدیمی ${booked ? 'با رزرو لغوشده' : 'با مختصات ناقص'}`);
    const legacySave = page.waitForResponse(r=>r.url()===origin+'/api/fast/events/'+result.event.id && r.request().method()==='PUT');
    await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();
    const legacyResponse = await legacySave;
    assert.equal(legacyResponse.status(),200,'Unchanged legacy coordinates never block a content edit');
    const request = legacyResponse.request();
    const multipart = await new Request(origin+'/api/fast/events/'+result.event.id,{method:'PUT',headers:{'Content-Type':request.headers()['content-type']},body:request.postDataBuffer()}).formData();
    const payload = JSON.parse(multipart.get('data'));
    assert.equal(Object.hasOwn(payload,'lat'),false,'Content-only saves omit unchanged legacy coordinates');
    assert.equal(Object.hasOwn(payload,'lng'),false);
    assert.deepEqual({...db.prepare('SELECT lat,lng FROM events WHERE id=?').get(result.event.id)},{lat,lng},'Content-only saves preserve null and incomplete legacy coordinates exactly');
  }
  // Exercise schedule creation, editing and public presentation through real HTTP.
  console.log('CHECK weekly and session editor');
  const {persianInput}=await load('lib/persian-date.ts');
  const {tehranDay}=await load('lib/event-schedule.ts');
  const today=tehranDay(Date.now()), todayWeekday=new Date(today+12600000).getUTCDay();
  const friday=today+(((5-todayWeekday+7)%7)||7)*86400000;
  await page.goto(origin+'/fast/events/new');
  await page.getByLabel('عنوان ایونت',{exact:true}).fill('کارگاه هفتگی با دو سانس');
  await page.getByLabel('دربارهٔ ایونت',{exact:true}).fill('جمعه‌ها سانس صبح و بعدازظهر');
  await page.getByRole('combobox',{name:'برگزارکننده',exact:true}).fill('برگزارکنندهٔ سانس‌ها');
  await page.getByLabel('نام کافه / محل برگزاری',{exact:true}).fill('کارگاه');
  await page.getByLabel('شهر',{exact:true}).fill('تهران');
  await page.getByLabel(/^پیوند محل برگزاری/).fill(venueUrl);
  await page.getByLabel('نحوهٔ برگزاری',{exact:true}).selectOption('weekly');
  await page.getByRole('textbox',{name:'شروع تکرار',exact:true}).fill(persianInput(friday));
  assert.equal(await page.getByRole('checkbox',{name:'جمعه',exact:true}).isChecked(),true);
  const recurrenceEndToggle = page.getByRole('checkbox',{name:'تعیین تاریخ پایان تکرار',exact:true});
  const recurrenceEndInput = page.getByRole('textbox',{name:'پایان تکرار (شامل این روز)',exact:true});
  await recurrenceEndToggle.check();
  await recurrenceEndInput.fill('');
  assert.equal(await recurrenceEndToggle.isChecked(),true,'Clearing a required end date must not silently make recurrence unbounded');
  assert.equal(await recurrenceEndInput.isVisible(),true,'Keep the empty end date available for correction');
  const requestsBeforeEmptyEnd=creationRequests;
  await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();
  assert.match(await recurrenceEndInput.evaluate(input=>input.validationMessage),/تاریخ.*پایان تکرار/);
  assert.equal(creationRequests,requestsBeforeEmptyEnd,'A missing inclusive end date is blocked before submitting');
  await recurrenceEndInput.fill(persianInput(friday-86400000));
  const reversedDates=page.waitForResponse(r=>r.url()===origin+'/api/fast/events' && r.request().method()==='POST');
  await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();assert.equal((await reversedDates).status(),400);
  await page.getByRole('alert').filter({hasText:'پایان تکرار باید از تاریخ شروع'}).waitFor();
  await recurrenceEndInput.fill(persianInput(friday));
  await page.getByRole('textbox',{name:'شروع تکرار',exact:true}).fill('1405/13/01');
  const invalidDate=page.waitForResponse(r=>r.url()===origin+'/api/fast/events' && r.request().method()==='POST');
  await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();assert.equal((await invalidDate).status(),400);
  await page.getByRole('alert').filter({hasText:'تاریخ شروع معتبر نیست'}).waitFor();
  await page.getByRole('textbox',{name:'شروع تکرار',exact:true}).fill(persianInput(friday));
  await recurrenceEndToggle.uncheck();
  await page.getByRole('checkbox',{name:'جمعه',exact:true}).uncheck();
  const missingWeekday=page.waitForResponse(r=>r.url()===origin+'/api/fast/events' && r.request().method()==='POST');
  await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();
  assert.equal((await missingWeekday).status(),400);
  await page.getByRole('alert').filter({hasText:'حداقل یک روز هفته'}).waitFor();
  assert.equal(await page.getByRole('textbox',{name:'شروع تکرار',exact:true}).inputValue(),persianInput(friday));
  await page.getByRole('checkbox',{name:'جمعه',exact:true}).focus();
  await page.keyboard.press('Space');
  assert.equal(await page.getByRole('checkbox',{name:'جمعه',exact:true}).isChecked(),true,'Weekdays work with the keyboard');
  await page.getByRole('button',{name:'حذف سانس 2',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'حذف سانس 1',exact:true}).isDisabled(),true,'At least one slot remains');
  for (const width of [360,390,1280]) {
    await page.setViewportSize({width,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Weekly schedule fits the viewport');
  }
  await page.setViewportSize({width:390,height:844});
  await page.getByLabel('نحوهٔ برگزاری',{exact:true}).scrollIntoViewIfNeeded();
  await page.locator('section').filter({has:page.getByLabel('نحوهٔ برگزاری',{exact:true})}).screenshot({path:'/tmp/hamghadam-weekly-schedule-mobile.png'});
  const scheduleSaved=page.waitForResponse(r=>r.url()===origin+'/api/fast/events' && r.request().method()==='POST');
  await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();
  const scheduleResponse=await scheduleSaved;assert.equal(scheduleResponse.status(),201);
  const recurring=(await scheduleResponse.json()).event;
  assert.equal(recurring.schedule.sessions.length,1);assert.deepEqual(recurring.schedule.weekdays,[5]);
  assert.equal(recurring.schedule.range_end,null);
  await page.waitForURL(origin+'/fast/events/'+recurring.id);await page.reload();
  assert.equal(await page.getByLabel('نحوهٔ برگزاری',{exact:true}).inputValue(),'weekly');
  assert.equal(await recurrenceEndToggle.isChecked(),false);
  assert.equal(await page.getByRole('textbox',{name:'شروع تکرار',exact:true}).inputValue(),persianInput(friday));
  const publishSchedule=page.waitForResponse(r=>r.url()===origin+'/api/fast/events/'+recurring.id && r.request().method()==='PATCH');
  await page.getByRole('button',{name:'انتشار رویداد',exact:true}).click();assert.equal((await publishSchedule).status(),200);
  const publicSingle=(await (await fetch(origin+'/api/events/'+recurring.id)).json()).event;
  assert.equal(publicSingle.schedule.sessions.length,1,'A published Friday workshop can have one slot and no end date');
  await page.getByRole('button',{name:'افزودن سانس',exact:true}).click();
  await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();
  assert.match(await page.getByLabel('شروع سانس ۲',{exact:true}).evaluate(input=>input.validationMessage),/شروع سانس ۲/,'Missing times have a Persian field-specific error');
  for(const [start,end,message] of [['14:00','13:00','پایان سانس ۲'],['11:00','13:00','هم‌پوشانی'],['12:00','14:00','هم‌پوشانی']]) {
    await page.getByLabel('شروع سانس ۲',{exact:true}).fill(start);
    await page.getByLabel('پایان سانس ۲',{exact:true}).fill(end);
    db.prepare("UPDATE rate_limits SET last_at=0 WHERE key LIKE 'fast-%'").run();
    const invalidSlot=page.waitForResponse(r=>r.url()===origin+'/api/fast/events/'+recurring.id && r.request().method()==='PUT');
    await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();
    assert.equal((await invalidSlot).status(),400);
    await page.getByRole('alert').filter({hasText:message}).waitFor();
    assert.equal(await page.getByLabel('شروع سانس ۲',{exact:true}).inputValue(),start,'Validation retains entered slots');
  }
  await page.getByLabel('شروع سانس ۲',{exact:true}).fill('14:00');
  await page.getByLabel('پایان سانس ۲',{exact:true}).fill('16:00');
  await page.getByRole('checkbox',{name:'تعیین تاریخ پایان تکرار',exact:true}).check();
  await page.getByRole('textbox',{name:'پایان تکرار (شامل این روز)',exact:true}).fill(persianInput(friday+14*86400000));
  await page.getByRole('checkbox',{name:'تعیین مهلت ثبت‌نام (اختیاری)',exact:true}).check();
  const slotEdit=page.waitForResponse(r=>r.url()===origin+'/api/fast/events/'+recurring.id && r.request().method()==='PUT');
  await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();
  assert.equal((await slotEdit).status(),200);await page.reload();
  assert.equal(await page.getByLabel('شروع سانس ۲',{exact:true}).inputValue(),'14:00');
  assert.equal(await recurrenceEndToggle.isChecked(),true);
  assert.equal(await recurrenceEndInput.inputValue(),persianInput(friday+14*86400000));
  for(const theme of ['dark','light']) {
    const themeButton=page.getByRole('button',{name:theme==='dark'?'تغییر به حالت تیره':'تغییر به حالت روشن',exact:true});
    if(await themeButton.count()) await themeButton.click();
    await page.waitForFunction(dark=>document.documentElement.classList.contains('dark')===dark,theme==='dark');
    for(const width of [360,1280]) {
      await page.setViewportSize({width,height:844});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Bounded recurrence fits mobile and desktop in both themes');
      if(width===1280)await page.locator('section').filter({has:page.getByLabel('نحوهٔ برگزاری',{exact:true})}).screenshot({path:`/tmp/hamghadam-schedule-${theme}-desktop.png`});
    }
    await page.setViewportSize({width:390,height:844});
    await page.locator('section').filter({has:page.getByLabel('نحوهٔ برگزاری',{exact:true})}).screenshot({path:`/tmp/hamghadam-schedule-${theme}.png`});
  }
  await page.goto(origin+'/events/'+recurring.id);
  await page.getByText(/هر هفته جمعه/).first().waitFor();
  await page.getByText(/۱۴:۰۰ تا ۱۶:۰۰/).first().waitFor();
  assert.equal(await page.locator('.el-calendar-button').count(),0,'Recurring slots do not export a fabricated continuous calendar window');
  await page.goto(origin+'/events?view=all');
  const recurringCard=page.locator('.el-event-list').filter({has:page.getByRole('link',{name:recurring.title,exact:true})});
  await recurringCard.waitFor();
  const publicSlots=recurringCard.locator('.el-event-time');
  assert.match(await publicSlots.innerText(),/هر هفته جمعه/,'Public list cards visibly explain recurrence');
  assert.match(await publicSlots.innerText(),/۱۱:۰۰ تا ۱۳:۰۰/);
  assert.match(await publicSlots.innerText(),/۱۴:۰۰ تا ۱۶:۰۰/);
  assert.equal(await publicSlots.evaluate(el=>el.scrollHeight>el.clientHeight+1),false,'All slots remain readable on mobile');
  await page.evaluate(()=>localStorage.setItem('hg_map_introduction_completed','1'));
  for(const layout of ['v1','v2']) {
    await page.goto(origin+'/?layout='+layout);
    const card=page.locator(layout==='v1'?'.el-event-card':'.el-event-feature').filter({has:page.getByRole('link',{name:recurring.title,exact:true})});
    await card.waitFor();
    assert.match(await card.locator('.el-event-time').innerText(),/هر هفته جمعه/);
    assert.match(await card.locator('.el-event-time').innerText(),/۱۴:۰۰ تا ۱۶:۰۰/);
    assert.equal(await card.locator('.el-event-time').evaluate(el=>el.scrollHeight>el.clientHeight+1),false,'Home cards display the full schedule');
    await card.screenshot({path:`/tmp/hamghadam-public-schedule-${layout}.png`});
  }
  await page.goto(origin+'/events/'+recurring.id);
  const iconHref=await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  assert.equal(iconHref,'/brand/hamghadam-apple-touch-icon-2b04d97f998d.png');
  const icon=await fetch(origin+iconHref);assert.equal(icon.status,200);assert.match(icon.headers.get('content-type'),/image\/png/);
  assert(Buffer.from(await icon.arrayBuffer()).equals(fs.readFileSync('public/apple-touch-icon.png')));
  await page.goto(origin+'/fast/events/'+recurring.id);
  await page.getByRole('checkbox',{name:'تعیین مهلت ثبت‌نام (اختیاری)',exact:true}).uncheck();
  await page.getByLabel('نحوهٔ برگزاری',{exact:true}).selectOption('sessions');
  const toSlots=page.waitForResponse(r=>r.url()===origin+'/api/fast/events/'+recurring.id && r.request().method()==='PUT');
  await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();
  assert.equal((await toSlots).status(),200);await page.reload();
  assert.equal(await page.getByLabel('نحوهٔ برگزاری',{exact:true}).inputValue(),'sessions');
  assert.equal(await page.getByLabel('شروع سانس ۲',{exact:true}).inputValue(),'14:00');
  // Create a separate one-day event through the normal create form.
  await page.goto(origin+'/fast/events/new');
  await page.getByLabel('عنوان ایونت',{exact:true}).fill('رویداد یک‌روزه با دو سانس');
  await page.getByLabel('دربارهٔ ایونت',{exact:true}).fill('دو سانس جدا با فاصلهٔ یک ساعت');
  await page.getByRole('combobox',{name:'برگزارکننده',exact:true}).fill('برگزارکنندهٔ سانس‌ها');
  await page.getByLabel('نام کافه / محل برگزاری',{exact:true}).fill('کارگاه');
  await page.getByLabel('شهر',{exact:true}).fill('تهران');
  await page.getByLabel(/^پیوند محل برگزاری/).fill(venueUrl);
  await page.getByLabel('نحوهٔ برگزاری',{exact:true}).selectOption('sessions');
  await page.getByRole('textbox',{name:'تاریخ برگزاری',exact:true}).fill(persianInput(friday));
  const dailySaved=page.waitForResponse(r=>r.url()===origin+'/api/fast/events' && r.request().method()==='POST');
  await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();
  const dailyResponse=await dailySaved;assert.equal(dailyResponse.status(),201);
  const daily=(await dailyResponse.json()).event;
  await page.waitForURL(origin+'/fast/events/'+daily.id);await page.reload();
  assert.equal(await page.getByLabel('نحوهٔ برگزاری',{exact:true}).inputValue(),'sessions');
  assert.equal(await page.getByLabel('شروع سانس ۱',{exact:true}).inputValue(),'11:00');
  assert.equal(await page.getByLabel('شروع سانس ۲',{exact:true}).inputValue(),'14:00');
  await page.getByLabel('دربارهٔ ایونت',{exact:true}).fill('اصلاح توضیح بدون تغییر سانس‌ها');
  const dailyEdit=page.waitForResponse(r=>r.url()===origin+'/api/fast/events/'+daily.id && r.request().method()==='PUT');
  await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();assert.equal((await dailyEdit).status(),200);
  await page.reload();
  const dailyPublished=page.waitForResponse(r=>r.url()===origin+'/api/fast/events/'+daily.id && r.request().method()==='PATCH');
  await page.getByRole('button',{name:'انتشار رویداد',exact:true}).click();assert.equal((await dailyPublished).status(),200);
  assert.deepEqual(JSON.parse(db.prepare('SELECT schedule_json FROM events WHERE id=?').get(daily.id).schedule_json).sessions.map(s=>[s.start,s.end]),[[660,780],[840,960]],'Persisted daily slots preserve the lunch gap');
  // A concurrent edit must leave local scheduling input available for recovery.
  await page.getByLabel('شروع سانس ۲',{exact:true}).fill('14:05');
  db.prepare('UPDATE events SET title=title || ? WHERE id=?').run(' (ویرایش هم‌زمان)',daily.id);
  const stale=page.waitForResponse(r=>r.url()===origin+'/api/fast/events/'+daily.id && r.request().method()==='PUT');
  await page.getByRole('button',{name:'ذخیرهٔ رویداد',exact:true}).click();assert.equal((await stale).status(),409);
  assert.equal(await page.getByLabel('شروع سانس ۲',{exact:true}).inputValue(),'14:05');
  page.once('dialog',dialog=>dialog.accept());
  await page.reload();
  db.prepare("INSERT INTO reservations(id,user_id,event_id,quantity,total,amount_rial,status,request_key,created_at,payment_state) VALUES('slot-history','legacy-reader',?,1,0,0,'cancelled','slot-history',?,'none')").run(daily.id,Date.now());
  await page.reload();
  assert.equal(await page.getByLabel('نحوهٔ برگزاری',{exact:true}).isDisabled(),true);
  assert.equal(await page.getByLabel('شروع سانس ۱',{exact:true}).isDisabled(),true,'Cancelled reservations still lock the schedule');
  const preservedDaily=db.prepare('SELECT schedule_json FROM events WHERE id=?').get(daily.id).schedule_json;
  db.prepare("INSERT INTO event_sheet_links(external_id,event_id,image_hash,source_hash,last_run_id) VALUES(?,?,?,?,?)").run(randomUUID(),daily.id,'browser-fixture','browser-fixture','isolated-browser-import');
  await page.reload();
  assert.equal(await page.getByLabel('نحوهٔ برگزاری',{exact:true}).count(),0,'Sheet-owned events use their separate editor');
  await page.getByRole('heading',{name:'تاریخ و ساعت (مدیریت در شیت)',exact:true}).waitFor();
  await page.getByText(/در ستون «تاریخ» بنویسید «هر جمعه»/).waitFor();
  await page.getByLabel(/^دسته‌بندی/).selectOption('art');
  await page.getByLabel('قیمت هر نفر (تومان، اختیاری)',{exact:true}).fill('۱۲۰٬۰۰۰');
  await page.getByLabel('قیمت قبل از تخفیف (تومان، اختیاری)',{exact:true}).fill('۱۵۰٬۰۰۰');
  const sheetSave=page.waitForResponse(r=>r.url()===origin+'/api/fast/events/'+daily.id && r.request().method()==='PUT');
  await page.getByRole('button',{name:'ذخیره تغییرات',exact:true}).click();assert.equal((await sheetSave).status(),200);
  assert.equal(db.prepare('SELECT schedule_json FROM events WHERE id=?').get(daily.id).schedule_json,preservedDaily,'Editing sheet metadata never overrides source scheduling');
  assert.deepEqual({...db.prepare('SELECT price,original_price FROM events WHERE id=?').get(daily.id)},{price:120000,original_price:150000});
  db.prepare("INSERT INTO event_programs(event_id,agenda_json) VALUES(?,?)").run(result.event.id,JSON.stringify([{id:'timed-browser',title:'برنامه',speaker:'میزبان',starts_at:result.event.starts_at,ends_at:result.event.ends_at}]));
  await page.goto(origin+'/fast/events/'+result.event.id);
  await page.getByText(/ابتدا بخش‌های برنامهٔ زمان‌دار.*حذف و ذخیره کنید/).waitFor();
  assert.equal(await page.locator('option[value="weekly"]').evaluate(option=>option.disabled),true);
  assert.equal(await page.locator('option[value="sessions"]').evaluate(option=>option.disabled),true,'Timed agendas explain and block unsupported conversion');
  console.log('PASS admin schedules and served iPhone icon');
  // The host uses the same editor and saves the full contract with the schedule.
  db.prepare("INSERT INTO users(id,phone,name,created_at) VALUES('schedule-browser-host','09990000002','میزبان مرورگر',?)").run(Date.now());
  const token=randomBytes(32).toString('hex');
  db.prepare("INSERT INTO sessions(hash,user_id,expires_at) VALUES(?,'schedule-browser-host',?)").run(createHash('sha256').update(token).digest('hex'),Date.now()+600000);
  await page.context().addCookies([{name:'hg_session',value:token,url:origin}]);
  await page.goto(origin+'/host');
  await page.getByRole('button',{name:'ایونت جدید',exact:true}).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('نحوهٔ برگزاری',{exact:true}).selectOption('weekly');
  await dialog.getByRole('textbox',{name:'شروع تکرار',exact:true}).fill(persianInput(friday));
  for(const width of [360,1280]) {
    await page.setViewportSize({width,height:844});
    assert.equal(await dialog.evaluate(el=>el.scrollWidth>el.clientWidth+1),false,'Host schedule fits its dialog');
  }
  await dialog.getByLabel('عنوان ایونت',{exact:true}).fill('رویداد هفتگی میزبان');
  await dialog.getByLabel('دربارهٔ ایونت',{exact:true}).fill('برگزاری هر جمعه در دو سانس');
  await dialog.getByLabel('نام کافه / محل برگزاری',{exact:true}).fill('کارگاه میزبان');
  await dialog.getByLabel(/^پیوند محل برگزاری/).fill(venueUrl);
  await dialog.getByLabel('قیمت هر نفر (تومان، اختیاری)',{exact:true}).fill('۲۴۰٬۰۰۰');
  await dialog.getByLabel('قیمت قبل از تخفیف (تومان، اختیاری)',{exact:true}).fill('۳۰۰٬۰۰۰');
  for(const [key,value] of Object.entries(organizerAgreement)) {
    const input=dialog.locator(`[name="contract_${key}"]`);
    if(await input.count() && typeof value==='string' && key!=='version' && key!=='partyType')await input.fill(value);
  }
  await dialog.locator('[name="contract_accepted"]').check();
  const hostSaved=page.waitForResponse(r=>r.url()===origin+'/api/host' && r.request().method()==='POST');
  await dialog.getByRole('button',{name:'انتشار ایونت',exact:true}).click();
  const hostResponse=await hostSaved;assert.equal(hostResponse.status(),201,await hostResponse.text());
  assert.deepEqual({...db.prepare('SELECT price,original_price FROM events WHERE title=?').get('رویداد هفتگی میزبان')},{price:240000,original_price:300000});
  await dialog.waitFor({state:'hidden'});
  console.log('PASS host recurring event creation');
  const competitor=await page.evaluate(async input=>{
    const response=await fetch('/api/fast/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
    return {status:response.status,...await response.json()};
  },{title:'رویداد مقایسهٔ مرتب‌سازی',description:'برگزاری میان دو سانس',category:'art',host_id:null,organizer_name:'برگزارکنندهٔ سانس‌ها',venue:'کارگاه',city:'تهران',maps_url:venueUrl,date:persianInput(friday),time:'13:30',endDate:persianInput(friday),endTime:'14:30',published:true});
  assert.equal(competitor.status,201);
  // Keep an actual catalog offline and advance only the browser clock. No API
  // data or application evaluator is replaced, so slot-boundary refreshes are observable.
  const timing=await browser.newPage({viewport:{width:390,height:844},timezoneId:'Pacific/Auckland'});
  timing.on('pageerror',error=>errors.push(error.message));
  const frozen=Date.now()+1000;
  await timing.clock.install({time:new Date(frozen)});
  await timing.clock.pauseAt(new Date(frozen));
  const loaded=timing.waitForResponse(r=>r.url()===origin+'/api/events');
  await timing.goto(origin+'/events?view=all');
  const snapshot=await (await loaded).json();
  await timing.clock.runFor(0);
  const dailyLink=timing.getByRole('link',{name:recurring.title,exact:true});
  const weeklyLink=timing.getByRole('link',{name:'رویداد هفتگی میزبان',exact:true});
  const competitorLink=timing.getByRole('link',{name:'رویداد مقایسهٔ مرتب‌سازی',exact:true});
  await dailyLink.waitFor();await weeklyLink.waitFor();
  await timing.context().setOffline(true);
  let elapsed=0;
  async function advanceTo(serverTime) {
    const target=serverTime-snapshot.serverNow;
    await timing.clock.fastForward(target-elapsed);
    elapsed=target;
  }
  async function dailyBeforeCompetitor(expected) {
    const links=await timing.locator('.el-event-list h3 a').evaluateAll(items=>items.map(item=>item.getAttribute('href')));
    assert.equal(links.indexOf('/events/'+recurring.id)<links.indexOf('/events/'+competitor.event.id),expected,'Discovery sorts by the current or next actual slot');
  }
  await advanceTo(friday+11*3600000-1);
  assert.equal(await dailyLink.count(),1,'Daily slots are discoverable before the first session');
  await dailyBeforeCompetitor(true);
  await timing.clock.runFor(2);elapsed+=2;
  assert.equal(await weeklyLink.count(),1,'Weekly slots remain discoverable during a session');
  await advanceTo(friday+13*3600000-1);
  await dailyBeforeCompetitor(true);
  await timing.clock.runFor(2);elapsed+=2;
  assert.equal(await dailyLink.count(),1,'The one-hour session gap remains available');
  await dailyBeforeCompetitor(false);
  await advanceTo(friday+14.5*3600000);
  assert.equal(await competitorLink.count(),0,'The comparison one-time event expires at its real end');
  await advanceTo(friday+16*3600000-1);
  assert.equal(await dailyLink.count(),1);
  await timing.clock.runFor(2);elapsed+=2;
  await timing.waitForFunction(id=>!document.querySelector(`.el-event-list a[href="/events/${id}"]`),recurring.id);
  assert.equal(await weeklyLink.count(),1,'After Friday ends, the following Friday keeps the weekly event available');
  await timing.close();
  console.log('PASS live discovery slot boundaries with an offline real catalog and a non-Tehran browser clock');
  // Browser WebOTP is mocked at its device boundary; the real form must listen before sending.
  await page.context().clearCookies();
  await page.addInitScript(()=>{
    window.OTPCredential=class{};
    Object.defineProperty(navigator,'credentials',{value:{get:options=>new Promise(resolve=>{
      window.__otpOptions=options;window.__receiveOtp=resolve;
    })}});
  });
  await page.route('**/api/auth/request',async route=>{
    assert.equal(await page.evaluate(()=>!!window.__receiveOtp),true,'Listen before sending SMS');
    await route.fulfill({json:{challengeId:'browser-otp',serverNow:Date.now(),expiresAt:Date.now()+300000,resendAt:Date.now(),resendAfter:0,expiresIn:300}});
  });
  await page.goto(origin+'/login');
  await page.getByLabel('شمارهٔ همراه',{exact:true}).fill('09990000003');
  await page.locator('input[type="checkbox"]').check();
  await page.getByRole('button',{name:'دریافت کد تأیید',exact:true}).click();
  const otp=page.locator('input[autocomplete="one-time-code"]');await otp.waitFor();
  await page.evaluate(()=>window.__receiveOtp({code:'123456'}));
  await page.waitForFunction(()=>document.querySelector('input[autocomplete="one-time-code"]').value==='123456');
  assert.equal(await page.getByRole('button',{name:'تأیید کد',exact:true}).isEnabled(),true);
  await page.getByRole('button',{name:'ارسال دوبارهٔ کد',exact:true}).click();
  await page.getByRole('status').filter({hasText:'کد تازه ارسال شد.'}).waitFor();
  await otp.fill('۱۲۳۴۵۶');assert.equal(await otp.inputValue(),'123456');
  assert.equal(await page.evaluate(()=>window.__otpOptions.signal.aborted),true,'Manual input cancels the pending device request');
  await page.evaluate(()=>window.__receiveOtp({code:'654321'}));
  assert.equal(await otp.inputValue(),'123456','A late code does not overwrite manual input');
  console.log('PASS WebOTP ordering, autofill, manual fallback and stale-code cancellation');
  assert.deepEqual(errors,[]);
  console.log('PASS browser coordinate validation, creation/edit/reload, public catalog/map marker, legacy location preservation, generic MIME uploads, retained input and responsive layout');
} catch(e) { console.log('PAGE',await page.locator('body').innerText()); console.log('SERVER',output.slice(-5000)); throw e; }
finally { await browser.close(); if (server.exitCode === null) { const stopped = new Promise(r=>server.once('exit',r)); server.kill('SIGTERM'); await stopped; } db.close(); fs.rmSync(temp,{recursive:true,force:true}); }
