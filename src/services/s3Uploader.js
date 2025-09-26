// Servicio para subir imágenes a S3 y obtener la URL pública
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import fs from 'fs';
import path from 'path';
import { config } from '../config/index.js';

const s3 = new S3Client({
    region: config.s3.region,
    credentials: {
        accessKeyId: config.s3.accessKeyId,
        secretAccessKey: config.s3.secretAccessKey,
    },
});

/**
 * Genera una presigned URL de lectura para un objeto en S3
 * @param {string} bucket - Nombre del bucket
 * @param {string} key - Clave S3 del objeto
 * @param {number} expiresIn - Tiempo de validez en segundos (por defecto 1 hora)
 * @returns {Promise<string>} - Presigned URL de acceso temporal
 */
export async function generarPresignedUrl(bucket, key, expiresIn = 3600) {
    const command = new GetObjectCommand({
        Bucket: bucket,
        Key: key
    });
    return await getSignedUrl(s3, command, { expiresIn });
}

/**
 * Normaliza el path de la imagen desde la API de detección
 * @param {string} apiPath - Path devuelto por la API (.//images\...)
 * @returns {string} - Path absoluto normalizado
 */
function normalizarPath(apiPath) {
    // Convertir path relativo de la API a absoluto
    // La API devuelve algo como: .//images\J-20250828-61C7\J-20250828-61C7_evt1_vehicle.jpg
    // Pero la ruta real es: C:\deploy-prd\TruckDetectorApi\images\...

    const basePath = config.s3.detectionApiBasePath;
    let normalizedPath = apiPath.replace('.//', '').replace(/\\/g, '/');

    return path.join(basePath, normalizedPath);
}

/**
 * Genera la clave S3 para la imagen
 * @param {string} localPath - Path local de la imagen
 * @returns {string} - Clave para S3
 */
function generarClaveS3(localPath) {
    const fileName = path.basename(localPath);
    const folderName = path.basename(path.dirname(localPath));
    return `detecciones/${folderName}/${fileName}`;
}

/**
 * Sube una imagen a S3 y retorna la URL pública
 * @param {string} localPath - Path local de la imagen (desde la API)
 * @returns {Promise<string>} - URL pública de la imagen en S3
 */
export async function uploadImageToS3(localPath) {
    try {
        console.log(`📤 Subiendo imagen a S3: ${localPath}`);

        // Normalizar el path
        const absolutePath = normalizarPath(localPath);
        console.log(`📁 Path absoluto: ${absolutePath}`);

        // Verificar que el archivo existe
        if (!fs.existsSync(absolutePath)) {
            throw new Error(`Archivo no encontrado: ${absolutePath}`);
        }

        // Leer el archivo
        const fileContent = fs.readFileSync(absolutePath);

        // Generar clave S3
        const s3Key = generarClaveS3(absolutePath);
        console.log(`🔑 Clave S3: ${s3Key}`);

        // Subir a S3
        const command = new PutObjectCommand({
            Bucket: config.s3.bucket,
            Key: s3Key,
            Body: fileContent,
            ContentType: 'image/jpeg',
            // ACL: 'public-read', // No funciono "The bucket does not allow ACLs"
        });

        await s3.send(command);

        // URL pública estándar de S3
        const publicUrl = `https://${config.s3.bucket}.s3.${config.s3.region}.amazonaws.com/${s3Key}`;
        console.log(`✅ Imagen subida exitosamente: ${publicUrl}`);

        return publicUrl;

    } catch (error) {
        console.error('❌ Error subiendo imagen a S3:', error.message);
        throw error;
    }
}

/**
 * Sube múltiples imágenes a S3
 * @param {Object} imagenes - Objeto con paths de imágenes {patente, vehiculo, frame}
 * @param {boolean} eliminarLocales - Si eliminar archivos locales después de subida exitosa
 * @returns {Promise<Object>} - Objeto con URLs de S3 {patente, vehiculo, frame}
 */
export async function uploadImagenesDeteccionToS3(imagenes, eliminarLocales = false) {
    const urlsS3 = {};
    const archivosSubidos = [];

    try {
        // Subir imagen de patente si existe
        if (imagenes.patente) {
            urlsS3.patente = await uploadImageToS3(imagenes.patente);
            if (eliminarLocales) {
                archivosSubidos.push(normalizarPath(imagenes.patente));
            }
        }

        // Subir imagen de vehículo si existe
        if (imagenes.vehiculo) {
            urlsS3.vehiculo = await uploadImageToS3(imagenes.vehiculo);
            if (eliminarLocales) {
                archivosSubidos.push(normalizarPath(imagenes.vehiculo));
            }
        }

        // Subir imagen de frame si existe
        if (imagenes.frame) {
            urlsS3.frame = await uploadImageToS3(imagenes.frame);
            if (eliminarLocales) {
                archivosSubidos.push(normalizarPath(imagenes.frame));
            }
        }

        console.log(`📤 ${Object.keys(urlsS3).length} imágenes subidas a S3 exitosamente`);

        // Eliminar archivos locales si se solicita y la subida fue exitosa
        if (eliminarLocales && archivosSubidos.length > 0) {
            await eliminarArchivosLocales(archivosSubidos);
        }

        return urlsS3;

    } catch (error) {
        console.error('❌ Error subiendo imágenes a S3:', error.message);
        throw error;
    }
}

/**
 * Elimina archivos locales de forma segura
 * @param {string[]} archivos - Array de paths absolutos a eliminar
 */
async function eliminarArchivosLocales(archivos) {
    for (const archivo of archivos) {
        try {
            if (fs.existsSync(archivo)) {
                fs.unlinkSync(archivo);
                console.log(`🗑️ Archivo local eliminado: ${path.basename(archivo)}`);
            }
        } catch (error) {
            console.warn(`⚠️ No se pudo eliminar archivo local ${archivo}:`, error.message);
        }
    }
}
