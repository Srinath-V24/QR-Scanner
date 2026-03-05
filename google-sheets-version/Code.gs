/**
 * QR Code Attendance System - Google Apps Script Backend
 * 
 * This script handles all attendance operations including:
 * - Recording entry/exit times
 * - Managing employee data
 * - Generating reports
 * - Auto-marking absences
 */

// ============== CONFIGURATION ==============
const CONFIG = {
  LATE_TIME: '09:30:00',           // Time after which entry is marked as Late
  OFFICE_START: '09:00:00',        // Expected office start time
  OFFICE_END: '18:00:00',          // Expected office end time
  TIMEZONE: 'Asia/Kolkata',        // Your timezone
  SPREADSHEET_ID: '',              // Leave empty to use active spreadsheet
};

// ============== SHEET NAMES ==============
const SHEETS = {
  EMPLOYEES: 'Employees',
  ATTENDANCE: 'Attendance',
  SETTINGS: 'Settings'
};

// ============== INITIALIZATION ==============
function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('Attendance System')
    .addItem('Setup Sheets', 'setupSheets')
    .addItem('Mark Absences for Yesterday', 'markAbsencesForYesterday')
    .addItem('Generate Monthly Report', 'showMonthlyReportDialog')
    .addItem('Export to Excel', 'exportToExcel')
    .addToUi();
}

/**
 * Initialize all required sheets with proper headers
 */
function setupSheets() {
  const ss = getSpreadsheet();
  
  // Setup Employees sheet
  let employeesSheet = ss.getSheetByName(SHEETS.EMPLOYEES);
  if (!employeesSheet) {
    employeesSheet = ss.insertSheet(SHEETS.EMPLOYEES);
    employeesSheet.getRange('A1:F1').setValues([['Employee ID', 'Name', 'Email', 'Department', 'Position', 'Status']]);
    employeesSheet.getRange('A1:F1').setFontWeight('bold').setBackground('#4285f4').setFontColor('white');
    employeesSheet.setFrozenRows(1);
  }
  
  // Setup Attendance sheet
  let attendanceSheet = ss.getSheetByName(SHEETS.ATTENDANCE);
  if (!attendanceSheet) {
    attendanceSheet = ss.insertSheet(SHEETS.ATTENDANCE);
    attendanceSheet.getRange('A1:H1').setValues([['Employee ID', 'Name', 'Date', 'Entry Time', 'Exit Time', 'Status', 'Late', 'Working Hours']]);
    attendanceSheet.getRange('A1:H1').setFontWeight('bold').setBackground('#4285f4').setFontColor('white');
    attendanceSheet.setFrozenRows(1);
  }
  
  // Setup Settings sheet
  let settingsSheet = ss.getSheetByName(SHEETS.SETTINGS);
  if (!settingsSheet) {
    settingsSheet = ss.insertSheet(SHEETS.SETTINGS);
    settingsSheet.getRange('A1:B4').setValues([
      ['Setting', 'Value'],
      ['Late Time', CONFIG.LATE_TIME],
      ['Office Start', CONFIG.OFFICE_START],
      ['Office End', CONFIG.OFFICE_END]
    ]);
    settingsSheet.getRange('A1:B1').setFontWeight('bold').setBackground('#4285f4').setFontColor('white');
  }
  
  SpreadsheetApp.getUi().alert('Sheets setup completed successfully!');
}

// ============== HELPER FUNCTIONS ==============
function getSpreadsheet() {
  if (CONFIG.SPREADSHEET_ID) {
    return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function formatDate(date) {
  return Utilities.formatDate(date, CONFIG.TIMEZONE, 'yyyy-MM-dd');
}

function formatTime(date) {
  return Utilities.formatDate(date, CONFIG.TIMEZONE, 'HH:mm:ss');
}

function formatDateTime(date) {
  return Utilities.formatDate(date, CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
}

function parseTime(timeStr) {
  const parts = timeStr.split(':');
  return parseInt(parts[0]) * 3600 + parseInt(parts[1]) * 60 + parseInt(parts[2] || 0);
}

function isLate(entryTime) {
  const entrySeconds = parseTime(entryTime);
  const lateSeconds = parseTime(CONFIG.LATE_TIME);
  return entrySeconds > lateSeconds;
}

function calculateWorkingHours(entryTime, exitTime) {
  if (!entryTime || !exitTime) return '';
  const entry = parseTime(entryTime);
  const exit = parseTime(exitTime);
  const diff = exit - entry;
  const hours = Math.floor(diff / 3600);
  const minutes = Math.floor((diff % 3600) / 60);
  return `${hours}h ${minutes}m`;
}

// ============== WEB APP HANDLERS ==============
function doGet(e) {
  const page = e.parameter.page || 'index';
  
  if (page === 'admin') {
    return HtmlService.createHtmlOutputFromFile('admin')
      .setTitle('Admin Dashboard - Attendance System')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('QR Attendance Scanner')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const action = data.action;
    
    switch(action) {
      case 'scan':
        return ContentService.createTextOutput(JSON.stringify(recordAttendance(data.employeeId)))
          .setMimeType(ContentService.MimeType.JSON);
      case 'getEmployees':
        return ContentService.createTextOutput(JSON.stringify(getEmployees()))
          .setMimeType(ContentService.MimeType.JSON);
      case 'addEmployee':
        return ContentService.createTextOutput(JSON.stringify(addEmployee(data.employee)))
          .setMimeType(ContentService.MimeType.JSON);
      case 'getAttendance':
        return ContentService.createTextOutput(JSON.stringify(getAttendanceRecords(data.startDate, data.endDate)))
          .setMimeType(ContentService.MimeType.JSON);
      case 'getMonthlyReport':
        return ContentService.createTextOutput(JSON.stringify(getMonthlyReport(data.year, data.month)))
          .setMimeType(ContentService.MimeType.JSON);
      case 'getDashboardStats':
        return ContentService.createTextOutput(JSON.stringify(getDashboardStats()))
          .setMimeType(ContentService.MimeType.JSON);
      default:
        return ContentService.createTextOutput(JSON.stringify({success: false, message: 'Unknown action'}))
          .setMimeType(ContentService.MimeType.JSON);
    }
  } catch(error) {
    return ContentService.createTextOutput(JSON.stringify({success: false, message: error.toString()}))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// ============== ATTENDANCE OPERATIONS ==============
function recordAttendance(employeeId) {
  const ss = getSpreadsheet();
  const attendanceSheet = ss.getSheetByName(SHEETS.ATTENDANCE);
  const employeesSheet = ss.getSheetByName(SHEETS.EMPLOYEES);
  
  if (!attendanceSheet || !employeesSheet) {
    return { success: false, message: 'Sheets not setup. Please run setupSheets() first.' };
  }
  
  // Get employee details
  const employeeData = employeesSheet.getDataRange().getValues();
  let employeeName = '';
  let employeeFound = false;
  
  for (let i = 1; i < employeeData.length; i++) {
    if (employeeData[i][0].toString() === employeeId.toString()) {
      employeeName = employeeData[i][1];
      employeeFound = true;
      break;
    }
  }
  
  if (!employeeFound) {
    return { success: false, message: `Employee ID ${employeeId} not found in the system.` };
  }
  
  const now = new Date();
  const today = formatDate(now);
  const currentTime = formatTime(now);
  
  // Check if employee already has an entry for today
  const attendanceData = attendanceSheet.getDataRange().getValues();
  let existingRow = -1;
  
  for (let i = 1; i < attendanceData.length; i++) {
    const rowDate = attendanceData[i][2] instanceof Date 
      ? formatDate(attendanceData[i][2]) 
      : attendanceData[i][2].toString();
    
    if (attendanceData[i][0].toString() === employeeId.toString() && rowDate === today) {
      existingRow = i + 1;
      break;
    }
  }
  
  if (existingRow === -1) {
    // First scan - Entry Time
    const late = isLate(currentTime) ? 'Yes' : 'No';
    const newRow = [employeeId, employeeName, today, currentTime, '', 'Present', late, ''];
    attendanceSheet.appendRow(newRow);
    
    // Apply conditional formatting for late entries
    if (late === 'Yes') {
      const lastRow = attendanceSheet.getLastRow();
      attendanceSheet.getRange(lastRow, 7).setBackground('#ffcdd2');
    }
    
    return { 
      success: true, 
      message: `Entry recorded for ${employeeName}`,
      type: 'entry',
      time: currentTime,
      late: late === 'Yes',
      employeeName: employeeName
    };
  } else {
    // Second scan - Exit Time
    const entryTime = attendanceData[existingRow - 1][3];
    const existingExit = attendanceData[existingRow - 1][4];
    
    if (existingExit && existingExit !== '') {
      return { 
        success: false, 
        message: `${employeeName} has already checked out today at ${existingExit}` 
      };
    }
    
    const workingHours = calculateWorkingHours(entryTime.toString(), currentTime);
    attendanceSheet.getRange(existingRow, 5).setValue(currentTime);
    attendanceSheet.getRange(existingRow, 8).setValue(workingHours);
    
    return { 
      success: true, 
      message: `Exit recorded for ${employeeName}`,
      type: 'exit',
      time: currentTime,
      workingHours: workingHours,
      employeeName: employeeName
    };
  }
}

// ============== EMPLOYEE MANAGEMENT ==============
function getEmployees() {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(SHEETS.EMPLOYEES);
  
  if (!sheet) {
    return { success: false, employees: [] };
  }
  
  const data = sheet.getDataRange().getValues();
  const employees = [];
  
  for (let i = 1; i < data.length; i++) {
    employees.push({
      id: data[i][0],
      name: data[i][1],
      email: data[i][2],
      department: data[i][3],
      position: data[i][4],
      status: data[i][5]
    });
  }
  
  return { success: true, employees: employees };
}

function addEmployee(employee) {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(SHEETS.EMPLOYEES);
  
  if (!sheet) {
    return { success: false, message: 'Employees sheet not found' };
  }
  
  // Check if employee ID already exists
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0].toString() === employee.id.toString()) {
      return { success: false, message: 'Employee ID already exists' };
    }
  }
  
  sheet.appendRow([
    employee.id,
    employee.name,
    employee.email,
    employee.department,
    employee.position,
    'Active'
  ]);
  
  return { success: true, message: 'Employee added successfully' };
}

// ============== ATTENDANCE REPORTS ==============
function getAttendanceRecords(startDate, endDate) {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(SHEETS.ATTENDANCE);
  
  if (!sheet) {
    return { success: false, records: [] };
  }
  
  const data = sheet.getDataRange().getValues();
  const records = [];
  
  for (let i = 1; i < data.length; i++) {
    const rowDate = data[i][2] instanceof Date 
      ? formatDate(data[i][2]) 
      : data[i][2].toString();
    
    if ((!startDate || rowDate >= startDate) && (!endDate || rowDate <= endDate)) {
      records.push({
        employeeId: data[i][0],
        name: data[i][1],
        date: rowDate,
        entryTime: data[i][3],
        exitTime: data[i][4],
        status: data[i][5],
        late: data[i][6],
        workingHours: data[i][7]
      });
    }
  }
  
  return { success: true, records: records };
}

function getMonthlyReport(year, month) {
  const ss = getSpreadsheet();
  const attendanceSheet = ss.getSheetByName(SHEETS.ATTENDANCE);
  const employeesSheet = ss.getSheetByName(SHEETS.EMPLOYEES);
  
  if (!attendanceSheet || !employeesSheet) {
    return { success: false, report: [] };
  }
  
  // Get all employees
  const employeeData = employeesSheet.getDataRange().getValues();
  const employees = {};
  for (let i = 1; i < employeeData.length; i++) {
    employees[employeeData[i][0]] = {
      name: employeeData[i][1],
      present: 0,
      absent: 0,
      late: 0,
      totalHours: 0
    };
  }
  
  // Get attendance data
  const attendanceData = attendanceSheet.getDataRange().getValues();
  const monthStart = `${year}-${month.toString().padStart(2, '0')}-01`;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const monthEnd = `${nextYear}-${nextMonth.toString().padStart(2, '0')}-01`;
  
  for (let i = 1; i < attendanceData.length; i++) {
    const rowDate = attendanceData[i][2] instanceof Date 
      ? formatDate(attendanceData[i][2]) 
      : attendanceData[i][2].toString();
    
    if (rowDate >= monthStart && rowDate < monthEnd) {
      const empId = attendanceData[i][0];
      if (employees[empId]) {
        if (attendanceData[i][5] === 'Present') {
          employees[empId].present++;
        } else if (attendanceData[i][5] === 'Absent') {
          employees[empId].absent++;
        }
        if (attendanceData[i][6] === 'Yes') {
          employees[empId].late++;
        }
      }
    }
  }
  
  const report = [];
  for (const empId in employees) {
    const emp = employees[empId];
    const workingDays = getWorkingDaysInMonth(year, month);
    const unmarked = workingDays - emp.present - emp.absent;
    
    report.push({
      employeeId: empId,
      name: emp.name,
      present: emp.present,
      absent: emp.absent + unmarked,
      late: emp.late,
      attendancePercentage: ((emp.present / workingDays) * 100).toFixed(1)
    });
  }
  
  return { success: true, report: report, year: year, month: month };
}

function getWorkingDaysInMonth(year, month) {
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);
  let workingDays = 0;
  
  for (let d = new Date(firstDay); d <= lastDay; d.setDate(d.getDate() + 1)) {
    const dayOfWeek = d.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) { // Exclude Saturday and Sunday
      workingDays++;
    }
  }
  
  return workingDays;
}

function getDashboardStats() {
  const ss = getSpreadsheet();
  const attendanceSheet = ss.getSheetByName(SHEETS.ATTENDANCE);
  const employeesSheet = ss.getSheetByName(SHEETS.EMPLOYEES);
  
  if (!attendanceSheet || !employeesSheet) {
    return { success: false };
  }
  
  const today = formatDate(new Date());
  const employeeData = employeesSheet.getDataRange().getValues();
  const attendanceData = attendanceSheet.getDataRange().getValues();
  
  const totalEmployees = employeeData.length - 1;
  let presentToday = 0;
  let lateToday = 0;
  let checkedOutToday = 0;
  
  for (let i = 1; i < attendanceData.length; i++) {
    const rowDate = attendanceData[i][2] instanceof Date 
      ? formatDate(attendanceData[i][2]) 
      : attendanceData[i][2].toString();
    
    if (rowDate === today) {
      if (attendanceData[i][5] === 'Present') presentToday++;
      if (attendanceData[i][6] === 'Yes') lateToday++;
      if (attendanceData[i][4] && attendanceData[i][4] !== '') checkedOutToday++;
    }
  }
  
  return {
    success: true,
    totalEmployees: totalEmployees,
    presentToday: presentToday,
    absentToday: totalEmployees - presentToday,
    lateToday: lateToday,
    checkedOutToday: checkedOutToday,
    date: today
  };
}

// ============== AUTO ABSENCE MARKING ==============
function markAbsencesForYesterday() {
  markAbsencesForDate(new Date(Date.now() - 86400000)); // Yesterday
}

function markAbsencesForDate(date) {
  const ss = getSpreadsheet();
  const attendanceSheet = ss.getSheetByName(SHEETS.ATTENDANCE);
  const employeesSheet = ss.getSheetByName(SHEETS.EMPLOYEES);
  
  if (!attendanceSheet || !employeesSheet) {
    return;
  }
  
  const targetDate = formatDate(date);
  const dayOfWeek = date.getDay();
  
  // Skip weekends
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return;
  }
  
  const employeeData = employeesSheet.getDataRange().getValues();
  const attendanceData = attendanceSheet.getDataRange().getValues();
  
  // Get employees who have attendance for the target date
  const presentEmployees = new Set();
  for (let i = 1; i < attendanceData.length; i++) {
    const rowDate = attendanceData[i][2] instanceof Date 
      ? formatDate(attendanceData[i][2]) 
      : attendanceData[i][2].toString();
    
    if (rowDate === targetDate) {
      presentEmployees.add(attendanceData[i][0].toString());
    }
  }
  
  // Mark absent for employees who didn't check in
  for (let i = 1; i < employeeData.length; i++) {
    const empId = employeeData[i][0].toString();
    const empName = employeeData[i][1];
    
    if (!presentEmployees.has(empId) && employeeData[i][5] === 'Active') {
      attendanceSheet.appendRow([empId, empName, targetDate, '', '', 'Absent', '', '']);
    }
  }
}

// Set up daily trigger to mark absences
function createDailyTrigger() {
  // Delete existing triggers
  const triggers = ScriptApp.getProjectTriggers();
  for (const trigger of triggers) {
    if (trigger.getHandlerFunction() === 'markAbsencesForYesterday') {
      ScriptApp.deleteTrigger(trigger);
    }
  }
  
  // Create new trigger - runs at 1 AM every day
  ScriptApp.newTrigger('markAbsencesForYesterday')
    .timeBased()
    .atHour(1)
    .everyDays(1)
    .create();
}

// ============== EXPORT FUNCTIONS ==============
function exportToExcel() {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(SHEETS.ATTENDANCE);
  
  if (!sheet) {
    SpreadsheetApp.getUi().alert('No attendance data found!');
    return;
  }
  
  // Create a copy of the spreadsheet
  const exportSS = SpreadsheetApp.create('Attendance_Export_' + formatDate(new Date()));
  const exportSheet = exportSS.getActiveSheet();
  
  const data = sheet.getDataRange().getValues();
  exportSheet.getRange(1, 1, data.length, data[0].length).setValues(data);
  
  // Format header
  exportSheet.getRange(1, 1, 1, data[0].length).setFontWeight('bold').setBackground('#4285f4').setFontColor('white');
  
  SpreadsheetApp.getUi().alert(`Export created! Check your Google Drive for "Attendance_Export_${formatDate(new Date())}"`);
}

// ============== DIALOG FUNCTIONS ==============
function showMonthlyReportDialog() {
  const html = HtmlService.createHtmlOutput(`
    <form id="reportForm">
      <label>Year: <input type="number" id="year" value="${new Date().getFullYear()}" min="2020" max="2030"></label><br><br>
      <label>Month: <select id="month">
        <option value="1">January</option>
        <option value="2">February</option>
        <option value="3">March</option>
        <option value="4">April</option>
        <option value="5">May</option>
        <option value="6">June</option>
        <option value="7">July</option>
        <option value="8">August</option>
        <option value="9">September</option>
        <option value="10">October</option>
        <option value="11">November</option>
        <option value="12">December</option>
      </select></label><br><br>
      <button type="button" onclick="generateReport()">Generate Report</button>
    </form>
    <script>
      document.getElementById('month').value = ${new Date().getMonth() + 1};
      function generateReport() {
        google.script.run
          .withSuccessHandler(() => google.script.host.close())
          .createMonthlyReportSheet(
            parseInt(document.getElementById('year').value),
            parseInt(document.getElementById('month').value)
          );
      }
    </script>
  `)
  .setWidth(300)
  .setHeight(150);
  
  SpreadsheetApp.getUi().showModalDialog(html, 'Generate Monthly Report');
}

function createMonthlyReportSheet(year, month) {
  const report = getMonthlyReport(year, month);
  
  if (!report.success) {
    SpreadsheetApp.getUi().alert('Failed to generate report');
    return;
  }
  
  const ss = getSpreadsheet();
  const sheetName = `Report_${year}_${month.toString().padStart(2, '0')}`;
  
  let reportSheet = ss.getSheetByName(sheetName);
  if (reportSheet) {
    ss.deleteSheet(reportSheet);
  }
  
  reportSheet = ss.insertSheet(sheetName);
  
  // Header
  reportSheet.getRange('A1:F1').setValues([['Employee ID', 'Name', 'Present Days', 'Absent Days', 'Late Days', 'Attendance %']]);
  reportSheet.getRange('A1:F1').setFontWeight('bold').setBackground('#4285f4').setFontColor('white');
  
  // Data
  for (let i = 0; i < report.report.length; i++) {
    const emp = report.report[i];
    reportSheet.getRange(i + 2, 1, 1, 6).setValues([[
      emp.employeeId,
      emp.name,
      emp.present,
      emp.absent,
      emp.late,
      emp.attendancePercentage + '%'
    ]]);
  }
  
  reportSheet.autoResizeColumns(1, 6);
  SpreadsheetApp.getUi().alert('Monthly report generated successfully!');
}
