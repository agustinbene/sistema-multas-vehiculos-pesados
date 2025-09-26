// ========================================
// SERVICIO DE DETECCIÓN DE CAMIONES
// ========================================
import axios from 'axios';
import { config } from '../config/index.js';

// Variables para el token de autenticación
let apiToken = null;
let tokenExpiry = null;

// ========================================
// FUNCIONES DE AUTENTICACIÓN
// ========================================

export async function obtenerTokenAPI() {
    if (apiToken && tokenExpiry && new Date() < tokenExpiry) {
        return apiToken;
    }

    console.log('🔑 Obteniendo token de API de detección...');

    try {
        const response = await axios.post(`${config.detection.apiUrl}/auth/token`, {
            master_key: config.detection.masterKey
        });

        apiToken = response.data.access_token;
        tokenExpiry = new Date(response.data.expires_at);

        console.log('✅ Token obtenido exitosamente');
        return apiToken;
    } catch (error) {
        console.error('❌ Error obteniendo token:', error.message);
        throw new Error(`Error de autenticación API: ${error.message}`);
    }
}

// ========================================
// ANÁLISIS DE VIDEO
// ========================================

export async function analizarVideoReal(videoPath, fechaInicio = null, esperarResultado = true) {
    console.log('🤖 Enviando video a API de detección...');
    console.log(`📁 Ruta del video: ${videoPath}`);

    try {
        const token = await obtenerTokenAPI();

        const jobData = {
            videos: [{
                path: videoPath,
                start_time: fechaInicio ? fechaInicio.toISOString() : new Date().toISOString()
            }],
            options: {
                frame_stride: config.detection.frameStride,
                min_event_gap_seconds: config.detection.minEventGap,
                save_image_license_plate: config.detection.saveImageLicensePlate,
                save_image_vehicle: config.detection.saveImageVehicle,
                save_image_frame: config.detection.saveImageFrame
            }
        };

        const jobResponse = await axios.post(`${config.detection.apiUrl}/jobs`, jobData, {
            headers: { Authorization: `Bearer ${token}` }
        });

        const jobId = jobResponse.data.job_ids[0];
        console.log(`📋 Job creado: ${jobId}`);

        if (esperarResultado) {
            // Modo original: esperar resultado
            return await esperarCompletarJob(jobId, token);
        } else {
            // Modo nuevo: retornar jobId inmediatamente
            return { jobId };
        }

    } catch (error) {
        console.error('❌ Error en análisis real:', error.message);
        throw error;
    }
}

async function esperarCompletarJob(jobId, token) {
    const maxIntentos = 60;
    let intentos = 0;

    console.log('⏳ Esperando completar procesamiento...');

    while (intentos < maxIntentos) {
        try {
            const statusResponse = await axios.get(`${config.detection.apiUrl}/jobs/${jobId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            const { status, progress } = statusResponse.data;

            if (status === 'completed') {
                console.log('✅ Procesamiento completado');
                return await obtenerDetecciones(jobId, token);
            }

            if (status === 'failed' || status === 'canceled') {
                throw new Error(`Job ${status}`);
            }

            const porcentaje = Math.round(progress * 100);
            console.log(`📊 Progreso: ${porcentaje}% (${status})`);

            await new Promise(resolve => setTimeout(resolve, 5000));
            intentos++;

        } catch (error) {
            console.error('❌ Error consultando job:', error.message);
            throw error;
        }
    }

    throw new Error('Timeout esperando job');
}

async function obtenerDetecciones(jobId, token) {
    try {
        const response = await axios.get(`${config.detection.apiUrl}/jobs/${jobId}/detections`, {
            headers: { Authorization: `Bearer ${token}` },
            params: { consume: true }
        });

        const data = response.data;

        if (data.truck_events && data.truck_events.length > 0) {
            const evento = data.truck_events[0];
            const patente = evento.ocr?.value || null;

            console.log(`🚛 ¡Camión detectado! Eventos: ${data.events}`);
            if (patente) {
                console.log(`📋 Patente: ${patente}`);
            }

            return {
                detectado: true,
                eventos: data.events,
                patente,
                confianza: evento.max_conf || 0,
                patenteConfianza: evento.ocr?.conf || 0,
                duracionEvento: evento.duration_sec,
                imagenes: {
                    patente: evento.image_license_plate?.path,
                    vehiculo: evento.image_vehicle?.path,
                    frame: evento.image_frame?.path
                }
            };
        } else {
            console.log('ℹ️ No se detectaron camiones');
            return { detectado: false };
        }

    } catch (error) {
        console.error('❌ Error obteniendo detecciones:', error.message);
        throw error;
    }
}

// ========================================
// MODO DEMO
// ========================================

export async function analizarVideoDemo() {
    console.log('🤖 [DEMO] Analizando video...');
    await new Promise(resolve => setTimeout(resolve, 1500));

    const tieneDeteccion = Math.random() > 0.5;

    if (tieneDeteccion) {
        const patente = generarPatenteAleatoria();
        console.log(`🚛 [DEMO] ¡Camión detectado! Patente: ${patente}`);

        return {
            detectado: true,
            patente,
            confianza: 0.89,
            patenteConfianza: 0.76
        };
    } else {
        console.log('ℹ️ No se detectaron camiones');
        return { detectado: false };
    }
}

function generarPatenteAleatoria() {
    const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let patente = '';
    patente += letras[Math.floor(Math.random() * letras.length)];
    patente += letras[Math.floor(Math.random() * letras.length)];
    patente += Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    patente += letras[Math.floor(Math.random() * letras.length)];
    patente += letras[Math.floor(Math.random() * letras.length)];
    return patente;
}

// ========================================
// FUNCIONES DE DIAGNÓSTICO
// ========================================

export async function verificarEstadoAPI() {
    try {
        console.log('🔍 Verificando estado de la API...');

        const response = await axios.get(`${config.detection.apiUrl}/health`);
        const health = response.data;

        console.log('✅ API de detección disponible');
        console.log(`🖥️ GPU: ${health.gpu_name || 'No disponible'}`);
        console.log(`💾 VRAM: ${health.vram_total_mb || 'N/A'} MB`);
        console.log(`📋 Jobs activos: ${health.jobs_active || 0}`);

        return { disponible: true, estado: health };

    } catch (error) {
        console.log('⚠️ API de detección no disponible');
        console.log('💡 Se usará modo demo como respaldo');

        return { disponible: false, error: error.message };
    }
}

export async function limpiarJobsCompletos() {
    try {
        const token = await obtenerTokenAPI();

        const response = await axios.get(`${config.detection.apiUrl}/jobs`, {
            headers: { Authorization: `Bearer ${token}` }
        });

        const jobsCompletos = response.data.filter(job =>
            job.status === 'completed' || job.status === 'failed'
        );

        console.log(`🧹 Encontrados ${jobsCompletos.length} jobs para limpiar`);

        for (const job of jobsCompletos) {
            try {
                await axios.delete(`${config.detection.apiUrl}/jobs/${job.id}`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                console.log(`🗑️ Job limpio: ${job.id}`);
            } catch (error) {
                console.warn(`⚠️ No se pudo limpiar job ${job.id}: ${error.message}`);
            }
        }

    } catch (error) {
        console.warn('⚠️ Error limpiando jobs:', error.message);
    }
}
