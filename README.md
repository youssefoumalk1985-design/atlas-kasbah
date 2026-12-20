# 🏰 قصبة الأطلس — Atlas Kasbah

[![Play online](https://img.shields.io/badge/🎮_العب_مباشرة-atlas--kasbah.pages.dev-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)](https://atlas-kasbah.pages.dev)
[![APK](https://img.shields.io/badge/📱_Android_APK-v1.4.2-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://github.com/youssefoumalk1985-design/atlas-kasbah/releases/latest/download/atlas-kasbah.apk)
[![GitHub](https://img.shields.io/badge/GitHub-youssefoumalk1985--design-181717?style=for-the-badge&logo=github)](https://github.com/youssefoumalk1985-design)

**لعبة رعب نفسية مغربية من تطوير [Youssef Oumalk](https://github.com/youssefoumalk1985-design)** — في قلب جبال الأطلس الكبير، قصبة مهجورة، باب تسد موراك، وهمسات كتحذرك: «ارجع… المخطوط ماشي ديالك». جمع 7 صفحات ديال المخطوط وحل ألغاز القصبة قبل الفجر باش تخرج.

*Moroccan first-person psychological horror by **Youssef Oumalk**. Deep in the High Atlas, an abandoned kasbah, a gate closed behind you, and whispers warning you back. Collect the 7 manuscript pages and solve the kasbah's puzzles before dawn to escape.*

*Horreur psychologique marocaine à la première personne, par **Youssef Oumalk**. Au cœur du Haut Atlas, une kasbah abandonnée, une porte refermée derrière vous, et des murmures qui vous avertissent. Rassemblez les 7 pages du manuscrit et résolvez les énigmes avant l'aube.*

![قصبة الأطلس](public/launcher-bg.webp)

## 🎮 العب / Play / Jouer

- 🌐 **مباشرة في المتصفح:** https://atlas-kasbah.pages.dev
- 📱 **Android APK (خدام بلا إنترنت):** https://github.com/youssefoumalk1985-design/atlas-kasbah/releases/latest/download/atlas-kasbah.apk
- 💻 **الكود:** https://github.com/youssefoumalk1985-design/atlas-kasbah

## ✨ المميزات / Features

- 🎙️ **راوي صوتي في البداية** كيشرح القصة بالعربية (دارجة) والفرنسية والإنجليزية، مع ترجمة مكتوبة وزر تخطي
- 🧩 6 فصول وألغاز: الزليج والدقات، المرايا والضوء، الساعة القديمة 03:15، السرداب، وقبل الفجر
- 📜 7 صفحات مخطوط، بطارية مصباح، حفظ ومتابعة تلقائي
- 🎧 رعب بالصوت: همسات بالدارجة مترجمة، رياح، خطوات، صرير أبواب، نبض قلب — بلا وحش ظاهر
- 🌙 جرافيك 3D: خامات PBR حقيقية، غبار في ضوء المصباح، أشعة قمر، ضباب، ظلال ناعمة
- ⚙️ جودة عادية / عالية / Full HD، ودقة تتأقلم مع قوة التليفون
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

Three.js · postprocessing (bloom, SMAA/FXAA, god rays, film grain) · N8AO · Rapier physics · three-mesh-bvh · simplex-noise · nipplejs · Howler.js · Capacitor config · Vite. Babylon.js, glTF Transform and meshoptimizer are installed for the asset pipeline (`tools/optimize-assets.mjs`).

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

Cloudflare Pages build settings: build command `npm ci && ./tools/restore-assets.sh && npm run build`, output directory `dist`.

## 🙏 الشكر والتراخيص / Credits

- نماذج وخامات PBR حقيقية CC0 من [Poly Haven](https://polyhaven.com): Clay Plaster (الحيطان)، Oak Wood Planks (الأبواب)، Brown Mud Dry (الأرض)، ونماذج wooden_lantern_01 وwooden_table_02 وceramic_vase_01 — رخصة CC0. صورة القائمة مولّدة بالذكاء الاصطناعي.
- أفكار جرافيك مستلهمة من cktang88/3d-fps وHuberyLL/ponlai (MIT) — بلا نسخ كود ولا أصول.
- Three.js + RoomEnvironment وpostprocessing وn8ao (MIT/Zlib)، Howler.js (MIT). أفكار شيدر (fresnel/fog) مستلهمة من GDQuest Godot Shaders (MIT) ومعاد تنفيذها في GLSL. طريقة التحقق بالصور مستلهمة من HKUDS/Game-Anything (MIT) بلا تشغيل أدواته. Kenney (CC0) قيّم وما تستعملش حيث أسلوبه كرتوني. أيقونة اللعبة مولّدة بالذكاء الاصطناعي.
- كل الأصول الأخرى أصلية وإجرائية، والصوت الراوي مولّد آليا.

## 👨‍💻 مشاريع أخرى / Other projects by Youssef Oumalk

- 🏨 Hotels Marrakech: https://github.com/youssefoumalk1985-design/Youtech
- 🧭 Atlas GPS: https://github.com/youssefoumalk1985-design/atlas-gps

---

**Youssef Oumalk** · مراكش، المغرب 🇲🇦 · v1.4.2
