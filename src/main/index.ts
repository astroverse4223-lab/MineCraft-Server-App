/**
 * Electron main process for MineControl Pro.
 *
 * Responsibilities:
 *  - Spawn and supervise the bundled Python (FastAPI) backend.
 *  - Create the main application window with a custom frameless chrome.
 *  - Provide native IPC (window controls, folder pickers, shell integration,
 *    desktop notifications) to the renderer via the preload bridge.
 */
import { app, BrowserWindow, ipcMain, dialog, shell, Notification } from 'electron'
import { join } from 'path'
import { spawn, ChildProcess } from 'child_process'
import { existsSync } from 'fs'
import { net } from 'electron'
import electronUpdater from 'electron-updater'

const BACKEND_HOST = '127.0.0.1'
const BACKEND_PORT = 8770
const BACKEND_URL = `http://${BACKEND_HOST}:${BACKEND_PORT}`

let mainWindow: BrowserWindow | null = null
let backend: ChildProcess | null = null

/** Absolute path to the data directory used by the backend. */
function dataDir(): string {
  return join(app.getPath('userData'), 'data')
}

/**
 * Resolve the Python executable. In development we rely on the system
 * interpreter; in production a bundled runtime can be shipped under resources.
 */
function pythonExecutable(): string {
  const bundled = join(process.resourcesPath, 'python', 'python.exe')
  if (existsSync(bundled)) return bundled
  return process.platform === 'win32' ? 'python' : 'python3'
}

/** Directory containing the backend source (dev vs packaged). */
function backendDir(): string {
  const packaged = join(process.resourcesPath, 'backend')
  if (existsSync(packaged)) return packaged
  return join(app.getAppPath(), '..', 'backend')
}

/** Path to a bundled, self-contained backend executable, if present. */
function bundledBackendExe(): string | null {
  const exe = join(process.resourcesPath, 'backend-dist', 'mcp-backend', 'mcp-backend.exe')
  return existsSync(exe) ? exe : null
}

/** Launch the backend: prefer the frozen exe, else fall back to system Python. */
function startBackend(): void {
  const env = {
    ...process.env,
    MINECONTROL_DATA_DIR: dataDir(),
    MINECONTROL_HOST: BACKEND_HOST,
    MINECONTROL_PORT: String(BACKEND_PORT)
  }

  const frozen = bundledBackendExe()
  if (frozen) {
    // Zero-dependency path: run the PyInstaller-built executable directly.
    backend = spawn(frozen, [], { env, stdio: 'pipe' })
  } else {
    // Development / source path: run uvicorn via the system interpreter.
    backend = spawn(
      pythonExecutable(),
      ['-m', 'uvicorn', 'app.main:app', '--host', BACKEND_HOST, '--port', String(BACKEND_PORT)],
      { cwd: backendDir(), env, stdio: 'pipe' }
    )
  }

  backend.stdout?.on('data', (d) => console.log(`[backend] ${d}`))
  backend.stderr?.on('data', (d) => console.log(`[backend] ${d}`))
  backend.on('exit', (code) => console.log(`[backend] exited with code ${code}`))
}

/** Poll the backend health endpoint until it responds or times out. */
function waitForBackend(retries = 40): Promise<boolean> {
  return new Promise((resolve) => {
    const attempt = (left: number): void => {
      const request = net.request(`${BACKEND_URL}/api/health`)
      request.on('response', () => resolve(true))
      request.on('error', () => {
        if (left <= 0) return resolve(false)
        setTimeout(() => attempt(left - 1), 500)
      })
      request.end()
    }
    attempt(retries)
  })
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#0a0e17',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  const devServer = process.env['ELECTRON_RENDERER_URL']
  if (devServer) {
    mainWindow.loadURL(devServer)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// ---- IPC: expose native capabilities to the renderer ----------------------

ipcMain.handle('app:backend-url', () => BACKEND_URL)

ipcMain.handle('window:minimize', () => mainWindow?.minimize())
ipcMain.handle('window:maximize', () => {
  if (!mainWindow) return
  mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize()
})
ipcMain.handle('window:close', () => mainWindow?.close())

ipcMain.handle('shell:open-path', (_e, path: string) => shell.openPath(path))
ipcMain.handle('shell:open-external', (_e, url: string) => shell.openExternal(url))

ipcMain.handle('dialog:pick-folder', async () => {
  const result = await dialog.showOpenDialog({ properties: ['openDirectory'] })
  return result.canceled ? null : result.filePaths[0]
})

ipcMain.handle('notify', (_e, title: string, body: string) => {
  if (Notification.isSupported()) new Notification({ title, body }).show()
})

// ---- app lifecycle ---------------------------------------------------------

app.whenReady().then(async () => {
  startBackend()
  await waitForBackend()
  createWindow()

  // Check for application updates in packaged builds (no-op in dev / unsigned
  // without a configured publish feed, so failures are swallowed).
  if (app.isPackaged) {
    try {
      const { autoUpdater } = electronUpdater
      autoUpdater.autoDownload = true
      autoUpdater.on('update-downloaded', () => {
        if (mainWindow) {
          new Notification({
            title: 'Update ready',
            body: 'A new version of MineControl Pro will install on restart.'
          }).show()
        }
      })
      await autoUpdater.checkForUpdatesAndNotify()
    } catch (err) {
      console.log('[updater] skipped:', err)
    }
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  backend?.kill()
})
