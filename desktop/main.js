// Envoltorio Electron: abre el juego en una ventana (F11 = pantalla completa) con mandos, audio y salida limpia.
const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
function create() {
  Menu.setApplicationMenu(null);
  const w = new BrowserWindow({ width: 1280, height: 720, fullscreen: true, backgroundColor: '#0b0c10', autoHideMenuBar: true, title: 'Ultra Off Road 2027', icon: path.join(__dirname, 'build', 'icon.png'), webPreferences: { backgroundThrottling: false } });
  w.loadFile(path.join(__dirname, 'game', 'index.html'));
  w.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') w.setFullScreen(!w.isFullScreen()); });
}
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
