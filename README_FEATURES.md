# Quick Note Taker - Group 5

## Final Project - Electron Desktop Note Taking App
**Quick Note Taker** is a simple and user-friendly desktop app for managing notes. Users can write notes, save them, open existing text files, export notes as PDF, format text using bold, italic, and underline, and keep notes safe using password protection. The app also supports automatic backup, recent file history, and multiple windows so users can work with more than one note at the same time.

This application is designed to make daily note-taking easier, faster, and more organized. Users can quickly access their previous files, protect important notes, and create backup copies to avoid data loss. The multiple window feature helps users compare notes or work on different notes side by side. Overall, Quick Note Taker provides a clean and practical desktop experience for students, office users, and anyone who needs a simple note management tool.

---

## 5.1 Group Information

**Group Number:** Group 5

1. **Gurung Aliza**
   **Student ID:** 2024791005
   **Role / Feature Built:** Recent Files list in the File menu

2. **Bajagain Srijana**
   **Student ID:** 2024791032
   **Role / Feature Built:** Export a note as PDF file

3. **BANIYA SWOSTIKA**
   **Student ID:** 2024691029
   **Role / Feature Built:** Auto-backup notes to a chosen folder at a set of interval

4. **SHERPA MINGMAR DORJEY**
   **Student ID:** 2024591048
   **Role / Feature Built:** Rich text editor: bold, italic Underline Formatting
# GROUP lEADER 
5. **SHARMA SUTIHAR BISHNU KUMAR** 
   **Student ID:** 2024791041
   **Role / Feature Built:**

   * Multiple windows: open note in a separate Windows
   * Password Protection for Individual Notes

---

## 5.2 App Description

**QUICK--NOTE--TAKER** 
---

## 5.3 New Features Added

### 1. Recent Files list in the File menu

**Built by:** Gurung Aliza - 2024791005

**Description:**
This feature stores recently used files inside the **File > Recent Files** menu. When a user opens a file, saves a file using Save As, or exports a note as PDF, the file is automatically added to the recent files list. This makes it easier for users to quickly reopen files without searching for them again. A **Clear Recent Files** option is also included to remove the recent file history.

**Files Modified:**

* `main.js`
* `preload.js`
* `renderer.js`

---

### 2. Export a note as PDF file

**Built by:** Bajagain Srijana - 2024791032

**Description:**
This feature allows users to export the current note as a PDF file. Users can export by clicking the **Export PDF** button or by selecting **File > Export as PDF** from the menu. The exported PDF contains only the note title and note body, so it looks clean and professional. The app sidebar and extra interface elements are not included in the exported PDF.

**Files Modified:**

* `main.js`
* `preload.js`
* `renderer.js`

---

### 3. Auto-backup notes to a chosen folder at a set of interval

**Built by:** BANIYA SWOSTIKA - 2024691029

**Description:**
This feature protects the user’s notes by automatically creating backup files. Users can choose a backup folder and set the backup interval in minutes. The app then saves backup copies as timestamped JSON files. A **Backup Now** button is also included so users can manually create a backup whenever needed.

**Files Modified:**

* `main.js`
* `preload.js`
* `renderer.js`

---

### 4. Rich text editor: bold, italic Underline Formatting

**Built by:** SHERPA MINGMAR DORJEY - 2024591048

**Description:**
This feature improves the note editor by adding text formatting options. Users can make selected text **bold**, *italic*, or underlined using toolbar buttons. The formatted content is saved in `notes.json` as HTML content, so the formatting remains available when the note is opened again.

**Files Modified:**

* `index.html`
* `renderer.js`
* `style.css`

---

### 5. Multiple windows: open note in a separate Windows

**Built by:** SHARMA SUTIHAR BISHNU KUMAR - 2024791041

**Description:**
This feature allows users to open a note in a separate window. It is useful when users want to view, edit, or compare multiple notes at the same time without closing the main editor. For example, a user can keep one note open for reference while writing another note in a different window. This improves multitasking and makes the app more flexible for daily note management.
Users can open a separate note window in three ways: by clicking the **New Window** button, selecting **File > New Window** from the app menu, or using the keyboard shortcut **Ctrl + Shift + N**. This feature gives the app a more native desktop experience and makes it easier to work with multiple notes efficiently.


**Files Modified:**

* `main.js`
* `preload.js`
* `renderer.js`

---

### 6. Password Protection for Individual Notes

**Built by:** SHARMA SUTIHAR BISHNU KUMAR - 2024791041

**Description:**
This feature allows users to protect individual notes with a password. It is useful for notes that contain private, personal, or important information. When a note is password protected, the user must enter the correct password before opening, viewing, or editing the note content.
This feature improves the privacy and security of the application because other users cannot easily access protected notes. It is especially helpful when the app is used on a shared computer or when the user wants to keep important information confidential. Overall, password protection makes the note-taking app safer and more reliable for personal use.

**Files Modified:**

* `main.js`
* `preload.js`
* `renderer.js`

---

## 5.4 How to Run the App

Follow these steps to run the app from source code:

1. Install **Node.js** from https://nodejs.org
2. Open a terminal in the project folder
3. Run the following command:

```bash
npm install
```

4. Run the app:

```bash
npm start
```

---

## 5.5 How to Install the App

After packaging the app, install it using the installer file from the `dist/` folder.

### Windows

Run the `.exe` installer from the `dist/` folder.


## Final Project Summary

This final project upgrades a basic note-taking app into a more complete desktop application. The added features make the app easier to use, more organized, safer, and more practical for daily note-taking. Features like recent files, PDF export, auto-backup, rich text formatting, multiple windows, and password protection improve the overall user experience and make the project suitable as a final Electron.js desktop application.


 # THANK YOU 