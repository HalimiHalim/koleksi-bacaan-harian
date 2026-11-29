const assert = require('node:assert/strict');
const { createBackup } = require('../user-settings.js');

const raw = {
  'uwa-custom-readings-v1':'[{"id":"u-example","name":"Doa saya","arabic":"اللَّهُمَّ\nبَارِكْ","meaning":"Rahmat & berkat","reference":"Rujukan"}]',
  'uwa-navigation-renovation-trial-v1-members-morning':'["u-example","4"]',
  'uwa-navigation-renovation-trial-v1-order-morning':'["4","u-example"]',
  'uwa-quran-checklist-v1-members':'["1","28"]',
  'uwa-quran-checklist-v1-order':'["28","1"]',
  'uwa-quran-reader-v1':'{"bookmarks":["28:3"],"mode":"page","script":"uthmani"}',
  'uwa-quran-recent-v1':'{"schema":1,"entries":[]}',
  'uwa-quran-tajweed-v1':'on',
  'uwa-arabic-edits':'{"zikir-1":"أَسْتَغْفِرُ اللَّهَ<br>"}',
  'uwa-theme':'midnight',
  'uwa-daily-2026-11-29-morning':'[4]',
  'uwa-deleted-reading-ids-v1':'["u-deleted"]',
  'uwa-selawat-21-stanzas-v1':'["1"]',
  'uwa-future-setting':'',
  'uwa-recovery-backup':'{"incomplete":',
  'other-app-token':'must not be exported',
  'prefix-uwa-test':'must not be exported'
};
function storage(values) {
  return {
    get length() { return Object.keys(values).length; },
    key(index) { return Object.keys(values)[index] ?? null; },
    getItem(key) { return Object.hasOwn(values, key) ? values[key] : null; },
    setItem() { assert.fail('Export must never write storage'); },
    removeItem() { assert.fail('Export must never remove storage'); }
  };
}
const now = new Date('2026-11-29T01:02:03.456Z');
const before = JSON.stringify(raw);
const backup = JSON.parse(JSON.stringify(createBackup(storage(raw), now)));
assert.equal(backup.format, 'himpunan-amalan-khazanah-settings');
assert.equal(backup.schemaVersion, 1);
assert.equal(backup.exportedAt, now.toISOString());
assert.deepEqual(backup.storage, Object.fromEntries(Object.entries(raw).filter(([key]) => key.startsWith('uwa-'))));
assert.deepEqual(Object.keys(backup.storage), Object.keys(backup.storage).sort());
assert.equal(JSON.stringify(raw), before);
assert.deepEqual(createBackup(storage({}), now).storage, {});
assert.throws(() => createBackup({ get length() { throw Error('Storage denied'); } }), /Storage denied/);
assert.throws(() => createBackup({ length:1, key:() => 'uwa-theme', getItem:() => { throw Error('Read denied'); } }), /Read denied/);
assert.throws(() => createBackup({ length:1, key:() => { throw Error('Enumeration denied'); } }), /Enumeration denied/);
assert.throws(() => createBackup({ length:1, key:() => 'uwa-theme', getItem:() => null }), /could not be read/);
console.log('PASS user settings export: exact raw values, complete app scope, empty storage, read failures, no writes');
