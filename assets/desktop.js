/* Bridge to the Windows app. In a normal browser window.Desktop is null and the editor uses web APIs instead.
   Rust only reads or writes files the user picked in a dialog or opened from Explorer; see src-tauri/src/lib.rs. */
(function (root) {
  'use strict';
  const tauri = root.__TAURI__;
  if (!tauri) { root.Desktop = null; return; }
  const { invoke } = tauri.core, appWindow = tauri.window.getCurrentWindow();
  const quietly = promise => promise.catch(error => console.warn('Desktop:', error));
  root.Desktop = Object.freeze({
    /* Both resolve to { path, name, contents }, or null when the dialog is cancelled. */
    openDialog:() => invoke('open_file_dialog'),
    saveDialog:(suggestedName, contents) => invoke('save_file_dialog', { suggestedName, contents }),
    read:path => invoke('read_file', { path }),
    save:(path, contents) => invoke('save_file', { path, contents }),
    /* Resolves to the saved file name, or null when cancelled. */
    exportBlob:async (blob, name) => invoke('export_file', new Uint8Array(await blob.arrayBuffer()), { headers:{ 'x-file-name':encodeURIComponent(name) } }),
    takeOpenedFiles:() => invoke('take_opened_files'),
    onFilesOpened:callback => quietly(tauri.event.listen('files-opened', callback)),
    openExternal:url => invoke('open_external', { url }),
    setTitle:title => quietly(appWindow.setTitle(title)),
    setTheme:theme => quietly(appWindow.setTheme(theme)),
    setFullscreen:on => quietly(appWindow.setFullscreen(on)),
    /* The callback resolves to true when the window may close. */
    onClose:callback => quietly(appWindow.onCloseRequested(async event => { event.preventDefault(); if (await callback()) await appWindow.destroy(); }))
  });
})(globalThis);
