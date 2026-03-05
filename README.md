# QR Code Based Attendance System

A comprehensive web-based attendance tracking system using QR codes, with support for both Google Sheets and PostgreSQL databases.

## Features

- 🔲 Unique QR Code for each employee
- 📷 Webcam-based QR scanning (no app required)
- ⏰ Automatic Entry/Exit time tracking
- 📊 Admin Dashboard with analytics
- 📅 Monthly attendance summary
- ⚠️ Late entry highlighting (after 9:30 AM)
- 📥 Export to Excel functionality
- 🔄 Auto-mark absent for no-shows

## Project Structure

```
QR Scanner/
├── google-sheets-version/
│   ├── Code.gs                 # Google Apps Script backend
│   ├── index.html              # Main scanner interface
│   ├── admin.html              # Admin dashboard
│   └── SETUP.md                # Google Sheets setup guide
├── postgres-version/
│   ├── server/
│   │   ├── server.js           # Node.js Express backend
│   │   ├── database.js         # PostgreSQL connection
│   │   └── package.json        # Dependencies
│   ├── public/
│   │   ├── index.html          # Main scanner interface
│   │   ├── admin.html          # Admin dashboard
│   │   └── css/
│   │       └── style.css       # Shared styles
│   └── database/
│       └── schema.sql          # PostgreSQL database schema
├── qr-generator/
│   └── generate-qr.html        # QR code generator tool
└── README.md                   # This file
```

## Quick Start

### Option 1: Google Sheets Version (Recommended for small teams)
See [google-sheets-version/SETUP.md](google-sheets-version/SETUP.md)

### Option 2: PostgreSQL Version (For larger deployments)
See [postgres-version/SETUP.md](postgres-version/SETUP.md)

## Technology Stack

- **Frontend**: HTML5, CSS3, JavaScript, Bootstrap 5
- **QR Scanning**: html5-qrcode library
- **Backend Options**: 
  - Google Apps Script
  - Node.js + Express
- **Database Options**:
  - Google Sheets
  - PostgreSQL

## License

MIT License
