// Desktop window for the game. The webcam kit only loads when presage-key.txt exists, so the game runs fine without it.
const { app, BrowserWindow, ipcMain, session, dialog } = require('electron'), path = require('path'), fs = require('fs'), os = require('os');
const root = path.join(__dirname, '..'), port = process.env.PORT ||= '8779', home = `http://127.0.0.1:${port}/`;
const key = (() => { try { return fs.readFileSync(path.join(root, 'presage-key.txt'), 'utf8').trim(); } catch { return ''; } })();
const ours = url => { try { return new URL(url).origin + '/' === home; } catch { return false; } };

let win, cam = null;
const log = w => w.webContents.on('console-message', e => { if (/^camera /.test(e.message)) console.log(e.message); }); // camera speed only, never readings
// the webcam kit gets its own hidden window and process, so the game cannot slow it down
function openCam() { if (cam || !key) return; cam = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, preload: require.resolve('@smartspectra/node-sdk/preload') } });
  require('@smartspectra/node-sdk/main').bindSmartSpectraIpc(cam); lockDown(cam); log(cam); cam.on('closed', () => { cam = null; }); cam.loadURL(home + 'camera.html').then(() => { try { os.setPriority(cam.webContents.getOSProcessId(), os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch {} }); }
function lockDown(w) { w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', (e, url) => { if (!ours(url)) e.preventDefault(); }); }
if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(async () => {
  await (await import('../serve.mjs')).ready;
  const s = session.defaultSession;
  s.setPermissionRequestHandler((wc, what, done, d) => done(ours(d.requestingUrl) && (what === 'pointerLock' || (what === 'media' && d.mediaTypes?.length === 1 && d.mediaTypes[0] === 'video'))));
  s.registerPreloadScript({ type: 'frame', filePath: path.join(__dirname, 'preload.cjs') });
  ipcMain.handle('webcam', () => fs.existsSync(path.join(root, 'public/build/camera.js')));
  ipcMain.handle('key', e => ours(e.senderFrame?.url) ? key : '');
  ipcMain.on('camera', (e, on) => { if (!ours(e.senderFrame?.url)) return; if (on) openCam(); else cam?.destroy(); });
  ipcMain.handle('save-test', (e, t) => { if (ours(e.senderFrame?.url) && typeof t === 'string' && t.length < 5e6) fs.writeFileSync(path.join(root, 'heart-test.json'), t); });
  ipcMain.on('quit', e => ours(e.senderFrame?.url) && app.quit()); ipcMain.on('fullscreen', (e, on) => ours(e.senderFrame?.url) && win.setFullScreen(on));
  win = new BrowserWindow({ width: 1280, height: 760, backgroundColor: '#000', autoHideMenuBar: true, title: 'It Hears You', icon: path.join(root, 'public/icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false } }); win.on('closed', () => cam?.destroy());
  lockDown(win);
  await win.loadURL(home);
}).catch(e => { dialog.showErrorBox('It Hears You could not start', e.message); app.quit(); });
app.on('second-instance', () => { if (win?.isMinimized()) win.restore(); win?.focus(); }); // opening it twice shows the window you have
app.on('window-all-closed', () => app.quit());
