# Antigravity Persian RTL & Vazirmatn Font | راست‌چین فارسی و مدیریت هوشمند متن دوزبانه برای آنتی‌گرویتی

[![Download Windows EXE](https://img.shields.io/badge/Windows-EXE%20Installer-0078D6?style=flat-square&logo=windows&logoColor=white)](https://github.com/ArminXYus/antigravity-persian-rtl/releases/latest/download/AntigravityPersianRTL.exe)
[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg?style=flat-square)](./LICENSE)
[![Node.js 18+](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Go 1.24+](https://img.shields.io/badge/Go-1.24%2B-00ADD8?style=flat-square&logo=go&logoColor=white)](https://go.dev/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-0284c7?style=flat-square)](./package.json)

**Complete Persian / Farsi & Arabic Right-to-Left (RTL), Vazirmatn typography, and Smart Bidirectional (`LRI` / `PDI`) engine for Google Antigravity Desktop (v2.37 – v2.43+) and Antigravity IDE.**

<div dir="rtl">

یک موتور کامل **راست‌چین‌سازی (RTL)**، **فونت استاندارد وزیرمتن (Vazirmatn)** و **ایزوله‌سازی هوشمند متن دوزبانه (Smart Bidi)** برای هر دو نسخه **Google Antigravity Desktop** (`app.asar`) و **Antigravity IDE** (`resources/app/out`)؛ بهینه‌شده برای رفع کامل به‌هم‌ریختگی متون فارسی در ترکیب با کد، ترمینال، جدول‌های مارک‌داون، هشدارهای گیت‌هاب، حباب پیام کاربر و رابط کاربری.

---

## ویژگی‌ها و قابلیت‌های کلیدی (Features)

- **پشتیبانی از نسخه‌های جدید Antigravity (v2.37 تا v2.43+ و IDE):** شناسایی خودکار ساختار جدید `loadHubWindowUrl` و ساختار کلاسیک `loadURL` در `app.asar` و پچ کامل هر دو نسخه Desktop و IDE.
- **فونت وزیرمتن (Vazirmatn) روی چت و کل رابط کاربری (UI):**
  - اعمال خودکار فونت **Vazirmatn** روی تمام متون فارسی در چت و رابط کاربری (سایدبار، تب‌ها، دکمه‌ها، منوها، کادر ورودی و `placeholder`ها) بدون دست زدن به فونت متون انگلیسی، کدها و آیکون‌ها.
  - محدودسازی دقیق `unicode-range` به کاراکترهای فارسی/عربی و نیم‌فاصله (`U+200C-200F`) برای جلوگیری از شکستن کلماتی مثل «می‌شود» و «راست‌چین».
- **راست‌چین شدن حباب پیام کاربر و نوار ابزار زیر آن:** انتقال خودکار حباب پیام فارسی کاربر و ردیف زمان/کپی/بازگشت به لبه **راست** ستون مکالمه.
- **اصلاح کامل جدول‌ها و هشدارهای مارک‌داون (`.md-table-bleed` / Alert Blocks):**
  - جلوگیری از بیرون‌زدگی جدول‌های فارسی به سمت چپ صفحه و تراز دقیق لبه راست جدول با ستون متن (با اسکرول افقی داخلی تمیز برای جدول‌های عریض).
  - راست‌چین شدن تیترهای هشدار گیت‌هاب (`NOTE`، `TIP`، `IMPORTANT`، `WARNING`، `CAUTION`) کنار خط عمودی راست داخل نقل‌قول‌های فارسی.
- **ادغام تمیز با منوی Settings (بدون دکمه مزاحم):** حذف دکمه شناور پایین-چپ در نسخه Desktop و افزودن مستقیم دکمه **«⇄ راست‌چین فارسی»** به داخل صفحه و منوی **Settings** (همراه با کلید میانبر `Alt+P`).
- **موتور هوشمند دوزبانه (`LRI` / `PDI`):**
  - ترتیب صحیح عبارات فنی مثل `C++`، `C#`، `.NET 8`، `foo(a, b)`، `Array<string>`، فلگ‌های `--save-dev`، اعداد علامت‌دار (`-5`، `-12.5%`)، ارز (`$100`)، تاریخ (`2026-12-23`، `۱۴۰۵/۱۰/۰۲`)، مسیرها (`C:\Users\...`) و پرانتزهای تودرتو.
  - پاک‌سازی خودکار کاراکترهای نامرئی Bidi هنگام **Copy / Paste**.
- **حفظ بخش‌های LTR و ثبات کادر تایپ:** بلوک‌های کد، ویرایشگر `Monaco`، ترمینال (`xterm`)، نمودارهای `Mermaid` و فرمول‌های `KaTeX` (با اسکرول افقی تمیز) کاملاً چپ‌چین می‌مانند؛ پشتیبانی هوشمند از بلوک‌های `markdown`/`plaintext` فارسی و پایداری کامل در کادر تایپ `Lexical` و چیپ‌های `@mention`.
- **نصب‌کننده رنگی و بدون وابستگی:** بدون نیاز به `npm install`، همراه با بررسی هش بلوکی `SHA-256` روی `app.asar`، حفظ فایل‌های `unpacked` و پاک‌سازی پچ‌های قدیمی.

---

## نصب سریع (Quick Install)

### روش ۱: فایل اجرایی آماده ویندوز (`AntigravityPersianRTL.exe`) — پیشنهادی

1. آخرین نسخه را از صفحه **Releases** دانلود کنید:
   - **[دانلود مستقیم AntigravityPersianRTL.exe](https://github.com/ArminXYus/antigravity-persian-rtl/releases/latest/download/AntigravityPersianRTL.exe)**
2. فایل `AntigravityPersianRTL.exe` را اجرا کنید.
3. عدد `1` (`Install / Update Persian RTL`) را بزنید و **Enter** فشار دهید.
4. اگر Antigravity در پس‌زمینه باز باشد، با زدن `y` به‌صورت خودکار بسته می‌شود، پچ با فونت **Vazirmatn** نصب می‌شود و در پایان می‌توانید با `y` دوباره برنامه را باز کنید.

### روش ۲: اجرا از سورس با Node.js (برای توسعه یا آپدیت سریع)

<div dir="ltr">

```powershell
git clone https://github.com/ArminXYus/antigravity-persian-rtl.git
cd antigravity-persian-rtl
```

</div>

فایل `apply.cmd` را اجرا کنید و گزینه `1` را انتخاب کنید، یا مستقیماً از خط فرمان استفاده کنید:

<div dir="ltr">

```powershell
# بررسی وضعیت فعلی Antigravity
node patcher.mjs status

# نصب روی Antigravity Desktop و IDE (ابتدا برنامه را ببندید یا از apply.cmd استفاده کنید)
node patcher.mjs install

# نصب فقط روی یکی از نسخه‌ها
node patcher.mjs install --target desktop
node patcher.mjs install --target ide
```

</div>

### روش ۳: ساخت فایل EXE از سورس (با Go 1.24+)

<div dir="ltr">

```powershell
npm test
go test -v ./...
go build -trimpath -ldflags="-s -w" -o dist/AntigravityPersianRTL.exe .
```

</div>

---

## کلیدهای میانبر و تنظیمات داخل برنامه

| کلید میانبر / مسیر | عملکرد |
| :--- | :--- |
| `Alt + R` | روشن / خاموش کردن آنی راست‌چین فارسی |
| `Alt + P` | باز / بسته کردن مستقیم پنل تنظیمات فارسی |
| داخل منوی **Settings** | دکمه **«⇄ راست‌چین فارسی»** در سایدبار/محتوای Settings (در IDE داخل Status Bar پایین) |

تمام تنظیمات (حالت `راست‌چین کامل` یا `هوشمند دوزبانه`، ایزوله‌سازی Bidi، نام فونت دلخواه، فاصله خطوط و اندازه فونت) به‌صورت خودکار در فایل `~/.ag-persian-rtl.json` ذخیره می‌شوند و حتی پس از آپدیت Antigravity باقی می‌مانند.

---

## به‌روزرسانی پس از آپدیت Antigravity و حذف (Uninstall)

- **پس از آپدیت رسمی Antigravity:** فایل `app.asar` توسط آپدیتر برنامه جایگزین می‌شود؛ کافی است دوباره `AntigravityPersianRTL.exe` یا `apply.cmd` را اجرا کرده و گزینه `1` را بزنید.
- **بازگشت به حالت کارخانه‌ای:** گزینه `2` (`Uninstall & Restore Original`) را در برنامه انتخاب کنید یا دستور زیر را اجرا کنید:

<div dir="ltr">

```powershell
node patcher.mjs uninstall
```

</div>

---

## ساختار پروژه (Project Structure)

<div dir="ltr">

```text
antigravity-persian-rtl/
├── assets/
│   └── Vazirmatn-Variable.woff2   # Embedded Persian variable font (subset via unicode-range)
├── engine/
│   ├── package.json               # CommonJS marker for rtl-core.js
│   └── rtl-core.js                # Runtime RTL, Smart Bidi (LRI/PDI), UI & Table/Alert engine
├── lib/
│   └── asar.js                    # Pure Node.js ASAR reader, patcher & SHA-256 verifier
├── test/
│   ├── bidi.test.mjs              # Automated Bidi, CSS, ASAR & dry-run patch tests
│   └── preview.html               # Interactive browser test page
├── apply.cmd                      # Windows interactive launcher
├── main.go                        # Standalone Go Windows EXE installer with embedded assets
├── main_test.go                   # Go ASAR & dry-run patch tests
├── vt_windows.go / vt_other.go    # Windows Virtual Terminal ANSI color support
├── patcher.mjs                    # Node.js CLI installer / uninstaller / status tool
├── go.mod
├── package.json
└── LICENSE                        # MITNC-1.0 + Preserved Upstream MIT Notice
```

</div>

---

## لایسنس و منابع (License & Credits)

- تغییرات و توسعه این نسخه تحت لایسنس **[MIT + NO CLAUDE License (`MITNC-1.0`)](./LICENSE)** منتشر شده است (`SPDX-License-Identifier: LicenseRef-MITNC-1.0`).
- پایه اولیه پروژه بر اساس [Kolandone/antigravity-persian-rtl](https://github.com/Kolandone/antigravity-persian-rtl) (با حفظ کامل کپی‌رایت اصلی **MIT** در فایل [LICENSE](./LICENSE)) و با الهام از راهکارهای سازگاری در پروژه‌های جامعه‌ی فارسی‌زبان (`mmnaderi/antigravity-rtl` و `Foshati/rtl-agents`) تکمیل شده است.
- فونت فارسی پیش‌فرض پروژه از فونت آزاد **[Vazirmatn](https://github.com/rastikerdar/vazirmatn)** استفاده می‌کند.

---

## به یاد صابر راستی‌کردار 🕯️

این پروژه تقدیم به یاد و نام **صابر راستی‌کردار** (خالق فونت‌های آزاد و ماندگاری همچون وزیرمتن، شبنم، صمیم، ساحل و گندم) که تایپوگرافی فارسی را در وب و پلتفرم‌های دیجیتال زیبا کرد. روحش شاد و یادش گرامی.

</div>

<div dir="ltr">

### In Memory of Saber Rastikerdar 🕯️

This project is dedicated to the memory of **[Saber Rastikerdar](https://github.com/rastikerdar/)** (the creator of beautiful libre fonts like **[Vazirmatn](https://github.com/rastikerdar/vazirmatn)**, Shabnam, Samim, Sahel, and Gandom), who beautified Persian typography across the web and digital platforms. May he rest in peace.

- **Vazirmatn Font:** https://github.com/rastikerdar/vazirmatn
- **Saber Rastikerdar on GitHub:** https://github.com/rastikerdar/

</div>

---

<details>
<summary>English Summary & SEO Keywords (Antigravity Persian / Farsi / Arabic RTL)</summary>

**Antigravity Persian RTL** fixes Persian, Farsi, and Arabic Right-to-Left (RTL) text direction, mixed Bidirectional (Bidi) English/code/number isolation, user message bubble alignment, Markdown tables (`.md-table-bleed`), GitHub alerts (`NOTE`, `TIP`, `IMPORTANT`, `WARNING`, `CAUTION`), KaTeX math horizontal scrolling, and Vazirmatn typography across **Google Antigravity Desktop** (`app.asar`) and **Antigravity IDE** on Windows.

**Keywords:** `google antigravity persian rtl`, `antigravity rtl`, `antigravity farsi`, `antigravity vazirmatn font`, `antigravity desktop persian`, `antigravity ide rtl`, `antigravity bidi fix`, `راست چین فارسی آنتی گرویتی`, `فونت وزیرمتن آنتی گرویتی`, `راستچین کردن antigravity`, `مشکل جدول فارسی antigravity`.

</details>
