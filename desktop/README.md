# Justle World desktop app

Wraps the built game in a full-screen window (Electron). The game itself is unchanged.

- **Play:** `out/Justle-win32-x64/Justle.exe`
- **Rebuild after changing the game:** close Justle, then double-click `Build app.cmd`.
- **Try it without packaging:** `npm install`, then `npm start`.
- **Keys:** F11 switches full screen on and off. Ctrl+Q or Alt+F4 quits.

Saves live in `%APPDATA%\Justle`, separate from saves made in a web browser. The folder and `Justle.exe` keep the old name so saves and shortcuts keep working.
