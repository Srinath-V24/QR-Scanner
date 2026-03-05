# Google Sheets Version - Setup Guide

This guide will help you deploy the QR Code Attendance System using Google Sheets and Google Apps Script.

## Prerequisites

- Google Account
- Access to Google Drive and Google Sheets
- Modern web browser (Chrome, Firefox, Edge, Safari)

---

## Step 1: Create Google Spreadsheet

1. Go to [Google Sheets](https://sheets.google.com)
2. Create a new blank spreadsheet
3. Name it: `QR Attendance System`
4. Note down the Spreadsheet ID from the URL:
   ```
   https://docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit
   ```

---

## Step 2: Set Up Google Apps Script

### 2.1 Open Script Editor

1. In your Google Sheet, go to **Extensions** → **Apps Script**
2. A new Apps Script editor will open

### 2.2 Add the Code

1. Delete any existing code in the editor
2. Copy the entire contents of `Code.gs` from this project
3. Paste it into the script editor

### 2.3 Create HTML Files

1. Click the **+** button next to "Files" in the left sidebar
2. Select **HTML**
3. Name it `index` (without .html extension)
4. Copy and paste the contents of `index.html`

5. Repeat for `admin.html`:
   - Click **+** → **HTML**
   - Name it `admin`
   - Paste the contents of `admin.html`

Your project structure should look like:
```
📁 Files
├── Code.gs
├── index.html
└── admin.html
```

### 2.4 Save the Project

1. Click the **Save** icon (💾) or press `Ctrl+S`
2. Give the project a name: `QR Attendance System`

---

## Step 3: Initialize the System

### 3.1 Run Setup

1. In the Apps Script editor, select `setupSheets` from the function dropdown
2. Click **Run**
3. If prompted, authorize the script:
   - Click "Review Permissions"
   - Select your Google account
   - Click "Advanced" → "Go to QR Attendance System (unsafe)"
   - Click "Allow"

This will create three sheets:
- **Employees** - Store employee information
- **Attendance** - Store attendance records
- **Settings** - System configuration

### 3.2 Set Up Daily Trigger (Optional)

To automatically mark absences:

1. In Apps Script, go to **Triggers** (⏰ icon in left sidebar)
2. Click **+ Add Trigger**
3. Configure:
   - Function: `markAbsencesForYesterday`
   - Deployment: `Head`
   - Event source: `Time-driven`
   - Type: `Day timer`
   - Time of day: `1am to 2am`
4. Click **Save**

---

## Step 4: Deploy as Web App

### 4.1 Create Deployment

1. Click **Deploy** → **New deployment**
2. Click the gear icon ⚙️ next to "Select type"
3. Select **Web app**
4. Configure:
   - **Description**: `QR Attendance System v1.0`
   - **Execute as**: `Me`
   - **Who has access**: `Anyone` (or `Anyone within [your organization]` for enterprise)
5. Click **Deploy**

### 4.2 Authorize

1. If prompted, click **Authorize access**
2. Complete the authorization flow

### 4.3 Copy Web App URL

After deployment, you'll see a URL like:
```
https://script.google.com/macros/s/DEPLOYMENT_ID/exec
```

**Save this URL!** This is your application URL.

---

## Step 5: Add Employees

### Option A: Via Admin Dashboard

1. Open the Web App URL
2. Add `?page=admin` to the URL to access admin dashboard
3. Go to **Employees** tab
4. Click **Add Employee**
5. Fill in details and save

### Option B: Directly in Spreadsheet

1. Open your Google Spreadsheet
2. Go to the **Employees** sheet
3. Add employees with columns:
   - A: Employee ID (e.g., EMP001)
   - B: Name
   - C: Email
   - D: Department
   - E: Position
   - F: Status (Active/Inactive)

---

## Step 6: Generate QR Codes

1. Open `qr-generator/generate-qr.html` in your browser
2. Enter employee IDs (same as in spreadsheet)
3. Generate and download QR codes
4. Print and distribute to employees

---

## Step 7: Start Using the System

### For Scanning Attendance

1. Open the Web App URL
2. Click **Start Camera**
3. Allow camera access
4. Scan employee QR codes

### For Admin Dashboard

1. Open the Web App URL
2. Add `?page=admin` or click "Admin" link
3. View attendance, reports, and manage employees

---

## Google Sheet Structure

### Employees Sheet
| Column | Name | Example |
|--------|------|---------|
| A | Employee ID | EMP001 |
| B | Name | John Doe |
| C | Email | john@company.com |
| D | Department | Engineering |
| E | Position | Developer |
| F | Status | Active |

### Attendance Sheet
| Column | Name | Example |
|--------|------|---------|
| A | Employee ID | EMP001 |
| B | Name | John Doe |
| C | Date | 2024-03-05 |
| D | Entry Time | 09:15:30 |
| E | Exit Time | 18:30:00 |
| F | Status | Present |
| G | Late | Yes/No |
| H | Working Hours | 9h 15m |

### Settings Sheet
| Setting | Value |
|---------|-------|
| Late Time | 09:30:00 |
| Office Start | 09:00:00 |
| Office End | 18:00:00 |

---

## Configuration Options

Edit these values in `Code.gs`:

```javascript
const CONFIG = {
  LATE_TIME: '09:30:00',      // Time after which entry is late
  OFFICE_START: '09:00:00',   // Expected start time
  OFFICE_END: '18:00:00',     // Expected end time
  TIMEZONE: 'Asia/Kolkata',   // Your timezone
};
```

---

## Troubleshooting

### Camera Not Working

1. Ensure you're using HTTPS (Google Apps Script always uses HTTPS)
2. Check browser permissions for camera
3. Try a different browser
4. Make sure no other app is using the camera

### Script Authorization Errors

1. Re-deploy the web app
2. Clear browser cache
3. Try incognito/private window
4. Re-authorize the script

### QR Code Not Scanning

1. Ensure good lighting
2. Hold QR code steady
3. Try adjusting distance from camera
4. Check if Employee ID exists in the Employees sheet

### Data Not Saving

1. Check if sheets are properly named
2. Verify script execution permissions
3. Check script logs: View → Logs in Apps Script editor

---

## Security Considerations

1. **Limit Access**: Deploy with "Anyone within your organization" for enterprise use
2. **Regular Backups**: Export attendance data regularly
3. **Audit Logs**: Apps Script maintains execution logs
4. **Data Privacy**: Ensure compliance with your organization's data policies

---

## Maintenance

### Update Deployment

When you make changes to the code:

1. Go to **Deploy** → **Manage deployments**
2. Click the edit icon ✏️
3. Select **New version**
4. Click **Deploy**

### Export Data

1. Access admin dashboard
2. Click **Export** button
3. Data exports to a new spreadsheet in your Drive

---

## Support

For issues or improvements:
1. Check browser console for JavaScript errors
2. Check Apps Script execution logs
3. Verify spreadsheet structure matches expected format

---

## Features Summary

✅ QR Code based attendance
✅ Entry/Exit time tracking
✅ Late entry detection
✅ Auto-absent marking
✅ Admin dashboard
✅ Monthly reports
✅ Excel export
✅ Mobile-friendly design
✅ No software installation required
