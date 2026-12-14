
const express = require('express');
const mysql = require('mysql2/promise');
require('dotenv').config();

const app = express();

// ==================== MIDDLEWARE ====================

app.use(express.json());

// ==================== KONEKSI DATABASE TiDB CLOUD ====================

const db = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 4000),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: {
        minVersion: 'TLSv1.2',
        rejectUnauthorized: true
    },
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 0
});

// ==================== HALAMAN UTAMA ====================

app.get('/', (req, res) => {
    res.redirect('/BERANDA/index_beranda.html');
});

// ==================== ENDPOINT API ====================

// 1. API LOGIN ADMIN
app.post('/api/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        const sql = `
            SELECT id, username, nama_lengkap
            FROM admins
            WHERE username = ? AND password = ?
        `;

        const [result] = await db.query(sql, [username, password]);

        if (result.length > 0) {
            return res.json({
                success: true,
                message: 'Login berhasil!',
                user: result[0]
            });
        }

        return res.status(401).json({
            success: false,
            message: 'Username atau Password salah!'
        });

    } catch (err) {
        console.error('Login error:', err.message);
        return res.status(500).json({
            success: false,
            message: 'Terjadi kesalahan pada server.'
        });
    }
});

// 2. API MENGAMBIL SEMUA DATA MOTOR DAN VARIAN
app.get('/api/motors', async (req, res) => {
    try {
        const [motorsResult] = await db.query(
            'SELECT * FROM motors'
        );

        const motorsWithVariants = await Promise.all(
            motorsResult.map(async (motor) => {
                const [variants] = await db.query(
                    'SELECT * FROM motor_variants WHERE motor_id = ?',
                    [motor.id]
                );

                return {
                    ...motor,
                    variants: variants
                };
            })
        );

        const sqlSummary = `
            SELECT
                COUNT(id) AS total_motor,
                AVG(harga) AS rata_harga,
                MAX(updated_at) AS terakhir_update
            FROM motors
        `;

        const [summaryResult] = await db.query(sqlSummary);

        return res.json({
            motors: motorsWithVariants,
            summary: summaryResult[0]
        });

    } catch (err) {
        console.error('Get motors error:', err.message);
        return res.status(500).json({
            error: 'Gagal mengambil data motor.'
        });
    }
});

// 3. API UPDATE HARGA DAN SPESIFIKASI MOTOR
app.put('/api/motors/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const fields = req.body;

        const allowedFields = [
            'harga',
            'mesin',
            'transmisi',
            'konsumsi_bbm',
            'berat',
            'keunggulan'
        ];

        const updateParts = [];
        const values = [];

        for (const key of allowedFields) {
            if (fields[key] !== undefined) {
                updateParts.push(`${key} = ?`);
                values.push(fields[key]);
            }
        }

        if (updateParts.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Tidak ada data yang dikirim untuk diperbarui.'
            });
        }

        updateParts.push('updated_at = NOW()');
        values.push(id);

        const sqlUpdate = `
            UPDATE motors
            SET ${updateParts.join(', ')}
            WHERE id = ?
        `;

        const [result] = await db.query(sqlUpdate, values);

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Data motor tidak ditemukan!'
            });
        }

        return res.json({
            success: true,
            message: 'Data motor berhasil diperbarui!'
        });

    } catch (err) {
        console.error('Update motor error:', err.message);
        return res.status(500).json({
            success: false,
            message: 'Gagal memperbarui data motor.'
        });
    }
});

// 4. API DETAIL MOTOR BERDASARKAN ID
app.get('/api/motors/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const [result] = await db.query(
            'SELECT * FROM motors WHERE id = ?',
            [id]
        );

        if (result.length === 0) {
            return res.status(404).json({
                message: 'Motor tidak ditemukan.'
            });
        }

        return res.json(result[0]);

    } catch (err) {
        console.error('Detail motor error:', err.message);
        return res.status(500).json({
            error: 'Gagal mengambil detail motor.'
        });
    }
});

// ==================== EXPORT UNTUK VERCEL ====================

module.exports = app;
    