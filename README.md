# قارئ — Qari 📖

تطبيق ويب لقراءة الكتب: عربي أولًا، يشتغل من المتصفح، بدون سيرفر، وبياناتك على جهازك. المزامنة اختيارية: لو شغّلتها بيترفع كل شيء (الكتب والملاحظات والصور) لريبو GitHub خاص باختيارك، ومسح حاجة من قارئ مش بيمسح النسخ القديمة من تاريخ الريبو.

## التشغيل
أي واحدة من دول:
1. **الأسهل**: دوس مرتين على `index.html` (لازم تفك الـ zip الأول، متفتحوش من جوه الـ zip). v1.0.1 بيشتغل من غير سيرفر.
   أو دوس على `start.bat` (لو Python متسطّب) عشان يشغّل سيرفر محلي ويفتح المتصفح.
2. **سيرفر محلي** (يفعّل وضع الأوفلاين بالكامل):
   ```bash
   cd qari-app && python3 -m http.server 8080
   # ثم افتح http://localhost:8080
   ```

## الاستخدام
- **أضف كتاب** ← من جهازك (EPUB / PDF / TXT) أو ابحث أونلاين بالعنوان/ISBN (من Open Library).
- اضغط على الكتاب ← **ابدأ القراءة**. مكانك بيتحفظ تلقائيًا.
- في القارئ: السهمان للتقليب، ⚙ للثيم والخط، 🔊 للقراءة الصوتية، 🖊 للهايلايتس.
- حدّد أي جملة → هايلايت بلون، أو ملاحظة، أو قاموس/ترجمة.
- **إحصائياتي**: أهداف السنة والشهر، أيام القراءة المتواصلة، الأوسمة، والملخص السنوي.
- **اكتشف**: ترشيحات حسب تقييماتك، قوائم جوائز Hugo/Nebula/Booker، وبحث بالمزاج.
- **المجتمع**: تقييماتك ومراجعاتك، وتعليقات فصول للقراءة المشتركة مع صاحبك (تصدير/استيراد ودمج).
- **الإعدادات**: لغة الواجهة، الثيم، تصدير/استيراد كل بياناتك (JSON).

## الميزات (20 + إضافات v1.1)
قارئ EPUB/PDF/TXT بصفحات أو تمرير · 3 ثيمات وتحكم في الخط والمسافات · دعم عربي RTL كامل · حفظ تلقائي لمكان القراءة · هايلايتس وملاحظات مع تصدير Markdown · قاموس وترجمة بالضغط على الكلمة · قراءة صوتية عربي/إنجليزي · رفوف جاهزة ومخصصة · بحث ISBN/عنوان بأغلفة تلقائية · تتبع التقدم · هدف سنوي وشهري · streak وأوسمة · مؤقت جلسات وإحصائيات · ملخص سنوي بالرسوم · ترشيحات حسب الذوق · قوائم جوائز · بحث بالمزاج · تقييمات ومراجعات · قراءة مشتركة بتعليقات فصول · أوفلاين كامل بعد أول فتح.

## ملاحظات صادقة
- المزامنة بين الأجهزة والمتابعة الحقيقية للأصدقاء بتحتاج باك إند — البديل الحالي: تصدير/استيراد JSON يدمج البيانات.
- القاموس الإنجليزي وبحث الأغلفة بيحتاجوا نت.
- القراءة الصوتية بتعتمد على الأصوات المثبتة في متصفحك/جهازك.

## للمطور
بدون خطوة بناء. HTML + CSS + ES Modules خالصة. المكتبات مضمّنة في `js/vendor/`. البيانات: localStorage (الحالة) + IndexedDB (ملفات الكتب). شوف `docs/PROJECT_CONTEXT.md` و`docs/PLAN.md`.


## v1.0.1
- إصلاح: النسخة الأولى كانت بتفتح صفحة فاضية بالدبل كليك (file://) لأن Chrome بيمنع ES modules. دلوقتي السكريبتات متجمعة في ملف واحد (js/app.bundle.js)، والكود الأصلي في src/.
- إضافة start.bat.


## v1.1.0
- **خطوط القراءة**: 14 خط للاختيار (أميري، نوتو نسخ، شهرزاد، لطيف، مركزي، المسيري، القاهرة، تجوال، المرعي، نوتو كوفي، Lora، جورجيا…) من الإعدادات أو من ⚙ جوه القارئ، مع معاينة فورية. كلها مضمّنة وبتشتغل أوفلاين، على TXT وEPUB.
- **صفحة الكتاب (زي IMDb)**: غلاف وخلفية، تقييم Open Library (وGoogle Books لو متاح)، تصنيفات، نبذة، أول جملة، تفاصيل (صفحات، إصدارات، ناشر، لغات، ISBN)، نبذة عن المؤلف، "كمان للمؤلف" و"كتب مشابهة". بتفتح من أي نتيجة بحث أو ترشيح، وبتتخزن محليًا فتفتح أوفلاين بعد أول مرة.
- **المفضلة**: زرار ❤ في صفحة الكتاب، وفلتر في المكتبة + بحث.
- **القوائم**: تبويب "القوائم": قوائم قراءة مخصصة (اسم ووصف، إضافة/حذف/ترتيب، فرز، نسخ كنص) + قوائم تلقائية (المفضلة، بقرا، عايز أقرا، قرايتهم).
- **التعليقات**: تعليق على أي كتاب أو فصل مباشرة من صفحته، مع تعديل وحذف. التصدير/الاستيراد بيدمج القوائم والمفضلة كمان.
- ملاحظة: Goodreads وAmazon مفيهمش API عام؛ المصدر Open Library (ومعاه Google Books اختياريًا: لو تقييمات جوجل مش ظاهرة، حط مفتاح API مجاني في الإعدادات). Hardcover محتاج مفتاح فمش مضاف.
- للمطور: `node build.mjs` (بعد `npm i esbuild`) بيعيد بناء js/app.bundle.js من src/.

## v1.1.1
- زرار "ابدأ القراءة" و 📎 على كل كتاب في القوائم وصفحة الكتاب: اختار ملف الكتاب (EPUB/PDF/TXT) من جهازك وبعدها اقرأ منه.
- ملف قاعدة بيانات (.qari): الإعدادات ← "ملف قاعدة البيانات" ← إنشاء. فيه كل حاجة (المكتبة وملفات الكتب والقوائم والمفضلة والتعليقات والهايلايتس والتقدم والإعدادات) وبيتحدث تلقائيًا. بعد إعادة فتح المتصفح اضغط 💾⚠ فوق مرة واحدة لتفعيل الحفظ. للاسترجاع على جهاز/متصفح جديد: "فتح ملف موجود". محتاج كروم/إيدج. بدونه استخدم "نسخة احتياطية".
- أغلفة أوضح (عالية الدقة، تحميل كسول، بدائل). أفضل القوائم في اكتشف (Open Library أو Google Books) مع "عرض المزيد"، جوائز كاملة من Wikidata، واستيراد Goodreads CSV من تبويب القوائم. شبكة أكثف.

## v1.1.2
- Discover top lists are now a category tree: Fiction / Non-fiction / Other, with genres and sub-genres under each (e.g. Fiction > Science fiction > Dystopian).
- Fiction categories return novels only (subject must be Fiction, criticism/non-fiction excluded). Non-fiction excludes fiction. Works with Open Library and Google Books (Google results filtered by category).
- The Google Books API key is saved in the .qari database file (it lives in settings) and now saves as you type.
- Categories follow Goodreads' genre names (Fiction/Non-fiction/Other). Goodreads has no public API; connect your data via Goodreads CSV export (Lists tab > import). Goodreads RSS is not usable from a browser page (no CORS headers, checked live), so it is not included.

## v1.1.3
- **ترتيب**: فرز بتاريخ الإصدار (الأحدث/الأقدم) وبالتقييم (الأعلى/الأقل) + الافتراضي، في المكتبة وصفحات القوائم ونتائج اكتشف (بحث، تصنيفات، جوائز، مزاج). الكتب بدون سنة/تقييم بتنزل الآخر في الاتجاهين.
- **بحث في اكتشف**: مربع بحث بالعنوان أو المؤلف أو التصنيف أو بحث عام (Open Library، مع عرض المزيد).
- **فلتر السنوات في التصنيفات**: اختار عقد معين (2020–2029 … قبل 1980) لأي قائمة تصنيف؛ بيتطبق في استعلام Open Library وبيترشح محليًا لنتائج Google Books. تغيير المصدر أو السنوات بيعيد تحميل القائمة المفتوحة.
- **إصلاح الضغط على الكتاب في اكتشف**: نتائج Google Books وWikidata (اللي ملهاش مفتاح Open Library) كانت بتتفتحش خالص. دلوقتي الضغط بيدوّر على الكتاب في Open Library بالعنوان والمؤلف ويفتح صفحته.
- **حذف من المكتبة**: زرار 🗑 على كل كتاب في المكتبة والرفوف، مع تأكيد قبل الحذف.
- **اكتشف أخف**: قسم المزاج بقى شرائح مدمجة، والترشيحات شريط أفقي بدل شبكة كبيرة.
- **صفحة الكتاب**: اسم المؤلف بقى لينك بيفتح كل كتبه في اكتشف. "كتب مشابهة" بتفضل ظاهرة (العنوان كان بيتخفي أحيانًا) وبترجع نتائج أكتر، وسنة النشر بتتحفظ مع الكتاب في المكتبة عشان الفرز.

## v1.1.4
- **إغلاق القوائم بالضغط بره**: أي قايمة أو نافذة منبثقة (إعدادات القارئ، قايمة الهايلايتس، القاموس، شريط التحديد، نافذة إضافة لقائمة، نافذة إضافة كتاب) بتقفل لما تضغط برّاها، حتى لو الضغط جوه صفحة الكتاب (EPUB).
- **اسم المؤلف**: بقى لينك في كل مكان (المكتبة، القوائم، اكتشف، صفحة الكتاب، الكتب المشابهة) ويفتح كل كتبه في اكتشف. البحث بيحدد المؤلف الأول بالضبط في Open Library (يشتغل مع الأسماء العربية والأسماء المتعددة) وبيعرض كتبه الأشهر الأول، حتى لو كنت في صفحة اكتشف بالفعل.
- **كتب مشابهة**: بقت بتظهر في كل صفحة كتاب (حتى الكتب اللي من ملفات). لو مفيش نتائج بالتصنيف بتجرب: كتب المؤلف، Google Books، عنوان مشابه، وأخيرًا أشهر الكتب، فمبتبقاش فاضية. وكمان "كمان للمؤلف" شغال حتى من غير بيانات Open Library كاملة.

## v1.2.0
- GitHub sync (Settings > Sync across devices): saves data.json (library, progress, notes, highlights, lists, settings) and book files to a PRIVATE repo (default `qari-data`) through the GitHub contents API. Token (fine-grained, Contents read/write on that repo only) is stored on the device only. Auto-pull on open/focus/every 90s, auto-push 12s after a change, "Sync now". Last write wins; a warning banner appears on conflict and the overwritten local copy can be downloaded. Google Books key and Open Library cache are not synced.
- Hosted on GitHub Pages: manifest + icons for Add to Home Screen.

## v1.3.0
- Reader top bar: new 📑 table of contents (EPUB nav, PDF outline, TXT chapter headings), 📱 phone layout and ▭ tablet layout presets (tap again to go back to auto). Auto layout picks phone/tablet/desktop from screen width.
- Page bar: the progress bar at the bottom is now a slider. Drag to jump to any page (EPUB shows page n / total once page numbers are ready, PDF and TXT show page numbers).

## v1.3.1
- 🖼 in the reader top bar: add your own image into an EPUB or TXT book. It goes after the selected text, or after the first paragraph on the current page. Optional caption, list with jump/delete, tap an image in the book to remove it. Images are shrunk to max 1600px, stored on the device, included in .qari backups and GitHub sync. Not supported for PDF.

## v1.3.2
- Library cards: 📖 Read button under each book opens the reader directly (asks for the file first if the book has none).
- Privacy wording: sync is optional and the text says what it uploads and that deleting in Qari does not erase earlier remote copies.

## v1.3.3
- Whole app adapts automatically to phone / tablet / desktop and portrait / landscape (phone: bottom tab bar, 2-column grid, bottom-sheet dialogs; tablet: wider grid and dialogs; desktop unchanged). Reader layout follows the same automatic rule, so the manual phone/tablet icons were removed.

## v1.3.4
- Images you add to a book are now resizable: every image in the 🖼 panel has a size slider (20–100% of the text column). The size is saved with the image, so it persists on the device and syncs to your other devices like the image itself.

## v1.3.5
- Fixed: tapping an image in a book no longer asks to delete it (and Cancel no longer removes it). Tapping does nothing now; delete only from the 🗑 button in the 🖼 panel.

## v1.3.6
- Update reliability: the app now fetches its code from the network first (cache only offline), refreshes itself when a new version is installed, and shows the version number at the top of Settings.

## v1.4.0
- Tapping an author name now opens an author page (bio, every book, and that author's series in order). Replaces the old Discover search jump that sometimes appeared to do nothing.
- Book pages show the series name, the book's position ("Book 2 of 5") and the other books in order; tapping one opens it.
- Source: Wikidata (free, works from a static site). Coverage is partial: popular series are good, Arabic and lesser-known books often have no series data, and some series have no book numbers (then ordered by year). Results are cached on the device for 7 days.

## v1.5.0
- Book pages have a "Search for this book" box with search links to Open Library, Goodreads, Project Gutenberg, Google Books, Internet Archive, Kobo and Amazon.
- Settings > Book search sites: add, edit or delete your own sites with a name and a URL format using {title}, {author} or {query}. Saved with your other settings and synced.


## v1.5.1
- Added Goodreads to the book-page search links. The search uses the book title and author, URL-encoded, and opens Goodreads results in a new tab.

## v1.5.4
- Library no longer lists finished books (they stay on the "Read" shelf in Shelves).
- Shelf titles are collapsible dropdowns; open/closed state is remembered.

## v1.5.5
- Read-aloud now has a voice picker in the reader's settings (gear icon): every voice the device offers, grouped by language, with natural/neural voices marked ★ and picked automatically.
- One voice is remembered per language, so an Arabic book and an English book can use different voices. Speed setting still applies to both.
- The book's language is worked out from the page text, so the right voice is chosen without asking.
- "Test" previews the chosen voice without starting the page loop.
- The voices themselves come from the device: Microsoft Edge on Windows has Microsoft's Natural voices (Salma/Shakir for Egyptian Arabic), Chrome usually exposes only the basic ones, and iPad Safari mostly has Majed for Arabic. The app says so when it finds no natural voice.

## v1.5.6
- The read-aloud voice picker now shows Arabic and English voices only (plus Automatic), hiding other languages.
- Clarified that Salma and Shakir natural Egyptian Arabic voices appear in Microsoft Edge on Windows, not Chrome; Chrome may show only Hoda.

## v1.6.14
- مكتبتي: خلصت now has two tabs — خلصت (books finished from now on) and خلصت قبل 26 (one-time archive of the books that were already finished, e.g. the Goodreads import). The migration runs once, is idempotent, and sync merges shelf/archive by per-book status timestamp so a stale device cannot undo it.
- Every book card in مكتبتي has a status selector (خلصت / عايز أقرا / بقرا حاليًا / ترجمات) to move the book between lists; choosing خلصت for an archived book puts it in the normal خلصت tab.

### v1.6.16
- Removed the translations shelf from My Library; its books moved to Currently reading, and stale sync/import data is converted instead of restoring the shelf.
- My Library always sorts each shelf by last read (most recent first; never-read books last by finished/added date).
- Delete icon on library cards now sits on the cover (24px, 40px tap target).
