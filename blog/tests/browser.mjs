import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export async function verifyLandingSwipe(browser, origin) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 900 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'no-preference',
  });
  try {
    await page.goto(origin);
    const activePoster = page.locator('.topic-poster[data-slot="0"]');
    await activePoster.filter({ hasText: 'هنر و تجربه' }).waitFor();
    const track = page.locator('.fan-track');
    const readableNames = () => track.evaluate(rail => {
      const bounds = rail.getBoundingClientRect();
      return Array.from(rail.querySelectorAll('.print-title')).filter(title => {
        const range = document.createRange();
        range.selectNodeContents(title);
        const text = range.getBoundingClientRect();
        return getComputedStyle(title).opacity === '1' && [0.25, 0.5, 0.75].some(fraction => {
          const x = text.x + text.width * fraction;
          return x >= bounds.left && x <= bounds.right && title.contains(document.elementFromPoint(x, text.y + text.height / 2));
        });
      }).map(title => title.textContent);
    });
    for (const width of [320, 390, 430, 480, 600, 650, 390]) {
      await page.setViewportSize({width, height:900});
      await page.waitForFunction(() => {
        const rail = document.querySelector('.fan-track');
        const card = rail.querySelector('[data-slot="0"]').getBoundingClientRect();
        const bounds = rail.getBoundingClientRect();
        return Math.abs(card.x + card.width / 2 - bounds.x - bounds.width / 2) < 2;
      });
      assert.ok(await track.evaluate(rail => {
        const [leftPaper, frontPaper, rightPaper] = [-1, 0, 1].map(slot =>
          rail.querySelector(`[data-slot="${slot}"] .poster-paper`));
        const [left, front, right] = [leftPaper, frontPaper, rightPaper].map(paper => paper.getBoundingClientRect());
        const y = front.top + front.height / 2;
        const overlapsBehind = (paper, start, end) => {
          for (let x = Math.ceil(start); x < end; x++) {
            const cards = document.elementsFromPoint(x, y).filter(element => element.matches('.poster-paper'));
            if (cards[0] === frontPaper && cards.includes(paper)) return true;
          }
          return false;
        };
        return front.top < Math.min(left.top, right.top)
          && overlapsBehind(leftPaper, front.left, left.right)
          && overlapsBehind(rightPaper, right.left, front.right);
      }), `${width}px: the raised center poster overlaps both neighbors`);
      assert.ok(await track.evaluate(rail => {
        const bounds = rail.getBoundingClientRect();
        const left = rail.querySelector('[data-slot="-2"] .poster-paper').getBoundingClientRect();
        const right = rail.querySelector('[data-slot="2"] .poster-paper').getBoundingClientRect();
        return left.right <= bounds.left && right.left >= bounds.right;
      }), `${width}px: the two outer posters stay offscreen at rest`);
      assert.deepEqual(await readableNames(), ['هنر و تجربه', 'موسیقی', 'قهوه و کافه']);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    }
    const session = await page.context().newCDPSession(page);
    const names = ['هنر و تجربه', 'موسیقی', 'کتاب و گفت‌وگو', 'بازی و دورهمی', 'قهوه و کافه'];
    for (const direction of [1, -1]) {
      for (let step = 1; step <= names.length + 1; step++) {
        const bounds = await activePoster.boundingBox();
        const startX = Math.round(bounds.x + bounds.width / 2);
        const y = Math.round(bounds.y + bounds.height / 2);
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: startX, y }] });
        for (const offset of [15, 30, 45, 60, 75, 90]) {
          await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: startX + direction * offset, y }] });
        }
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        const expected = (direction * step + 2 * names.length) % names.length;
        await activePoster.filter({ hasText: names[expected] }).waitFor();
        assert.equal((await readableNames()).length, 3);
      }
      await page.getByRole('button', {name:direction > 0 ? 'پوستر قبلی' : 'پوستر بعدی'}).click();
      await activePoster.filter({ hasText: names[0] }).waitFor();
    }
    const nextButton = page.getByRole('button', {name:'پوستر بعدی'});
    await nextButton.evaluate(button => { button.click(); button.click(); });
    await page.waitForFunction(() => {
      const target = [...document.querySelectorAll('.topic-poster')][2];
      const offset = Number(target.style.getPropertyValue('--phone-position'));
      return offset > -2 && offset < -0.25;
    });
    await activePoster.filter({ hasText: names[2] }).waitFor();
    assert.match(await page.locator('.poster-go').innerText(), /کتاب/);
    await activePoster.press('End');
    await activePoster.filter({ hasText: 'قهوه و کافه' }).waitFor();
    await track.locator('[data-slot="-1"] .poster-paper').click();
    await activePoster.filter({ hasText: 'هنر و تجربه' }).waitFor();
    assert.equal((await readableNames()).length, 3);

    await page.emulateMedia({reducedMotion:'reduce'});
    await nextButton.evaluate(button => button.click());
    await activePoster.filter({ hasText: names[1] }).waitFor();
    assert.equal(await activePoster.locator('.print-title').textContent(), names[1]);

    for (const width of [390, 900]) {
      await page.setViewportSize({width, height:900});
      const overlap = await activePoster.locator('.print-art').evaluate(art => {
        const header = document.querySelector('.site-header, .landing-header');
        const image = art.getBoundingClientRect();
        window.scrollBy({ top: image.top + image.height / 2 - header.offsetHeight / 2, behavior: 'instant' });
        const poster = art.getBoundingClientRect();
        const headerBounds = header.getBoundingClientRect();
        const x = poster.left + poster.width / 2;
        const y = headerBounds.top + headerBounds.height / 2;
        return {
          posterAtHeader: poster.top < y && y < poster.bottom,
          headerOnTop: header.contains(document.elementFromPoint(x, y)),
        };
      });
      assert.ok(overlap.posterAtHeader, `${width}px: the center poster scrolls into the sticky header area`);
      assert.ok(overlap.headerOnTop, `${width}px: the sticky header stays above the center poster`);
    }
  } finally {
    await page.close();
  }
}

// In production Nginx serves these files alongside the CMS on the same origin.
async function verifyPublicMagazine(browser, origin, post) {
  const page = await browser.newPage({viewport:{width:390,height:844}});
  try {
    const landing = new URL('../landing-site/', import.meta.url);
    await page.route(origin+'/magazine/**', route => {
      const path = new URL(route.request().url()).pathname.slice(1);
      return route.fulfill({path:fileURLToPath(new URL(path+'index.html', landing))});
    });
    await page.route(origin+'/hamghadam-landing/**', route => {
      const asset = new URL(route.request().url()).pathname.slice(1);
      return route.fulfill({path:fileURLToPath(new URL(asset, landing))});
    });
    const response = page.waitForResponse(origin+'/api/magazine');
    await page.goto(origin+'/magazine/');
    const {posts} = await (await response).json();
    const href = '/blog/'+encodeURIComponent(post.slug);
    const cards = page.locator('#archive-stories .issue:visible');
    await page.locator('#archive-stories .issue:first-child a[href="'+posts[0].href+'"]').waitFor();
    assert.equal(await cards.count(), posts.length + 5);
    await page.locator('.saved-filter').click();
    assert.match(await page.locator('#archive-empty').innerText(), /هنوز نوشته‌ای ذخیره نکردی/);
    await page.locator('#reset-archive').click();
    await page.locator('[data-topic="راهنمای تجربه"]').click();
    assert.equal(await cards.count(), 2);
    await page.fill('#journal-query', 'كارگاه');
    assert.equal(await cards.count(), 1);
    assert.ok(new URL(page.url()).searchParams.has('category'));
    await page.goBack();
    assert.equal(await cards.count(), 2);
    await page.locator('#theme-toggle').click();
    await page.locator('[data-save-story="first-meetup"]').click();
    await page.locator('a[href="/magazine/first-meetup/"]').click();
    await page.locator('.article-actions [aria-pressed="true"]').waitFor();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    const size = () => page.locator('#article-text').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    const normal = await size();
    await page.click('[data-size="1"]');
    assert.ok(await size() > normal);
    await page.reload();
    await page.locator('.text-size').waitFor();
    assert.ok(await size() > normal);
    assert.equal(await page.locator('#related-stories .issue').count(), 3);
    assert.equal(await page.locator('#related-stories .issue').first().getAttribute('data-category'), 'راهنمای تجربه');
    await page.locator('#reading-index summary').click();
    await page.click('a[href="#arrival"]');
    assert.equal(new URL(page.url()).hash, '#arrival');
    assert.equal(await page.locator('#reading-index').getAttribute('open'), null);
    await page.goto(origin+'/blog?saved=1');
    await page.locator('.saved-filter[aria-current]').waitFor();
    assert.equal(await cards.count(), 1);
    assert.equal(await cards.first().getAttribute('data-post'), 'first-meetup');
    await page.locator('.saved-filter').click();
    await page.fill('#journal-query', 'کومر');
    await page.locator('#archive-stories a[href="'+href+'"]').click();
    await page.waitForURL(origin+href);
    await page.locator('article img[alt="اجرای زنده کومر"]').waitFor();
    await page.locator('.text-size').waitFor();
    assert.ok(await size() > normal);
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    await page.locator('[data-size="0"]').click();
    assert.equal(await size(), normal);
    console.log('PASS public magazine: archive, filters, history, bookmarks, reader and CMS article');
  } finally {
    await page.close();
  }
}

export async function runBrowser({origin,username,password,post,bytes}) {
  const browser = await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE} : {})});
  const context = await browser.newContext({viewport:{width:1440,height:1000},timezoneId:'Asia/Tehran'});
  const page = await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await mkdir('test-results',{recursive:true});
  async function shot(name) {
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:`test-results/${name}.png`,fullPage:true});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${name}: horizontal overflow`);
  }
  try {
    await page.goto(origin);
    const story = page.locator(`#journal a[href="/blog/${encodeURIComponent(post.slug)}"]`);
    await story.and(page.getByRole('link', { name: post.title, exact: true })).waitFor();
    await shot('home-desktop');
    await verifyPublicMagazine(browser, origin, post);
    await verifyLandingSwipe(browser, origin);
    await page.goto(origin+'/blog/'+post.slug);
    await page.getByRole('heading',{level:1,name:post.title}).waitFor();
    assert.equal(await page.evaluate(()=>window.injection),undefined);
    const index = page.locator('.reading-index');
    const sectionLink = index.getByRole('link', {name: 'بخش اصلی'});
    await sectionLink.waitFor();
    const sectionHash = await sectionLink.getAttribute('href');
    assert.equal(await page.locator(sectionHash).innerText(), 'بخش اصلی');
    await shot('article-desktop');
    for (const width of [320,375,768]) {
      await page.setViewportSize({width,height:900});
      await page.goto(origin);
      await shot(`home-${width}`);
      await page.goto(origin+'/blog/'+post.slug);
      await shot(`article-${width}`);
      assert.equal(await index.getAttribute('open'), null);
      await index.locator('summary').click();
      await sectionLink.click();
      assert.equal(new URL(page.url()).hash, sectionHash);
      assert.equal(await index.getAttribute('open'), null);
    }
    await page.setViewportSize({width:1440,height:1000});
    await page.goto(origin+'/admin');
    await page.getByLabel('نام کاربری',{exact:true}).fill(username);
    await page.getByLabel('رمز عبور',{exact:true}).fill(password);
    await page.getByRole('button',{name:'ورود به پنل',exact:true}).click();
    await page.getByRole('heading',{name:'مدیریت محتوا',exact:true}).waitFor();
    await page.getByRole('button',{name:'نوشته تازه',exact:true}).click();
    await page.getByLabel('عنوان *',{exact:true}).fill('نوشتهٔ ساخته‌شده در مرورگر');
    await page.getByLabel('نشانی کوتاه (Slug) *',{exact:true}).fill('browser-created');
    await page.getByLabel('خلاصه',{exact:true}).fill('این نوشته فقط در پایگاه آزمون محلی ذخیره می‌شود.');
    const bodyInput = page.getByLabel('متن',{exact:true});
    await bodyInput.fill('## عنوان بخش\n\nاین متن در مرورگر نوشته و ذخیره شده است.');
    await page.getByRole('button',{name:'ذخیرهٔ پیش‌نویس',exact:true}).click();
    await page.getByRole('status').filter({hasText:'پیش‌نویس ذخیره شد.'}).waitFor();
    assert.equal((await page.request.get(origin+'/blog/browser-created')).status(),404);
    await page.getByLabel('بارگذاری تصویر شاخص',{exact:true}).setInputFiles({name:'test.png',mimeType:'image/png',buffer:bytes});
    await page.locator('.admin-image-preview').first().waitFor();
    await page.getByLabel('متن جایگزین تصویر *',{exact:true}).fill('تصویر آزمون رابط مدیریت');
    const disabledPreview = page.getByRole('button',{name:'پیش‌نمایش نسخهٔ ذخیره‌شده',exact:true});
    assert.equal(await disabledPreview.isDisabled(),true,'unsaved uploaded image cannot open an outdated saved preview');
    const previewHintId = await disabledPreview.getAttribute('aria-describedby');
    assert.ok(previewHintId,'disabled saved preview explains how to include recent changes');
    assert.match(await page.locator('[id="'+previewHintId+'"]').innerText(),/ذخیره/);
    await bodyInput.press('ControlOrMeta+End');
    await page.getByLabel('بارگذاری تصویر در متن',{exact:true}).setInputFiles({name:'inline.png',mimeType:'image/png',buffer:bytes});
    await page.waitForFunction(() => /!\[[^\]]*\]\(\/media\/[a-f0-9-]+\.webp\)/.test(document.querySelector('.admin-body-input')?.value || ''));
    const inlineUrl = (await bodyInput.inputValue()).match(/!\[[^\]]*\]\((\/media\/[a-f0-9-]+\.webp)\)/)?.[1];
    assert.ok(inlineUrl,'uploaded inline image is inserted into the draft body');
    const draftSaved = page.waitForResponse(response=>response.url().includes('/api/admin/posts/') && response.request().method()==='PUT');
    await page.getByRole('button',{name:'ذخیرهٔ پیش‌نویس',exact:true}).click();
    assert.equal((await draftSaved).status(),200);
    const savedPreviewLink = page.getByRole('link',{name:'پیش‌نمایش نسخهٔ ذخیره‌شده',exact:true});
    await savedPreviewLink.waitFor();
    assert.equal((await page.request.get(origin+'/blog/browser-created')).status(),404,'saving preview media does not publish the draft');
    const [draftPreview] = await Promise.all([context.waitForEvent('page'),savedPreviewLink.click()]);
    try {
      await draftPreview.waitForLoadState('domcontentloaded');
      await draftPreview.getByRole('heading',{level:1,name:'نوشتهٔ ساخته‌شده در مرورگر'}).waitFor();
      const cover = draftPreview.locator('.admin-preview-cover');
      assert.equal(await cover.getAttribute('alt'),'تصویر آزمون رابط مدیریت');
      assert.ok(await cover.evaluate(async image=>{await image.decode(); return image.naturalWidth > 0;}),'saved draft cover loads in the authenticated preview');
      const inline = draftPreview.locator('.admin-markdown img');
      assert.equal(await inline.getAttribute('src'),inlineUrl);
      assert.ok(await inline.evaluate(async image=>{await image.decode(); return image.naturalWidth > 0;}),'saved draft inline image loads in the authenticated preview');
      assert.ok((await draftPreview.locator('article').innerText()).includes('این متن در مرورگر نوشته و ذخیره شده است.'));
      await draftPreview.screenshot({path:'test-results/admin-saved-preview-images.png',fullPage:true});
    } finally {await draftPreview.close();}
    // A device ahead of the server must neither mislabel a schedule nor delay "publish now".
    await page.clock.setFixedTime(new Date(Date.now()+3*86400000));
    const future = new Date(Date.now()+86400000);
    future.setUTCSeconds(0,0);
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(future).map(part=>[part.type,part.value]));
    await page.getByRole('combobox',{name:/^وضعیت/}).selectOption('published');
    await page.getByLabel('زمان انتشار',{exact:true}).fill(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`);
    await page.getByLabel('نویسنده *',{exact:true}).fill('مدیر آزمون');
    const scheduleSaved = page.waitForResponse(response=>response.url().includes('/api/admin/posts/') && response.request().method()==='PUT');
    await page.getByRole('button',{name:'ذخیره و انتشار',exact:true}).click();
    const scheduled = await (await scheduleSaved).json();
    assert.equal(scheduled.post.publishedAt,future.toISOString(),'Tehran input round-trips to the intended UTC publication time');
    await page.getByRole('status').filter({hasText:'زمان‌بندی شد'}).waitFor();
    await page.getByText('نسخهٔ ذخیره‌شده: زمان‌بندی‌شده',{exact:true}).waitFor();
    assert.equal(await page.getByRole('link',{name:'نشانی عمومی',exact:true}).count(),0,'scheduled content has no premature public link');
    assert.equal((await page.request.get(origin+'/blog/browser-created')).status(),404);
    await shot('admin-scheduled-desktop');
    await page.setViewportSize({width:375,height:900});
    await shot('admin-scheduled-mobile');
    await page.setViewportSize({width:1440,height:1000});
    await page.getByRole('button',{name:'بازگشت به فهرست',exact:true}).click();
    await page.getByRole('combobox',{name:/^وضعیت/}).selectOption('scheduled');
    const scheduledRow = page.locator('.admin-post-row').filter({hasText:'نوشتهٔ ساخته‌شده در مرورگر'});
    await scheduledRow.getByText('زمان‌بندی‌شده',{exact:true}).waitFor();
    await scheduledRow.getByRole('button',{name:'ویرایش',exact:true}).click();
    await page.getByRole('button',{name:'تنظیم انتشار برای همین حالا',exact:true}).click();
    assert.equal(await page.getByRole('button',{name:'پیش‌نمایش نسخهٔ ذخیره‌شده',exact:true}).isDisabled(),true,'immediate publication intent is an unsaved change');
    const publishSaved = page.waitForResponse(response=>response.url().includes('/api/admin/posts/') && response.request().method()==='PUT');
    await page.getByRole('button',{name:'ذخیره و انتشار',exact:true}).click();
    const published = await (await publishSaved).json();
    assert.ok(Date.parse(published.post.publishedAt)<=Date.parse(published.serverTime),'publish now uses server time despite the advanced device clock');
    await page.getByRole('status').filter({hasText:'نوشته ذخیره شد'}).waitFor();
    await page.getByRole('link',{name:'نشانی عمومی',exact:true}).waitFor();
    assert.equal((await page.request.get(origin+'/blog/browser-created')).status(),200);
    await page.getByLabel('نشانی کوتاه (Slug) *',{exact:true}).fill('unsaved-slug');
    assert.equal(await page.getByRole('link',{name:'نشانی عمومی',exact:true}).count(),0,'unsaved slug does not create a broken public link');
    await page.getByLabel('نشانی کوتاه (Slug) *',{exact:true}).fill('browser-created');
    await page.getByRole('link',{name:'نشانی عمومی',exact:true}).waitFor();
    await shot('admin-editor-desktop');
    await page.setViewportSize({width:375,height:900});
    await shot('admin-editor-mobile');
    await page.getByRole('button',{name:'صفحهٔ اصلی و سئو',exact:true}).click();
    await page.getByLabel('عنوان اصلی صفحه *',{exact:true}).fill('خانهٔ ویرایش‌شده از پنل مدیریت');
    await page.getByRole('button',{name:'ذخیرهٔ صفحهٔ اصلی',exact:true}).click();
    await page.getByRole('status').filter({hasText:'صفحهٔ اصلی و تنظیمات سایت ذخیره شد.'}).waitFor();
    const publishedHome = await page.request.get(origin);
    assert.ok((await publishedHome.text()).includes('خانهٔ ویرایش‌شده از پنل مدیریت'));
    await shot('admin-home-mobile');
    await page.getByRole('button',{name:'خروج',exact:true}).click();
    await page.getByRole('button',{name:'ورود به پنل',exact:true}).waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS browser: RTL/responsive 320/375/768/1440, login, draft save, unsaved-preview guard, cover/inline images in private saved preview, Tehran scheduling, scheduled status/filter, clock-skew-safe immediate publishing, saved public links, homepage editing, logout, no JS errors.');
  } catch(error) { await page.screenshot({path:'test-results/browser-failure.png',fullPage:true}); console.error(await page.locator('body').innerText()); throw error; }
  finally {await browser.close();}
}
