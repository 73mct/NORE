const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tradeSlateNative', {
  isNative: true,
  platform: process.platform,
  loadBoards: () => ipcRenderer.invoke('boards:load'),
  saveBoards: (jsonText) => ipcRenderer.invoke('boards:save', jsonText),
  saveMediaFile: (fileName, data) => ipcRenderer.invoke('media:save', { fileName, data }),
  pickMediaFile: (kind) => ipcRenderer.invoke('media:pick', kind),
  exportBackup: (jsonText, defaultName) => ipcRenderer.invoke('backup:export', { jsonText, defaultName }),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  openDataFolder: () => ipcRenderer.invoke('app:openDataFolder'),
  // Floating always-on-top note APIs
  openFloatingNote: (config) => ipcRenderer.invoke('float:open', config),
  updateFloatingNote: (config) => ipcRenderer.invoke('float:update', config),
  closeFloatingNote: () => ipcRenderer.invoke('float:close'),
  getFloatingNoteState: () => ipcRenderer.invoke('float:getState'),
  toggleFloatingItem: (sectionId, itemId) =>
    ipcRenderer.invoke('float:toggleItem', { sectionId, itemId }),
  focusMainWindow: () => ipcRenderer.invoke('float:focusMain'),
  onFloatSync: (cb) => {
    const handler = (_event, config) => cb(config);
    ipcRenderer.on('float:sync', handler);
    return () => ipcRenderer.removeListener('float:sync', handler);
  },
  onFloatStatus: (cb) => {
    const handler = (_event, status) => cb(status);
    ipcRenderer.on('float:status', handler);
    return () => ipcRenderer.removeListener('float:status', handler);
  },
  onFloatItemToggled: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('float:item-toggled', handler);
    return () => ipcRenderer.removeListener('float:item-toggled', handler);
  },
});
