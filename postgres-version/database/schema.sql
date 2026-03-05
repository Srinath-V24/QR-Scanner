-- ============================================
-- QR Code Attendance System - PostgreSQL Database Schema
-- ============================================

-- Create Database (run this separately as superuser)
-- CREATE DATABASE attendance_system;

-- Connect to the database first: \c attendance_system

-- Create ENUM types
CREATE TYPE employee_status AS ENUM ('Active', 'Inactive');
CREATE TYPE attendance_status AS ENUM ('Present', 'Absent', 'Half-Day', 'Leave');
CREATE TYPE leave_type AS ENUM ('Sick', 'Casual', 'Annual', 'Unpaid', 'Other');
CREATE TYPE leave_status AS ENUM ('Pending', 'Approved', 'Rejected');

-- ============================================
-- EMPLOYEES TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS employees (
    id SERIAL PRIMARY KEY,
    employee_id VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    department VARCHAR(100),
    position VARCHAR(100),
    status employee_status DEFAULT 'Active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes
CREATE INDEX idx_employee_id ON employees(employee_id);
CREATE INDEX idx_email ON employees(email);
CREATE INDEX idx_department ON employees(department);
CREATE INDEX idx_emp_status ON employees(status);

-- ============================================
-- ATTENDANCE TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS attendance (
    id SERIAL PRIMARY KEY,
    employee_id VARCHAR(50) NOT NULL,
    date DATE NOT NULL,
    entry_time TIME,
    exit_time TIME,
    status attendance_status DEFAULT 'Present',
    is_late BOOLEAN DEFAULT FALSE,
    working_hours VARCHAR(20),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE (employee_id, date),
    FOREIGN KEY (employee_id) REFERENCES employees(employee_id) ON DELETE CASCADE
);

-- Create indexes
CREATE INDEX idx_att_date ON attendance(date);
CREATE INDEX idx_att_status ON attendance(status);
CREATE INDEX idx_is_late ON attendance(is_late);

-- ============================================
-- SETTINGS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS settings (
    id SERIAL PRIMARY KEY,
    setting_key VARCHAR(50) NOT NULL UNIQUE,
    setting_value VARCHAR(255) NOT NULL,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Insert default settings
INSERT INTO settings (setting_key, setting_value, description) VALUES
('late_time', '09:30:00', 'Time after which entry is marked as late'),
('office_start', '09:00:00', 'Expected office start time'),
('office_end', '18:00:00', 'Expected office end time'),
('timezone', 'Asia/Kolkata', 'System timezone'),
('working_days', 'Mon,Tue,Wed,Thu,Fri', 'Comma-separated working days')
ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value;

-- ============================================
-- DEPARTMENTS TABLE (Optional)
-- ============================================
CREATE TABLE IF NOT EXISTS departments (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    manager_id INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- LEAVE REQUESTS TABLE (Optional)
-- ============================================
CREATE TABLE IF NOT EXISTS leave_requests (
    id SERIAL PRIMARY KEY,
    employee_id VARCHAR(50) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    leave_type leave_type DEFAULT 'Casual',
    reason TEXT,
    status leave_status DEFAULT 'Pending',
    approved_by VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY (employee_id) REFERENCES employees(employee_id) ON DELETE CASCADE
);

-- Create indexes
CREATE INDEX idx_leave_employee_id ON leave_requests(employee_id);
CREATE INDEX idx_leave_status ON leave_requests(status);
CREATE INDEX idx_leave_dates ON leave_requests(start_date, end_date);

-- ============================================
-- VIEWS FOR REPORTING
-- ============================================

-- Daily Attendance Summary View
CREATE OR REPLACE VIEW daily_attendance_summary AS
SELECT 
    a.date,
    COUNT(DISTINCT a.employee_id) as total_present,
    SUM(CASE WHEN a.status = 'Absent' THEN 1 ELSE 0 END) as total_absent,
    SUM(CASE WHEN a.is_late = TRUE THEN 1 ELSE 0 END) as total_late,
    (SELECT COUNT(*) FROM employees WHERE status = 'Active') as total_employees
FROM attendance a
GROUP BY a.date
ORDER BY a.date DESC;

-- Monthly Employee Attendance View
CREATE OR REPLACE VIEW monthly_employee_attendance AS
SELECT 
    e.employee_id,
    e.name,
    e.department,
    EXTRACT(YEAR FROM a.date) as year,
    EXTRACT(MONTH FROM a.date) as month,
    COUNT(CASE WHEN a.status = 'Present' THEN 1 END) as present_days,
    COUNT(CASE WHEN a.status = 'Absent' THEN 1 END) as absent_days,
    COUNT(CASE WHEN a.is_late = TRUE THEN 1 END) as late_days,
    ROUND(COUNT(CASE WHEN a.status = 'Present' THEN 1 END) * 100.0 / 
        NULLIF(COUNT(CASE WHEN a.status IN ('Present', 'Absent') THEN 1 END), 0), 2) as attendance_percentage
FROM employees e
LEFT JOIN attendance a ON e.employee_id = a.employee_id
WHERE e.status = 'Active'
GROUP BY e.employee_id, e.name, e.department, EXTRACT(YEAR FROM a.date), EXTRACT(MONTH FROM a.date);

-- ============================================
-- FUNCTIONS FOR PostgreSQL
-- ============================================

-- Function to record attendance (Entry/Exit)
CREATE OR REPLACE FUNCTION record_attendance(
    p_employee_id VARCHAR(50)
) RETURNS TABLE (
    success BOOLEAN,
    message VARCHAR(255),
    scan_type VARCHAR(10),
    scan_time TIME,
    is_late_entry BOOLEAN
) AS $$
DECLARE
    v_existing_entry INT DEFAULT 0;
    v_existing_exit TIME DEFAULT NULL;
    v_entry_time TIME DEFAULT NULL;
    v_late_time TIME DEFAULT '09:30:00';
    v_employee_name VARCHAR(100);
    v_today DATE DEFAULT CURRENT_DATE;
    v_current_time TIME DEFAULT CURRENT_TIME;
BEGIN
    -- Check if employee exists
    SELECT name INTO v_employee_name FROM employees WHERE employee_id = p_employee_id AND status = 'Active';
    
    IF v_employee_name IS NULL THEN
        RETURN QUERY SELECT FALSE, CONCAT('Employee ID ', p_employee_id, ' not found or inactive')::VARCHAR(255), NULL::VARCHAR(10), NULL::TIME, FALSE;
        RETURN;
    END IF;
    
    -- Get late time from settings
    SELECT setting_value::TIME INTO v_late_time FROM settings WHERE setting_key = 'late_time';
    
    -- Check for existing attendance record today
    SELECT COUNT(*), MAX(exit_time), MAX(entry_time) INTO v_existing_entry, v_existing_exit, v_entry_time
    FROM attendance 
    WHERE employee_id = p_employee_id AND date = v_today;
    
    IF v_existing_entry = 0 THEN
        -- First scan - Entry
        INSERT INTO attendance (employee_id, date, entry_time, status, is_late)
        VALUES (p_employee_id, v_today, v_current_time, 'Present', v_current_time > v_late_time);
        
        RETURN QUERY SELECT TRUE, CONCAT('Entry recorded for ', v_employee_name)::VARCHAR(255), 'entry'::VARCHAR(10), v_current_time, v_current_time > v_late_time;
    ELSIF v_existing_exit IS NULL THEN
        -- Second scan - Exit
        UPDATE attendance 
        SET exit_time = v_current_time,
            working_hours = CONCAT(
                FLOOR(EXTRACT(EPOCH FROM (v_current_time - v_entry_time)) / 3600), 'h ',
                FLOOR(MOD(EXTRACT(EPOCH FROM (v_current_time - v_entry_time))::INT, 3600) / 60), 'm'
            ),
            updated_at = CURRENT_TIMESTAMP
        WHERE employee_id = p_employee_id AND date = v_today;
        
        RETURN QUERY SELECT TRUE, CONCAT('Exit recorded for ', v_employee_name)::VARCHAR(255), 'exit'::VARCHAR(10), v_current_time, FALSE;
    ELSE
        -- Already checked out
        RETURN QUERY SELECT FALSE, CONCAT(v_employee_name, ' has already checked out today at ', v_existing_exit)::VARCHAR(255), NULL::VARCHAR(10), NULL::TIME, FALSE;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Function to mark absences for a specific date
CREATE OR REPLACE FUNCTION mark_absences(p_date DATE) RETURNS INT AS $$
DECLARE
    v_day_of_week INT;
    v_count INT;
BEGIN
    v_day_of_week := EXTRACT(DOW FROM p_date);
    
    -- Skip weekends (0 = Sunday, 6 = Saturday)
    IF v_day_of_week NOT IN (0, 6) THEN
        INSERT INTO attendance (employee_id, date, status, is_late)
        SELECT e.employee_id, p_date, 'Absent', FALSE
        FROM employees e
        WHERE e.status = 'Active'
        AND e.employee_id NOT IN (
            SELECT employee_id FROM attendance WHERE date = p_date
        );
        GET DIAGNOSTICS v_count = ROW_COUNT;
        RETURN v_count;
    END IF;
    RETURN 0;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- TRIGGER FOR updated_at
-- ============================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_employees_updated_at BEFORE UPDATE ON employees
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_attendance_updated_at BEFORE UPDATE ON attendance
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_settings_updated_at BEFORE UPDATE ON settings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- SAMPLE DATA (Optional - For Testing)
-- ============================================

-- Insert sample employees
INSERT INTO employees (employee_id, name, email, department, position) VALUES
('EMP001', 'John Doe', 'john.doe@company.com', 'Engineering', 'Senior Developer'),
('EMP002', 'Jane Smith', 'jane.smith@company.com', 'Marketing', 'Marketing Manager'),
('EMP003', 'Bob Wilson', 'bob.wilson@company.com', 'Engineering', 'Junior Developer'),
('EMP004', 'Alice Johnson', 'alice.johnson@company.com', 'HR', 'HR Specialist'),
('EMP005', 'Charlie Brown', 'charlie.brown@company.com', 'Finance', 'Accountant')
ON CONFLICT (employee_id) DO UPDATE SET name = EXCLUDED.name;

-- Insert sample departments
INSERT INTO departments (name, description) VALUES
('Engineering', 'Software Development Team'),
('Marketing', 'Marketing and Sales Team'),
('HR', 'Human Resources'),
('Finance', 'Finance and Accounting'),
('Operations', 'Operations Management')
ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description;
