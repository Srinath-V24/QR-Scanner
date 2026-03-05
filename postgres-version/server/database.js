/**
 * PostgreSQL Database Connection Module
 * 
 * This module provides database connection pooling and helper functions
 * for the QR Code Attendance System.
 */

const { Pool } = require('pg');
require('dotenv').config();

// Database configuration
const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_NAME || 'attendance_system',
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000
};

// Create connection pool
const pool = new Pool(dbConfig);

/**
 * Execute a query with parameters
 * @param {string} sql - SQL query string
 * @param {array} params - Query parameters
 * @returns {Promise} Query result
 */
async function query(sql, params = []) {
    try {
        // Convert MySQL-style ? placeholders to PostgreSQL-style $1, $2, etc.
        let paramIndex = 0;
        const pgSql = sql.replace(/\?/g, () => `$${++paramIndex}`);
        const result = await pool.query(pgSql, params);
        return result.rows;
    } catch (error) {
        console.error('Database query error:', error);
        throw error;
    }
}

/**
 * Get a single row from query result
 * @param {string} sql - SQL query string
 * @param {array} params - Query parameters
 * @returns {Promise} Single row or null
 */
async function getOne(sql, params = []) {
    const results = await query(sql, params);
    return results.length > 0 ? results[0] : null;
}

/**
 * Test database connection
 * @returns {Promise<boolean>} Connection status
 */
async function testConnection() {
    try {
        const client = await pool.connect();
        console.log('✅ PostgreSQL database connected successfully');
        client.release();
        return true;
    } catch (error) {
        console.error('❌ Database connection failed:', error.message);
        return false;
    }
}

/**
 * Get current date in YYYY-MM-DD format
 * @returns {string} Formatted date
 */
function getCurrentDate() {
    return new Date().toISOString().split('T')[0];
}

/**
 * Get current time in HH:MM:SS format
 * @returns {string} Formatted time
 */
function getCurrentTime() {
    return new Date().toTimeString().split(' ')[0];
}

/**
 * Check if time is past the late threshold
 * @param {string} time - Time in HH:MM:SS format
 * @param {string} lateTime - Late threshold time
 * @returns {boolean} True if late
 */
function isLate(time, lateTime = '09:30:00') {
    return time > lateTime;
}

/**
 * Calculate working hours between two times
 * @param {string} entryTime - Entry time
 * @param {string} exitTime - Exit time
 * @returns {string} Working hours string
 */
function calculateWorkingHours(entryTime, exitTime) {
    if (!entryTime || !exitTime) return '';
    
    const [entryH, entryM, entryS] = entryTime.split(':').map(Number);
    const [exitH, exitM, exitS] = exitTime.split(':').map(Number);
    
    const entryMinutes = entryH * 60 + entryM;
    const exitMinutes = exitH * 60 + exitM;
    const diff = exitMinutes - entryMinutes;
    
    const hours = Math.floor(diff / 60);
    const minutes = diff % 60;
    
    return `${hours}h ${minutes}m`;
}

module.exports = {
    pool,
    query,
    getOne,
    testConnection,
    getCurrentDate,
    getCurrentTime,
    isLate,
    calculateWorkingHours
};
