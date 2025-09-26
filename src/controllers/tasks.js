import { join } from 'path';
import { config } from '../config/index.js';
/**
 * Converts a Date object to a string in the format "HH.MM.SS.mmm".
 *
 * @param {Date} dt - The Date object to format.
 * @returns {string} The formatted time string.
 */
function dtToStr(dt) {
    const pad = n => n.toString().padStart(2, '0');
    return `${pad(dt.getHours())}.${pad(dt.getMinutes())}.${pad(dt.getSeconds())}.${dt.getMilliseconds().toString().padStart(3, '0')}`;
}

export default function CreateTasks(camaras, fragmentoMin) {
    console.log(`Creando tareas para cámaras: ${camaras.join(', ')}`);

    let fechaInicio, fechaFin;


    // Verificar si hay fechas forzadas en la configuración
    if (config.startDateOverride && config.endDateOverride) {
        fechaInicio = new Date(config.startDateOverride);
        fechaFin = new Date(config.endDateOverride);
        console.log(`🗓️  Usando rango de fechas forzado: ${fechaInicio.toISOString()} -> ${fechaFin.toISOString()}`);

        // Validar que las fechas sean correctas
        if (isNaN(fechaInicio.getTime()) || isNaN(fechaFin.getTime())) {
            console.error('❌ Error: Formato de fecha inválido en START_DATE_OVERRIDE o END_DATE_OVERRIDE. Use YYYY-MM-DDTHH:mm:ss');
            return;
        }

    } else {
        fechaFin = new Date();
        fechaInicio = new Date(fechaFin.getTime() - 24 * 60 * 60 * 1000);
    }
    const fechaInicioDF = `${fechaInicio.getFullYear()}.${(fechaInicio.getMonth() + 1).toString().padStart(2, '0')}.${fechaInicio.getDate().toString().padStart(2, '0')}`;
    const fechaFinDF = `${fechaFin.getFullYear()}.${(fechaFin.getMonth() + 1).toString().padStart(2, '0')}.${fechaFin.getDate().toString().padStart(2, '0')}`;
    const horaInicioDF = `${fechaInicio.getHours().toString().padStart(2, '0')}.${fechaInicio.getMinutes().toString().padStart(2, '0')}.00.000`;
    const horaFinDF = `${fechaFin.getHours().toString().padStart(2, '0')}.${fechaFin.getMinutes().toString().padStart(2, '0')}.00.000`;
    console.log(`📅 Automatic mode: from ${fechaInicioDF} ${horaInicioDF} to ${fechaFinDF} ${horaFinDF}`);

    let dtInicio = fechaInicio;
    let dtFin = fechaFin;

    let actual = new Date(dtInicio);
    const tareas = [];

    // Crear solo fragmentos dentro del rango horario 6:00 a 20:00
    const horaInicioDia = 6;
    const horaFinDia = 20;
    while (actual < dtFin) {
        const fragStart = new Date(actual);
        const fragEnd = new Date(fragStart.getTime() + fragmentoMin * 60000);

        // Solo crear tareas si la hora de inicio está dentro del rango
        const hora = fragStart.getHours();
        if (hora >= horaInicioDia && hora < horaFinDia) {
            for (const camara of camaras) {
                const fechaInicioFragmento = `${fragStart.getFullYear()}.${(fragStart.getMonth() + 1).toString().padStart(2, '0')}.${fragStart.getDate().toString().padStart(2, '0')}`;
                const fechaFinFragmento = `${fragEnd.getFullYear()}.${(fragEnd.getMonth() + 1).toString().padStart(2, '0')}.${fragEnd.getDate().toString().padStart(2, '0')}`;
                const destino = join(
                    process.cwd(),
                    `${camara.replace(/ /g, '_').substring(0, 16)}_${fechaInicioFragmento.replace(/\./g, '')}_${dtToStr(fragStart).replace(/\./g, '')}.mp4`
                );

                tareas.push({
                    camara,
                    fechaInicio: fechaInicioFragmento,
                    horaInicio: dtToStr(fragStart),
                    fechaFin: fechaFinFragmento,
                    horaFin: dtToStr(fragEnd),
                    destino
                });
            }
        }
        actual = fragEnd;
    }

    console.log(`\n📋 Total de fragmentos: ${tareas.length}`);
    return tareas;
}