const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', { key: () => ipcRenderer.invoke('key'), webcam: () => ipcRenderer.invoke('webcam'), camera: on => ipcRenderer.send('camera', !!on), saveTest: t => ipcRenderer.invoke('save-test', t), quit: () => ipcRenderer.send('quit'), fullscreen: on => ipcRenderer.send('fullscreen', !!on) });
