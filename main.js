const { app, BrowserWindow, ipcMain, dialog, Menu, Tray, nativeImage, Notification } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

app.disableHardwareAcceleration();

let mainWindow = null;
let tray = null;
let isQuiting = false;
let backupTimer = null;

function getQuickNotePath() {
    return path.join(app.getPath('documents'), 'quicknote.txt');
}

function getNotesFilePath() {
    return path.join(app.getPath('userData'), 'notes.json');
}

const settingsFilePath = path.join(app.getPath('userData'), 'settings.json');

function ensureUserDataDir() {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
}

function readNotes() {
    const notesFilePath = getNotesFilePath();
    if (!fs.existsSync(notesFilePath)) return [];
    try {
        const data = fs.readFileSync(notesFilePath, 'utf-8');
        if (!data.trim()) return [];
        return JSON.parse(data);
    } catch (error) {
        console.error('Error reading notes:', error);
        return [];
    }
}

function writeNotes(notes) {
    ensureUserDataDir();
    fs.writeFileSync(getNotesFilePath(), JSON.stringify(notes, null, 2), 'utf-8');
}

function defaultSettings() {
    return {
        fontSize: 16,
        darkMode: false,
        recentFiles: [],
        backupEnabled: false,
        backupFolder: '',
        backupIntervalMinutes: 10,
        lastOpenedNoteId: ''
    };
}

function readSettings() {
    if (!fs.existsSync(settingsFilePath)) return defaultSettings();
    try {
        const raw = fs.readFileSync(settingsFilePath, 'utf-8');
        return { ...defaultSettings(), ...JSON.parse(raw) };
    } catch (error) {
        console.error('Error reading settings:', error);
        return defaultSettings();
    }
}

function writeSettings(settings) {
    ensureUserDataDir();
    fs.writeFileSync(settingsFilePath, JSON.stringify({ ...defaultSettings(), ...settings }, null, 2), 'utf-8');
}

function getFocusedWindow() {
    return BrowserWindow.getFocusedWindow() || mainWindow || BrowserWindow.getAllWindows()[0] || null;
}

function sendToFocused(channel, payload) {
    const win = getFocusedWindow();
    if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function addRecentFile(filePath) {
    if (!filePath) return;
    const settings = readSettings();
    const normalized = path.resolve(filePath);
    const filtered = (settings.recentFiles || []).filter((item) => item !== normalized && fs.existsSync(item));
    settings.recentFiles = [normalized, ...filtered].slice(0, 8);
    writeSettings(settings);
    app.addRecentDocument(normalized);
    createAppMenu();
}

function clearRecentFiles() {
    const settings = readSettings();
    settings.recentFiles = [];
    writeSettings(settings);
    app.clearRecentDocuments();
    createAppMenu();
}

function createWindow() {
    const win = new BrowserWindow({
        width: 1000,
        height: 650,
        title: 'Quick Note Taker',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    win.loadFile('index.html');

    win.on('focus', () => {
        mainWindow = win;
    });

    win.on('close', (event) => {
        if (!isQuiting) {
            event.preventDefault();
            win.hide();
        }
    });

    if (!mainWindow || mainWindow.isDestroyed()) mainWindow = win;
    return win;
}

function buildRecentFilesSubmenu() {
    const recentFiles = (readSettings().recentFiles || []).filter((filePath) => fs.existsSync(filePath));
    if (recentFiles.length === 0) {
        return [{ label: 'No Recent Files', enabled: false }];
    }

    const items = recentFiles.map((filePath) => ({
        label: path.basename(filePath),
        toolTip: filePath,
        click: () => {
            try {
                const text = fs.readFileSync(filePath, 'utf-8');
                sendToFocused('menu-open-recent-file', {
                    success: true,
                    text,
                    filePath,
                    fileName: path.basename(filePath, path.extname(filePath))
                });
                addRecentFile(filePath);
            } catch (error) {
                dialog.showErrorBox('Recent File Error', `Could not open recent file:\n${filePath}\n\n${error.message}`);
            }
        }
    }));

    items.push({ type: 'separator' });
    items.push({ label: 'Clear Recent Files', click: () => clearRecentFiles() });
    return items;
}

function createAppMenu() {
    const menuTemplate = [
        {
            label: 'File',
            submenu: [
                {
                    label: 'New Note',
                    accelerator: 'CmdOrCtrl+N',
                    click: () => sendToFocused('menu-new-note')
                },
                {
                    label: 'New Window',
                    accelerator: 'CmdOrCtrl+Shift+N',
                    click: () => createWindow()
                },
                {
                    label: 'Open File',
                    accelerator: 'CmdOrCtrl+O',
                    click: () => sendToFocused('menu-open-file')
                },
                {
                    label: 'Recent Files',
                    submenu: buildRecentFilesSubmenu()
                },
                { type: 'separator' },
                {
                    label: 'Save',
                    accelerator: 'CmdOrCtrl+S',
                    click: () => sendToFocused('menu-save')
                },
                {
                    label: 'Save As',
                    accelerator: 'CmdOrCtrl+Shift+S',
                    click: () => sendToFocused('menu-save-as')
                },
                {
                    label: 'Export as PDF',
                    accelerator: 'CmdOrCtrl+E',
                    click: () => sendToFocused('menu-export-pdf')
                },
                { type: 'separator' },
                {
                    label: 'Quit',
                    accelerator: 'CmdOrCtrl+Q',
                    click: () => {
                        isQuiting = true;
                        app.quit();
                    }
                }
            ]
        },
        {
            label: 'Help',
            submenu: [
                {
                    label: 'Keyboard Shortcuts',
                    accelerator: 'CmdOrCtrl+H',
                    click: () => sendToFocused('menu-shortcuts')
                }
            ]
        }
    ];

    const menu = Menu.buildFromTemplate(menuTemplate);
    Menu.setApplicationMenu(menu);
}

function createTray() {
    const iconPath = path.join(__dirname, 'assets', 'icon.png');
    let icon = nativeImage.createFromPath(iconPath);

    // Keep the tray feature reliable even when an icon file is missing.
    if (icon.isEmpty()) {
        icon = nativeImage.createFromDataURL('data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#316357"/><path d="M9 7h14v18H9z" fill="#fff"/><path d="M12 12h8M12 16h8M12 20h5" stroke="#316357" stroke-width="2" stroke-linecap="round"/></svg>`));
    }

    icon = icon.resize({ width: 16, height: 16 });
    tray = new Tray(icon);
    tray.setToolTip('Quick Note Taker');
    const trayMenu = Menu.buildFromTemplate([
        {
            label: 'Show Quick Note Taker',
            click: () => {
                const win = getFocusedWindow() || createWindow();
                win.show();
                win.focus();
            }
        },
        { label: 'New Window', click: () => createWindow() },
        { type: 'separator' },
        {
            label: 'Quit',
            click: () => {
                isQuiting = true;
                app.quit();
            }
        }
    ]);
    tray.setContextMenu(trayMenu);
    tray.on('click', () => {
        const win = getFocusedWindow() || createWindow();
        if (win.isVisible()) win.hide();
        else {
            win.show();
            win.focus();
        }
    });
}

function safeFileName(name) {
    return String(name || 'Untitled Note')
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80) || 'Untitled Note';
}

function escapeHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

async function createPdfFromHtml(ownerWindow, title, htmlContent) {
    const pdfWindow = new BrowserWindow({
        show: false,
        width: 800,
        height: 1000,
        parent: ownerWindow || undefined,
        webPreferences: { offscreen: true }
    });

    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
    body { font-family: Arial, sans-serif; padding: 40px; color: #111; line-height: 1.5; }
    h1 { margin-top: 0; font-size: 26px; border-bottom: 1px solid #ddd; padding-bottom: 12px; }
    .content { font-size: 15px; white-space: normal; word-break: break-word; }
</style>
</head>
<body>
    <h1>${escapeHtml(title)}</h1>
    <div class="content">${htmlContent || ''}</div>
</body>
</html>`;

    await pdfWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const data = await pdfWindow.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 }
    });
    pdfWindow.destroy();
    return data;
}

function createBackupNow(reason = 'auto') {
    const settings = readSettings();
    if (!settings.backupEnabled || !settings.backupFolder) return { success: false, error: 'Backup is disabled or no folder is selected.' };

    try {
        fs.mkdirSync(settings.backupFolder, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const backupData = {
            createdAt: new Date().toISOString(),
            reason,
            notes: readNotes(),
            settings: {
                fontSize: settings.fontSize,
                darkMode: settings.darkMode,
                recentFiles: settings.recentFiles
            }
        };
        const backupPath = path.join(settings.backupFolder, `quick-note-backup-${stamp}.json`);
        fs.writeFileSync(backupPath, JSON.stringify(backupData, null, 2), 'utf-8');
        return { success: true, filePath: backupPath };
    } catch (error) {
        console.error('Backup failed:', error);
        return { success: false, error: error.message };
    }
}

function restartBackupTimer() {
    if (backupTimer) {
        clearInterval(backupTimer);
        backupTimer = null;
    }

    const settings = readSettings();
    const minutes = Math.max(1, Number(settings.backupIntervalMinutes) || 10);
    if (!settings.backupEnabled || !settings.backupFolder) return;

    backupTimer = setInterval(() => {
        createBackupNow('scheduled');
    }, minutes * 60 * 1000);
}

app.whenReady().then(() => {
    createWindow();
    createAppMenu();
    createTray();
    restartBackupTimer();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
        else {
            const win = getFocusedWindow();
            if (win) win.show();
        }
    });
});

app.on('before-quit', () => {
    isQuiting = true;
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

// ─── IPC HANDLERS ──────────────────────────────────────────────

ipcMain.handle('save-note', async(event, text) => {
    const filePath = getQuickNotePath();
    fs.writeFileSync(filePath, text, 'utf-8');
    addRecentFile(filePath);
    return { success: true, filePath };
});

ipcMain.handle('load-note', async() => {
    const filePath = getQuickNotePath();
    if (fs.existsSync(filePath)) {
        const text = fs.readFileSync(filePath, 'utf-8');
        addRecentFile(filePath);
        return { success: true, text, filePath };
    }
    return { success: false, text: '', filePath };
});

ipcMain.handle('save-as', async(event, text) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || getFocusedWindow();
    const result = await dialog.showSaveDialog(owner, {
        defaultPath: 'mynote.txt',
        filters: [
            { name: 'Text Files', extensions: ['txt'] },
            { name: 'HTML Files', extensions: ['html'] }
        ]
    });
    if (result.canceled || !result.filePath) return { success: false };
    fs.writeFileSync(result.filePath, text, 'utf-8');
    addRecentFile(result.filePath);
    return { success: true, filePath: result.filePath };
});

ipcMain.handle('new-note', async(event, hasUnsavedChanges) => {
    if (!hasUnsavedChanges) return { proceed: true };
    const owner = BrowserWindow.fromWebContents(event.sender) || getFocusedWindow();
    const result = await dialog.showMessageBox(owner, {
        type: 'warning',
        buttons: ['Cancel', 'Discard Changes'],
        defaultId: 0,
        cancelId: 0,
        title: 'Unsaved Changes',
        message: 'You have unsaved changes.',
        detail: 'Do you want to discard them?'
    });
    return { proceed: result.response === 1 };
});

ipcMain.handle('open-file', async(event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || getFocusedWindow();
    const result = await dialog.showOpenDialog(owner, {
        properties: ['openFile'],
        filters: [
            { name: 'Readable Files', extensions: ['txt', 'md', 'html'] },
            { name: 'All Files', extensions: ['*'] }
        ]
    });
    if (result.canceled || result.filePaths.length === 0) return { success: false };
    const filePath = result.filePaths[0];
    const text = fs.readFileSync(filePath, 'utf-8');
    addRecentFile(filePath);
    return { success: true, text, filePath, fileName: path.basename(filePath, path.extname(filePath)) };
});

ipcMain.handle('smart-save', async(event, text, filePath) => {
    const targetPath = filePath || getQuickNotePath();
    fs.writeFileSync(targetPath, text, 'utf-8');
    addRecentFile(targetPath);
    return { success: true, filePath: targetPath };
});

ipcMain.handle('get-recent-files', async() => {
    return { success: true, recentFiles: (readSettings().recentFiles || []).filter((filePath) => fs.existsSync(filePath)) };
});

ipcMain.handle('clear-recent-files', async() => {
    clearRecentFiles();
    return { success: true };
});

ipcMain.handle('get-notes', async() => ({ success: true, notes: readNotes() }));

ipcMain.handle('save-json-note', async(event, note) => {
    const notes = readNotes();
    const now = new Date().toISOString();
    const noteToSave = {
        id: note.id || Date.now().toString(),
        title: note.title || 'Untitled Note',
        content: note.content || '',
        category: note.category || '',
        pinned: note.pinned || false,
        deleted: note.deleted || false,
        isLocked: note.isLocked || false,
        createdAt: note.createdAt || now,
        updatedAt: now
    };

    const existingIndex = notes.findIndex((item) => item.id === noteToSave.id);
    if (existingIndex >= 0) {
        noteToSave.pinned = notes[existingIndex].pinned || false;
        noteToSave.deleted = notes[existingIndex].deleted || false;
        noteToSave.createdAt = notes[existingIndex].createdAt || now;
        notes[existingIndex] = noteToSave;
    } else {
        notes.unshift(noteToSave);
    }

    writeNotes(notes);
    return { success: true, note: noteToSave, notes };
});

ipcMain.handle('delete-json-note', async(event, noteId) => {
    const notes = readNotes();
    const index = notes.findIndex((note) => note.id === noteId);
    if (index !== -1) notes[index].deleted = true;
    writeNotes(notes);
    return { success: true, notes };
});

ipcMain.handle('restore-json-note', async(event, noteId) => {
    const notes = readNotes();
    const index = notes.findIndex((note) => note.id === noteId);
    if (index !== -1) notes[index].deleted = false;
    writeNotes(notes);
    return { success: true, notes };
});

ipcMain.handle('permanent-delete-json-note', async(event, noteId) => {
    const updatedNotes = readNotes().filter((note) => note.id !== noteId);
    writeNotes(updatedNotes);
    return { success: true, notes: updatedNotes };
});

ipcMain.handle('delete-all-notes', async() => {
    writeNotes([]);
    const quickNotePath = getQuickNotePath();
    if (fs.existsSync(quickNotePath)) fs.unlinkSync(quickNotePath);
    return { success: true };
});

ipcMain.handle('toggle-pin', async(event, id) => {
    const notes = readNotes();
    const index = notes.findIndex((n) => n.id === id);
    if (index === -1) return { success: false };
    notes[index].pinned = !notes[index].pinned;
    writeNotes(notes);
    return { success: true, pinned: notes[index].pinned };
});

ipcMain.handle('get-settings', async() => readSettings());

ipcMain.handle('show-notification', async(event, title, body) => {
    if (Notification.isSupported()) {
        new Notification({ title: title || 'Quick Note Taker', body: body || '' }).show();
        return { success: true };
    }
    return { success: false, error: 'Native notifications are not supported on this system.' };
});

ipcMain.handle('save-settings', async(event, settings) => {
    const current = readSettings();
    const updated = { ...current, ...settings };
    writeSettings(updated);
    restartBackupTimer();
    return { success: true, settings: updated };
});

ipcMain.handle('choose-backup-folder', async(event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || getFocusedWindow();
    const result = await dialog.showOpenDialog(owner, {
        title: 'Choose Auto Backup Folder',
        properties: ['openDirectory', 'createDirectory']
    });
    if (result.canceled || result.filePaths.length === 0) return { success: false };
    const settings = readSettings();
    settings.backupFolder = result.filePaths[0];
    settings.backupEnabled = true;
    writeSettings(settings);
    restartBackupTimer();
    return { success: true, folder: result.filePaths[0], settings };
});

ipcMain.handle('run-backup-now', async() => createBackupNow('manual'));

ipcMain.handle('export-note-as-pdf', async(event, noteData) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || getFocusedWindow();
    const result = await dialog.showSaveDialog(owner, {
        defaultPath: `${safeFileName(noteData && noteData.title)}.pdf`,
        filters: [{ name: 'PDF Documents', extensions: ['pdf'] }]
    });
    if (result.canceled || !result.filePath) return { success: false };

    try {
        const pdfData = await createPdfFromHtml(owner, noteData.title || 'Untitled Note', noteData.content || '');
        fs.writeFileSync(result.filePath, pdfData);
        addRecentFile(result.filePath);
        return { success: true, filePath: result.filePath };
    } catch (error) {
        return { success: false, error: error.message };
    }
});

ipcMain.handle('export-to-pdf', async(event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || getFocusedWindow();
    const result = await dialog.showSaveDialog(owner, {
        defaultPath: 'note-export.pdf',
        filters: [{ name: 'PDF Documents', extensions: ['pdf'] }]
    });
    if (result.canceled || !result.filePath) return { success: false };

    try {
        const data = await owner.webContents.printToPDF({ printBackground: true, pageSize: 'A4' });
        fs.writeFileSync(result.filePath, data);
        addRecentFile(result.filePath);
        return { success: true, filePath: result.filePath };
    } catch (error) {
        return { success: false, error: error.message };
    }
});

ipcMain.handle('encrypt-text', async(event, text, password) => {
    try {
        const key = crypto.createHash('sha256').update(password).digest();
        const iv = crypto.randomBytes(16);
        const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
        let encrypted = cipher.update(text, 'utf8', 'hex');
        encrypted += cipher.final('hex');
        return `${iv.toString('hex')}:${encrypted}`;
    } catch (error) {
        return text;
    }
});

ipcMain.handle('decrypt-text', async(event, encryptedText, password) => {
    try {
        const parts = encryptedText.split(':');
        const iv = Buffer.from(parts.shift(), 'hex');
        const encrypted = parts.join(':');
        const key = crypto.createHash('sha256').update(password).digest();
        const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
        let decrypted = decipher.update(encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    } catch (error) {
        return null;
    }
});

ipcMain.handle('new-window', async() => {
    createWindow();
    return { success: true };
});
