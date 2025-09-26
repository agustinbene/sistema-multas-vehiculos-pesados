// ========================================
// MIGRACIÓN SÚPER SIMPLE
// ========================================
import mysql from 'mysql2/promise';
import { config } from '../config/index.js';

async function migrate() {
    console.log('🚀 MIGRACIÓN SIMPLE DE BASE DE DATOS');
    console.log('====================================');

    const dbConfig = {
        host: config.db.host,
        port: parseInt(config.db.port),
        user: config.db.user,
        password: config.db.password,
        charset: 'utf8mb4'
    };

    console.log('🔍 Configuración de BD:', dbConfig);

    let connection = null;

    try {
        // // 1. Conectar a MySQL
        // console.log('🔌 Conectando a MySQL...');
        // connection = await mysql.createConnection(dbConfig);
        // console.log('✅ Conectado exitosamente');

        // // 2. Crear base de datos
        // console.log('📝 Creando base de datos...');
        // await connection.execute(`
        //     CREATE DATABASE IF NOT EXISTS multas_vehiculos 
        //     CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
        // `);

        // // 3. Usar la base de datos
        // console.log('🔄 Reconectando a la base de datos...');
        // await connection.end();

        connection = await mysql.createConnection({
            ...dbConfig,
            database: config.db.name || 'juzgado_faltas'
        });

        console.log('✅ Conectado a ' + config.db.name);

        // 4. Crear tabla camaras
        console.log('📋 Creando tabla camaras...');
        await connection.execute(`
            CREATE TABLE IF NOT EXISTS camaras (
                id INT AUTO_INCREMENT PRIMARY KEY,
                codigo VARCHAR(50) NOT NULL UNIQUE,
                descripcion VARCHAR(255),
                ubicacion VARCHAR(255),
                activa BOOLEAN DEFAULT TRUE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            )
        `);

        // 5. Crear tabla jobs_procesamiento
        console.log('📋 Creando tabla jobs_procesamiento...');
        await connection.execute(`
            CREATE TABLE IF NOT EXISTS jobs_procesamiento (
                id VARCHAR(50) PRIMARY KEY,
                camara_id INT NOT NULL,
                video_path VARCHAR(500) NOT NULL,
                fecha_inicio DATETIME NOT NULL,
                fecha_fin DATETIME NOT NULL,
                estado ENUM('queued', 'running', 'completed', 'failed', 'canceled') DEFAULT 'queued',
                progreso DECIMAL(3,2) DEFAULT 0.00,
                error_message TEXT NULL,
                fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                fecha_actualizacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (camara_id) REFERENCES camaras(id) ON DELETE CASCADE
            )
        `);

        // 6. Crear tabla detecciones
        console.log('📋 Creando tabla detecciones...');
        await connection.execute(`
            CREATE TABLE IF NOT EXISTS detecciones (
                id INT AUTO_INCREMENT PRIMARY KEY,
                job_id VARCHAR(50) NOT NULL,
                evento_id INT NOT NULL,
                camara_id INT NOT NULL,
                fecha_inicio DATETIME NOT NULL,
                fecha_fin DATETIME NOT NULL,
                duracion_segundos INT NOT NULL,
                confianza_maxima DECIMAL(4,2) NOT NULL,
                patente VARCHAR(20) NULL,
                patente_confianza DECIMAL(4,2) NULL,
                imagen_patente VARCHAR(500) NULL,
                imagen_vehiculo VARCHAR(500) NULL,
                imagen_frame VARCHAR(500) NULL,
                imagen_patente_url VARCHAR(800) NULL,
                imagen_vehiculo_url VARCHAR(800) NULL,
                imagen_frame_url VARCHAR(800) NULL,
                procesado BOOLEAN DEFAULT FALSE,
                validada BOOLEAN DEFAULT FALSE,
                descartada BOOLEAN DEFAULT FALSE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (job_id) REFERENCES jobs_procesamiento(id),
                FOREIGN KEY (camara_id) REFERENCES camaras(id),
                INDEX idx_fecha_inicio (fecha_inicio),
                INDEX idx_patente (patente),
                INDEX idx_procesado (procesado)
            )
        `);



        // 7. Insertar cámaras de ejemplo
        console.log('🎬 Insertando cámaras de ejemplo...');
        try {
            await connection.execute(`
                INSERT IGNORE INTO camaras (codigo, descripcion, ubicacion) VALUES 
                ('Pesados 1', 'calle', 'Av. xxx y calle yyy'),
            `);
        } catch (error) {
            if (!error.message.includes('Duplicate entry')) {
                throw error;
            }
            console.log('⚠️  Cámaras ya existen');
        }

        // 8. Verificar tablas creadas
        console.log('\n🔍 Verificando tablas creadas...');
        const [tables] = await connection.execute('SHOW TABLES');
        console.log('📋 Tablas en la base de datos:');
        tables.forEach(table => {
            console.log(`   ✅ ${Object.values(table)[0]}`);
        });

        // 9. Verificar cámaras insertadas
        const [cameras] = await connection.execute('SELECT codigo, descripcion FROM camaras');
        console.log('\n📹 Cámaras configuradas:');
        cameras.forEach(cam => {
            console.log(`   🎬 ${cam.codigo}: ${cam.descripcion}`);
        });

        console.log('\n🎉 ¡MIGRACIÓN COMPLETADA EXITOSAMENTE!');
        console.log('📊 Base de datos lista para usar');
        console.log('🚀 Ya puedes ejecutar: npm start');

    } catch (error) {
        console.error('\n❌ ERROR EN LA MIGRACIÓN');
        console.error('Mensaje:', error.message);
        console.error('Código:', error.code);
        process.exit(1);
    } finally {
        if (connection) {
            await connection.end();
            console.log('🔌 Conexión cerrada');
        }
    }
}

migrate().catch(console.error);
