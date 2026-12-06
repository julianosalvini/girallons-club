const { contextBridge, ipcRenderer } = require('electron');
const i = (c, ...a) => ipcRenderer.invoke(c, ...a);
contextBridge.exposeInMainWorld('girallon', {
  auth: (u, p, reg) => i('auth', u, p, reg), save: P => i('save', P),
  host: () => i('host'), sheetLoad: () => i('sheetLoad'), sheetSave: (g, d) => i('sheetSave', g, d), rename: n => i('rename', n), sign: n => i('sign', n)
});
