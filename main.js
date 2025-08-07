const { app, BrowserWindow, ipcMain, desktopCapturer, screen } = require('electron');
const path = require('path');

let mainWindow;
let recordingWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webSecurity: false
    }
  });

  mainWindow.loadFile('index.html');
  mainWindow.webContents.openDevTools();
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// 録画開始
ipcMain.handle('start-recording', async () => {
  const sources = await desktopCapturer.getSources({ 
    types: ['window', 'screen'] 
  });
  
  return sources;
});

// マウス位置取得
ipcMain.handle('get-mouse-position', () => {
  const point = screen.getCursorScreenPoint();
  return point;
});

// 操作の実行
ipcMain.handle('execute-action', (event, action) => {
  // ここで実際の操作を実行
  console.log('Executing action:', action);
  return { success: true };
});