const { app, BrowserWindow } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

let mainWindow;
let serverProcess;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 750,
    title: "Axe Ultra",
    backgroundColor: '#000000', // Чтобы не было белой вспышки при запуске
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  // Убираем верхнее меню (File, Edit и т.д.)
  mainWindow.setMenuBarVisibility(false);

  // Функция для загрузки с проверкой ошибки
  const loadAxe = () => {
    mainWindow.loadURL('http://localhost:3000').catch(() => {
      console.log('Сервер еще не готов, переподключение...');
      setTimeout(loadAxe, 1000); // Пробуем снова через 1 секунду
    });
  };

  loadAxe();
}

app.whenReady().then(() => {
  // Запускаем сервер прямо из приложения
  serverProcess = spawn('node', [path.join(__dirname, 'server.js')], {
    shell: true,
    stdio: 'inherit'
  });

  createWindow();
});

// Закрываем всё при выходе
app.on('window-all-closed', () => {
  if (serverProcess) serverProcess.kill();
  if (process.platform !== 'darwin') app.quit();
});