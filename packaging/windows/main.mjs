import { app, BrowserWindow, session } from 'electron';
import { fileURLToPath } from 'node:url';

const site = 'https://zzzstream.vercel.app';
const offline = fileURLToPath(new URL('./offline.html', import.meta.url));
const partition = 'persist:zzzstream';
let flushedOnQuit = false;
let flushingOnQuit = false;

function trusted(url) {
  try { return new URL(url).origin === site; } catch { return false; }
}

function openWindow() {
  const window = new BrowserWindow({
    width: 1280, height: 800, minWidth: 360, minHeight: 450,
    backgroundColor: '#131319', autoHideMenuBar: true, title: 'ZzzStream',
    webPreferences: {
      partition, nodeIntegration: false, contextIsolation: true, sandbox: true,
      webSecurity: true, allowRunningInsecureContent: false, webviewTag: false,
    },
  });

  const contents = window.webContents;
  const allowNavigation = (event, url) => {
    if (!trusted(url || event.url)) event.preventDefault();
  };
  contents.on('will-navigate', allowNavigation);
  contents.on('will-redirect', allowNavigation);
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-attach-webview', event => event.preventDefault());

  contents.on('did-fail-load', (_event, code, _description, url, mainFrame) => {
    if (mainFrame && code !== -3 && trusted(url)) void window.loadFile(offline).catch(() => {});
  });
  void window.loadURL(site).catch(() => {});
}

app.enableSandbox();
app.whenReady().then(() => {
  // Cookies/localStorage stay in this persistent profile between launches.
  const profile = session.fromPartition(partition);
  const allowed = (permission, origin) => trusted(origin) && ['fullscreen', 'clipboard-sanitized-write'].includes(permission);
  profile.setPermissionRequestHandler((_contents, permission, callback, details) => callback(allowed(permission, details.requestingUrl)));
  profile.setPermissionCheckHandler((_contents, permission, origin) => allowed(permission, origin));
  openWindow();
});
app.on('before-quit', event => {
  if (flushedOnQuit) return;
  event.preventDefault();
  if (flushingOnQuit) return;
  flushingOnQuit = true;
  void session.fromPartition(partition).cookies.flushStore().catch(error => {
    console.error('Could not flush Chromium cookies on exit', error);
  }).finally(() => {
    flushedOnQuit = true;
    app.quit();
  });
});
app.on('window-all-closed', () => app.quit());
