// ========================================
// CONFIGURACIÓN CENTRALIZADA
// ========================================
import dotenv from 'dotenv';
import path from 'path';

// Cargar configuración
dotenv.config();

export const config = {
    db: {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASS || 'password',
        database: process.env.DB_NAME || 'multas_vehiculos'
    },
    digifort: {
        url: process.env.DIGIFORT_URL || 'http://10.10.10.6:8601',
        user: process.env.DIGIFORT_USER,
        pass: process.env.DIGIFORT_PASS
    },
    detection: {
        apiUrl: process.env.TRUCK_API_URL || 'http://localhost:8000',
        masterKey: process.env.TRUCK_API_MASTER_KEY || 'TU_MASTER_API_KEY',
        // Parámetros de procesamiento por defecto
        frameStride: parseInt(process.env.FRAME_STRIDE) || 3,
        minEventGap: parseFloat(process.env.MIN_EVENT_GAP_SECONDS) || 2.0,
        saveImageLicensePlate: process.env.SAVE_IMAGE_LICENSE_PLATE !== 'false',
        saveImageVehicle: process.env.SAVE_IMAGE_VEHICLE !== 'false',
        saveImageFrame: process.env.SAVE_IMAGE_FRAME === 'true'
    },
    s3: {
        region: process.env.AWS_REGION || 'us-east-2',
        bucket: process.env.AWS_S3_BUCKET || 'your-bucket-name',
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
        // Path base donde está la API de detección
        detectionApiBasePath: process.env.DETECTION_API_BASE_PATH || 'C:\\deploy-prd\\TruckDetectorApi',
        // Si eliminar archivos locales después de subirlos a S3
        deleteLocalAfterUpload: process.env.DELETE_LOCAL_IMAGES_AFTER_S3 === 'true'
    },
    camaras: process.env.CAMERAS ? process.env.CAMERAS.split(',').map(c => c.trim()) : ['CAM001', 'CAM002'],
    intervaloMinutos: parseInt(process.env.DOWNLOAD_INTERVAL) || 30,
    runEveryCRON: parseInt(process.env.RUN_EVERY_HOURS) || 24,
    tempDir: path.resolve(process.env.TEMP_DIR || './temp_videos'),
    eliminarVideos: process.env.DELETE_VIDEOS_AFTER_PROCESS === 'true',

    startDateOverride: process.env.START_DATE_OVERRIDE || null,
    endDateOverride: process.env.END_DATE_OVERRIDE || null,

    // API REST para consultas
    habilitarAPI: process.env.HABILITAR_API !== 'false', // Por defecto habilitada
    apiPort: process.env.API_PORT || 3000,

    // Modos de operación
    get detectionAPIDemo() {
        return !this.detection.masterKey || this.detection.masterKey === 'TU_MASTER_API_KEY';
    },

    get modoDescargaReal() {
        return !!this.digifort.user && this.digifort.user !== 'admin';
    },

    getModoDescripcion() {
        if (this.modoDescargaReal && this.detectionAPIDemo) {
            return 'HÍBRIDO (Digifort real + Análisis simulado)';
        } else {
            return 'PRODUCCIÓN COMPLETA (Todo real)';
        }
    }
};
