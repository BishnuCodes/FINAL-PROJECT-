window.addEventListener('DOMContentLoaded', async() => {

    // ─── DOM References ───────────────────────────────────────────
    const noteDiv = document.getElementById('note'); // Updated to support div container
    const titleInput = document.getElementById('note-title');
    const categoryInput = document.getElementById('note-category');
    const saveBtn = document.getElementById('save');
    const saveAsBtn = document.getElementById('save-as');
    const newNoteBtn = document.getElementById('new-note');
    const openFileBtn = document.getElementById('open-file');
    const deleteAllBtn = document.getElementById('delete-all');
    const statusEl = document.getElementById('save_status');
    const filePathEl = document.getElementById('file_path');
    const notesList = document.getElementById('notes-list');
    const fontIncreaseBtn = document.getElementById('font-increase');
    const fontDecreaseBtn = document.getElementById('font-decrease');
    const darkModeBtn = document.getElementById('dark-mode-toggle');
    const searchInput = document.getElementById('search');
    const categoryFilterEl = document.getElementById('category-filter');
    const newWindowBtn = document.getElementById('new-window');
    const backupIntervalInput = document.getElementById('backup-interval');
    const chooseBackupFolderBtn = document.getElementById('choose-backup-folder');
    const backupNowBtn = document.getElementById('backup-now');
    const backupToggleBtn = document.getElementById('backup-toggle');

    // FEATURE DOM HOOKS
    const exportPdfBtn = document.getElementById('export-pdf');
    const lockNoteBtn = document.getElementById('lock-note-btn');
    const viewNotesBtn = document.getElementById('view-notes-btn');
    const viewTrashBtn = document.getElementById('view-trash-btn');
    const shortcutModal = document.getElementById('shortcut-modal');
    const shortcutClose = document.getElementById('shortcut-close-btn');

    // ─── State Configuration ──────────────────────────────────────
    let notes = [];
    let currentNoteId = null;
    let currentFilePath = null;
    let autoSaveTimer = null;
    let lastSavedTitle = '';
    let lastSavedText = '';
    let currentView = 'notes'; // Tracking layout ('notes' or 'trash')
    let activeNotePassword = ''; // Tracking unlocked runtime credentials
    let appSettings = {};
    let localBackupTimer = null;

    // ─── Core Helpers ─────────────────────────────────────────────
    function getCurrentTitle() { return titleInput.value.trim() || 'Untitled Note'; }

    function getCurrentText() { return noteDiv.innerHTML; } // Captures HTML for Rich Text
    function hasUnsavedChanges() { return getCurrentTitle() !== lastSavedTitle || getCurrentText() !== lastSavedText; }

    function updateSavedSnapshot() { lastSavedTitle = getCurrentTitle();
        lastSavedText = getCurrentText(); }

    function setStatus(message) { statusEl.textContent = message; }

    function setEditorHtml(value) {
        noteDiv.innerHTML = value || '';
    }

    function setEditorPlainText(value) {
        // Used for .txt files so text opens safely instead of being interpreted as HTML.
        noteDiv.textContent = value || '';
    }

    async function rememberLastOpenedNote(noteId) {
        appSettings = { ...appSettings, lastOpenedNoteId: noteId || '' };
        await window.electronAPI.saveSettings({ lastOpenedNoteId: noteId || '' });
    }

    function setBackupUI() {
        const enabled = Boolean(appSettings.backupEnabled && appSettings.backupFolder);
        backupToggleBtn.textContent = enabled ? '⏸ Turn Backup Off' : '▶ Turn Backup On';
        backupIntervalInput.value = appSettings.backupIntervalMinutes || 10;
        chooseBackupFolderBtn.title = appSettings.backupFolder || 'No backup folder selected';
    }

    function restartLocalBackupTimer() {
        if (localBackupTimer) {
            clearInterval(localBackupTimer);
            localBackupTimer = null;
        }
        const enabled = Boolean(appSettings.backupEnabled && appSettings.backupFolder);
        const minutes = Math.max(1, Number(appSettings.backupIntervalMinutes) || 10);
        if (!enabled) return;
        localBackupTimer = setInterval(async() => {
            const result = await window.electronAPI.runBackupNow();
            if (result.success) setStatus(`Auto backup saved: ${result.filePath}`);
        }, minutes * 60 * 1000);
    }

    async function saveBackupSettings(partial = {}) {
        appSettings = { ...appSettings, ...partial };
        const result = await window.electronAPI.saveSettings(appSettings);
        if (result.success) appSettings = result.settings || appSettings;
        setBackupUI();
        restartLocalBackupTimer();
    }

    // FEATURE 1 RE-ROUTING: Strips raw text out of innerHTML framework for Word Count
    function updateWordCount() {
        const text = noteDiv.innerText || '';
        const characters = text.length;
        const words = text.trim() === '' ? 0 : text.trim().split(/\s+/).length;
        document.getElementById('word-count').textContent = `Words: ${words} | Characters: ${characters}`;
    }

    // Font Configuration Layer
    let currentFontSize = 16;

    function applyFontSize(size) {
        currentFontSize = Math.min(32, Math.max(10, size));
        noteDiv.style.fontSize = `${currentFontSize}px`;
    }

    fontIncreaseBtn.addEventListener('click', async() => {
        applyFontSize(currentFontSize + 2);
        appSettings.fontSize = currentFontSize;
        await window.electronAPI.saveSettings({ fontSize: currentFontSize });
    });

    fontDecreaseBtn.addEventListener('click', async() => {
        applyFontSize(currentFontSize - 2);
        appSettings.fontSize = currentFontSize;
        await window.electronAPI.saveSettings({ fontSize: currentFontSize });
    });

    // Dark Mode Theme Management
    let isDarkMode = false;

    function applyDarkMode(enabled) {
        isDarkMode = enabled;
        if (enabled) {
            document.body.classList.add('dark-mode');
            darkModeBtn.textContent = '☀️ Light Mode';
        } else {
            document.body.classList.remove('dark-mode');
            darkModeBtn.textContent = '🌙 Dark Mode';
        }
    }

    darkModeBtn.addEventListener('click', async() => {
        applyDarkMode(!isDarkMode);
        await window.electronAPI.saveSettings({ darkMode: isDarkMode });
    });

    // Category Color Generation
    function getCategoryColor(category) {
        if (!category) return '#888888';
        let hash = 0;
        for (let i = 0; i < category.length; i++) { hash = category.charCodeAt(i) + ((hash << 5) - hash); }
        const hue = Math.abs(hash) % 360;
        return `hsl(${hue}, 60%, 40%)`;
    }

    function updateCategoryFilter() {
        const currentValue = categoryFilterEl.value;
        const categories = [...new Set(notes.map((n) => n.category).filter(Boolean))];
        categoryFilterEl.innerHTML = '<option value="">All Categories</option>';
        categories.forEach((cat) => {
            const option = document.createElement('option');
            option.value = cat;
            option.textContent = cat;
            if (cat === currentValue) option.selected = true;
            categoryFilterEl.appendChild(option);
        });
    }

    categoryFilterEl.addEventListener('change', () => { renderNoteList(searchInput.value); });

    // FEATURE IMPLEMENTATION: Note List View Switcher & Trash Logic Integration
    function renderNoteList(filter = '') {
        notesList.innerHTML = '';
        const categoryFilter = categoryFilterEl.value;

        let filtered = notes.filter((note) => {
            const isDeleted = note.deleted || false;
            const matchesTab = (currentView === 'notes' && !isDeleted) || (currentView === 'trash' && isDeleted);

            const matchesSearch = filter.trim() === '' ||
                (note.title || '').toLowerCase().includes(filter.toLowerCase()) ||
                (note.content || '').toLowerCase().includes(filter.toLowerCase());

            const matchesCategory = categoryFilter === '' || (note.category || '') === categoryFilter;
            return matchesTab && matchesSearch && matchesCategory;
        });

        filtered.sort((a, b) => {
            if (a.pinned && !b.pinned) return -1;
            if (!a.pinned && b.pinned) return 1;
            return new Date(b.updatedAt) - new Date(a.updatedAt);
        });

        if (filtered.length === 0) {
            const emptyMessage = document.createElement('p');
            emptyMessage.textContent = currentView === 'trash' ? 'Trash Bin is empty.' : 'No notes found.';
            emptyMessage.style.color = 'var(--text-muted)';
            notesList.appendChild(emptyMessage);
            updateCategoryFilter();
            return;
        }

        filtered.forEach((note) => {
            const item = document.createElement('div');
            item.className = 'note-item' + (note.id === currentNoteId ? ' active' : '');

            if (currentView === 'trash') {
                // Render with dedicated Trash controls
                item.innerHTML = `
                    <button class="note-item-perm-delete" style="background:#e74c3c; border:none; color:white; padding:4px 8px; border-radius:4px; font-size:11px; float:right;">Permanent</button>
                    <button class="note-item-restore" style="background:#2ecc71; border:none; color:white; padding:4px 8px; border-radius:4px; font-size:11px; float:right; margin-right:4px;">Restore</button>
                    <div class="note-item-title">🗑️ ${note.title || 'Untitled'}</div>
                    <div class="note-item-date">${new Date(note.updatedAt).toLocaleDateString()}</div>
                `;

                item.querySelector('.note-item-restore').addEventListener('click', async(e) => {
                    e.stopPropagation();
                    const res = await window.electronAPI.restoreJsonNote(note.id);
                    if (res.success) { notes = res.notes;
                        renderNoteList(searchInput.value);
                        setStatus('Note restored.'); }
                });

                item.querySelector('.note-item-perm-delete').addEventListener('click', async(e) => {
                    e.stopPropagation();
                    const res = await window.electronAPI.permanentDeleteJsonNote(note.id);
                    if (res.success) { notes = res.notes;
                        renderNoteList(searchInput.value);
                        setStatus('Note purged forever.'); }
                });

                item.addEventListener('click', (e) => e.stopPropagation()); // Lock viewport action inside Trash
            } else {
                // Standard Active notes display layout
                const categoryColor = getCategoryColor(note.category);
                const badgeHtml = note.category ? `<span class="category-badge" style="background:${categoryColor}">${note.category}</span>` : '';
                const lockBadge = note.isLocked ? '🔒 ' : '';

                item.innerHTML = `
                    <button class="note-item-delete" data-id="${note.id}">✕</button>
                    <button class="note-item-pin" data-id="${note.id}">${note.pinned ? '📌' : '☆'}</button>
                    <div class="note-item-title">${note.pinned ? '📌 ' : ''}${lockBadge}${note.title || 'Untitled'}</div>
                    ${badgeHtml}
                    <div class="note-item-date">${new Date(note.updatedAt).toLocaleDateString()}</div>
                `;

                item.querySelector('.note-item-pin').addEventListener('click', async(e) => {
                    e.stopPropagation();
                    const result = await window.electronAPI.togglePin(note.id);
                    if (result.success) {
                        const index = notes.findIndex((n) => n.id === note.id);
                        if (index !== -1) notes[index].pinned = result.pinned;
                        renderNoteList(searchInput.value);
                    }
                });

                item.querySelector('.note-item-delete').addEventListener('click', async(e) => {
                    e.stopPropagation();
                    await deleteNote(note.id);
                });

                item.addEventListener('click', async() => { await openJsonNote(note.id); });
            }

            notesList.appendChild(item);
        });

        updateCategoryFilter();
    }

    searchInput.addEventListener('input', () => { renderNoteList(searchInput.value); });

    // Tabs View Event Click Handlers
    viewNotesBtn.addEventListener('click', () => {
        currentView = 'notes';
        viewNotesBtn.style.background = 'var(--bg-note-item-active)';
        viewTrashBtn.style.background = 'var(--bg-note-item)';
        renderNoteList(searchInput.value);
    });

    viewTrashBtn.addEventListener('click', () => {
        currentView = 'trash';
        viewTrashBtn.style.background = 'var(--bg-note-item-active)';
        viewNotesBtn.style.background = 'var(--bg-note-item)';
        renderNoteList(searchInput.value);
    });

    // Helper overlay to capture password validation strings securely
    function triggerPasswordModal(promptTitle, callback) {
        const modal = document.getElementById('password-modal');
        const heading = document.getElementById('password-modal-title');
        const input = document.getElementById('password-input');
        const okBtn = document.getElementById('password-submit-btn');
        const cancelBtn = document.getElementById('password-cancel-btn');

        heading.textContent = promptTitle;
        input.value = '';
        modal.style.display = 'flex';
        input.focus();

        function detach() {
            modal.style.display = 'none';
            okBtn.removeEventListener('click', confirm);
            cancelBtn.removeEventListener('click', close);
        }

        function confirm() { detach();
            callback(input.value); }

        function close() { detach();
            callback(null); }

        okBtn.addEventListener('click', confirm);
        cancelBtn.addEventListener('click', close);
    }

    function clearEditor() {
        currentNoteId = null;
        currentFilePath = null;
        activeNotePassword = '';
        titleInput.value = '';
        setEditorHtml('');
        categoryInput.value = '';
        filePathEl.textContent = '';
        lockNoteBtn.textContent = '🔒 Lock Note';
        updateSavedSnapshot();
        updateWordCount();
        renderNoteList(searchInput.value);
    }

    async function loadNotes() {
        const result = await window.electronAPI.getNotes();
        if (result.success) {
            notes = result.notes || [];
            renderNoteList(searchInput.value);
            const activeNotes = notes.filter(n => !n.deleted);
            const lastOpened = activeNotes.find(n => n.id === appSettings.lastOpenedNoteId);
            if (lastOpened) {
                await openJsonNote(lastOpened.id, false);
            } else if (activeNotes.length > 0) {
                await openJsonNote(activeNotes[0].id, false);
            } else {
                const oldTxt = await window.electronAPI.loadNote();
                if (oldTxt && oldTxt.success && oldTxt.text) {
                    titleInput.value = 'Quick Note';
                    setEditorPlainText(oldTxt.text);
                    currentFilePath = oldTxt.filePath;
                    filePathEl.textContent = `Loaded automatically from: ${oldTxt.filePath}`;
                    updateSavedSnapshot();
                    updateWordCount();
                    setStatus('Loaded saved .txt note automatically.');
                } else {
                    clearEditor();
                }
            }
        }
    }

    // FEATURE: Opening Locked notes safely with confirmation overlays
    async function openJsonNote(noteId, checkChanges = true) {
        if (checkChanges && hasUnsavedChanges()) {
            const confirmResult = await window.electronAPI.newNote(true);
            if (!confirmResult.proceed) { setStatus('Navigation cancelled.'); return; }
        }

        const note = notes.find((item) => item.id === noteId);
        if (!note) return;

        let contentToDisplay = note.content || '';
        let targetPassword = '';

        if (note.isLocked) {
            const inputPwd = await new Promise((resolve) => {
                triggerPasswordModal('This note is password protected:', resolve);
            });
            if (inputPwd === null) { setStatus('Unlock cancelled.'); return; }

            const decrypted = await window.electronAPI.decryptText(note.content, inputPwd);
            if (decrypted === null) { setStatus('Authentication Error: Invalid Password.'); return; }

            contentToDisplay = decrypted;
            targetPassword = inputPwd;
        }

        currentNoteId = note.id;
        currentFilePath = null;
        activeNotePassword = targetPassword;

        titleInput.value = note.title || 'Untitled Note';
        setEditorHtml(contentToDisplay);
        categoryInput.value = note.category || '';
        filePathEl.textContent = 'Saved in notes.json';

        lockNoteBtn.textContent = note.isLocked ? '🔓 Unlock Note' : '🔒 Lock Note';

        updateSavedSnapshot();
        updateWordCount();
        renderNoteList(searchInput.value);
        await rememberLastOpenedNote(currentNoteId);
        setStatus('Note opened.');
    }

    // FEATURE: Saving encrypted notes safely via operational memory credentials
    async function saveCurrentNote() {
        let contentPayload = noteDiv.innerHTML;
        const matchingNote = notes.find(n => n.id === currentNoteId);
        let expectsLock = matchingNote ? (matchingNote.isLocked || false) : false;

        if (expectsLock && activeNotePassword) {
            contentPayload = await window.electronAPI.encryptText(contentPayload, activeNotePassword);
        }

        const noteObj = {
            id: currentNoteId,
            title: getCurrentTitle(),
            content: contentPayload,
            category: categoryInput.value.trim() || '',
            isLocked: expectsLock
        };

        const result = await window.electronAPI.saveJsonNote(noteObj);
        if (result.success) {
            currentNoteId = result.note.id;
            notes = result.notes;
            updateSavedSnapshot();
            renderNoteList(searchInput.value);
            await rememberLastOpenedNote(currentNoteId);
            setStatus(`Saved at ${new Date().toLocaleTimeString()}`);
            if (currentFilePath) {
                await window.electronAPI.smartSave(noteDiv.innerText, currentFilePath);
                filePathEl.textContent = `Also saved to: ${currentFilePath}`;
            } else {
                const txtResult = await window.electronAPI.saveNote(noteDiv.innerText);
                filePathEl.textContent = txtResult.success ? `Saved in notes.json and .txt backup: ${txtResult.filePath}` : 'Saved in notes.json';
            }
        }
    }

    // FEATURE: Cryptographic Note Toggle Mechanism
    lockNoteBtn.addEventListener('click', async() => {
        if (!currentNoteId) { setStatus('Save note once before establishing lock settings.'); return; }
        const targetNote = notes.find(n => n.id === currentNoteId);
        if (!targetNote) return;

        if (targetNote.isLocked) {
            targetNote.isLocked = false;
            activeNotePassword = '';
            lockNoteBtn.textContent = '🔒 Lock Note';
            setStatus('Password lock stripped. Remember to save.');
            await saveCurrentNote();
        } else {
            triggerPasswordModal('Set a master password for this note:', async(pwd) => {
                if (!pwd) { setStatus('Lock operation canceled.'); return; }
                activeNotePassword = pwd;
                targetNote.isLocked = true;
                lockNoteBtn.textContent = '🔓 Unlock Note';
                setStatus('Encryption credentials loaded.');
                await saveCurrentNote();
            });
        }
    });

    async function newNote() {
        const confirmResult = await window.electronAPI.newNote(hasUnsavedChanges());
        if (!confirmResult.proceed) { setStatus('Creation aborted.'); return; }
        clearEditor();
        setStatus('New clean workspace initialized.');
    }

    async function deleteNote(noteId) {
        const confirmResult = await window.electronAPI.newNote(true);
        if (!confirmResult.proceed) return;

        const result = await window.electronAPI.deleteJsonNote(noteId);
        if (result.success) {
            notes = result.notes;
            if (currentNoteId === noteId) clearEditor();
            renderNoteList(searchInput.value);
            setStatus('Note soft-deleted to Trash.');
        }
    }

    async function saveAsFile() {
        const result = await window.electronAPI.saveAs(noteDiv.innerText);
        if (result.success) {
            currentFilePath = result.filePath;
            filePathEl.textContent = `Saved as: ${result.filePath}`;
            updateSavedSnapshot();
            setStatus('Save As finalized.');
        } else { setStatus('Save As canceled.'); }
    }

    async function openFile() {
        if (hasUnsavedChanges()) {
            const confirmResult = await window.electronAPI.newNote(true);
            if (!confirmResult.proceed) return;
        }
        const result = await window.electronAPI.openFile();
        if (result.success) {
            currentNoteId = null;
            currentFilePath = result.filePath;
            activeNotePassword = '';
            titleInput.value = result.fileName || 'Imported File';
            setEditorPlainText(result.text || '');
            categoryInput.value = '';
            filePathEl.textContent = `Opened file: ${result.filePath}`;
            lockNoteBtn.textContent = '🔒 Lock Note';
            updateSavedSnapshot();
            updateWordCount();
            renderNoteList(searchInput.value);
            setStatus('External file mounted.');
        }
    }

    async function deleteAllNotes() {
        const confirmResult = await window.electronAPI.newNote(true);
        if (!confirmResult.proceed) return;
        const result = await window.electronAPI.deleteAllNotes();
        if (result.success) { notes = [];
            clearEditor();
            setStatus('App data cleared.'); }
    }

    function scheduleAutoSave() {
        setStatus('Typing parsed...');
        clearTimeout(autoSaveTimer);
        autoSaveTimer = setTimeout(async() => {
            if (hasUnsavedChanges()) {
                await saveCurrentNote();
                setStatus(`Auto-saved at ${new Date().toLocaleTimeString()}`);
            }
        }, 5000);
    }

    // FEATURE: Export current note content as a clean PDF file
    exportPdfBtn.addEventListener('click', async() => {
        setStatus('Creating PDF from current note...');
        const res = await window.electronAPI.exportNoteAsPDF({
            title: getCurrentTitle(),
            content: noteDiv.innerHTML
        });
        if (res.success) setStatus(`Exported PDF: ${res.filePath}`);
        else if (res.error) setStatus(`PDF export error: ${res.error}`);
        else setStatus('PDF export cancelled.');
    });

    // FEATURE: Rich Text Editor Format Action listeners
    function applyFormat(command) {
        noteDiv.focus();
        document.execCommand(command, false, null);
        updateWordCount();
        scheduleAutoSave();
    }

    document.getElementById('btn-bold').addEventListener('click', () => applyFormat('bold'));
    document.getElementById('btn-italic').addEventListener('click', () => applyFormat('italic'));
    document.getElementById('btn-underline').addEventListener('click', () => applyFormat('underline'));

    saveBtn.addEventListener('click', async() => {
        await saveCurrentNote();
        await window.electronAPI.showNotification('Note Saved', `"${titleInput.value || 'Untitled'}" saved successfully.`);
    });

    saveAsBtn.addEventListener('click', async() => { await saveAsFile(); });
    newNoteBtn.addEventListener('click', async() => { await newNote(); });
    openFileBtn.addEventListener('click', async() => { await openFile(); });
    newWindowBtn.addEventListener('click', async() => { await window.electronAPI.newWindow(); });
    deleteAllBtn.addEventListener('click', async() => { await deleteAllNotes(); });

    chooseBackupFolderBtn.addEventListener('click', async() => {
        const result = await window.electronAPI.chooseBackupFolder();
        if (result.success) {
            appSettings = result.settings || { ...appSettings, backupFolder: result.folder, backupEnabled: true };
            setBackupUI();
            restartLocalBackupTimer();
            setStatus(`Backup folder selected: ${result.folder}`);
        } else {
            setStatus('Backup folder selection cancelled.');
        }
    });

    backupIntervalInput.addEventListener('change', async() => {
        const minutes = Math.max(1, Number(backupIntervalInput.value) || 10);
        await saveBackupSettings({ backupIntervalMinutes: minutes });
        setStatus(`Backup interval set to ${minutes} minute(s).`);
    });

    backupToggleBtn.addEventListener('click', async() => {
        const shouldEnable = !(appSettings.backupEnabled && appSettings.backupFolder);
        if (shouldEnable && !appSettings.backupFolder) {
            const result = await window.electronAPI.chooseBackupFolder();
            if (!result.success) { setStatus('Choose a folder first to enable backup.'); return; }
            appSettings = result.settings || { ...appSettings, backupFolder: result.folder, backupEnabled: true };
        } else {
            await saveBackupSettings({ backupEnabled: shouldEnable });
        }
        if (shouldEnable) await saveBackupSettings({ backupEnabled: true });
        setStatus(shouldEnable ? 'Auto backup enabled.' : 'Auto backup disabled.');
    });

    backupNowBtn.addEventListener('click', async() => {
        if (!appSettings.backupFolder) {
            const result = await window.electronAPI.chooseBackupFolder();
            if (!result.success) { setStatus('Backup cancelled: no folder selected.'); return; }
            appSettings = result.settings || { ...appSettings, backupFolder: result.folder, backupEnabled: true };
            setBackupUI();
        }
        const result = await window.electronAPI.runBackupNow();
        if (result.success) setStatus(`Backup saved: ${result.filePath}`);
        else setStatus(`Backup failed: ${result.error}`);
    });

    noteDiv.addEventListener('input', () => { updateWordCount();
        scheduleAutoSave(); });
    titleInput.addEventListener('input', () => { scheduleAutoSave(); });
    categoryInput.addEventListener('input', () => { scheduleAutoSave(); });

    // FEATURE: Keyboard shortcuts dialog modal listener management
    window.electronAPI.onMenuAction('menu-shortcuts', () => { shortcutModal.style.display = 'flex'; });
    shortcutClose.addEventListener('click', () => { shortcutModal.style.display = 'none'; });

    window.electronAPI.onMenuAction('menu-new-note', () => newNoteBtn.click());
    window.electronAPI.onMenuAction('menu-open-file', () => openFileBtn.click());
    window.electronAPI.onMenuAction('menu-save', () => saveBtn.click());
    window.electronAPI.onMenuAction('menu-save-as', () => saveAsBtn.click());
    window.electronAPI.onMenuAction('menu-export-pdf', () => exportPdfBtn.click());
    window.electronAPI.onMenuAction('menu-open-recent-file', async(payload) => {
        if (!payload || !payload.success) return;
        if (hasUnsavedChanges()) {
            const confirmResult = await window.electronAPI.newNote(true);
            if (!confirmResult.proceed) return;
        }
        currentNoteId = null;
        currentFilePath = payload.filePath;
        activeNotePassword = '';
        titleInput.value = payload.fileName || 'Recent File';
        setEditorPlainText(payload.text || '');
        categoryInput.value = '';
        filePathEl.textContent = `Opened recent file: ${payload.filePath}`;
        lockNoteBtn.textContent = '🔒 Lock Note';
        updateSavedSnapshot();
        updateWordCount();
        renderNoteList(searchInput.value);
        setStatus('Recent file opened.');
    });

    const settings = await window.electronAPI.getSettings();
    appSettings = settings || {};
    applyFontSize(appSettings.fontSize || 16);
    applyDarkMode(appSettings.darkMode || false);
    setBackupUI();
    restartLocalBackupTimer();

    await loadNotes();
});