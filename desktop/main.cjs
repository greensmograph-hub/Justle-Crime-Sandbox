// The desktop shell: one full-screen window around the built game. No game code lives here.
const { app, BrowserWindow, Menu } = require('electron');
const path = require('node:path');

// Electron names the save folder after the app. It stays "Justle", the game's old name, so saves are still found.
// This has to run before the single-instance lock, which lives in that folder.
app.setPath('userData', path.join(app.getPath('appData'), 'Justle'));

if (!app.requestSingleInstanceLock()) app.quit();
else {
  let win = null;
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null); // no browser shortcuts such as Ctrl+R or Ctrl+W
    win = new BrowserWindow({
      fullscreen: true, backgroundColor: '#000000', show: false, title: 'Justle World',
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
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
