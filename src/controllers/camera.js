// src/controllers/camera.js (actualizado)
import CreateTasks from './tasks.js';
import DownloadManager from '../managers/downloadManager.js';
import { iniciarGestorJobs, detenerGestorJobs } from '../managers/jobManager.js';
import { config } from '../config/index.js';
import { obtenerCamaras } from '../database/queries.js';

export async function procesarTodasLasCamaras() {
    console.log('\n🔄 ========== NUEVA EJECUCIÓN ==========');
    console.log(`⏰ ${new Date().toLocaleString()}`);

    try {
        // 1. Iniciar gestor de jobs
        await iniciarGestorJobs();

        // 2. Generar tareas usando CreateTasks
        const cameras = (await obtenerCamaras()).map(c => c.codigo);
        const tareas = CreateTasks(cameras, config.intervaloMinutos);

        // 3. Procesar con descargas concurrentes
        const downloadManager = new DownloadManager(4); // 4 descargas simultáneas
        await downloadManager.procesarTareas(tareas);

        console.log('✅ Todas las tareas enviadas. Jobs en procesamiento en background...');

    } catch (error) {
        console.error('❌ Error en procesamiento:', error.message);
    }
}

// Función para detener el sistema limpiamente
export async function detenerSistema() {
    console.log('🛑 Deteniendo sistema...');
    detenerGestorJobs();
}