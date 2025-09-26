// ========================================
// GESTOR DE JOBS (POLLING)
// ========================================
import axios from 'axios';
import { config } from '../config/index.js';
import { guardarDeteccion, actualizarEstadoJob, obtenerJobsEnProceso, limpiarJobs } from '../database/queries.js';
import { obtenerTokenAPI } from '../services/detection.js';
import { uploadImagenesDeteccionToS3 } from '../services/s3Uploader.js';
import fs from 'fs/promises';

class JobManager {
    constructor() {
        this.jobsEnSeguimiento = new Map(); // jobId -> jobData
        this.pollingInterval = null;
        this.isRunning = false;
        this.intervaloDePoll = 60000; // 60 segundos
    }

    async iniciar() {
        console.log('🔄 Iniciando gestor de jobs...');
        this.isRunning = true;

        // Cargar jobs pendientes de la BD
        await this.cargarJobsPendientes();

        // Limpiar jobs completados antiguos
        // await limpiarJobs();

        // Iniciar polling solo si no estamos en modo demo completo
        if (!config.detectionAPIDemo) {
            this.pollingInterval = setInterval(() => this.procesarJobs(), this.intervaloDePoll);
            console.log(`⏱️ Polling iniciado cada ${this.intervaloDePoll / 1000} segundos`);
        } else {
            console.log('📋 Modo demo: No se requiere polling de jobs');
        }
    }

    detener() {
        console.log('🛑 Deteniendo gestor de jobs...');
        this.isRunning = false;
        if (this.pollingInterval) {
            clearInterval(this.pollingInterval);
        }
    }

    async cargarJobsPendientes() {
        try {
            const jobs = await obtenerJobsEnProceso();
            for (const job of jobs) {
                this.jobsEnSeguimiento.set(job.job_id, {
                    jobId: job.job_id,
                    camara: job.camara,
                    videoPath: job.video_path,
                    fechaInicio: job.fecha_inicio,
                    fechaFin: job.fecha_fin
                });
            }

            if (jobs.length > 0) {
                console.log(`📋 Cargados ${jobs.length} jobs pendientes de la BD`);
            }
        } catch (error) {
            console.error('❌ Error cargando jobs pendientes:', error.message);
        }
    }

    async agregarJob(jobData) {
        this.jobsEnSeguimiento.set(jobData.jobId, jobData);
        console.log(`📋 Job agregado para seguimiento: ${jobData.jobId}`);
    }

    async procesarJobs() {
        if (!this.isRunning || this.jobsEnSeguimiento.size === 0) {
            return;
        }

        console.log(`🔍 Consultando estado de ${this.jobsEnSeguimiento.size} jobs...`);

        const jobsParaProcesar = Array.from(this.jobsEnSeguimiento.entries());

        for (const [jobId, jobData] of jobsParaProcesar) {
            try {
                await this.consultarEstadoJob(jobId, jobData);
            } catch (error) {
                console.error(`❌ Error consultando job ${jobId}:`, error.message);
            }
        }
    }

    async consultarEstadoJob(jobId, jobData) {
        try {
            const token = await obtenerTokenAPI();

            const response = await axios.get(`${config.detection.apiUrl}/jobs/${jobId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            const { status, progress } = response.data;

            // Actualizar progreso en BD
            await actualizarEstadoJob(jobId, status, progress);

            if (status === 'completed') {
                console.log(`✅ Job completado: ${jobId}`);
                await this.procesarJobCompletado(jobId, jobData, token);
                this.jobsEnSeguimiento.delete(jobId);

            } else if (status === 'failed') {
                console.error(`❌ Job falló: ${jobId}`);
                await actualizarEstadoJob(jobId, 'failed');
                // Limpiar video si está configurado
                if (config.eliminarVideos && jobData.videoPath) {
                    await this.eliminarVideo(jobData.videoPath);
                }
                this.jobsEnSeguimiento.delete(jobId);

            } else if (status === 'canceled') {
                console.log(`⚠️ Job cancelado: ${jobId}`);
                await actualizarEstadoJob(jobId, 'canceled');
                // Limpiar video si está configurado
                if (config.eliminarVideos && jobData.videoPath) {
                    await this.eliminarVideo(jobData.videoPath);
                }
                this.jobsEnSeguimiento.delete(jobId);

            } else {
                const porcentaje = Math.round(progress * 100);
                console.log(`📊 ${jobData.camara} - ${jobId}: ${porcentaje}%`);
            }

        } catch (error) {
            console.error(`❌ Error consultando estado de job ${jobId}:`, error.message);
            
        }
    }

    async procesarJobCompletado(jobId, jobData, token) {
        try {
            // Obtener detecciones
            const response = await axios.get(`${config.detection.apiUrl}/detections/${jobId}`, {
                headers: { Authorization: `Bearer ${token}` },
                params: { consume: true }
            });

            const detecciones = response.data;

            // Guardar en BD si hay detecciones
            if (detecciones.truck_events && detecciones.truck_events.length > 0) {
                await this.guardarDetecciones(jobId, jobData, detecciones);
                console.log(`🚛 ${detecciones.truck_events.length} camiones detectados en ${jobData.camara}`);
            } else {
                console.log(`📝 Sin detecciones para ${jobData.camara}`);
            }

            // Marcar job como completado
            await actualizarEstadoJob(jobId, 'completed', 1.0);

            // Limpiar video si está configurado
            if (config.eliminarVideos && jobData.videoPath) {
                await this.eliminarVideo(jobData.videoPath);
            }

        } catch (error) {
            console.error(`❌ Error procesando job completado ${jobId}:`, error.message);
        }
    }

    async guardarDetecciones(jobId, jobData, detecciones) {
        for (const evento of detecciones.truck_events) {
            const fechaInicioEvento = new Date(evento.start_time);
            const fechaFinEvento = new Date(evento.end_time);

            // Preparar datos de imágenes locales
            const imagenes = {
                patente: evento.image_license_plate?.path,
                vehiculo: evento.image_vehicle?.path,
                frame: evento.image_frame?.path
            };

            // Subir imágenes a S3 si están disponibles y no estamos en modo demo
            let imagenesS3 = {};
            if (!config.detectionAPIDemo && (imagenes.patente || imagenes.vehiculo || imagenes.frame)) {
                try {
                    console.log('📤 Subiendo imágenes a S3...');
                    imagenesS3 = await uploadImagenesDeteccionToS3(imagenes, config.s3.deleteLocalAfterUpload);
                    console.log(`✅ ${Object.keys(imagenesS3).length} imágenes subidas a S3`);
                } catch (error) {
                    console.error('❌ Error subiendo imágenes a S3:', error.message);
                    console.log('⚠️ Continuando sin URLs de S3...');
                }
            }

            await guardarDeteccion({
                jobId,
                camara: jobData.camara,
                fechaInicio: fechaInicioEvento,
                fechaFin: fechaFinEvento,
                patente: evento.ocr?.value || 'SIN_PATENTE',
                confianza: evento.max_conf,
                patenteConfianza: evento.ocr?.conf || 0,
                eventos: detecciones.events || 1,
                duracionEvento: evento.duration_sec,
                imagenes,
                imagenesS3
            });
        }

        console.log(`💾 ${detecciones.truck_events.length} detecciones guardadas para job ${jobId}`);
    }

    async eliminarVideo(videoPath) {
        try {
            await fs.unlink(videoPath);
            console.log(`🗑️ Video eliminado: ${videoPath}`);
        } catch (error) {
            console.error(`❌ Error eliminando video ${videoPath}:`, error.message);
        }
    }
}

// Instancia singleton
const jobManager = new JobManager();

export async function agregarJobParaSeguimiento(jobData) {
    await jobManager.agregarJob(jobData);
}

export function iniciarGestorJobs() {
    return jobManager.iniciar();
}

export function detenerGestorJobs() {
    jobManager.detener();
}

export default jobManager;