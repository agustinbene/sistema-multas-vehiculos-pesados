// ========================================
// SERVICIO DE DIGIFORT
// ========================================
import axios from 'axios';
import fsSync from 'fs';
import { config } from '../config/index.js';
import { crearDirectorioTemp, generarNombreArchivo, generarRutaDestino } from './video.js';

export async function descargarVideoReal(camara, fechaInicio, fechaFin) {
    // Convertir fechas al formato que espera Digifort
    const fecha = `${fechaInicio.getFullYear()}.${(fechaInicio.getMonth() + 1).toString().padStart(2, '0')}.${fechaInicio.getDate().toString().padStart(2, '0')}`;

    const formatoHora = (date) => {
        const pad = n => n.toString().padStart(2, '0');
        return `${pad(date.getHours())}.${pad(date.getMinutes())}.${pad(date.getSeconds())}.000`;
    };

    const horaInicio = formatoHora(fechaInicio);
    const horaFin = formatoHora(fechaFin);

    // Configurar nombres y rutas
    const nombreArchivo = generarNombreArchivo(camara, fechaInicio);
    const rutaDestino = generarRutaDestino(nombreArchivo);

    // Crear directorio si no existe
    await crearDirectorioTemp();

    // Configurar petición a Digifort
    const url = `${config.digifort.url}/Interface/Cameras/Playback/GetMP4Stream`;
    const params = {
        Camera: camara,
        StartDate: fecha,
        StartTime: horaInicio,
        EndDate: fecha,
        EndTime: horaFin,
        Push: true,
        Audio: false,
        ResponseFormat: 'JSON'
    };

    const auth = {
        username: config.digifort.user,
        password: config.digifort.pass
    };

    console.log(`📥 Descargando video REAL: ${camara} (${horaInicio} - ${horaFin})`);
    const start = Date.now();

    const response = await axios.get(url, {
        params,
        auth,
        responseType: 'stream'
    });

    // Guardar archivo usando fs.createWriteStream
    const writer = fsSync.createWriteStream(rutaDestino);
    response.data.pipe(writer);

    await new Promise((resolve, reject) => {
        writer.on('finish', resolve);
        writer.on('error', reject);
    }); const elapsed = (Date.now() - start) / 1000;
    console.log(`✅ Video REAL descargado: ${nombreArchivo} (Tiempo: ${elapsed.toFixed(2)} segundos)`);

    return rutaDestino;
}

export async function descargarVideoDemo(camara, fechaInicio, fechaFin) {
    console.log(`📥 [DEMO] Simulando descarga: ${camara}`);

    // Simular tiempo de descarga
    await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 2000));

    // Crear directorio si no existe
    await crearDirectorioTemp();

    // Generar nombre de archivo demo
    const nombreArchivo = generarNombreArchivo(camara, fechaInicio);
    const rutaDestino = generarRutaDestino(nombreArchivo);

    // Crear archivo vacío para simular video
    const fs = await import('fs/promises');
    await fs.writeFile(rutaDestino, 'DEMO_VIDEO_CONTENT');

    const elapsed = Math.random() * 3;
    console.log(`✅ Video DEMO creado: ${nombreArchivo} (Tiempo: ${elapsed.toFixed(2)} segundos)`);

    return rutaDestino;
}

