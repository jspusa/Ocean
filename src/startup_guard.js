// Run before the external scripts so recovery also works when bootstrap itself is missing.
window.oceanStartup = (() => {
 const get = id => document.getElementById(id);
 const dialog = get('errorBox');
 let failed = false;

 function fail(message) {
  if (failed) return;
  failed = true;
  get('loading').classList.add('hidden');
  get('errorTitle').textContent = '遊戲未能完整載入';
  get('errorMessage').textContent = message;
  get('errorGraphicsHint').hidden = true;
  get('errorSafeRestart').hidden = true;
  dialog.classList.remove('hidden');
  if (!dialog.open) dialog.showModal();
  get('errorRetry').focus();
 }

 function onScriptError(event) {
  const runtimeError = event.target === window && (
   event.filename === location.href || Array.from(document.scripts).some(script => script.src && script.src === event.filename)
  );
  if (event.target instanceof HTMLScriptElement || runtimeError) {
   fail('部分遊戲程式未能載入。請確認網路連線，再按「重新嘗試」。');
  }
 }
 get('errorRetry').addEventListener('click', () => location.reload());
 get('errorSafeRestart').addEventListener('click', () => restartLowPower());
 get('errorExportSave').addEventListener('click', () => exportRecoverySave());
 window.addEventListener('error', onScriptError, true);
 dialog.addEventListener('cancel', event => event.preventDefault());
 // Keep native Tab, Enter and Space behavior while stopping game shortcuts behind recovery.
 window.addEventListener('keydown', event => { if (dialog.open) event.stopImmediatePropagation(); }, true);
 return {
  get failed() { return failed; },
  begin() {
   window.removeEventListener('error', onScriptError, true);
   return !failed;
  },
  fail
 };
})();
