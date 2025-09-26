// ========================================
// SISTEMA DE MULTAS - PUNTO DE ENTRADA
// ========================================
import { config } from './config/index.js';
import { conectarBD, cerrarBD } from './database/connection.js';
import { obtenerCamaras } from './database/queries.js';
import { procesarTodasLasCamaras } from './controllers/camera.js';
import { verificarEstadoAPI, limpiarJobsCompletos } from './services/detection.js';
import { iniciarServidorAPI } from './api/server.js';
import jobManager from './managers/jobManager.js';

// Variable para controlar ejecuciones concurrentes
let sistemaEjecutandose = false;
let timeoutId = null;

async function inicializarSistema() {
    console.log('🚀 SISTEMA DE MULTAS');
    console.log('============================\n');

    console.log(`🎭 Modo: ${config.getModoDescripcion()}`);
    console.log(`📹 Cámaras: ${config.camaras.join(', ')}`);
    console.log(`⏱️ Intervalo: ${config.intervaloMinutos} minutos`);

    // Conectar a BD
    try {
        await conectarBD();
    } catch (error) {
        console.error('❌ No se pudo conectar a la base de datos');
        process.exit(1);
    }

    // Verificar cámaras en BD
    try {
        const cameras = await obtenerCamaras();
        console.log(`🎬 Cámaras en BD: ${cameras.map(c => c.codigo).join(', ')}\n`);
    } catch (error) {
        console.warn(`⚠️ Error consultando cámaras: ${error.message}`);
    }

    // Verificar API de detección si no está en modo demo
    if (!config.detectionAPIDemo) {
        await verificarEstadoAPI();
        // Limpiar jobs antiguos al iniciar
        await limpiarJobsCompletos();
    }

    // Iniciar servidor API si está habilitado
    if (config.habilitarAPI) {
        try {
            await iniciarServidorAPI();
            console.log(`🌐 Servidor API iniciado en puerto ${config.apiPort}`);
        } catch (error) {
            console.warn(`⚠️ Error iniciando API REST: ${error.message}`);
        }
    }
}

// Función wrapper para evitar ejecuciones concurrentes
async function procesarConLock() {
    if (sistemaEjecutandose) {
        console.log('⏳ Sistema ya ejecutándose, saltando esta iteración para evitar duplicados...');
        return;
    }

    sistemaEjecutandose = true;
    const inicioEjecucion = new Date();
    console.log(`🔒 Iniciando procesamiento - ${inicioEjecucion.toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}`);

    try {
        await procesarTodasLasCamaras();
        const finEjecucion = new Date();
        const duracion = ((finEjecucion - inicioEjecucion) / 1000 / 60).toFixed(2);
        console.log(`✅ Procesamiento completado en ${duracion} minutos`);

        // Programar la próxima ejecución DESPUÉS de completar esta
        programarProximaEjecucion();

    } catch (error) {
        console.error(`❌ Error en procesamiento: ${error.message}`);
        // Aún si hay error, programar la próxima ejecución
        programarProximaEjecucion();
    } finally {
        sistemaEjecutandose = false;
        console.log(`🔓 Lock liberado - ${new Date().toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}`);
    }
}

function mostrarInformacionModo() {
    if (config.detectionAPIDemo) {
        if (config.modoDescargaReal) {
            console.log('🎭 MODO HÍBRIDO ACTIVADO');
            console.log('📥 Descarga REAL desde Digifort');
            console.log('🤖 Detección SIMULADA (demo)');
            console.log('💡 Para usar API real, configura TRUCK_API_MASTER_KEY con valor real en .env\n');
        }
    } else {
        console.log('🚀 MODO PRODUCCIÓN COMPLETO');
        console.log('📥 Descarga REAL desde Digifort');
        console.log('🤖 Detección REAL vía API\n');
    }
}

// Función para programar la próxima ejecución
function programarProximaEjecucion() {
    const horasEnMs = config.runEveryCRON * 60 * 60 * 1000; // Convertir horas a milisegundos
    const proximaEjecucion = new Date(Date.now() + horasEnMs);

    console.log(`⏰ Próxima ejecución programada para: ${proximaEjecucion.toLocaleString('es-AR', {
        timeZone: 'America/Argentina/Buenos_Aires',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    })}`);
    console.log(`🕐 En exactamente ${config.runEveryCRON} horas desde ahora`);

    // Limpiar timeout anterior si existe
    if (timeoutId) {
        clearTimeout(timeoutId);
    }

    timeoutId = setTimeout(() => {
        procesarConLock();
    }, horasEnMs);
}

function configurarManejadoresSeñales() {
    process.on('SIGINT', async () => {
        console.log('\n🛑 Deteniendo sistema...');

        // Limpiar timeout programado
        if (timeoutId) {
            clearTimeout(timeoutId);
            console.log('⏹️ Timeout de próxima ejecución cancelado');
        }

        // Esperar a que termine la ejecución actual
        while (sistemaEjecutandose) {
            console.log('⏳ Esperando que termine la ejecución actual...');
            await new Promise(resolve => setTimeout(resolve, 2000));
        }

        try {
            // Limpiar todos los jobs y borrar videos
            if (jobManager && jobManager.jobsEnSeguimiento) {
                for (const [jobId, jobData] of jobManager.jobsEnSeguimiento.entries()) {
                    if (jobData.videoPath) {
                        await jobManager.eliminarVideo(jobData.videoPath);
                    }
                }
                jobManager.jobsEnSeguimiento.clear();
                console.log('🧹 Todos los jobs y videos han sido eliminados.');
            }
        } catch (err) {
            console.error('❌ Error al limpiar jobs/videos al cerrar:', err.message);
        }
        await cerrarBD();
        process.exit(0);
    });
}

async function main() {
    try {
        await inicializarSistema();
        mostrarInformacionModo();
        configurarManejadoresSeñales();

        console.log(`🔄 Sistema de ejecución SECUENCIAL activado (cada ${config.runEveryCRON}h después de completar)`);
        console.log(`⚠️ Protección anti-concurrencia ACTIVADA`);
        console.log(`🎯 La próxima ejecución será exactamente 24h después de completar esta\n`);

        // Ejecutar primera vez
        console.log('🎯 Ejecutando primera ejecución...');
        await procesarConLock();
        console.log('🔄 Sistema ejecutándose... Presiona Ctrl+C para detener');

    } catch (error) {
        console.error(`❌ Error en primera ejecución: ${error.message}`);
        await cerrarBD();
        process.exit(1);
    }
}

// Ejecutar sistema
main().catch(async (error) => {
    console.error(`💥 Error fatal: ${error.message}`);
    await cerrarBD();
    process.exit(1);
});