// ========================================
// CONSULTAS SQL
// ========================================

import { conectarBD } from './connection.js';

export async function obtenerCamaras() {
    const pool = await conectarBD();
    const [cameras] = await pool.execute('SELECT codigo FROM camaras WHERE activa=TRUE');
    console.log("Camaras en DB:", cameras)
    return cameras;
}


export async function obtenerDetecciones(filtros = {}) {
    const pool = await conectarBD();
    console.log("Detecciones filtros:", filtros);
    try {
        // Consulta incluyendo las URLs de S3
        const [detecciones] = await pool.query(`
            SELECT 
                d.id AS deteccion_id,
                d.job_id,
                d.evento_id,
                d.fecha_inicio,
                d.fecha_fin,
                d.duracion_segundos,
                d.patente,
                d.confianza_maxima,
                d.patente_confianza,
                d.imagen_patente,
                d.imagen_vehiculo,
                d.imagen_frame,
                d.imagen_patente_url,
                d.imagen_vehiculo_url,
                d.imagen_frame_url,
                c.codigo AS camara_codigo
            FROM detecciones d
            JOIN camaras c ON d.camara_id = c.id
            ORDER BY d.fecha_inicio DESC
            LIMIT 50
        `);
        return detecciones;
    } catch (error) {
        console.error('Error en obtenerDetecciones:', error.message);
        throw error;
    }
}

export async function obtenerEstadisticas() {
    const pool = await conectarBD();
    const [stats] = await pool.execute(`
        SELECT 
            COUNT(*) as total_detecciones,
            COUNT(DISTINCT camara_id) as camaras_activas,
            DATE(MAX(fecha_inicio)) as ultima_deteccion,
            AVG(confianza_maxima) as confianza_promedio
        FROM detecciones
        WHERE fecha_inicio >= DATE_SUB(NOW(), INTERVAL 30 DAY)
    `);
    return stats[0];
}

export async function guardarJob(jobData) {
    const pool = await conectarBD();
    const { jobId, camara, videoPath, fechaInicio, fechaFin } = jobData;
    await pool.execute(`
        INSERT INTO jobs_procesamiento (id, camara_id, video_path, fecha_inicio, fecha_fin, estado, progreso) 
        VALUES (?, (SELECT id FROM camaras WHERE codigo = ? LIMIT 1), ?, ?, ?, 'completed', 1.0)
    `, [jobId, camara, videoPath, fechaInicio, fechaFin]);
}


export async function actualizarEstadoJob(jobId, estado, progreso = null) {
    const pool = await conectarBD();
    if (progreso !== null) {
        await pool.execute(`
            UPDATE jobs_procesamiento 
            SET estado = ?, progreso = ?, fecha_actualizacion = NOW() 
            WHERE id = ?
        `, [estado, progreso, jobId]);
    } else {
        await pool.execute(`
            UPDATE jobs_procesamiento 
            SET estado = ?, fecha_actualizacion = NOW() 
            WHERE id = ?
        `, [estado, jobId]);
    }
}

export async function insertarJobEnSeguimiento(jobData) {
    const pool = await conectarBD();
    const { jobId, camara, videoPath, fechaInicio, fechaFin, estado = 'queued' } = jobData;
    await pool.execute(`
        INSERT INTO jobs_procesamiento (id, camara_id, video_path, fecha_inicio, fecha_fin, estado, progreso, fecha_creacion) 
        VALUES (?, (SELECT id FROM camaras WHERE codigo = ? LIMIT 1), ?, ?, ?, ?, 0.0, NOW())
    `, [jobId, camara, videoPath, fechaInicio, fechaFin, estado]);
    console.log(`📋 Job registrado en BD: ${jobId}`);
}

export async function obtenerJobsEnProceso() {
    const pool = await conectarBD();
    const [jobs] = await pool.execute(`
        SELECT 
            j.id as job_id,
            j.estado,
            j.progreso,
            j.video_path,
            j.fecha_inicio,
            j.fecha_fin,
            c.codigo as camara
        FROM jobs_procesamiento j
        JOIN camaras c ON j.camara_id = c.id
        WHERE j.estado IN ('queued', 'running')
        ORDER BY j.fecha_creacion ASC
    `);
    return jobs;
}

export async function limpiarJobs() {
    const pool = await conectarBD();
    // Eliminar jobs completados hace más de 24 horas
    const [result] = await pool.execute(`
        DELETE FROM jobs_procesamiento 
        WHERE estado IN ('failed', 'canceled') 
        AND fecha_actualizacion < DATE_SUB(NOW(), INTERVAL 24 HOUR)
    `);
    if (result.affectedRows > 0) {
        console.log(`🧹 Limpiados ${result.affectedRows} jobs antiguos`);
    }
}

// Función para verificar si existe una detección con la misma fecha_inicio y cámara
export async function verificarDeteccionDuplicada(fechaInicio, camara) {
    const pool = await conectarBD();
    try {
        const [result] = await pool.execute(`
            SELECT d.id 
            FROM detecciones d
            JOIN camaras c ON d.camara_id = c.id
            WHERE d.fecha_inicio = ? AND c.codigo = ?
            LIMIT 1
        `, [fechaInicio, camara]);

        return result.length > 0;
    } catch (error) {
        console.error('Error verificando detección duplicada:', error);
        return false;
    }
}

export async function guardarDeteccion(detectionData) {
    const pool = await conectarBD();
    const {
        jobId,
        camara,
        fechaInicio,
        fechaFin,
        patente,
        confianza = 0.89,
        patenteConfianza = 0.76,
        duracion = 120,
        eventos = 1,
        duracionEvento = null,
        imagenes = {},
        imagenesS3 = {}
    } = detectionData;

    // Verificar si ya existe una detección con la misma fecha_inicio y cámara
    const existe = await verificarDeteccionDuplicada(fechaInicio, camara);

    if (existe) {
        console.log(`⚠️ Detección duplicada evitada: ${camara} - ${fechaInicio} - Job: ${jobId}`);
        return { duplicada: true, insertada: false };
    }

    try {
        await pool.execute(`
            INSERT INTO detecciones 
            (job_id, evento_id, camara_id, fecha_inicio, fecha_fin, duracion_segundos, confianza_maxima, patente, patente_confianza, imagen_patente, imagen_vehiculo, imagen_frame, imagen_patente_url, imagen_vehiculo_url, imagen_frame_url)
            VALUES (?, ?, (SELECT id FROM camaras WHERE codigo = ? LIMIT 1), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            jobId,
            eventos,
            camara,
            fechaInicio,
            fechaFin,
            duracionEvento || duracion,
            confianza,
            patente,
            patenteConfianza,
            imagenes.patente || null,
            imagenes.vehiculo || null,
            imagenes.frame || null,
            imagenesS3.patente || null,
            imagenesS3.vehiculo || null,
            imagenesS3.frame || null
        ]);

        console.log(`✅ Detección guardada en BD: ${camara} - ${fechaInicio} - Job: ${jobId}`);
        return { duplicada: false, insertada: true };

    } catch (error) {
        console.error(`❌ Error guardando detección: ${error.message}`);
        throw error;
    }
}