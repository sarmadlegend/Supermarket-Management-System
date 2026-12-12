# Installation Guide

## Supermarket Management System – Al-Madina Mart

### 1. System Requirements

Recommended requirements:

- Operating System: Windows, Linux, or macOS
- Web Browser: Google Chrome or another modern browser
- Code Editor: Visual Studio Code
- Extension: Live Server
- RAM: 4 GB recommended
- Free Storage: Approximately 500 MB recommended

### 2. Download the Project

1. Open the GitHub repository.
2. Click the green **Code** button.
3. Select **Download ZIP**.
4. Extract the downloaded ZIP file.

### 3. Open the Project

1. Open Visual Studio Code.
2. Select File → Open Folder.
3. Choose the extracted project folder.
4. Wait for the project files to load.

### 4. Install Live Server

1. Open the Extensions section in VS Code.
2. Search for Live Server.
3. Install the Live Server extension by Ritwick Dey.

### 5. Run the Application

1. Find `index.html` in the project folder.
2. Right-click the file.
3. Select **Open with Live Server**.
4. The application will open in your default browser.

Example local address:

`http://127.0.0.1:5500/index.html`

The port number may differ depending on your Live Server configuration.

### 6. First-Time Setup

1. Open the application.
2. Complete the initial administrator setup if prompted.
3. Configure application settings.
4. Create staff accounts and assign appropriate permissions.
5. Add or review products and categories.
6. Create an initial data backup.

### 7. Data Storage Information

The browser version uses Local Storage.

Important points:

- Data is saved in the current browser and website origin.
- Opening the project through a different origin may show different data.
- Clearing browser site data may remove locally stored application data.
- Export backups regularly and store them safely.

### 8. Optional Server Mode

The project documentation also describes an optional Node.js server mode.

Where the required server configuration is available, the general commands are:

```bash
npm install
npm run dev
```

The server mode should be configured and tested separately before relying on it. The browser-based Live Server method is the recommended basic setup described in this guide.

### 9. Troubleshooting

**Problem: Application does not open**

- Check that `index.html` exists.
- Check that Live Server is installed.
- Try opening the project folder again in VS Code.

**Problem: CSS or JavaScript is not loading**

- Confirm that the original CSS and JavaScript folders are present.
- Do not move or rename source files.
- Refresh the browser.

**Problem: Previously saved data is missing**

- Check that you are using the same browser and website origin.
- Restore data from a backup if one is available.

### 10. Support and Project Information

Project: Supermarket Management System  
Application: Al-Madina Mart – Retail POS & Store Management Application  
Author: Sarmad Ali  
Department: Information Technology  
University: KFUEIT, Rahim Yar Khan