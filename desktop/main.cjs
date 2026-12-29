// The desktop shell: one full-screen window around the built game.
const { app, BrowserWindow, Menu, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

// Electron names the save folder after the app. It stays "Justle", the game's old name, so saves are still found.
// This has to run before the single-instance lock, which lives in that folder.
app.setPath('userData', path.join(app.getPath('appData'), 'Justle'));

// Atomic file storage for save slots under %APPDATA%/Justle/saves.
// Writing to a .tmp file, fsyncing, then renaming prevents LevelDB/save corruption on CTDs.
const savesDir = () => {
  const dir = path.join(app.getPath('userData'), 'saves');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};
const safePath = (key) => {
  const safe = String(key).replace(/[^a-zA-Z0-9._-]/g, '');
  if (!safe || safe.startsWith('.')) return null;
  return path.join(savesDir(), `${safe}.json`);
};
const writeAtomic = (file, data) => {
  const tmp = `${file}.tmp`;
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeSync(fd, data, 0, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      fs.renameSync(tmp, file);
      return true;
    } catch (err) {
      if (attempt === 2) throw err;
    }
  }
  return false;
};

ipcMain.on('justle-save:get', (e, key) => {
  try {
    const file = safePath(key);
    e.returnValue = file && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  } catch {
    e.returnValue = null;
  }
});
ipcMain.on('justle-save:set', (e, key, value) => {
  try {
    const file = safePath(key);
    e.returnValue = file ? writeAtomic(file, String(value)) : false;
  } catch {
    e.returnValue = false;
  }
});
ipcMain.on('justle-save:remove', (e, key) => {
  try {
    const file = safePath(key);
    if (file) fs.rmSync(file, { force: true });
    e.returnValue = true;
  } catch {
    e.returnValue = false;
  }
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  let win = null;
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null); // no browser shortcuts such as Ctrl+R or Ctrl+W
    win = new BrowserWindow({
      fullscreen: true, backgroundColor: '#000000', show: false, title: 'Justle World',
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.cjs') },
    });
    win.once('ready-to-show', () => win.show());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e, url) => { if (url !== win.webContents.getURL()) e.preventDefault(); });
    win.webContents.on('before-input-event', (e, input) => {
      if (input.type !== 'keyDown' || input.isAutoRepeat) return;
      if (input.code === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
      else if (input.control && input.code === 'KeyQ') { win.close(); e.preventDefault(); }
    });
    win.loadFile(path.join(__dirname, 'game.html'));
  });
  app.on('window-all-closed', () => app.quit());
}
