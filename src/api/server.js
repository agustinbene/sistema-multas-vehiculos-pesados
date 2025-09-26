// ========================================
// SERVIDOR API PARA CONSULTAS
// ========================================
import express from 'express';
import cors from 'cors';
import { conectarBD } from '../database/connection.js';
import { obtenerDetecciones, obtenerEstadisticas, obtenerCamaras } from '../database/queries.js';
import { generarPresignedUrl } from '../services/s3Uploader.js';
import { config } from '../config/index.js';

import jobManager from '../managers/jobManager.js';

const app = express();
const PORT = process.env.API_PORT || 3000;

// Middlewares
app.use(cors());
app.use(express.json());

// Middleware para logging
app.use((req, res, next) => {
    console.log(`📡 ${new Date().toISOString()} - ${req.method} ${req.path}`);
    next();
});

// ========================================
// RUTAS DE LA API
// ========================================

// Ruta de estado
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        service: 'Sistema de Detección de Vehículos Pesados'
    });
});

// Obtener todas las detecciones con filtros opcionales
app.get('/detecciones', async (req, res) => {
    try {

        const filtros = {
            fechaInicio: req.query.fechaInicio,
            fechaFin: req.query.fechaFin,
            camara: req.query.camara,
            patente: req.query.patente,
            limite: req.query.limite || 50,
            offset: req.query.offset || 0
        };

        const detecciones = await obtenerDetecciones(filtros);

        res.json({
            total: detecciones.length,
            detecciones: detecciones
        });
    } catch (error) {
        console.error('❌ Error obteniendo detecciones:', error.message);
        res.status(500).json({
            error: 'Error al obtener detecciones',
            message: error.message
        });
    }
});

// Obtener detección específica por ID
app.get('/detecciones/:id', async (req, res) => {
    try {
        const detecciones = await obtenerDetecciones();
        const deteccion = detecciones.find(d => d.deteccion_id == req.params.id);

        if (!deteccion) {
            return res.status(404).json({ error: 'Detección no encontrada' });
        }

        res.json(deteccion);
    } catch (error) {
        console.error('❌ Error obteniendo detección:', error.message);
        res.status(500).json({
            error: 'Error al obtener detección',
            message: error.message
        });
    }
});

// Obtener estadísticas
app.get('/estadisticas', async (req, res) => {
    try {
        const stats = await obtenerEstadisticas();
        res.json(stats);
    } catch (error) {
        console.error('❌ Error obteniendo estadísticas:', error.message);
        res.status(500).json({
            error: 'Error al obtener estadísticas',
            message: error.message
        });
    }
});

// Obtener cámaras
app.get('/camaras', async (req, res) => {
    try {
        const camaras = await obtenerCamaras();
        res.json(camaras);
    } catch (error) {
        console.error('❌ Error obteniendo cámaras:', error.message);
        res.status(500).json({
            error: 'Error al obtener cámaras',
            message: error.message
        });
    }
});

// Ruta para detecciones por cámara
app.get('/camaras/:codigo/detecciones', async (req, res) => {
    try {
        const filtros = {
            camara: req.params.codigo,
            limite: req.query.limite || 50,
            offset: req.query.offset || 0
        };

        const detecciones = await obtenerDetecciones(filtros);

        res.json({
            camara: req.params.codigo,
            total: detecciones.length,
            detecciones: detecciones
        });
    } catch (error) {
        console.error('❌ Error obteniendo detecciones por cámara:', error.message);
        res.status(500).json({
            error: 'Error al obtener detecciones por cámara',
            message: error.message
        });
    }
});

// Endpoint: Obtener presigned URL para una imagen de S3 de una detección
// Ejemplo: GET /detecciones/:id/imagen?tipo=vehiculo
app.get('/detecciones/:id/imagen', async (req, res) => {
    try {
        const tipo = req.query.tipo || 'vehiculo'; // 'vehiculo', 'patente' o 'frame'
        const detecciones = await obtenerDetecciones();
        const deteccion = detecciones.find(d => d.deteccion_id == req.params.id);
        if (!deteccion) {
            return res.status(404).json({ error: 'Detección no encontrada' });
        }
        // Determinar la clave S3 según el tipo solicitado
        let s3Url = null;
        if (tipo === 'vehiculo') s3Url = deteccion.imagen_vehiculo_url;
        else if (tipo === 'patente') s3Url = deteccion.imagen_patente_url;
        else if (tipo === 'frame') s3Url = deteccion.imagen_frame_url;
        if (!s3Url) {
            return res.status(404).json({ error: 'No hay URL S3 para este tipo de imagen' });
        }
        // Extraer la clave S3 de la URL
        const urlObj = new URL(s3Url);
        const key = decodeURIComponent(urlObj.pathname.slice(1));
        // Generar presigned URL (1 hora)
        const presignedUrl = await generarPresignedUrl(config.s3.bucket, key, 3600);
        res.json({ url: presignedUrl, expiresIn: 3600 });
    } catch (error) {
        console.error('❌ Error generando presigned URL:', error.message);
        res.status(500).json({ error: 'Error generando presigned URL', message: error.message });
    }
});

// Manejo de errores 404
app.use((req, res) => {
    res.status(404).json({
        error: 'Endpoint no encontrado',
        path: req.originalUrl,
        method: req.method
    });
});

// ========================================
// INICIO DEL SERVIDOR
// ========================================

async function iniciarServidor() {
    try {
        // Conectar a la base de datos
        await conectarBD();
        console.log('✅ Servidor API conectado a la base de datos');

        // Iniciar servidor
        const server = app.listen(PORT, () => {
            console.log(`🚀 Servidor API corriendo en http://localhost:${PORT}`);
            console.log('\n📚 Endpoints disponibles:');
            console.log(`   GET  /health - Estado del servicio`);
            console.log(`   GET  /detecciones - Obtener detecciones (con filtros)`);
            console.log(`   GET  /detecciones/:id - Obtener detección específica`);
            console.log(`   GET  /estadisticas - Estadísticas generales`);
            console.log(`   GET  /camaras - Lista de cámaras`);
            console.log(`   GET  /camaras/:codigo/detecciones - Detecciones por cámara`);
            console.log('\n💡 Parámetros de consulta disponibles:');
            console.log(`   ?fechaInicio=YYYY-MM-DD`);
            console.log(`   ?fechaFin=YYYY-MM-DD`);
            console.log(`   ?camara=CODIGO`);
            console.log(`   ?patente=ABC123`);
            console.log(`   ?limite=50`);
            console.log(`   ?offset=0`);
        });

        return server;
    } catch (error) {
        console.error('❌ Error iniciando servidor API:', error.message);
        throw error;
    }
}

// Función para iniciar API sin conectar a BD (usa conexión existente)
export async function iniciarServidorAPI() {
    try {
        console.log('✅ Servidor API usando conexión existente a BD');

        // Iniciar servidor
        const server = app.listen(PORT, () => {
            console.log(`🚀 Servidor API corriendo en http://localhost:${PORT}`);
            console.log('📚 Endpoints: /health /detecciones /camaras /estadisticas');
            console.log('');
        });

        return server;
    } catch (error) {
        console.error('❌ Error iniciando servidor API:', error.message);
        throw error;
    }
}

// Manejo de señales para cierre limpio
process.on('SIGINT', async () => {
    console.log('\n🛑 Cerrando servidor API...');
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
    process.exit(0);
});

// Solo ejecutar directamente si se llama este archivo específicamente
if (process.argv[1]?.includes('server.js')) {
    iniciarServidor();
}
