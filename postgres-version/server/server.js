/**
 * QR Code Attendance System - Node.js Express Server
 * 
 * This server provides REST APIs for the attendance management system
 * with PostgreSQL database backend.
 */

const express = require('express');
const cors = require('cors');
const path = require('path');
const XLSX = require('xlsx');
require('dotenv').config();

const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// ============================================
// ATTENDANCE ENDPOINTS
// ============================================

/**
 * Record attendance (Entry/Exit)
 * POST /api/attendance/scan
 */
app.post('/api/attendance/scan', async (req, res) => {
    try {
        const { employeeId } = req.body;
        
        if (!employeeId) {
            return res.json({ success: false, message: 'Employee ID is required' });
        }
        
        // Get employee details
        const employee = await db.getOne(
            "SELECT employee_id, name FROM employees WHERE employee_id = ? AND status = 'Active'",
            [employeeId]
        );
        
        if (!employee) {
            return res.json({ 
                success: false, 
                message: `Employee ID ${employeeId} not found or inactive` 
            });
        }
        
        const today = db.getCurrentDate();
        const currentTime = db.getCurrentTime();
        
        // Check for existing attendance record
        const existingRecord = await db.getOne(
            'SELECT * FROM attendance WHERE employee_id = ? AND date = ?',
            [employeeId, today]
        );
        
        // Get late time setting
        const lateSetting = await db.getOne(
            "SELECT setting_value FROM settings WHERE setting_key = 'late_time'"
        );
        const lateTime = lateSetting ? lateSetting.setting_value : '09:30:00';
        
        if (!existingRecord) {
            // First scan - Entry
            const late = db.isLate(currentTime, lateTime);
            
            await db.query(
                "INSERT INTO attendance (employee_id, date, entry_time, status, is_late) VALUES (?, ?, ?, 'Present', ?)",
                [employeeId, today, currentTime, late]
            );
            
            return res.json({
                success: true,
                message: `Entry recorded for ${employee.name}`,
                type: 'entry',
                time: currentTime,
                late: late,
                employeeName: employee.name
            });
        } else if (!existingRecord.exit_time) {
            // Second scan - Exit
            const workingHours = db.calculateWorkingHours(existingRecord.entry_time, currentTime);
            
            await db.query(
                'UPDATE attendance SET exit_time = ?, working_hours = ? WHERE employee_id = ? AND date = ?',
                [currentTime, workingHours, employeeId, today]
            );
            
            return res.json({
                success: true,
                message: `Exit recorded for ${employee.name}`,
                type: 'exit',
                time: currentTime,
                workingHours: workingHours,
                employeeName: employee.name
            });
        } else {
            // Already checked out
            return res.json({
                success: false,
                message: `${employee.name} has already checked out today at ${existingRecord.exit_time}`
            });
        }
    } catch (error) {
        console.error('Error recording attendance:', error);
        res.json({ success: false, message: 'Server error: ' + error.message });
    }
});

/**
 * Get attendance records with date filter
 * GET /api/attendance?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
 */
app.get('/api/attendance', async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        
        let sql = `
            SELECT a.*, e.name 
            FROM attendance a 
            JOIN employees e ON a.employee_id = e.employee_id 
            WHERE 1=1
        `;
        const params = [];
        
        if (startDate) {
            sql += ' AND a.date >= ?';
            params.push(startDate);
        }
        if (endDate) {
            sql += ' AND a.date <= ?';
            params.push(endDate);
        }
        
        sql += ' ORDER BY a.date DESC, a.entry_time DESC';
        
        const records = await db.query(sql, params);
        
        res.json({
            success: true,
            records: records.map(r => ({
                employeeId: r.employee_id,
                name: r.name,
                date: r.date,
                entryTime: r.entry_time || '',
                exitTime: r.exit_time || '',
                status: r.status,
                late: r.is_late ? 'Yes' : 'No',
                workingHours: r.working_hours || ''
            }))
        });
    } catch (error) {
        console.error('Error getting attendance:', error);
        res.json({ success: false, records: [], message: error.message });
    }
});

// ============================================
// EMPLOYEE ENDPOINTS
// ============================================

/**
 * Get all employees
 * GET /api/employees
 */
app.get('/api/employees', async (req, res) => {
    try {
        const employees = await db.query(
            'SELECT * FROM employees ORDER BY name'
        );
        
        res.json({
            success: true,
            employees: employees.map(e => ({
                id: e.employee_id,
                name: e.name,
                email: e.email,
                department: e.department,
                position: e.position,
                status: e.status
            }))
        });
    } catch (error) {
        console.error('Error getting employees:', error);
        res.json({ success: false, employees: [], message: error.message });
    }
});

/**
 * Add new employee
 * POST /api/employees
 */
app.post('/api/employees', async (req, res) => {
    try {
        const { id, name, email, department, position } = req.body;
        
        if (!id || !name || !email) {
            return res.json({ success: false, message: 'ID, name, and email are required' });
        }
        
        // Check if employee ID already exists
        const existing = await db.getOne(
            'SELECT employee_id FROM employees WHERE employee_id = ?',
            [id]
        );
        
        if (existing) {
            return res.json({ success: false, message: 'Employee ID already exists' });
        }
        
        await db.query(
            'INSERT INTO employees (employee_id, name, email, department, position) VALUES (?, ?, ?, ?, ?)',
            [id, name, email, department || '', position || '']
        );
        
        res.json({ success: true, message: 'Employee added successfully' });
    } catch (error) {
        console.error('Error adding employee:', error);
        res.json({ success: false, message: error.message });
    }
});

/**
 * Update employee
 * PUT /api/employees/:id
 */
app.put('/api/employees/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { name, email, department, position, status } = req.body;
        
        await db.query(
            'UPDATE employees SET name = ?, email = ?, department = ?, position = ?, status = ? WHERE employee_id = ?',
            [name, email, department, position, status, id]
        );
        
        res.json({ success: true, message: 'Employee updated successfully' });
    } catch (error) {
        console.error('Error updating employee:', error);
        res.json({ success: false, message: error.message });
    }
});

/**
 * Delete employee
 * DELETE /api/employees/:id
 */
app.delete('/api/employees/:id', async (req, res) => {
    try {
        const { id } = req.params;
        
        await db.query('DELETE FROM employees WHERE employee_id = ?', [id]);
        
        res.json({ success: true, message: 'Employee deleted successfully' });
    } catch (error) {
        console.error('Error deleting employee:', error);
        res.json({ success: false, message: error.message });
    }
});

// ============================================
// DASHBOARD ENDPOINTS
// ============================================

/**
 * Get dashboard statistics
 * GET /api/dashboard/stats
 */
app.get('/api/dashboard/stats', async (req, res) => {
    try {
        const today = db.getCurrentDate();
        
        // Total employees
        const totalResult = await db.getOne(
            "SELECT COUNT(*) as total FROM employees WHERE status = 'Active'"
        );
        const totalEmployees = totalResult ? parseInt(totalResult.total) : 0;
        
        // Today's attendance stats
        const todayStats = await db.getOne(`
            SELECT 
                COUNT(CASE WHEN status = 'Present' THEN 1 END) as present,
                COUNT(CASE WHEN is_late = TRUE THEN 1 END) as late,
                COUNT(CASE WHEN exit_time IS NOT NULL THEN 1 END) as checked_out
            FROM attendance 
            WHERE date = ?
        `, [today]);
        
        const presentToday = todayStats ? todayStats.present : 0;
        const lateToday = todayStats ? todayStats.late : 0;
        const checkedOutToday = todayStats ? todayStats.checked_out : 0;
        
        res.json({
            success: true,
            totalEmployees,
            presentToday,
            absentToday: totalEmployees - presentToday,
            lateToday,
            checkedOutToday,
            date: today
        });
    } catch (error) {
        console.error('Error getting dashboard stats:', error);
        res.json({ success: false, message: error.message });
    }
});

// ============================================
// REPORT ENDPOINTS
// ============================================

/**
 * Get monthly report
 * GET /api/reports/monthly?year=2024&month=3
 */
app.get('/api/reports/monthly', async (req, res) => {
    try {
        const { year, month } = req.query;
        
        if (!year || !month) {
            return res.json({ success: false, message: 'Year and month are required' });
        }
        
        const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
        const endDate = new Date(year, month, 0).toISOString().split('T')[0];
        
        const report = await db.query(`
            SELECT 
                e.employee_id,
                e.name,
                e.department,
                COUNT(CASE WHEN a.status = 'Present' THEN 1 END) as present,
                COUNT(CASE WHEN a.status = 'Absent' THEN 1 END) as absent,
                COUNT(CASE WHEN a.is_late = TRUE THEN 1 END) as late
            FROM employees e
            LEFT JOIN attendance a ON e.employee_id = a.employee_id 
                AND a.date BETWEEN ? AND ?
            WHERE e.status = 'Active'
            GROUP BY e.employee_id, e.name, e.department
            ORDER BY e.name
        `, [startDate, endDate]);
        
        // Calculate working days in month
        const workingDays = getWorkingDaysInMonth(parseInt(year), parseInt(month));
        
        const formattedReport = report.map(r => ({
            employeeId: r.employee_id,
            name: r.name,
            department: r.department,
            present: r.present || 0,
            absent: workingDays - (r.present || 0),
            late: r.late || 0,
            attendancePercentage: ((r.present || 0) / workingDays * 100).toFixed(1)
        }));
        
        res.json({
            success: true,
            report: formattedReport,
            year: parseInt(year),
            month: parseInt(month),
            workingDays
        });
    } catch (error) {
        console.error('Error generating report:', error);
        res.json({ success: false, message: error.message });
    }
});

/**
 * Export attendance to Excel
 * GET /api/export/excel?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
 */
app.get('/api/export/excel', async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        
        let sql = `
            SELECT 
                a.employee_id as 'Employee ID',
                e.name as 'Name',
                a.date as 'Date',
                a.entry_time as 'Entry Time',
                a.exit_time as 'Exit Time',
                a.status as 'Status',
                CASE WHEN a.is_late THEN 'Yes' ELSE 'No' END as 'Late',
                a.working_hours as 'Working Hours'
            FROM attendance a 
            JOIN employees e ON a.employee_id = e.employee_id 
            WHERE 1=1
        `;
        const params = [];
        
        if (startDate) {
            sql += ' AND a.date >= ?';
            params.push(startDate);
        }
        if (endDate) {
            sql += ' AND a.date <= ?';
            params.push(endDate);
        }
        
        sql += ' ORDER BY a.date DESC, e.name';
        
        const records = await db.query(sql, params);
        
        // Create workbook
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(records);
        
        // Set column widths
        ws['!cols'] = [
            { wch: 12 }, // Employee ID
            { wch: 20 }, // Name
            { wch: 12 }, // Date
            { wch: 12 }, // Entry Time
            { wch: 12 }, // Exit Time
            { wch: 10 }, // Status
            { wch: 6 },  // Late
            { wch: 15 }  // Working Hours
        ];
        
        XLSX.utils.book_append_sheet(wb, ws, 'Attendance');
        
        const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
        
        res.setHeader('Content-Disposition', `attachment; filename=attendance_export_${db.getCurrentDate()}.xlsx`);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.send(buffer);
    } catch (error) {
        console.error('Error exporting to Excel:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// ============================================
// SETTINGS ENDPOINTS
// ============================================

/**
 * Get all settings
 * GET /api/settings
 */
app.get('/api/settings', async (req, res) => {
    try {
        const settings = await db.query('SELECT * FROM settings');
        
        const settingsObj = {};
        settings.forEach(s => {
            settingsObj[s.setting_key] = s.setting_value;
        });
        
        res.json({ success: true, settings: settingsObj });
    } catch (error) {
        console.error('Error getting settings:', error);
        res.json({ success: false, message: error.message });
    }
});

/**
 * Update setting
 * PUT /api/settings/:key
 */
app.put('/api/settings/:key', async (req, res) => {
    try {
        const { key } = req.params;
        const { value } = req.body;
        
        await db.query(
            'UPDATE settings SET setting_value = ? WHERE setting_key = ?',
            [value, key]
        );
        
        res.json({ success: true, message: 'Setting updated' });
    } catch (error) {
        console.error('Error updating setting:', error);
        res.json({ success: false, message: error.message });
    }
});

// ============================================
// UTILITY ENDPOINTS
// ============================================

/**
 * Mark absences for a date
 * POST /api/attendance/mark-absences
 */
app.post('/api/attendance/mark-absences', async (req, res) => {
    try {
        const { date } = req.body;
        const targetDate = date || db.getCurrentDate();
        
        // Get day of week (0 = Sunday, 6 = Saturday)
        const dayOfWeek = new Date(targetDate).getDay();
        
        // Skip weekends
        if (dayOfWeek === 0 || dayOfWeek === 6) {
            return res.json({ success: true, message: 'Skipped weekend', marked: 0 });
        }
        
        const result = await db.query(`
            INSERT INTO attendance (employee_id, date, status, is_late)
            SELECT e.employee_id, ?, 'Absent', FALSE
            FROM employees e
            WHERE e.status = 'Active'
            AND e.employee_id NOT IN (
                SELECT employee_id FROM attendance WHERE date = ?
            )
        `, [targetDate, targetDate]);
        
        res.json({
            success: true,
            message: `Marked ${result.affectedRows} employees as absent`,
            marked: result.affectedRows
        });
    } catch (error) {
        console.error('Error marking absences:', error);
        res.json({ success: false, message: error.message });
    }
});

/**
 * Health check endpoint
 * GET /api/health
 */
app.get('/api/health', async (req, res) => {
    const dbConnected = await db.testConnection();
    res.json({
        status: dbConnected ? 'healthy' : 'unhealthy',
        database: dbConnected ? 'connected' : 'disconnected',
        timestamp: new Date().toISOString()
    });
});

// ============================================
// HELPER FUNCTIONS
// ============================================

function getWorkingDaysInMonth(year, month) {
    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0);
    let workingDays = 0;
    
    for (let d = new Date(firstDay); d <= lastDay; d.setDate(d.getDate() + 1)) {
        const dayOfWeek = d.getDay();
        if (dayOfWeek !== 0 && dayOfWeek !== 6) {
            workingDays++;
        }
    }
    
    return workingDays;
}

// ============================================
// SERVE FRONTEND
// ============================================

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/admin.html'));
});

// ============================================
// START SERVER
// ============================================

app.listen(PORT, async () => {
    console.log(`
╔════════════════════════════════════════════════════╗
║     QR Code Attendance System - Server Started     ║
╠════════════════════════════════════════════════════╣
║  🚀 Server running on: http://localhost:${PORT}       ║
║  📊 Admin Dashboard: http://localhost:${PORT}/admin   ║
║  🔍 Health Check: http://localhost:${PORT}/api/health ║
╚════════════════════════════════════════════════════╝
    `);
    
    // Test database connection
    await db.testConnection();
});
