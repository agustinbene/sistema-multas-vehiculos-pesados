// ========================================
// GESTOR DE DESCARGAS CONCURRENTES
// ========================================
import { descargarVideoReal, descargarVideoDemo } from '../services/digifort.js';
import { analizarVideoReal, analizarVideoDemo } from '../services/detection.js';
import { insertarJobEnSeguimiento, guardarJob, guardarDeteccion } from '../database/queries.js';
import { config } from '../config/index.js';
import { agregarJobParaSeguimiento } from './jobManager.js';

class DownloadManager {
    constructor(maxConcurrentDownloads = 4) {
        this.maxConcurrent = maxConcurrentDownloads;
        this.activeDownloads = 0;
        this.downloadQueue = [];
        this.isProcessing = false;
    }

    async procesarTareas(tareas) {
        console.log(`📋 Procesando ${tareas.length} tareas con máximo ${this.maxConcurrent} descargas simultáneas`);

        this.downloadQueue = [...tareas];
        this.isProcessing = true;

        // Iniciar descargas concurrentes
        const promises = [];
        for (let i = 0; i < this.maxConcurrent; i++) {
            promises.push(this.procesarCola());
        }

        await Promise.all(promises);
        console.log('✅ Todas las tareas de descarga completadas');
    }

    async procesarCola() {
        while (this.downloadQueue.length > 0 && this.isProcessing) {
            const tarea = this.downloadQueue.shift();
            if (!tarea) continue;

            try {
                await this.procesarTarea(tarea);
            } catch (error) {
                console.error(`❌ Error procesando tarea ${tarea.camara}:`, error.message);
            }
        }
    }

    async procesarTarea(tarea) {
        const { camara, fechaInicio, horaInicio, fechaFin, horaFin } = tarea;

        console.log(`📥 [${this.activeDownloads + 1}/${this.maxConcurrent}] Descargando: ${camara}`);
        this.activeDownloads++;

        try {
            // 1. Descargar video
            const fechaInicioDate = this.parsearFechaHora(fechaInicio, horaInicio);
            const fechaFinDate = this.parsearFechaHora(fechaFin, horaFin);

            let videoPath;
            if (config.modoDescargaReal) {
                videoPath = await descargarVideoReal(camara, fechaInicioDate, fechaFinDate);
            } else {
                videoPath = await descargarVideoDemo(camara, fechaInicioDate, fechaFinDate);
            }

            // 2. Enviar a API (sin esperar resultado si está en modo real)
            await this.enviarAAPI(videoPath, fechaInicioDate, fechaFinDate, camara);

        } finally {
            this.activeDownloads--;
        }
    }

    async enviarAAPI(videoPath, fechaInicio, fechaFin, camara) {

        console.log(`📤 Enviando a API: ${camara} VideoPath: ${videoPath}`);
        try {
            if (config.detectionAPIDemo) {
                // Modo demo: procesar inmediatamente
                const resultado = await analizarVideoDemo();
                if (resultado.deteccion) {
                    const jobId = `DEMO-${Date.now()}-${camara}`;
                    await this.guardarResultadoDemo(jobId, camara, fechaInicio, fechaFin, resultado, videoPath);
                }
            } else {
                // Modo real: enviar a API y no esperar resultado
                const jobResponse = await analizarVideoReal(videoPath, fechaInicio, false); // false = no esperar
                const jobId = jobResponse.jobId;

                // Registrar job para seguimiento
                await insertarJobEnSeguimiento({
                    jobId,
                    camara,
                    videoPath,
                    fechaInicio,
                    fechaFin,
                    estado: 'queued'
                });

                agregarJobParaSeguimiento({
                    jobId,
                    camara,
                    videoPath,
                    fechaInicio,
                    fechaFin
                })


                console.log(`📤 Video enviado a API: ${camara} - Job: ${jobId}`);
            }

        } catch (error) {
            console.error(`❌ Error enviando a API (${camara}):`, error.message);
            throw error;
        }
    }

    async guardarResultadoDemo(jobId, camara, fechaInicio, fechaFin, resultado, videoPath) {
        // Guardar job
        await guardarJob({
            jobId,
            camara,
            videoPath,
            fechaInicio,
            fechaFin
        });

        // Guardar detección con verificación de duplicados
        const resultadoDeteccion = await guardarDeteccion({
            jobId,
            camara,
            fechaInicio,
            fechaFin,
            patente: resultado.patente,
            confianza: resultado.confianza,
            patenteConfianza: resultado.patenteConfianza,
            duracion: resultado.duracion
        });

        if (resultadoDeteccion.duplicada) {
            console.log(`⚠️ Detección duplicada evitada para ${camara} - ${fechaInicio}`);
        } else if (resultadoDeteccion.insertada) {
            console.log(`💾 Resultado demo guardado: ${camara} - ${fechaInicio}`);
        } else {
            console.log(`❓ Estado desconocido al guardar detección para ${camara}`);
        }
    }

    parsearFechaHora(fecha, hora) {
        const [año, mes, día] = fecha.split('.').map(Number);
        const [h, m, s, ms] = hora.split('.').map(Number);
        return new Date(año, mes - 1, día, h, m, s, ms || 0);
    }
}

export default DownloadManager;