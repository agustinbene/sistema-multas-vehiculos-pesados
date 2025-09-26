// ========================================
// SERVICIO DE MANEJO DE VIDEOS
// ========================================
import fs from 'fs/promises';
import path from 'path';
import { config } from '../config/index.js';

export async function crearDirectorioTemp() {
    await fs.mkdir(config.tempDir, { recursive: true });
}

export async function eliminarVideo(rutaArchivo) {
    try {
        await fs.unlink(rutaArchivo);
        console.log(`🗑️ Video eliminado: ${path.basename(rutaArchivo)}`);
    } catch (error) {
        if (error.code !== 'ENOENT') {
            console.warn(`⚠️ Error eliminando video: ${error.message}`);
        }
    }
}

export function generarNombreArchivo(camara, fechaInicio) {
    const timestamp = fechaInicio.toISOString().replace(/[:.]/g, '-');
    return `${camara}_${timestamp}.mp4`;
}

export function generarRutaDestino(nombreArchivo) {
    return path.resolve(path.join(config.tempDir, nombreArchivo));
}
