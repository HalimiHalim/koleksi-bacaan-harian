# Himpunan Amalan Khazanah

Himpunan Bacaan dan Panduan Islam — a lightweight offline-installable PWA.

## V2 Mark 3 · Quran reader

The existing Quran navigation opens **Amalan Saya** (the existing daily checklist) and **114 Surah**. Select a surah for Arabic text and Malay translation in List View. Page View follows the 604 Madinah page boundaries and line groups, displaying Arabic only, with small verse numbers inside independently themed circular markers. Search, bookmarks, and the last reading place are saved locally under `uwa-quran-reader-v1`, separate from the existing checklist data.

The app shell and surah index are cached on installation; individual surahs and pages are cached as they are opened, so previously visited readings work offline. Open a new surah or page online at least once before relying on it offline. The page layout uses the bundled Noto Naskh Arabic font; line boundaries match the Madinah metadata, while printed glyph widths may differ. See [Quran sources and rights](quran/SOURCES.md) and the reproducible [data build script](tools/build_quran_data.py).

On phones, opening a surah enters a focused full-width reading screen with a back button to the surah list. Page View advances right-to-left: the next page control is on the left and the previous page control is on the right. The reader leaves the existing Quran hub and daily checklist layout unchanged.

Pages with fewer than 100 Arabic words use a compact page frame and natural word spacing. Page data replaces upstream font-only sajdah placeholders and decodes escaped Arabic characters; `tools/verify_quran_data.py` rejects raw placeholders and non-Arabic text in page words.

Run `python3 tools/verify_quran_data.py` to check chapter, ayah, page and marker integrity against the bundled Tanzil source. Pass the official QuranEnc `malay_basumayyah.sqlite` file as an optional argument to verify every Malay translation byte for byte.

## Settings, export and restore

Use the **gear icon → Tetapan** in the header. **Paparan → Tema aplikasi** retains all five themes and applies changes immediately. **Sandaran & Pemulihan** provides **Eksport data** and **Pulihkan data**; the previous backup controls in Isi have moved here.

Export downloads a dated JSON file of this browser's saved personal data. Save reading edits first. To restore, select an exported JSON file, review the confirmation, optionally use **Eksport data** to save current data, then choose **Ganti & pulihkan**. Restore replaces personal app data rather than merging. Close other app tabs during replacement. Successful restore reloads the app. Static readings, Quran datasets, fonts and unrelated browser storage are not replaced.

Both actions work offline after the updated app shell has been cached. Previously unopened Quran texts still require their normal first online visit. See [the version-1 schema, validation and recovery details](SETTINGS_BACKUP.md). Existing version-1 exports remain compatible when their supported data is valid; damaged or unsupported records are preserved by export but rejected by restore.

Run `node tools/verify_user_settings.cjs` and `node tools/verify_user_settings_restore.cjs` for model checks. Browser suites `verify_settings_browser.cjs`, `verify_settings_pwa.cjs` and `verify_settings_reader_regression.cjs` use Playwright and system Chrome, with their server URLs and evidence paths configurable through environment variables. PWA upgrade tests require a disposable baseline directory; never point `SETTINGS_UPGRADE_STAGE` at the live checkout.

## Structure

```text
index.html
manifest.webmanifest
service-worker.js
icons/
quran/
tools/
source/
```

## Local Testing

Service workers do not operate when `index.html` is opened directly with `file://`.
You can open `index.html` directly for a quick visual check, but PWA caching must be tested through `localhost`:

```bash
python3 -m http.server 8080
```

Then open:

```text
http://localhost:8080
```

## iPhone / iPad Installation

Open the deployed HTTPS URL in Safari, then:

```text
Share -> Add to Home Screen -> Add
```

## Android Installation

Open the deployed HTTPS URL in Chrome. When prompted, choose Install. If no prompt appears, use the browser menu and choose Add to Home screen or Install app.

## Offline Behaviour

After the first complete load over `https://` or `localhost`, the service worker caches the app shell. The app can then open and run offline using the cached files.

To test offline mode, load the app once through `localhost`, wait for the service worker to register, then reload with the network disabled.

## Refreshing Old Caches

If an installed app still shows an older build, open it while online, allow the update to download, then reload or close and reopen it. The service worker replaces older app caches automatically. Do not clear site data or localStorage to update the app: these hold saved checklists, ordering, custom readings, edits and preferences. Cache Storage updates leave these saved values intact.

## Vercel Toolbar

The repository does not include a Vercel Toolbar script or package. If the toolbar appears in a Vercel session, manage it through the project's Settings → General → Vercel Toolbar → Production → Off, or use Disable for Session in the toolbar menu. See [Vercel's toolbar visibility guide](https://vercel.com/docs/vercel-toolbar/managing-toolbar). No CSS or DOM workaround is applied to the app.

## Deployment

The app is static and uses only relative paths, so it can be hosted on GitHub Pages, Cloudflare Pages, Netlify, Vercel, or any simple static host.
