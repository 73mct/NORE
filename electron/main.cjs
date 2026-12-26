const { app, BrowserWindow, ipcMain, dialog, protocol, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const isDev = process.env.VITE_DEV_SERVER_URL !== undefined;

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'tradeslate-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
]);

let mainWin = null;
let floatWin = null;
let latestFloatConfig = null;

function getDataDir() {
  const dir = path.join(app.getPath('userData'), '73');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getMediaDir() {
  const dir = path.join(getDataDir(), 'media');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getBoardsFile() {
  return path.join(getDataDir(), 'boards.json');
}

function getFloatFile() {
  return path.join(getDataDir(), 'floating-note.json');
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.m4v': 'video/mp4',
    '.mkv': 'video/x-matroska',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
  };
  return map[ext] || 'application/octet-stream';
}

function getAppIcon() {
  const ico = path.join(__dirname, '../build/icon.ico');
  const png = path.join(__dirname, '../build/icon.png');
  if (process.platform === 'win32' && fs.existsSync(ico)) return ico;
  if (fs.existsSync(png)) return png;
  return undefined;
}

function getFloatDimensions(config) {
  const style = config?.style || 'agenda';
  const size = config?.size || 'standard';
  if (style === 'card') {
    if (size === 'compact') return { width: 340, height: 290 };
    if (size === 'tall') return { width: 420, height: 390 };
    return { width: 388, height: 336 };
  }
  // agenda style (exact portrait obsidian card from reference image 1)
  if (size === 'compact') return { width: 300, height: 390 };
  if (size === 'tall') return { width: 360, height: 530 };
  return { width: 328, height: 458 };
}

function createMainWindow() {
  mainWin = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#050506',
    title: '73',
    icon: getAppIcon(),
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    titleBarOverlay:
      process.platform === 'win32'
        ? {
            color: '#0a0a0c',
            symbolColor: '#e4e4e7',
            height: 44,
          }
        : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (isDev) {
    mainWin.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWin.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWin.on('closed', () => {
    mainWin = null;
  });
}

function createOrUpdateFloatWindow(config) {
  latestFloatConfig = config;
  try {
    fs.writeFileSync(getFloatFile(), JSON.stringify(config, null, 2), 'utf-8');
  } catch {
    // ignore disk write errors
  }

  const dims = getFloatDimensions(config);

  if (floatWin && !floatWin.isDestroyed()) {
    floatWin.setSize(dims.width, dims.height, true);
    floatWin.setAlwaysOnTop(config?.alwaysOnTop !== false, 'floating');
    if (typeof config?.opacity === 'number') {
      floatWin.setOpacity(Math.min(1, Math.max(0.45, config.opacity)));
    }
    floatWin.webContents.send('float:sync', config);
    floatWin.show();
    return { open: true };
  }

  floatWin = new BrowserWindow({
    width: dims.width,
    height: dims.height,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: config?.alwaysOnTop !== false,
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: false,
    title: '73 Note',
    icon: getAppIcon(),
    opacity: typeof config?.opacity === 'number' ? Math.min(1, Math.max(0.45, config.opacity)) : 0.98,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  floatWin.setAlwaysOnTop(config?.alwaysOnTop !== false, 'floating');

  if (isDev) {
    floatWin.loadURL(`${process.env.VITE_DEV_SERVER_URL}#floating`);
  } else {
    floatWin.loadFile(path.join(__dirname, '../dist/index.html'), { hash: 'floating' });
  }

  floatWin.on('closed', () => {
    floatWin = null;
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send('float:status', { open: false });
    }
  });

  return { open: true };
}

app.whenReady().then(() => {
  // Stream local videos & images cleanly with Range request support for scrubbing
  protocol.handle('tradeslate-media', async (request) => {
    const rawName = decodeURIComponent(
      request.url.replace(/^tradeslate-media:\/\//, '').replace(/^local\//, '')
    );
    const safeName = path.basename(rawName);
    const fullPath = path.join(getMediaDir(), safeName);

    if (!fs.existsSync(fullPath)) {
      return new Response('Media not found', { status: 404 });
    }

    const stat = fs.statSync(fullPath);
    const fileSize = stat.size;
    const contentType = getMimeType(fullPath);
    const range = request.headers.get('range');

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const chunkSize = end - start + 1;
      const stream = fs.createReadStream(fullPath, { start, end });
      return new Response(stream, {
        status: 206,
        headers: {
          'Content-Range': `bytes ${start}-${end}/${fileSize}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(chunkSize),
          'Content-Type': contentType,
        },
      });
    }

    const stream = fs.createReadStream(fullPath);
    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Length': String(fileSize),
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
      },
    });
  });

  ipcMain.handle('boards:load', async () => {
    const file = getBoardsFile();
    if (!fs.existsSync(file)) return null;
    try {
      return fs.readFileSync(file, 'utf-8');
    } catch {
      return null;
    }
  });

  ipcMain.handle('boards:save', async (_event, jsonText) => {
    const file = getBoardsFile();
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, jsonText, 'utf-8');
    fs.renameSync(tmp, file);
    return { ok: true, updatedAt: Date.now() };
  });

  ipcMain.handle('media:save', async (_event, payload) => {
    const { fileName, data } = payload;
    const ext = path.extname(fileName || '') || '.bin';
    const base = path
      .basename(fileName || 'media', ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 48);
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${base}${ext}`;
    const target = path.join(getMediaDir(), id);
    fs.writeFileSync(target, Buffer.from(data));
    return {
      mediaId: id,
      url: `tradeslate-media://local/${encodeURIComponent(id)}`,
      fileName,
      size: fs.statSync(target).size,
    };
  });

  ipcMain.handle('media:pick', async (_event, kind) => {
    const filters =
      kind === 'video'
        ? [{ name: 'Videos', extensions: ['mp4', 'webm', 'mov', 'm4v', 'mkv'] }]
        : [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }];

    const result = await dialog.showOpenDialog({
      title: kind === 'video' ? 'Select Trading Explanation Video' : 'Select Chart Example Image',
      properties: ['openFile'],
      filters,
    });

    if (result.canceled || !result.filePaths.length) return null;
    const sourcePath = result.filePaths[0];
    const origName = path.basename(sourcePath);
    const ext = path.extname(origName);
    const base = path
      .basename(origName, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 48);
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${base}${ext}`;
    const destPath = path.join(getMediaDir(), id);
    fs.copyFileSync(sourcePath, destPath);

    return {
      mediaId: id,
      url: `tradeslate-media://local/${encodeURIComponent(id)}`,
      fileName: origName,
      size: fs.statSync(destPath).size,
      mimeType: getMimeType(origName),
    };
  });

  ipcMain.handle('backup:export', async (_event, payload) => {
    const { jsonText, defaultName } = payload;
    const result = await dialog.showSaveDialog({
      title: 'Export 73 Boards Backup',
      defaultPath: defaultName || '73-backup.json',
      filters: [{ name: '73 Backup', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    fs.writeFileSync(result.filePath, jsonText, 'utf-8');
    return { canceled: false, filePath: result.filePath };
  });

  ipcMain.handle('backup:import', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Import 73 Backup',
      properties: ['openFile'],
      filters: [{ name: '73 Backup', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePaths.length) return null;
    return fs.readFileSync(result.filePaths[0], 'utf-8');
  });

  ipcMain.handle('app:openDataFolder', async () => {
    await shell.openPath(getDataDir());
    return true;
  });

  // Always-On-Top Floating Note IPC handlers
  ipcMain.handle('float:open', async (_event, config) => createOrUpdateFloatWindow(config));

  ipcMain.handle('float:update', async (_event, config) => {
    latestFloatConfig = config;
    try {
      fs.writeFileSync(getFloatFile(), JSON.stringify(config, null, 2), 'utf-8');
    } catch {
      // ignore
    }
    if (floatWin && !floatWin.isDestroyed()) {
      const dims = getFloatDimensions(config);
      floatWin.setSize(dims.width, dims.height, true);
      floatWin.setAlwaysOnTop(config?.alwaysOnTop !== false, 'floating');
      if (typeof config?.opacity === 'number') {
        floatWin.setOpacity(Math.min(1, Math.max(0.45, config.opacity)));
      }
      floatWin.webContents.send('float:sync', config);
    }
    return { open: Boolean(floatWin && !floatWin.isDestroyed()) };
  });

  ipcMain.handle('float:close', async () => {
    if (floatWin && !floatWin.isDestroyed()) {
      floatWin.close();
      floatWin = null;
    }
    return { open: false };
  });

  ipcMain.handle('float:getState', async () => {
    if (latestFloatConfig) return latestFloatConfig;
    const f = getFloatFile();
    if (fs.existsSync(f)) {
      try {
        latestFloatConfig = JSON.parse(fs.readFileSync(f, 'utf-8'));
        return latestFloatConfig;
      } catch {
        return null;
      }
    }
    return null;
  });

  ipcMain.handle('float:toggleItem', async (_event, payload) => {
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send('float:item-toggled', payload);
    }
    return { ok: true };
  });

  ipcMain.handle('float:focusMain', async () => {
    if (mainWin && !mainWin.isDestroyed()) {
      if (mainWin.isMinimized()) mainWin.restore();
      mainWin.show();
      mainWin.focus();
    }
    return { ok: true };
  });

  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
