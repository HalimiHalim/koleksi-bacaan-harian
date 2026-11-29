(function (root) {
  'use strict';

  function createBackup(storage, now = new Date()) {
    const keys = [];
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key !== null && key.startsWith('uwa-')) keys.push(key);
    }

    // Keep raw strings, including legacy, unknown and malformed values, for recovery.
    const saved = {};
    for (const key of keys.sort()) {
      const value = storage.getItem(key);
      if (typeof value !== 'string') throw new Error('Saved data could not be read');
      saved[key] = value;
    }
    return {
      format:'himpunan-amalan-khazanah-settings',
      schemaVersion:1,
      appName:'Himpunan Amalan Khazanah',
      exportedAt:now.toISOString(),
      storage:saved
    };
  }

  if (typeof module === 'object' && module.exports) module.exports = { createBackup };
  if (!root.document) return;

  const button = root.document.getElementById('export-settings');
  const status = root.document.getElementById('export-settings-status');
  if (!button || !status) return;

  button.addEventListener('click', () => {
    let url;
    let link;
    status.textContent = '';
    try {
      const backup = createBackup(root.localStorage);
      const blob = new Blob([JSON.stringify(backup, null, 2) + '\n'], { type:'application/json' });
      url = root.URL.createObjectURL(blob);
      link = root.document.createElement('a');
      link.href = url;
      link.download = `himpunan-amalan-khazanah-tetapan-${backup.exportedAt.replace(/[:.]/g, '-')}.json`;
      link.hidden = true;
      root.document.body.appendChild(link);
      link.click();
      status.textContent = 'Fail sandaran disediakan. Semak muat turun pelayar dan simpan fail JSON tersebut.';
    } catch (error) {
      status.textContent = 'Tetapan tidak dapat dieksport. Cuba lagi dan pastikan pelayar membenarkan akses storan serta muat turun.';
    } finally {
      if (link) link.remove();
      // Allow mobile browsers time to start reading the download before releasing it.
      if (url) root.setTimeout(() => root.URL.revokeObjectURL(url), 60000);
    }
  });
})(typeof window === 'object' ? window : globalThis);
