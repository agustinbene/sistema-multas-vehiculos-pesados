// ========================================
// CONEXIÓN A BASE DE DATOS
// ========================================

import mysql from 'mysql2/promise';
import { config } from '../config/index.js';

// Crear un pool de conexiones
const pool = mysql.createPool({
    ...config.db,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

export async function cerrarBD() {
    await pool.end();
    console.log('Pool de conexiones cerrado');
}

export async function conectarBD() {
    return pool;
}

