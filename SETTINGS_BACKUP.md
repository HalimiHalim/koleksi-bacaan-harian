# Personal data backup schema v1

The centralized **Tetapan → Sandaran & Pemulihan** interface uses the same schema as the earlier local export. A backup is a UTF-8 JSON object with these required fields:

```json
{
  "format": "himpunan-amalan-khazanah-settings",
  "schemaVersion": 1,
  "appName": "Himpunan Amalan Khazanah",
  "exportedAt": "2026-11-29T01:02:03.000Z",
  "storage": {
    "uwa-theme": "sepia",
    "uwa-custom-readings-v1": "[]"
  }
}
```

`storage` maps original app keys to **raw string values**, not parsed/normalized copies. Keep Arabic diacritics, line breaks, JSON field types, numeric versus string IDs, ordering and legacy evidence exactly. The example is abbreviated, not a full personal dataset. Missing personal keys use the application's normal defaults on startup. An empty map replaces personal data with the normal fresh-app defaults.

## Supported personal records

| Category | Keys |
| --- | --- |
| Custom readings and deleted identities | `uwa-custom-readings-v1`, `uwa-deleted-reading-ids-v1` |
| Zikir/Doa choices, ordering and daily completion | `uwa-navigation-renovation-trial-v1-initialized`, `…-members-{morning,evening}`, `…-order-{morning,evening}`, `…-daily-YYYY-MM-DD-{morning,evening}` |
| Earlier routine/daily records, retained for recovery | `uwa-routine-{members,order}-{morning,evening,allday}-v1`, `uwa-daily-YYYY-MM-DD-{morning,evening,allday}`, trial `allday` records |
| Arabic edits | `uwa-arabic-edits` |
| Selawat stanza completion | `uwa-selawat-21-stanzas-v1` |
| Appearance and install preference | `uwa-theme`, `uwa-ios-install-help-dismissed` |
| Quran checklist choices, order, daily completion and migration evidence | `uwa-quran-checklist-v1-{members,order,migrated,migration-backup}`, `uwa-quran-checklist-v1-daily-YYYY-MM-DD` |
| Quran script/mode/position, bookmarks and favourites | `uwa-quran-reader-v1`; favourites use this same bookmarks array |
| Tajweed preference | `uwa-quran-tajweed-v1` |
| Recent reading history and recovery evidence | `uwa-quran-recent-v1`, `uwa-quran-recent-v1-legacy-backup`, `uwa-quran-reader-v1-bookmarks-backup-v263` |

Export retains every `uwa-` key, even damaged or unknown values, as a recovery artifact. Restore accepts the supported records above after validation. Unknown keys/versions, malformed active records, unsafe object keys, unsafe Arabic markup, invalid Quran identities, inconsistent checklist orders, incomplete initialization state and duplicate identities are rejected **before any writes**. Do not infer that every recovery artifact is automatically restorable. Recovery fields retain opaque legacy evidence without executing it. Custom content is rendered as text; saved Arabic edits permit only text and `<br>` formatting and retain the existing sanitizer on display.

No Quran texts, translations, Tajweed annotations, fonts, other static resources or other apps' storage are part of this schema. Backups are plain JSON. File selection accepts at most 10 MiB, 20,000 storage records, bounded nesting and supported schema version 1.

## Replacement and recovery

1. Selecting a file only reads and validates it against the bundled Quran chapter catalogue. The app shows filename, backup date, record count and explicit replacement wording.
2. The existing **Eksport data** control remains available to back up current data before confirmation. **Batal**, Escape or closing Settings discards the pending selection without writing.
3. Confirmation compares current personal storage to its preview snapshot. If it changed, replacement is stopped and the file must be reviewed again. Other tabs should be closed; Web Locks serialize cooperating restore operations where supported, but ordinary edits in other tabs are not globally locked.
4. Before changes, the app writes and reads back `hak-settings-restore-journal-v1`, containing the original raw personal values. This reserved recovery key is excluded from user exports. Insufficient temporary storage stops restoration before replacement.
5. Only personal `uwa-` keys are replaced or removed. No blanket storage clear is used. Every target value and absence is checked before the journal is removed. Successful restoration uses a controlled reload.
6. On failure, the original values are restored and compared exactly. If rollback cannot be verified, the journal is retained, app interaction is blocked, and Settings offers an export of the original journal data and recovery retry. Never show success for an unverified rollback.
7. The settings script loads before existing app initialization. An interrupted restore is rolled back from the journal before normal startup. A failed startup recovery keeps the journal and opens the recovery interface. Temporary storage must be available for both the current values and the recovery journal. Do not clear site data to recover.

The format is a local snapshot, not a cross-device sync protocol. Daily checklist dates retain their original dates and the normal app daily reset behavior; yesterday's completion does not become today's completion. A currently valid, fully initialized export is compared byte for byte in the round-trip acceptance tests. A backup that omits initialized fields may gain normal default/migration records at first startup, so raw-key equality is not claimed for such minimal backups.

## Verification

- Model: `node tools/verify_user_settings.cjs` and `node tools/verify_user_settings_restore.cjs`.
- Browser round trip: `tools/verify_settings_browser.cjs`; set `SETTINGS_QA_URL` and `SETTINGS_QA_OUTPUT`.
- PWA/legacy compatibility: `tools/verify_settings_pwa.cjs`; serve a disposable `497fb01` baseline containing its `index.html`, `service-worker.js`, `user-settings.js` and unchanged app assets. Set `SETTINGS_UPGRADE_STAGE` to that disposable directory and `SETTINGS_UPGRADE_URL` to its server. This test copies candidate files into that directory as a simulated release, exports through the genuine old UI, upgrades, restores offline and checks interrupted/persistent-failure recovery. To test an accepted production V3 baseline, set `SETTINGS_BASELINE_CACHE=uwa-bacaan-harian-v300-centered-page-favourites` and `SETTINGS_LEGACY_EXPORT_FILE` to the genuine earlier export file; the default baseline is the earlier export checkpoint with cache v301.
- Reader comparison: `tools/verify_settings_reader_regression.cjs`; set `SETTINGS_BASELINE_URL` to an immutable V3 server and `SETTINGS_QA_URL` to the candidate. Compares all rendered reader DOM and relevant styles in 39 cases at 320/390/1280px: List, Page, Classic, both scripts and Tajweed settings.

Use isolated synthetic profiles only. Browser tests use installed Chrome; emulated phone widths do not constitute physical iPhone/Safari testing.
