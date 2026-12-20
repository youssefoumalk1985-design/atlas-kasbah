# 🏰 قصبة الأطلس — Atlas Kasbah

[![Play online](https://img.shields.io/badge/🎮_العب_مباشرة-atlas--kasbah.pages.dev-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)](https://atlas-kasbah.pages.dev)
[![APK](https://img.shields.io/badge/📱_Android_APK-v1.6.2-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://github.com/youssefoumalk1985-design/atlas-kasbah/releases/latest/download/atlas-kasbah.apk)
[![GitHub](https://img.shields.io/badge/GitHub-youssefoumalk1985--design-181717?style=for-the-badge&logo=github)](https://github.com/youssefoumalk1985-design)

**لعبة رعب نفسية مغربية من تطوير [Youssef Oumalk](https://github.com/youssefoumalk1985-design)** — في قلب جبال الأطلس الكبير، قصبة مهجورة، باب تسد موراك، وهمسات كتحذرك: «ارجع… المخطوط ماشي ديالك». كنز مخبي في الدوار والقصبة، 7 صفحات ديال خريطة الكنز، وجن كيحرس الصندوق وكيسولك قبل ما تديه. جمع الصفحات وحل الألغاز قبل الفجر.

*Moroccan first-person psychological horror by **Youssef Oumalk**. Deep in the High Atlas, an abandoned kasbah, a gate closed behind you, and whispers warning you back. A hidden treasure in the douar and kasbah, 7 treasure-map pages, and a jinn guarding the chest who questions you before you take it.*

*Horreur psychologique marocaine à la première personne, par **Youssef Oumalk**. Au cœur du Haut Atlas, une kasbah abandonnée, une porte refermée derrière vous, et des murmures qui vous avertissent. Rassemblez les 7 pages du manuscrit et résolvez les énigmes avant l'aube.*

![قصبة الأطلس](https://atlas-kasbah.pages.dev/launcher-bg.jpg)

| صفحة البرج المضوية | أشرف العساس والراديو | داخل الديور |
|---|---|---|
| ![Tower page](https://atlas-kasbah.pages.dev/screenshots/tower-page.jpg) | ![Achraf radio](https://atlas-kasbah.pages.dev/screenshots/achraf-radio.jpg) | ![House interior](https://atlas-kasbah.pages.dev/screenshots/house-interior-1.jpg) |

## 🎮 العب / Play / Jouer

- 🌐 **مباشرة في المتصفح:** https://atlas-kasbah.pages.dev
- 📱 **Android APK (خدام بلا إنترنت):** https://github.com/youssefoumalk1985-design/atlas-kasbah/releases/latest/download/atlas-kasbah.apk
- 💻 **الكود:** https://github.com/youssefoumalk1985-design/atlas-kasbah

## ✨ المميزات / Features

- 🎙️ **راوي صوتي في البداية** كيشرح قصة الكنز والجن بالعربية (دارجة) والفرنسية والإنجليزية، مع ترجمة مكتوبة وزر تخطي
- 💰 **الكنز والجن**: 7 صفحات خريطة، صندوق في السرداب، وجن كيخرج ليك وكيسولك 3 أسئلة — جاوب صحيح تدي الكنز
- 🏘️ **دوار كامل**: أزقة، ساحة، جامع، حقول ونخل، و**8 ديور** كل وحدة مفرشة بطريقتها (صالون مغربي، فراش، خزانة، كوزينة، تلفازة، دوش) والأبواب كتحل
- 🧩 6 فصول وألغاز: الزليج والدقات، المرايا والضوء، الساعة القديمة 03:15، السرداب، وقبل الفجر
- ✦ **علامة هدف ذهبية** + مسافة بالمتر تحت الهدف، باش ما تلفش
- 🔦 مصباح يدوي واقعي في اليد، كيطفى وكيشعل، وبطارية ما كتساليش دغيا
- 😴 **أشرف عساس القصبة** بالجلابة ناعس في الزقاق، كيهضر بصوت ملي تفيقو، وحداه **راديو كيبث Med Radio مباشرة** ملي تكون عندك إنترنت (صوت كيقوى ملي تقرب)، وبلا إنترنت محطة محلية محاكاة
- 🎧 رعب بالصوت: صراصير الليل في الحوز، همسات مترجمة، أبواب خشبية ثقيلة كتصرصر، تلفازة، نبض قلب — بلا ضجيج خشن
- 🌙 جرافيك 3D واقعي: خامات PBR، أرضية حجر، أبواب حديد وخشب، غبار في ضوء المصباح، أشعة قمر، ضباب
- ⚙️ جودة عادية / عالية / Full HD خفيفة على التليفون، ودقة تتأقلم مع القوة
- 🌍 العربية (افتراضية) / Français / English

## 🕹️ التحكم / Controls

| | |
|---|---|
| عصا التحكم يسار | المشي |
| سحب يمين الشاشة | النظر |
| زر **تفاعل** | جمع الصفحات، فتح الأبواب، حل الألغاز |
| زر **جري** | الجري |
| زر **⏸** | إيقاف: جودة، لغة، صوت، حفظ وخروج |

نصيحة: العب بالسماعات وفي الظلام 🎧

## 🛠️ التقنيات / Tech

Three.js · postprocessing (bloom, SMAA/FXAA, god rays, film grain) · N8AO · simplex-noise · Howler.js · Vite. Babylon.js, glTF Transform and meshoptimizer are installed for the asset pipeline (`tools/optimize-assets.mjs`).

## 🚀 التطوير / Development

```bash
npm install
./tools/restore-assets.sh   # binary assets are stored base64-encoded in assets-b64/
npm run dev
npm run build               # dist/
./android-app/build-apk.sh  # atlas-kasbah.apk (manual aapt2/javac/d8 pipeline)
```

النشر: كل push لـ`main` كينشر تلقائيا على Cloudflare Pages (https://atlas-kasbah.pages.dev) وكيبني APK جديد في GitHub Releases عبر GitHub Actions.

*Every push to `main` auto-deploys to Cloudflare Pages and builds a fresh APK release via GitHub Actions.*

Cloudflare Pages build settings: build command `npm ci && bash tools/restore-assets.sh && npm run build`, output directory `dist`.

## 🙏 الشكر والتراخيص / Credits

- نماذج وخامات PBR حقيقية CC0 من [Poly Haven](https://polyhaven.com): Clay Plaster (الحيطان)، Oak Wood Planks (الأبواب)، Brown Mud Dry (الأرض)، ونماذج wooden_lantern_01 وwooden_table_02 وceramic_vase_01 — رخصة CC0. صورة القائمة مولّدة بالذكاء الاصطناعي.
- أفكار جرافيك مستلهمة من cktang88/3d-fps وHuberyLL/ponlai (MIT) — بلا نسخ كود ولا أصول.
- Three.js + RoomEnvironment وpostprocessing وn8ao (MIT/Zlib)، Howler.js (MIT). أفكار شيدر (fresnel/fog) مستلهمة من GDQuest Godot Shaders (MIT) ومعاد تنفيذها في GLSL. طريقة التحقق بالصور مستلهمة من HKUDS/Game-Anything (MIT) بلا تشغيل أدواته. Kenney (CC0) قيّم وما تستعملش حيث أسلوبه كرتوني. أيقونة اللعبة مولّدة بالذكاء الاصطناعي.
- كل الأصول الأخرى أصلية وإجرائية، والصوت الراوي مولّد آليا.
- 📻 راديو أشرف: بث مباشر من [Med Radio](https://medradio.ma/) عبر البث العمومي ديالهم (تشغيل مباشر فقط، بلا تسجيل ولا إعادة توزيع). ملي ما كايناش إنترنت، محطة «راديو الأطلس» محاكاة أصلية.

## 👨‍💻 مشاريع أخرى / Other projects by Youssef Oumalk

- 🏨 Hotels Marrakech: https://github.com/youssefoumalk1985-design/Youtech
- 🧭 Atlas GPS: https://github.com/youssefoumalk1985-design/atlas-gps

---

**Youssef Oumalk** · مراكش، المغرب 🇲🇦 · v1.6.2
