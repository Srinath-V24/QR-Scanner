# PostgreSQL Version - Setup Guide

This guide will help you deploy the QR Code Attendance System using PostgreSQL database and Node.js backend.

## Prerequisites

- Node.js 16+ installed
- PostgreSQL 12+ installed and running
- Git (optional)
- Modern web browser

---

## Step 1: Database Setup

### 1.1 Create Database

Connect to PostgreSQL and create the database:

```bash
psql -U postgres
```

```sql
CREATE DATABASE attendance_system;
```

### 1.2 Connect to Database and Run Schema

```bash
psql -U postgres -d attendance_system -f database/schema.sql
```

Or connect and run manually:
```bash
psql -U postgres -d attendance_system
```

Then:
```sql
\i /path/to/database/schema.sql
```

### 1.3 Verify Tables

```sql
\dt
```

You should see:
- `employees`
- `attendance`
- `settings`
- `departments`
- `leave_requests`

---

## Step 2: Configure Backend

### 2.1 Navigate to Server Directory

```bash
cd mysql-version/server
```

### 2.2 Install Dependencies

```bash
npm install
```

### 2.3 Create Environment File

Copy the example environment file:

```bash
cp .env.example .env
```

### 2.4 Edit Configuration

Open `.env` and update with your settings:

```env
# PostgreSQL Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=attendance_system

# Server Configuration
PORT=3000

# Timezone
TZ=Asia/Kolkata
```

---

## Step 3: Start the Server

### Development Mode

```bash
npm run dev
```

### Production Mode

```bash
npm start
```

You should see:
```
╔════════════════════════════════════════════════════╗
║     QR Code Attendance System - Server Started     ║
╠════════════════════════════════════════════════════╣
║  🚀 Server running on: http://localhost:3000       ║
║  📊 Admin Dashboard: http://localhost:3000/admin   ║
║  🔍 Health Check: http://localhost:3000/api/health ║
╚════════════════════════════════════════════════════╝
✅ Database connected successfully
```

---

## Step 4: Add Employees

### Option A: Via Admin Dashboard

1. Open http://localhost:3000/admin
2. Go to **Employees** tab
3. Click **Add Employee**
4. Fill in details:
   - Employee ID (e.g., EMP001)
   - Full Name
   - Email
   - Department
   - Position
5. Click **Save**

### Option B: Via SQL

```sql
INSERT INTO employees (employee_id, name, email, department, position)
VALUES 
    ('EMP001', 'John Doe', 'john@company.com', 'Engineering', 'Senior Developer'),
    ('EMP002', 'Jane Smith', 'jane@company.com', 'Marketing', 'Marketing Manager'),
    ('EMP003', 'Bob Wilson', 'bob@company.com', 'Engineering', 'Junior Developer');
```

### Option C: Via API

```bash
curl -X POST http://localhost:3000/api/employees \
  -H "Content-Type: application/json" \
  -d '{
    "id": "EMP001",
    "name": "John Doe",
    "email": "john@company.com",
    "department": "Engineering",
    "position": "Senior Developer"
  }'
```

---

## Step 5: Generate QR Codes

1. Open `qr-generator/generate-qr.html` in your browser
2. Enter employee IDs (matching those in database)
3. Generate and download QR codes
4. Print and distribute to employees

---

## Step 6: Start Using

### Scanner Page
- URL: http://localhost:3000
- Click "Start Camera" to begin scanning
- Scan employee QR codes for entry/exit

### Admin Dashboard
- URL: http://localhost:3000/admin
- View attendance records
- Generate monthly reports
- Export to Excel

---

## API Endpoints

### Attendance

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/attendance/scan` | Record attendance (entry/exit) |
| GET | `/api/attendance` | Get attendance records |
| POST | `/api/attendance/mark-absences` | Mark absences for a date |

### Employees

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/employees` | Get all employees |
| POST | `/api/employees` | Add new employee |
| PUT | `/api/employees/:id` | Update employee |
| DELETE | `/api/employees/:id` | Delete employee |

### Dashboard & Reports

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/dashboard/stats` | Get dashboard statistics |
| GET | `/api/reports/monthly` | Get monthly report |
| GET | `/api/export/excel` | Export attendance to Excel |

### Settings

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/settings` | Get all settings |
| PUT | `/api/settings/:key` | Update setting |

### Health Check

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Server and database status |

---

## API Examples

### Record Attendance

```bash
curl -X POST http://localhost:3000/api/attendance/scan \
  -H "Content-Type: application/json" \
  -d '{"employeeId": "EMP001"}'
```

Response (First Scan - Entry):
```json
{
  "success": true,
  "message": "Entry recorded for John Doe",
  "type": "entry",
  "time": "09:15:30",
  "late": false,
  "employeeName": "John Doe"
}
```

Response (Second Scan - Exit):
```json
{
  "success": true,
  "message": "Exit recorded for John Doe",
  "type": "exit",
  "time": "18:30:00",
  "workingHours": "9h 15m",
  "employeeName": "John Doe"
}
```

### Get Attendance

```bash
curl "http://localhost:3000/api/attendance?startDate=2024-03-01&endDate=2024-03-31"
```

### Get Monthly Report

```bash
curl "http://localhost:3000/api/reports/monthly?year=2024&month=3"
```

---

## Database Schema

### employees
```sql
CREATE TABLE employees (
    id INT AUTO_INCREMENT PRIMARY KEY,
    employee_id VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    department VARCHAR(100),
    position VARCHAR(100),
    status ENUM('Active', 'Inactive') DEFAULT 'Active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
```

### attendance
```sql
CREATE TABLE attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    employee_id VARCHAR(50) NOT NULL,
    date DATE NOT NULL,
    entry_time TIME,
    exit_time TIME,
    status ENUM('Present', 'Absent', 'Half-Day', 'Leave') DEFAULT 'Present',
    is_late BOOLEAN DEFAULT FALSE,
    working_hours VARCHAR(20),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_attendance (employee_id, date),
    FOREIGN KEY (employee_id) REFERENCES employees(employee_id)
);
```

### settings
```sql
CREATE TABLE settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    setting_key VARCHAR(50) NOT NULL UNIQUE,
    setting_value VARCHAR(255) NOT NULL,
    description TEXT
);
```

---

## Production Deployment

### Using PM2 (Recommended)

1. Install PM2 globally:
```bash
npm install -g pm2
```

2. Start the application:
```bash
pm2 start server.js --name "attendance-system"
```

3. Enable startup script:
```bash
pm2 startup
pm2 save
```

### Using systemd (Linux)

Create `/etc/systemd/system/attendance.service`:

```ini
[Unit]
Description=QR Attendance System
After=network.target mysql.service

[Service]
Type=simple
User=www-data
WorkingDirectory=/path/to/mysql-version/server
ExecStart=/usr/bin/node server.js
Restart=on-failure
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```

Enable and start:
```bash
sudo systemctl enable attendance
sudo systemctl start attendance
```

### Using Docker

Create `Dockerfile`:
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3000
CMD ["node", "server.js"]
```

Build and run:
```bash
docker build -t attendance-system .
docker run -d -p 3000:3000 --env-file .env attendance-system
```

---

## NGINX Reverse Proxy

```nginx
server {
    listen 80;
    server_name attendance.yourcompany.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_cache_bypass $http_upgrade;
    }
}
```

---

## SSL/HTTPS Setup

Using Certbot with NGINX:

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d attendance.yourcompany.com
```

---

## Scheduled Tasks

### Mark Absences Daily (Linux cron)

```bash
crontab -e
```

Add:
```
0 23 * * * curl -X POST http://localhost:3000/api/attendance/mark-absences
```

### Mark Absences Daily (Windows)

Use Task Scheduler to run:
```
powershell -Command "Invoke-WebRequest -Method POST -Uri http://localhost:3000/api/attendance/mark-absences"
```

---

## Troubleshooting

### Database Connection Failed

1. Verify MySQL is running:
```bash
sudo systemctl status mysql
```

2. Check credentials in `.env`

3. Test connection:
```bash
mysql -u root -p -e "SELECT 1"
```

### Port Already in Use

Change port in `.env`:
```env
PORT=3001
```

Or find and kill the process:
```bash
lsof -i :3000
kill -9 <PID>
```

### Camera Not Working

1. Ensure HTTPS in production (required for camera access)
2. Check browser permissions
3. Try incognito mode

---

## Backup & Restore

### Backup Database

```bash
mysqldump -u root -p attendance_system > backup_$(date +%Y%m%d).sql
```

### Restore Database

```bash
mysql -u root -p attendance_system < backup_20240305.sql
```

### Automated Backups (cron)

```bash
0 2 * * * mysqldump -u root -p'password' attendance_system > /backups/attendance_$(date +\%Y\%m\%d).sql
```

---

## Security Best Practices

1. **Use strong MySQL password**
2. **Run behind HTTPS** in production
3. **Limit database user privileges**
4. **Regular security updates**
5. **Enable MySQL SSL** for remote connections
6. **Use environment variables** for secrets
7. **Implement rate limiting** for API endpoints
8. **Add authentication** for admin routes

---

## Monitoring

### Health Check Script

```bash
#!/bin/bash
response=$(curl -s http://localhost:3000/api/health)
status=$(echo $response | jq -r '.status')

if [ "$status" != "healthy" ]; then
    echo "Server unhealthy!"
    # Send alert
fi
```

### Log Monitoring

```bash
pm2 logs attendance-system
```

---

## Features Summary

✅ MySQL database storage
✅ RESTful API
✅ QR Code scanning
✅ Entry/Exit tracking
✅ Late detection
✅ Auto-absent marking
✅ Admin dashboard
✅ Monthly reports
✅ Excel export
✅ Mobile responsive
✅ Production ready
