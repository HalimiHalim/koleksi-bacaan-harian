(function (root) {
  'use strict';
  const FORMAT = 'himpunan-amalan-khazanah-settings';
  const JOURNAL_KEY = 'hak-settings-restore-journal-v1';
  const MAX_BYTES = 10 * 1024 * 1024;
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value));
  function requireValue(valid, message) { if (!valid) throw new Error(message); }
  function safeTree(value, depth = 0, budget = { remaining:200000 }) {
    requireValue(depth <= 32 && --budget.remaining >= 0, 'Struktur fail terlalu besar atau dalam.');
    if (!value || typeof value !== 'object') return;
    requireValue(Array.isArray(value) || object(value), 'Struktur fail tidak selamat.');
    for (const key of Object.keys(value)) {
      requireValue(!['__proto__', 'constructor', 'prototype'].includes(key), 'Struktur fail tidak selamat.');
      safeTree(value[key], depth + 1, budget);
    }
  }
  function snapshot(storage) {
    const keys = [];
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key !== null && key.startsWith('uwa-')) keys.push(key);
    }
    const saved = {};
    for (const key of keys.sort()) {
      const value = storage.getItem(key);
      if (typeof value !== 'string') throw new Error('Saved data could not be read');
      saved[key] = value;
    }
    return saved;
  }
  function createBackup(storage, now = new Date()) {
    return { format:FORMAT, schemaVersion:1, appName:'Himpunan Amalan Khazanah', exportedAt:now.toISOString(), storage:snapshot(storage) };
  }
  function validStorageMap(value) {
    return object(value) && Object.keys(value).length <= 20000 && Object.entries(value).every(([k,v]) =>
      /^uwa-[a-zA-Z0-9_-]{1,160}$/.test(k) && typeof v === 'string');
  }
  function validateBackup(backup, chapters) {
    safeTree(backup);
    requireValue(object(backup) && backup.format === FORMAT, 'Fail ini bukan sandaran aplikasi ini.');
    requireValue(backup.schemaVersion === 1, 'Versi skema sandaran tidak disokong.');
    requireValue(backup.appName === 'Himpunan Amalan Khazanah' && typeof backup.exportedAt === 'string' &&
      Number.isFinite(Date.parse(backup.exportedAt)), 'Maklumat sandaran tidak lengkap.');
    requireValue(validStorageMap(backup.storage), 'Data sandaran tidak sah.');
    requireValue(JSON.stringify(backup).length <= MAX_BYTES, 'Fail sandaran terlalu besar.');
    requireValue(Array.isArray(chapters) && chapters.length === 114, 'Senarai Quran tidak tersedia. Cuba lagi ketika dalam talian.');
    const saved = backup.storage, parsed = {};
    const trial = 'uwa-navigation-renovation-trial-v1';
    const quran = 'uwa-quran-checklist-v1';
    const unique = values => new Set(values.map(String)).size === values.length;
    const sourceId = id => (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) ||
      (typeof id === 'string' && /^[a-z0-9_-]+$/i.test(id));
    const surahId = id => typeof id === 'string' && /^(?:[1-9]|[1-9]\d|10\d|11[0-4])$/.test(id);
    const customId = id => typeof id === 'string' && /^u-[a-z0-9-]+$/.test(id);
    const array = (value, predicate) => Array.isArray(value) && value.every(predicate) && unique(value);
    const position = value => {
      if (!object(value) || !Number.isInteger(value.surah) || !['list', 'page', 'classic'].includes(value.mode)) return false;
      const chapter = chapters[value.surah - 1];
      return chapter && chapter[0] === value.surah && Number.isInteger(value.ayah) && value.ayah >= 1 && value.ayah <= chapter[3] &&
        (value.page === undefined && value.mode === 'list' || Number.isInteger(value.page) && value.page >= chapter[4] && value.page <= chapter[5]);
    };
    const bookmark = id => {
      if (typeof id !== 'string' || !/^[1-9]\d{0,2}:[1-9]\d{0,2}$/.test(id)) return false;
      const [surah, ayah] = id.split(':').map(Number);
      return !!chapters[surah - 1] && ayah <= chapters[surah - 1][3];
    };
    for (const [key, raw] of Object.entries(saved)) {
      if (key === 'uwa-theme') {
        requireValue(['emerald','midnight','sepia','minimal','royal'].includes(raw), 'Tema aplikasi tidak sah.'); continue;
      }
      if (key === 'uwa-quran-tajweed-v1') {
        requireValue(['on','off'].includes(raw), 'Tetapan Tajweed tidak sah.'); continue;
      }
      if (key === 'uwa-ios-install-help-dismissed') {
        requireValue(['true','false'].includes(raw), 'Tetapan pemasangan tidak sah.'); continue;
      }
      const isArray = /^(?:uwa-routine-(?:members|order)-(?:morning|evening|allday)-v1|uwa-daily-\d{4}-\d{2}-\d{2}-(?:morning|evening|allday)|uwa-navigation-renovation-trial-v1-(?:(?:members|order)-(?:morning|evening|allday)|daily-\d{4}-\d{2}-\d{2}-(?:morning|evening|allday)))$/.test(key);
      const isQuranArray = /^uwa-quran-checklist-v1-(?:members|order|daily-\d{4}-\d{2}-\d{2})$/.test(key);
      const known = isArray || isQuranArray || [
        'uwa-custom-readings-v1','uwa-deleted-reading-ids-v1','uwa-arabic-edits','uwa-selawat-21-stanzas-v1',
        `${trial}-initialized`,`${quran}-migrated`,`${quran}-migration-backup`,'uwa-quran-reader-v1',
        'uwa-quran-reader-v1-bookmarks-backup-v263','uwa-quran-recent-v1','uwa-quran-recent-v1-legacy-backup'
      ].includes(key);
      requireValue(known, `Tetapan tidak disokong oleh versi aplikasi ini: ${key}`);
      let value;
      try { value = JSON.parse(raw); } catch { throw new Error(`Data tersimpan tidak sah: ${key}`); }
      safeTree(value);
      parsed[key] = value;
      let valid = true;
      if (isArray || isQuranArray) valid = array(value, isQuranArray ? surahId : sourceId);
      else if (key === 'uwa-custom-readings-v1') valid = Array.isArray(value) && value.every(item => object(item) && customId(item.id) &&
        ['name','arabic','meaning','reference'].every(field => typeof item[field] === 'string') && item.name.trim()) && unique(value.map(item => item.id));
      else if (key === 'uwa-deleted-reading-ids-v1') valid = array(value, customId);
      else if (key === 'uwa-arabic-edits') valid = object(value) && Object.entries(value).every(([id, text]) => /^zikir-(?:[1-9]|1\d|2[01])$/.test(id) && typeof text === 'string' && !/<(?!br\s*\/?[>])/i.test(text));
      else if (key === 'uwa-selawat-21-stanzas-v1') valid = array(value, id => typeof id === 'string' && /^s(?:0[1-9]|10)$/.test(id));
      else if (key === `${trial}-initialized`) valid = object(value) && value.schema === 1;
      else if (key === `${quran}-migrated`) valid = object(value) && value.schema === 1 && array(value.unmapped, sourceId);
      else if (key === `${quran}-migration-backup`) valid = object(value) && value.schema === 1 && /^\d{4}-\d{2}-\d{2}$/.test(value.day) && validStorageMap(value.raw);
      else if (key === 'uwa-quran-reader-v1') valid = object(value) &&
        (value.bookmarks === undefined || array(value.bookmarks, bookmark)) && (value.last == null || position(value.last)) &&
        ['mode','uthmaniMode'].every(field => value[field] === undefined || ['list','page','classic'].includes(value[field])) &&
        (value.script === undefined || ['uthmani','simple'].includes(value.script)) &&
        !(value.script === 'simple' && (value.mode === 'classic' || value.last?.mode === 'classic'));
      else if (key === 'uwa-quran-recent-v1') valid = object(value) && value.schema === 1 && Array.isArray(value.entries) && value.entries.length <= 10 &&
        value.entries.every(position) && unique(value.entries.map(entry => entry.surah));
      // Recovery evidence is kept verbatim, without executing or interpreting its nested raw strings.
      else if (key === 'uwa-quran-reader-v1-bookmarks-backup-v263') valid = object(value) && value.schema === 1 && own(value, 'bookmarks');
      else if (key === 'uwa-quran-recent-v1-legacy-backup') valid = object(value) && value.schema === 1 && own(value, 'last');
      requireValue(valid, `Format data tidak sah: ${key}`);
    }
    const items = parsed['uwa-custom-readings-v1'] || [], deleted = parsed['uwa-deleted-reading-ids-v1'] || [];
    requireValue(!items.some(item => deleted.includes(item.id)), 'Bacaan bertindih dengan rekod bacaan dipadam.');
    for (const type of ['morning','evening','allday']) {
      const pairs = [[`uwa-routine-members-${type}-v1`,`uwa-routine-order-${type}-v1`], [`${trial}-members-${type}`,`${trial}-order-${type}`]];
      if (type === 'allday') pairs.push([`${quran}-members`,`${quran}-order`]);
      for (const [membersKey, orderKey] of pairs) {
        const members = parsed[membersKey], order = parsed[orderKey];
        requireValue(!order || members && order.every(id => members.map(String).includes(String(id))), `Susunan tidak sepadan dengan pilihan checklist: ${type}`);
      }
    }
    if (own(saved, `${trial}-initialized`)) {
      requireValue(['morning','evening'].every(type => own(saved, `${trial}-members-${type}`)), 'Data pilihan Zikir atau Doa tidak lengkap.');
    } else {
      requireValue(!Object.keys(saved).some(key => new RegExp(`^${trial}-(?:members|order)-(?:morning|evening)$`).test(key)), 'Penanda data Zikir atau Doa tiada.');
    }
    const quranKeys = Object.keys(saved).some(key => new RegExp(`^${quran}-(?:members|order|daily-)`).test(key));
    if (own(saved, `${quran}-migrated`) || quranKeys) {
      const members = parsed[`${quran}-members`], order = parsed[`${quran}-order`];
      requireValue(own(saved, `${quran}-migrated`) && members && order && members.length === order.length, 'Data checklist Quran tidak lengkap.');
    }
    return backup;
  }
  function parseBackup(text, chapters) {
    requireValue(typeof text === 'string' && text.length <= MAX_BYTES, 'Fail sandaran terlalu besar.');
    let backup;
    try { backup = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new Error('Fail JSON tidak sah.'); }
    return validateBackup(backup, chapters);
  }
  const equal = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([key, value]) => own(b, key) && b[key] === value);
  function synchronize(storage, values) {
    // Delete only personal app keys absent from the target, never unrelated storage.
    for (const key of Object.keys(snapshot(storage))) if (!own(values, key)) storage.removeItem(key);
    for (const key of Object.keys(values).sort()) if (storage.getItem(key) !== values[key]) storage.setItem(key, values[key]);
    requireValue(equal(snapshot(storage), values), 'Pengesahan simpanan gagal.');
  }
  function recover(storage) {
    const raw = storage.getItem(JOURNAL_KEY);
    if (raw === null) return false;
    const journal = JSON.parse(raw);
    safeTree(journal);
    requireValue(object(journal) && journal.schema === 1 && validStorageMap(journal.before), 'Sandaran pemulihan tidak sah.');
    synchronize(storage, journal.before);
    storage.removeItem(JOURNAL_KEY);
    requireValue(storage.getItem(JOURNAL_KEY) === null, 'Sandaran pemulihan belum dapat ditutup.');
    return true;
  }
  function replaceData(storage, backup, expected, chapters) {
    validateBackup(backup, chapters);
    requireValue(storage.getItem(JOURNAL_KEY) === null, 'Pemulihan terdahulu belum selesai. Muat semula aplikasi.');
    const before = snapshot(storage);
    requireValue(validStorageMap(before), 'Data semasa tidak dapat disandarkan dengan selamat. Eksport data dahulu.');
    requireValue(equal(before, expected), 'Data semasa telah berubah. Pilih semula fail dan semak sebelum meneruskan.');
    const journal = JSON.stringify({ schema:1, before });
    let started = false;
    try {
      storage.setItem(JOURNAL_KEY, journal);
      requireValue(storage.getItem(JOURNAL_KEY) === journal, 'Sandaran pemulihan tidak dapat disimpan.');
      started = true;
      synchronize(storage, backup.storage);
      storage.removeItem(JOURNAL_KEY);
      requireValue(storage.getItem(JOURNAL_KEY) === null, 'Pengesahan pemulihan gagal.');
      return { ok:true };
    } catch (error) {
      let rolledBack = false;
      try {
        if (started) synchronize(storage, before);
        rolledBack = equal(snapshot(storage), before);
        if (rolledBack && storage.getItem(JOURNAL_KEY) !== null) {
          storage.removeItem(JOURNAL_KEY);
          requireValue(storage.getItem(JOURNAL_KEY) === null, 'Journal cleanup failed');
        }
      } catch { rolledBack = false; }
      return { ok:false, rolledBack, error };
    }
  }
  const api = { createBackup, parseBackup, validateBackup, replaceData, recover, snapshot, JOURNAL_KEY, MAX_BYTES };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (!root.document) return;
  // Run before the existing app scripts: an interrupted replacement rolls back first.
  let recoveryError = false;
  try {
    if (root.localStorage.getItem(JOURNAL_KEY) !== null) {
      recoveryError = true; recover(root.localStorage); recoveryError = false;
    }
  } catch {}
  root.document.addEventListener('DOMContentLoaded', () => {
    const $ = id => root.document.getElementById(id);
    const dialog = $('settings-dialog'), toggle = $('settings-toggle');
    if (!dialog || !toggle) return;
    const status = $('export-settings-status'), restoreStatus = $('restore-settings-status');
    const fileInput = $('restore-settings-file');
    let pending = null, reading = false, busy = false, fileToken = 0;
    function cancelPending() {
      pending = null; fileToken++; fileInput.value = '';
      $('restore-confirmation').hidden = true; $('restore-picker').hidden = false;
    }
    function openSettings() {
      if (!dialog.open) dialog.showModal();
      toggle.setAttribute('aria-expanded', 'true');
    }
    function closeSettings() {
      if (busy || recoveryError) return;
      cancelPending(); dialog.close();
    }
    toggle.addEventListener('click', openSettings);
    $('settings-close').addEventListener('click', closeSettings);
    dialog.addEventListener('cancel', event => { event.preventDefault(); closeSettings(); });
    dialog.addEventListener('close', () => { toggle.setAttribute('aria-expanded', 'false'); toggle.focus({preventScroll:true}); });
    $('restore-cancel').addEventListener('click', () => { cancelPending(); restoreStatus.textContent = 'Pemulihan dibatalkan. Data semasa dikekalkan.'; $('restore-settings').focus(); });
    function downloadBackup(backup) {
      let url, link;
      try {
        url = root.URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2) + '\n'], {type:'application/json'}));
        link = root.document.createElement('a'); link.href = url; link.hidden = true;
        link.download = `himpunan-amalan-khazanah-tetapan-${backup.exportedAt.replace(/[:.]/g, '-')}.json`;
        root.document.body.appendChild(link); link.click();
        status.textContent = 'Fail sandaran disediakan. Semak muat turun pelayar dan simpan fail JSON tersebut.';
      } finally {
        if (link) link.remove();
        if (url) root.setTimeout(() => root.URL.revokeObjectURL(url), 60000);
      }
    }
    $('export-settings').addEventListener('click', () => {
      status.textContent = '';
      try {
        let backup = createBackup(root.localStorage);
        if (recoveryError) {
          const journal = JSON.parse(root.localStorage.getItem(JOURNAL_KEY));
          requireValue(validStorageMap(journal?.before), 'Recovery unavailable');
          backup.storage = journal.before;
        }
        downloadBackup(backup);
      } catch { status.textContent = 'Tetapan tidak dapat dieksport. Cuba lagi dan semak akses storan serta muat turun pelayar.'; }
    });
    $('restore-settings').addEventListener('click', () => { fileInput.value = ''; fileInput.click(); });
    fileInput.onchange = async () => {
      const file = fileInput.files?.[0];
      if (!file || busy || recoveryError) return;
      cancelPending(); const token = fileToken;
      reading = true; $('restore-settings').disabled = true;
      restoreStatus.textContent = 'Menyemak fail sandaran…';
      try {
        requireValue(file.size <= MAX_BYTES, 'Fail sandaran melebihi 10 MiB.');
        const text = await file.text();
        const response = await fetch('./quran/chapters.json');
        requireValue(response.ok, 'Senarai Quran tidak tersedia.');
        const chapters = await response.json();
        const backup = parseBackup(text, chapters);
        if (token !== fileToken || !dialog.open) return;
        pending = { backup, chapters, before:snapshot(root.localStorage) };
        $('restore-file-summary').textContent = `${file.name} · ${new Date(backup.exportedAt).toLocaleString('ms-MY')} · ${Object.keys(backup.storage).length} rekod tetapan`;
        $('restore-confirmation').hidden = false; $('restore-picker').hidden = true;
        restoreStatus.textContent = 'Fail sah. Data semasa belum diubah.';
        $('restore-cancel').focus();
      } catch (error) {
        if (token === fileToken) restoreStatus.textContent = `Pemulihan dihentikan. ${error.message}`;
      } finally { reading = false; $('restore-settings').disabled = false; }
    };
    function lockForRecovery() {
      recoveryError = true; cancelPending();
      root.document.querySelector('.shell').inert = true;
      $('settings-appearance').inert = true; $('settings-close').disabled = true;
      $('restore-settings').disabled = true; $('restore-retry-recovery').hidden = false;
      restoreStatus.textContent = 'Pemulihan data asal belum dapat disahkan. Sandaran pemulihan dikekalkan. Eksport data dahulu, kemudian cuba pulihkan data asal.';
      openSettings();
    }
    $('restore-retry-recovery').addEventListener('click', () => {
      try { recover(root.localStorage); root.location.reload(); }
      catch { restoreStatus.textContent = 'Data asal belum dapat dipulihkan. Sandaran pemulihan masih dikekalkan. Semak storan pelayar dan cuba lagi.'; }
    });
    $('restore-confirm').addEventListener('click', async () => {
      if (!pending || busy || reading || recoveryError) return;
      busy = true; $('restore-confirm').disabled = true; $('restore-cancel').disabled = true;
      const perform = () => {
        try {
          const result = replaceData(root.localStorage, pending.backup, pending.before, pending.chapters);
          if (result.ok) {
            restoreStatus.textContent = 'Data dipulihkan. Memuat semula aplikasi…';
            root.location.reload(); return;
          }
          if (!result.rolledBack) { lockForRecovery(); return; }
          restoreStatus.textContent = 'Pemulihan gagal. Data asal telah disahkan kekal. Semak ruang storan pelayar dan cuba lagi.';
        } catch (error) { restoreStatus.textContent = error.message; }
      };
      try {
        if (root.navigator.locks) await root.navigator.locks.request('hak-settings-restore', perform);
        else perform();
      } catch { restoreStatus.textContent = 'Pemulihan tidak dapat dimulakan. Data semasa dikekalkan.'; }
      finally { busy = false; $('restore-confirm').disabled = false; $('restore-cancel').disabled = false; }
    });
    if (recoveryError) lockForRecovery();
  });
})(typeof window === 'object' ? window : globalThis);
