# وبلاگ مستقل هم‌قدم

وبلاگ در `blog/` یک سرویس مستقل Next.js App Router روی Node 24 است. دامنهٔ عمومی `https://hmghadam.app`، فهرست نوشته‌ها `/blog`، مقاله `/blog/[slug]`، صفحهٔ محتوایی `/pages/[slug]` و مدیریت `/admin` است. برنامهٔ رویدادها در `web.hmghadam.app` با پایگاه، نشست، کانتینر و فرایند انتشار خودش باقی می‌ماند.

صفحهٔ عمومی `/` و مجلهٔ تصویری `/magazine/` از [بستهٔ لندینگ](../blog/landing-site/index.html) روی Nginx ارائه می‌شوند. صفحهٔ اصلی سه نوشتهٔ تازه را از `/api/magazine?view=home` می‌گیرد. مجله با `/api/magazine` همهٔ مقاله‌های منتشرشده را به‌ترتیب زمان انتشار می‌خواند و تازه‌ترین مقاله را بالای صفحه نمایش می‌دهد. برای دیدن نوشتهٔ تازه در هر دو صفحه کافی است آن را از پنل وبلاگ منتشر و صفحه را دوباره بارگذاری کنید. محتوای زمان‌بندی‌شده پس از رسیدن زمان انتشار نمایش داده می‌شود. پیش‌نویس‌ها و صفحه‌های محتوایی در این فهرست نیستند. جست‌وجو، دسته‌بندی و نشانک‌ها برای نوشته‌های جدید هم فعال‌اند.

چهار مقالهٔ مستقل بستهٔ نسخهٔ ۱۳ در `/magazine/` باقی می‌مانند. اگر نامک نوشته‌ای با مقالهٔ بسته یکسان باشد، فهرست یک کارت با تصویر اختصاصی بسته و پیوند محتوای تازهٔ `/blog/[slug]` نشان می‌دهد. هنگام قطع ارتباط با وبلاگ، کارت‌های بسته جایگزین می‌شوند. برای تغییر قالب و محتوای ثابت، فایل‌های `blog/landing-site/` را به‌روز کنید. تنظیمات صفحهٔ اصلی در پنل فقط صفحهٔ جایگزینِ خود سرویس وبلاگ را تغییر می‌دهند.

برای نقشه و فیلترها، [قطعهٔ Nginx](../blog/nginx-landing.conf) مسیر `/hamghadam-landing/events.json` را به فهرست عمومی رویدادها وصل می‌کند. در تولید از پورت ۳۰۰۰ و در آزمایش از ۳۱۰۰ می‌خواند و کوکی و اطلاعات ورود را عبور نمی‌دهد. اگر این مسیر در دسترس نباشد، صفحه از `/api/landing-events` استفاده می‌کند که ممکن است مختصات و قیمت را نداشته باشد. پنج کارت اول به ترتیب برنامه نمایش داده می‌شوند و فیلترها روی همهٔ رویدادهای تهران اعمال می‌شوند. تصاویر و اطلاعات کافه‌ها متعلق به بستهٔ نسخهٔ ۱۳ هستند. قیمت و منوی نمونه نمایش داده نمی‌شوند.

لوگو، قلم Darbareh و توکن‌های طراحی از فایل‌های اصلی مخزن هنگام ساخت کپی می‌شوند. متن فارسی و RTL است. عرض خواندن مقاله برای دسکتاپ مستقل از قاب موبایلی برنامه است. نسخهٔ تازه هیچ مقالهٔ نمونه یا پیش‌نویس برنامهٔ قبلی را منتشر نمی‌کند.

صفحهٔ اصلی، طرح فندق را با پوسترهای موضوعی، جست‌وجوی رویدادهای تهران، نقشهٔ محله‌ها و نوشته‌های منتشرشدهٔ مجله نمایش می‌دهد. رویدادها از فهرست عمومی برنامهٔ رویدادها خوانده می‌شوند. وبلاگ پاسخ را با بازاعتبارسنجی ۶۰ ثانیه‌ای نگه می‌دارد. اگر فهرست در دسترس نباشد صفحهٔ عمومی دکمهٔ تلاش دوباره و پیوند تقویم را نمایش می‌دهد. نوشته‌ها همچنان از پایگاه مستقل مجله خوانده می‌شوند. در صفحهٔ اصلی، متن و ناوبری پیش‌فرض قدیمی با نسخهٔ طرح جدید نمایش داده می‌شوند و مقادیر سفارشی ذخیره‌شده در پنل اعمال می‌شوند.

## اجرا و بررسی محلی

از ریشهٔ مخزن اجرا کنید:

```sh
npm --prefix blog ci
cp blog/.env.example blog/.env.local
npm --prefix blog run password
```

فرمان رمز، ورودی تعاملی را پنهان می‌کند و فقط هش scrypt را خروجی می‌دهد. نام کاربری را در `.env.local` وارد کنید. برای هش در فایل‌های env خود Next، **هر `$` را به `\$` تبدیل کنید**؛ کوتیشن تکی به‌تنهایی جلوی گسترش متغیر در Next را نمی‌گیرد. هش کاملِ escapeشده را داخل کوتیشن تکی در مقدار `BLOG_ADMIN_PASSWORD_HASH` بنویسید.

قالب Compose متفاوت است: در فایل runtime آن، هش خام با `$`های دست‌نخورده را داخل کوتیشن تکی قرار دهید. یک فایل هش آماده‌شده برای Next را بدون تبدیل به Compose ندهید. فایل env محرمانه است و در Git و تصویر Docker وارد نمی‌شود. گذرواژه را در آرگومان CLI یا گزارش‌ها ننویسید.

```sh
npm --prefix blog run dev
npm --prefix blog run typecheck
npm --prefix blog run lint
npm --prefix blog test
npm --prefix blog run build
npm --prefix blog start
```

dev و start هر دو روی `http://localhost:9090` هستند و هم‌زمان نباید اجرا شوند. برای ساخت تولید، `BLOG_ORIGIN` و `BLOG_DATA_DIR` مطلق را نیز تنظیم کنید. HTTP فقط برای بررسی روی `localhost`، `127.0.0.1` یا `::1` مجاز است؛ دامنهٔ عمومی تولید HTTPS می‌خواهد. خروجی standalone شامل `server.js` است و پوشه‌های `public` و `.next/static` نیز باید کنار آن منتقل شوند؛ Dockerfile این کار را انجام می‌دهد. [مستندات رسمی Next](https://nextjs.org/docs/app/api-reference/config/next-config-js/output).

## مدیریت محتوا و SEO

در `/admin/login` با نام کاربری و گذرواژه وارد شوید. بخش‌های «نوشته‌ها»، «صفحه‌ها» و «صفحهٔ اصلی» امکان ساخت، ویرایش و حذف محتوا، پیش‌نمایش خصوصی، انتشار یا بازگشت به پیش‌نویس را دارند. تاریخ آینده، محتوا را تا رسیدن زمان انتشار از خروجی عمومی پنهان می‌کند. متن Markdown با ابزار درج تیتر، لینک و تصویر نوشته می‌شود؛ HTML خام اجرا نمی‌شود.

پنل، وضعیت نسخهٔ ذخیره‌شده را جداگانه با «پیش‌نویس»، «زمان‌بندی‌شده» یا «منتشرشده» نشان می‌دهد. نوشتهٔ زمان‌بندی‌شده تا موعد تعیین‌شده پاسخ 404 دارد و در فهرست عمومی و sitemap نیست؛ زمان انتشار آن با تاریخ و ساعت تهران نمایش داده می‌شود. پیوند «نشانی عمومی» فقط برای نسخهٔ ذخیره‌شده و قابل مشاهده، بدون تغییر ذخیره‌نشده، فعال است. برای انتشار فوری، «تنظیم انتشار برای همین حالا» و سپس «ذخیره و انتشار» را بزنید؛ این کار زمان‌بندی قبلی را با زمان سرور جایگزین می‌کند و به درست‌بودن ساعت دستگاه وابسته نیست. فقط خالی‌کردن تاریخ نوشتهٔ موجود، زمان قبلی را حذف نمی‌کند. ورودی تاریخ دلخواه همچنان به وقت دستگاه است و وضعیت انتشار با ساعت سرور محاسبه می‌شود.

بارگذاری تصویر شاخص یا تصویر داخل متن، فرم باز را تغییر می‌دهد؛ برای ثبت آن در نوشته باید «ذخیرهٔ پیش‌نویس» یا «ذخیره و انتشار» را بزنید. «پیش‌نمایش نسخهٔ ذخیره‌شده» تا پایان بارگذاری و ذخیرهٔ آخرین تغییرات غیرفعال است و راهنمای ذخیره را نشان می‌دهد؛ پس از ذخیره، تصویر و متن ثبت‌شده را در پیش‌نمایش خصوصی می‌بینید.

برای هر نوشته عنوان، نامک فارسی یا لاتین، خلاصه، متن، نویسنده، دسته، تصویر با متن جایگزین، عنوان و توضیح SEO، canonical، عنوان/توضیح/تصویر اشتراک و گزینهٔ noindex قابل ویرایش‌اند. صفحهٔ اصلی علاوه بر SEO، نام سایت، معرفی، عنوان و متن بالای صفحه، متن اصلی، دکمهٔ ورود به برنامه، ناوبری، لوگو، پانوشت و کد تأیید Google Search Console را نگه می‌دارد. canonical خالی از نشانی واقعی صفحه ساخته می‌شود؛ canonical خارجی فقط برای بازنشر آگاهانه مناسب است.

تغییر نامک، نامک‌های قبلی را به مقصد فعلی هدایت می‌کند و مانع استفادهٔ تصادفی از مسیر قدیمی برای مقاله‌ای دیگر می‌شود. تغییر هم‌زمان از دو تب با خطای نسخه متوقف می‌شود تا متن تازهٔ مدیر دیگر بازنویسی نشود. زمان و تاریخ نمایشی فارسی‌اند؛ زمان ذخیره‌شده UTC است. محتوای منتشرشده، metadata و structured data در HTML سرور حضور دارند. Sitemap و robots از وضعیت فعلی خوانده می‌شوند؛ پیش‌نویس، انتشار آینده و noindex از sitemap حذف می‌شوند.

پس از انتشار نوشتهٔ واقعی، `https://hmghadam.app/sitemap.xml` را در Search Console ثبت و خروجی یک مقاله را با Rich Results Test بررسی کنید. کد فنی و structured data تضمین رتبه یا حتی ایندکس‌شدن نیستند؛ محتوای مفید، کیفیت نگارش و ارزیابی موتور جست‌وجو تعیین‌کننده‌اند. [راهنمای SEO گوگل](https://developers.google.com/search/docs/fundamentals/seo-starter-guide).

## تنظیم تولید

| متغیر | کاربرد |
| --- | --- |
| `BLOG_ORIGIN` | `https://hmghadam.app`؛ مبنای canonical، CSRF و Secure cookie |
| `BLOG_DATA_DIR` | مسیر مطلق SQLite و رسانه؛ داخل Compose برابر `/data` |
| `BLOG_ADMIN_USERNAME` | نام کاربری مستقل مدیر وبلاگ |
| `BLOG_ADMIN_PASSWORD_HASH` | هش کامل خروجی فرمان password، داخل کوتیشن تکی |
| `BLOG_TRUST_PROXY` | فقط پشت Nginx معتبر و backend محدود به loopback برابر `1` |
| `BLOG_ENV_FILE` | مسیر مطلق فایل env برای Compose؛ پیش‌فرض `blog/.env.production` |
| `BLOG_IMAGE` | برچسب تصویر انتشار؛ بهتر است شامل commit کامل باشد |
| `BLOG_BACKUP_DIR` | فقط هنگام پشتیبان؛ مسیر مطلق خارج از پوشهٔ داده |
| `OPS_JOURNAL_BRIDGE_TOKEN` | راز تصادفی دست‌کم ۳۲ نویسه که در فایل محیط مجله و برنامهٔ رویدادهای همان محیط یکسان است |

نشست مدیر هشت ساعت اعتبار دارد و فقط هش توکن تصادفی در SQLite ذخیره می‌شود. کوکی host-only، HttpOnly، SameSite=Strict و روی HTTPS دارای Secure است. تغییر نام کاربری یا هش و بازسازی کانتینر، نشست‌های قبلی را نامعتبر می‌کند. نبود اعتبارنامه ورود را غیرفعال می‌کند؛ حساب برنامهٔ رویدادها مجوز این پنل نیست. ورود برای هر IP معتبر حداکثر ۳ تلاش در پنجرهٔ یک‌ساعته از نخستین تلاش دارد؛ تلاش موفق و ناموفق هر دو شمرده می‌شوند و تلاش چهارم تا پایان همان پنجره پاسخ 429 می‌گیرد. شمارنده در SQLite است و با راه‌اندازی مجدد پاک نمی‌شود. سقف کلی ۱۰۰ تلاش در ۱۵ دقیقه نیز برای محافظت سرویس برقرار است.

تصاویر JPEG/PNG/WebP حداکثر ۵ MiB پذیرفته، decode و دوباره به WebP تبدیل می‌شوند؛ فایل SVG آپلودی یا تصویر متحرک پذیرفته نمی‌شود. مسیر فایل UUID است و رسانهٔ استفاده‌نشده یا متصل به پیش‌نویس فقط برای مدیر قابل خواندن است. تصویر استفاده‌شده در صفحهٔ اصلی یا محتوای منتشرشده عمومی است.

با تنظیم راز مشترک، پنل عملیات فهرست زندهٔ نوشته‌ها و صفحه‌های منتشرشده را از مجله می‌خواند. تعداد پیش‌نویس‌ها و محتوای زمان‌بندی‌شده فقط برای مدیر برنامهٔ رویدادها نمایش داده می‌شود. پیوند مدیریت به پنل مستقل مجله می‌رود و باز کردن و ویرایش پیش‌نویس همچنان ورود مدیر مجله را می‌خواهد. راز هر محیط مستقل است و در پاسخ مرورگر قرار نمی‌گیرد.

## Docker و مسیر ترافیک

Compose فقط سرویس `blog` را تعریف می‌کند و پروژهٔ مستقل آن باید همیشه `hmghadam-blog` باشد. volume حاصل `hmghadam-blog_blog-data` است؛ نام پروژه را میان انتشارها تغییر ندهید. مسیر تأییدشدهٔ ترافیک: **Nginx → `127.0.0.1:9090` → پورت `3000` کانتینر وبلاگ**. `web.hmghadam.app` همچنان به پورت 3000 میزبان خود متصل است. پیکربندی دامنه و HTTPS در `blog/nginx.conf` نگهداری می‌شود.

```sh
export BLOG_ENV_FILE=/opt/hmghadam-blog/shared/.env.production
export BLOG_IMAGE=hamghadam-blog:REPLACE_WITH_COMMIT
docker compose -f blog/compose.yaml --project-name hmghadam-blog config --quiet
docker compose -f blog/compose.yaml --project-name hmghadam-blog build blog
docker compose -f blog/compose.yaml --project-name hmghadam-blog up -d --no-build blog
docker compose -f blog/compose.yaml --project-name hmghadam-blog ps
curl --fail http://127.0.0.1:9090/api/health
```

فایل env مقصد را پیش از اجرا با مجوز `600` بسازید؛ مقادیر origin و اعتماد پراکسی تولید را جایگزین مقادیر توسعه کنید. از `config --quiet` استفاده کنید؛ خروجی کامل config می‌تواند رازهای محیط را نمایش دهد. کوتیشن تکی در env، مقدار هش را بدون interpolation حفظ می‌کند. [مرجع Docker](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/).

ساخت از ریشهٔ مخزن با `blog/Dockerfile` انجام می‌شود. `blog/Dockerfile.dockerignore` بر فایل ignore ریشه مقدم است و فقط کد وبلاگ و دارایی‌های برند لازم را وارد context می‌کند. تصویر نهایی Node 24 با کاربر `node`، UID/GID برابر 1000، اجرا می‌شود. SQLite آزمایشی مرحلهٔ build به runtime منتقل نمی‌شود. volume تازه مجوز پوشهٔ `/data` تصویر را می‌گیرد؛ برای دادهٔ بازیابی‌شده مالکیت 1000 لازم است.

Nginx در vhost دارای گواهی `hmghadam.app` باید Host را حفظ و `X-Real-IP`، `X-Forwarded-Proto`، `X-Forwarded-Host` و `X-Forwarded-For` را خودش بازنویسی کند؛ هیچ هدر IP دریافتی از اینترنت نباید بدون بازنویسی معتبر تلقی شود. سقف درخواست `6m` برای آپلود ۵ MiB کافی است. پیش از ویرایش از فایل فعال Nginx نسخه بگیرید و تنها پس از موفقیت `nginx -t` سرویس را reload کنید. app و staging را به vhost وبلاگ منتقل نکنید.

برای انتشار لندینگ، محتوای `blog/landing-site/` را به یک پوشهٔ جدید در `/var/www/hmghadam-landing/<server_name>/releases/<commit>/` کپی کنید. پیوند `current` را به نسخهٔ کامل تغییر دهید. نام میزبان در تولید `hmghadam.app` و در آزمون `blog-stage.hmghadam.app` است. [قطعهٔ Nginx](../blog/nginx-landing.conf) را یک بار در بلوک HTTPS هر میزبان نصب کنید. برای بازگشت، پیوند `current` را به انتشار قبلی برگردانید. اگر لندینگی پیش از آن نصب نبوده، با حذف include و یک reload معتبر، صفحهٔ پیش‌فرض سرویس وبلاگ بازمی‌گردد.

بررسی نهایی باید HTTPS صفحهٔ اصلی، `/blog`، `/admin/login`، `/robots.txt`، `/sitemap.xml`، سلامت SQLite، فایل قلم و CSS، 404 واقعی، ورود و ذخیرهٔ مدیر، و سلامت مستقل `web.hmghadam.app` را پوشش دهد. health صرفاً آمادگی SQLite را می‌سنجد؛ موفقیت ورود و صحت محتوا نیازمند بررسی جداست.

## پشتیبان سازگار

پیش از ارتقا یا بازیابی، تمام نویسندگان وبلاگ را متوقف کنید؛ stop سرویس `blog` شامل API و مدیر آن است. رسانه و SQLite یک مجموعهٔ بازیابی‌اند. backup از API رسمی SQLite استفاده می‌کند، سلامت پایگاه و foreign keyها را می‌سنجد، همهٔ تصاویر را همراه checksum کپی می‌کند و وجود هر رسانهٔ مرجع را بررسی می‌کند. تنها نسخهٔ کامل از نام موقت به پوشهٔ نهایی تغییر نام می‌دهد.

```sh
sudo install -d -o root -g root -m 700 /var/backups/hmghadam-blog
sudo install -d -o 1000 -g 1000 -m 700 /var/backups/hmghadam-blog/snapshots
docker compose -f blog/compose.yaml --project-name hmghadam-blog stop blog
docker compose -f blog/compose.yaml --project-name hmghadam-blog run --rm --no-deps \
  -v /var/backups/hmghadam-blog/snapshots:/backups \
  -e BLOG_BACKUP_DIR=/backups blog node scripts/backup.ts
docker compose -f blog/compose.yaml --project-name hmghadam-blog start blog
```

خروجی شامل نام پوشهٔ snapshot، تعداد نوشته‌ها و تصاویر است؛ داده یا اعتبارنامه را چاپ نمی‌کند. هر پوشهٔ `blog-…` شامل `blog.sqlite`، `media/` و `manifest.json` است. آن را به فضای مستقل از سرور منتقل کنید. حذف خودکار پشتیبان در این اسکریپت انجام نمی‌شود؛ نگهداری و پاک‌سازی نسخه‌های قدیمی مسئولیت عملیات است. backup را داخل `/data` ننویسید.

## بازیابی و بازگشت انتشار

برای بازگشت صرفاً کد، ابتدا image جاری را با برچسب مستقل نگه دارید، سپس `BLOG_IMAGE` را به image بررسی‌شدهٔ قبلی برگردانید و `up -d --no-build` اجرا کنید. volume و env را حفظ کنید. این روش پایگاه را به عقب برنمی‌گرداند؛ تغییر schema ناسازگار نیازمند بازیابی snapshot سازگار است.

بازیابی داده جایگزینی صریح دادهٔ جاری است: نخست snapshot تازه بگیرید، سرویس را متوقف نگه دارید، checksumهای `manifest.json` و `PRAGMA integrity_check` snapshot منتخب را بررسی کنید، سپس فقط همان جفت پایگاه و رسانه را جایگزین کنید. نمونهٔ زیر فقط با نام دقیق snapshot موجود اجرا شود:

```sh
export BLOG_RESTORE_NAME=REPLACE_WITH_EXISTING_SNAPSHOT_DIRECTORY
docker compose -f blog/compose.yaml --project-name hmghadam-blog stop blog
docker compose -f blog/compose.yaml --project-name hmghadam-blog run --rm --no-deps --user root \
  -v /var/backups/hmghadam-blog/snapshots:/backups:ro -e BLOG_RESTORE_NAME \
  --entrypoint sh blog -c '
    set -eu
    case "$BLOG_RESTORE_NAME" in blog-*) ;; *) exit 1 ;; esac
    case "$BLOG_RESTORE_NAME" in *[!a-zA-Z0-9.-]*) exit 1 ;; esac
    test -f "/backups/$BLOG_RESTORE_NAME/blog.sqlite"
    test -d "/backups/$BLOG_RESTORE_NAME/media"
    rm -f /data/blog.sqlite-wal /data/blog.sqlite-shm
    cp "/backups/$BLOG_RESTORE_NAME/blog.sqlite" /data/blog.sqlite
    rm -rf /data/media
    cp -R "/backups/$BLOG_RESTORE_NAME/media" /data/media
    chown -R 1000:1000 /data
    chmod 700 /data /data/media
    chmod 600 /data/blog.sqlite
  '
docker compose -f blog/compose.yaml --project-name hmghadam-blog up -d --no-build blog
curl --fail http://127.0.0.1:9090/api/health
```

پس از بازیابی، صفحهٔ اصلی، چند نوشته و تصویر، نشست مدیر و شمار رکوردها را با snapshot مقایسه کنید. پوشهٔ انتشار یا `docker compose down` بدون `--volumes` داده را حذف نمی‌کند؛ `--volumes` برای ارتقای معمول نباید استفاده شود.

## نکتهٔ طراحی (Learning Notes)

وبلاگ از قرارداد SSR استاندارد Next و پایگاه محلی مستقل استفاده می‌کند؛ پوسته و احراز هویت برنامهٔ رویدادها وارد آن نشده‌اند. پرس‌وجوهای عمومی، metadata و sitemap از یک معیار انتشار استفاده می‌کنند و تغییرات مدیر بدون بازسازی سایت دیده می‌شوند. سادگی یک سرویس SQLite به معنای اجرای یک نمونهٔ نویسنده است، نه اشتراک فایل میان چند میزبان.

## اهمیت تصمیم (Why This Matters)

انتشار و بازگشت وبلاگ، رویدادها و حساب‌های برنامه را تغییر نمی‌دهد. HTML قابل خواندن برای خزنده‌ها و کنترل دقیق عنوان، canonical، انتشار و رسانه، پایهٔ فنی انتشار مقاله را فراهم می‌کند؛ حجم کد و منابع runtime نیز از قابلیت‌های غیرمرتبط برنامه مستقل می‌ماند.

## محیط آزمایشی وبلاگ

نسخهٔ آزمایشی همان برنامهٔ مستقل `blog/` از شاخهٔ `stage` در `https://blog-stage.hmghadam.app` اجرا می‌شود. مسیرهای `/`، `/blog`، `/blog/[slug]`، `/pages/[slug]` و `/admin` با وبلاگ تولید یکسان‌اند؛ داده و ورود مدیر مستقل‌اند. `stage.hmghadam.app` همچنان محیط آزمایشی برنامهٔ رویدادهاست و مسیر `/blog` آن به مجلهٔ قدیمی همان برنامه تعلق دارد. وجود سورس `blog/` در شاخهٔ `stage` به‌تنهایی آن را در سرویس رویدادها منتشر نمی‌کند.

| مورد | مقدار وبلاگ آزمایشی |
| --- | --- |
| Compose و نام پروژه | `blog/compose.stage.yaml` / `hmghadam-blog-stage` |
| volume پایدار | `hmghadam-blog-stage_blog-data` |
| env مستقل پیشنهادی | `/opt/hmghadam-blog-stage/shared/.env.stage` |
| backend و سلامت داخلی | `127.0.0.1:9190` / `http://127.0.0.1:9190/api/health` |
| Nginx و گواهی مستقل | `blog/nginx.stage.conf` / `blog-stage.hmghadam.app` |
| image پیش‌فرض | `hamghadam-blog-stage:local`؛ برای انتشار، برچسب دقیق نسخه را تنظیم کنید |

### آماده‌سازی DNS، HTTPS و ورود

رکورد A دامنهٔ `blog-stage.hmghadam.app` باید به سرور وب اشاره کند؛ AAAA فقط در صورت دسترسی واقعی همان سرور با IPv6 تنظیم شود. پورت‌های عمومی 80 و 443 باید برای HTTP challenge و HTTPS باز باشند؛ پورت 9190 فقط روی loopback می‌ماند. ابتدا فقط بلوک HTTP از [پیکربندی آزمایشی](../blog/nginx.stage.conf) را در یک vhost تازه نصب و پوشهٔ `/var/www/letsencrypt` را آماده کنید. پس از `nginx -t` و reload، گواهی همین نام را با Certbot و webroot بگیرید:

```sh
certbot certonly --webroot -w /var/www/letsencrypt -d blog-stage.hmghadam.app
```

سپس فایل کامل Nginx را فعال کنید و دوباره فقط پس از موفقیت `nginx -t` سرویس را reload کنید. vhostها و گواهی‌های `hmghadam.app`، `web.hmghadam.app` و `stage.hmghadam.app` حفظ شوند. تمدید خودکار گواهی و hook اجرای `nginx -t` و reload بعد از تمدید نیز لازم است.

فایل [نمونهٔ env](../blog/.env.stage.example) را به مسیر مستقل جدول کپی و مالکیت root و مجوز `0600` را تنظیم کنید. با `npm --prefix blog run password` برای این محیط رمز و هش تازه بسازید؛ هش خام را داخل کوتیشن تکی قرار دهید. از رمز، هش، env، پایگاه SQLite، نشست یا volume تولید کپی نکنید. محیط تازه با محتوای اولیهٔ برنامه و بدون مقاله آغاز می‌شود؛ محتوای آزمایشی را در مدیر همین دامنه بسازید. Compose مبدأ canonical و CSRF را به دامنهٔ آزمایشی و مسیر داده را به `/data` محدود می‌کند. تنظیم لینک ورود به برنامه در مدیر آزمایشی می‌تواند به `https://stage.hmghadam.app` اشاره کند.

برای مقایسهٔ طراحی، می‌توان فقط متن و رسانهٔ مقاله‌ای را که هم‌اکنون در سایت عمومی منتشر شده است، به‌صورت رکورد تازه در پایگاه آزمایشی وارد کرد؛ پایگاه یا نشست تولید منتقل نمی‌شود. در نصب اولیه، مقالهٔ عمومی `hmghadam` و تصویرش به همین روش وارد شدند؛ شناسهٔ رکورد آزمایشی مستقل است، `noIndex` فعال است و پیوند برنامه به `stage.hmghadam.app` می‌رود. اعتبارنامهٔ مستقل مدیر در فایل محلی نادیده‌گرفته‌شدهٔ `.env.blog-stage-access` با مجوز `0600` نگهداری می‌شود؛ این فایل نباید وارد Git یا image شود.

Nginx روی همهٔ پاسخ‌ها `X-Robots-Tag: noindex, nofollow, noarchive` و `Cache-Control: no-store` می‌دهد و `/robots.txt` را با `Disallow: /` پاسخ می‌دهد. کش پراکسی غیرفعال است و هدرهای اعتماد پراکسی توسط Nginx بازنویسی می‌شوند. این تنظیم‌ها مانع ایندکس و کش می‌شوند، اما جای احراز هویت یا کنترل دسترسی عمومی را نمی‌گیرند؛ اطلاعات خصوصی را در این محیط منتشر نکنید.

### اجرای Compose برای راه‌اندازی اولیه

سورس نسخهٔ بررسی‌شدهٔ `stage` را در پوشهٔ انتشار مستقل آماده کنید و فرمان‌ها را از ریشهٔ همان سورس اجرا کنید. فایل env بیرون از پوشهٔ انتشار باقی بماند. نام پروژه و volume در همهٔ انتشارها ثابت‌اند؛ Compose آزمایشی را به Compose تولید اضافه یا با آن merge نکنید.

```sh
export BLOG_ENV_FILE=/opt/hmghadam-blog-stage/shared/.env.stage
export BLOG_IMAGE=hamghadam-blog-stage:REPLACE_WITH_CHECKED_REVISION
docker compose -f blog/compose.stage.yaml --project-name hmghadam-blog-stage config --quiet
docker compose -f blog/compose.stage.yaml --project-name hmghadam-blog-stage build blog
docker compose -f blog/compose.stage.yaml --project-name hmghadam-blog-stage up -d --no-build blog
docker compose -f blog/compose.stage.yaml --project-name hmghadam-blog-stage ps
curl --fail http://127.0.0.1:9190/api/health
curl --fail https://blog-stage.hmghadam.app/api/health
curl --fail https://blog-stage.hmghadam.app/robots.txt
curl --head --fail https://blog-stage.hmghadam.app/blog
```

برای ارتقای محیط دارای داده، ابتدا image جاری را با برچسب rollback حفظ و پس از ساخت image جدید، پیش از `up` از دادهٔ آزمایشی پشتیبان سازگار بگیرید. فرمان‌های بخش پشتیبان با `blog/compose.stage.yaml`، پروژهٔ `hmghadam-blog-stage` و مسیر جداگانهٔ `/var/backups/hmghadam-blog-stage/snapshots` اجرا می‌شوند؛ SQLite و رسانهٔ آزمایشی با هم نگهداری و بازیابی شوند. برای بازگشت کد، `BLOG_IMAGE` را به image قبلی همین محیط برگردانید و `up -d --no-build` بزنید. env و volume را نگه دارید و از `down --volumes` برای ارتقا استفاده نکنید.

پس از انتشار، صفحهٔ اصلی، فهرست، یک مقالهٔ منتشرشدهٔ آزمایشی و تصویرش، `/admin/login`، ذخیره و پیش‌نمایش، CSS و قلم، canonical دامنهٔ آزمایشی، هدرهای noindex/no-store و 404 واقعی را بررسی کنید. سلامت وبلاگ تولید و هر دو محیط برنامهٔ رویدادها را نیز کنترل کنید. نبود مقاله در volume تازه، برای `/blog/[slug]` پاسخ 404 طبیعی دارد و به معنی نبود مسیر در build نیست.

### انتشار خودکار وبلاگ

پس از موفقیت آزمون‌ها و ساخت image در [گردش کار وبلاگ](../.github/workflows/blog.yml)، تغییرات وبلاگ روی `stage` در کانتینر آزمایشی و روی `main` در [وبلاگ عمومی](https://hmghadam.app) منتشر می‌شوند. اجرای PR فقط اعتبارسنجی است. اجرای دوبارهٔ workflow روی شاخهٔ مقصد نیز همین بررسی‌ها را انجام می‌دهد.

راه‌اندازی یک‌باره روی میزبان دارای هر دو وبلاگ، با root و از checkout بازبینی‌شده انجام می‌شود:

```sh
apt-get install --no-install-recommends skopeo
sh blog/deploy/install.sh
```

این فرمان کنترل‌گر، Compose مورد اعتماد میزبان و مجوز محدود `deploy-blog <sha> <artifact-id>` را برای دو حساب موجود نصب می‌کند. هر کلید CI فقط وبلاگ همان محیط را کنترل می‌کند. هنگام تغییر کنترل‌گر، درگاه SSH یا Compose اجرایی، نصب را پس از بازبینی تکرار کنید. تنظیم DNS و گواهی دامنهٔ آزمایشی در بخش بالا آمده است.

کنترل‌گر سورس شاخهٔ مقصد را با commit درخواست‌شده تطبیق می‌دهد، image ساخته‌شده و آزموده‌شدهٔ همان اجرای GitHub Actions را از SSH دریافت می‌کند، صحت آن را با SHA-256 ثبت‌شدهٔ GitHub می‌سنجد و لندینگ استاتیک را آماده می‌کند و سپس نوشتن روی SQLite و رسانه را برای تهیهٔ پشتیبان متوقف می‌کند. پشتیبان‌های بررسی‌شده در `/var/backups/hmghadam-blog/snapshots` و `/var/backups/hmghadam-blog-stage/snapshots` نگهداری می‌شوند. خطا هنگام راه‌اندازی یا بررسی سلامت، image و پیوند لندینگ قبلی را بازمی‌گرداند. پاسخ `/api/health` نسخهٔ منتشرشده را در `revision` دارد. کنترل‌گر هر محیط سلامت و آرشیو مجله را هم روی پورت داخلی (9190 آزمایشی و 9090 تولید) و هم روی دامنهٔ HTTPS همان محیط بررسی می‌کند. runner نیز نسخهٔ منتشرشده را از همان دامنه می‌خواند.
