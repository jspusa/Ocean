// Start only after every required gameplay module loaded.
(async () => {
 // If the very first script was unavailable, later scripts cannot know which
 // dependencies loaded successfully. Offer a retry before opening any save.
 if (!window.oceanStartup) {
  const get = id => document.getElementById(id);
  const dialog = get('errorBox'), retry = get('errorRetry');
  retry.addEventListener('click', () => location.reload());
  dialog.addEventListener('cancel', event => event.preventDefault());
  get('loading').classList.add('hidden');
  get('errorTitle').textContent = '遊戲未能完整載入';
  get('errorMessage').textContent = '部分遊戲程式未能載入。請確認網路連線，再按「重新嘗試」。';
  get('errorGraphicsHint').hidden = true;
  get('errorSafeRestart').hidden = true;
  get('errorExportSave').hidden = true;
  dialog.classList.remove('hidden');
  if (!dialog.open) dialog.showModal();
  retry.focus();
  return;
 }
 if (!window.oceanStartup.begin()) return;
 try {
  if (await oceanSaveGuard.start()) await boot();
 } catch (error) {
  console.error(error);
  window.oceanStartup.fail('遊戲啟動中斷。請重新載入後再試，並保留這個瀏覽器的網站資料。');
 }
})();
