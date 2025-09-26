# Integración AWS S3 - Documentación Técnica

## Resumen
Este documento describe la implementación de la integración con AWS S3 para el almacenamiento automático de imágenes de detección de vehículos pesados y la generación de URLs públicas para acceso desde frontend.

## Archivos Modificados/Creados

### 1. `src/services/s3Uploader.js` (NUEVO)
Servicio principal para manejo de S3:
- **`uploadImageToS3(localPath)`**: Sube una imagen individual
- **`uploadImagenesDeteccionToS3(imagenes, eliminarLocales)`**: Sube múltiples imágenes
- **`normalizarPath(apiPath)`**: Normaliza paths de la API de detección
- **`generarClaveS3(localPath)`**: Genera claves organizadas para S3

### 2. `src/config/index.js` (MODIFICADO)
Agregada configuración centralizada para S3:
```javascript
s3: {
    region: process.env.AWS_REGION || 'us-east-2',
    bucket: process.env.AWS_S3_BUCKET || 'sninnovacion-fotomulta',
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    detectionApiBasePath: process.env.DETECTION_API_BASE_PATH || 'C:\\deploy-prd\\TruckDetectorApi',
    deleteLocalAfterUpload: process.env.DELETE_LOCAL_IMAGES_AFTER_S3 === 'true'
}
```

### 3. `src/managers/jobManager.js` (MODIFICADO)
Integrada subida automática en `guardarDetecciones()`:
- Subida automática después de cada detección exitosa
- Manejo de errores sin interrumpir el flujo principal
- URLs de S3 se pasan a la función de guardado en BD

### 4. `src/database/migrate.js` (MODIFICADO)
Agregadas 3 nuevas columnas a la tabla `detecciones`:
- `imagen_patente_url VARCHAR(800) NULL`
- `imagen_vehiculo_url VARCHAR(800) NULL`
- `imagen_frame_url VARCHAR(800) NULL`

### 5. `src/database/queries.js` (MODIFICADO)
- **`obtenerDetecciones()`**: Incluye URLs de S3 en resultados
- **`guardarDeteccion()`**: Acepta parámetro `imagenesS3` para guardar URLs

### 6. Archivos de Configuración
- `.env.example`: Documentación de nuevas variables
- `package.json`: Script `test:s3` para pruebas
- `README.md`: Documentación de la funcionalidad

## Flujo de Datos

### 1. Procesamiento Normal
```mermaid
graph LR
    A[API Detección] --> B[Generar Imágenes]
    B --> C[JobManager]
    C --> D[Subir a S3]
    D --> E[Generar URLs]
    E --> F[Guardar en BD]
    F --> G[Opcional: Limpiar Locales]
```

### 2. Manejo de Paths
```
API devuelve:     .//images\J-20250828-61C7\J-20250828-61C7_evt1_vehicle.jpg
Path absoluto:    C:\deploy-prd\TruckDetectorApi\images\J-20250828-61C7\J-20250828-61C7_evt1_vehicle.jpg
Clave S3:         detecciones/J-20250828-61C7/J-20250828-61C7_evt1_vehicle.jpg
URL pública:      https://sninnovacion-fotomulta.s3.us-east-2.amazonaws.com/detecciones/J-20250828-61C7/J-20250828-61C7_evt1_vehicle.jpg
```

## Variables de Entorno

| Variable | Descripción | Valor por Defecto |
|----------|-------------|-------------------|
| `AWS_REGION` | Región de AWS | `us-east-2` |
| `AWS_S3_BUCKET` | Nombre del bucket | `sninnovacion-fotomulta` |
| `AWS_ACCESS_KEY_ID` | Clave de acceso AWS | Requerido |
| `AWS_SECRET_ACCESS_KEY` | Clave secreta AWS | Requerido |
| `DETECTION_API_BASE_PATH` | Path base de la API de detección | `C:\deploy-prd\TruckDetectorApi` |
| `DELETE_LOCAL_IMAGES_AFTER_S3` | Eliminar archivos locales después de subida | `false` |

## Esquema de Base de Datos

### Tabla `detecciones` (campos agregados)
```sql
ALTER TABLE detecciones 
ADD COLUMN imagen_patente_url VARCHAR(800) NULL,
ADD COLUMN imagen_vehiculo_url VARCHAR(800) NULL,
ADD COLUMN imagen_frame_url VARCHAR(800) NULL;
```

## Pruebas

### Script de Prueba
```bash
npm run test:s3
```

### Prueba Manual
```javascript
import { uploadImageToS3 } from './src/services/s3Uploader.js';

const url = await uploadImageToS3('.//images\\test\\image.jpg');
console.log('URL:', url);
```

## Consideraciones de Seguridad

### 1. Credenciales AWS
- Usar variables de entorno, nunca hardcodear
- Principio de menor privilegio para IAM
- Solo permisos de escritura al bucket específico

### 2. Acceso Público
- URLs son públicas por defecto
- Considerar bucket policies si se requiere acceso restringido
- Para URLs con expiración, usar signed URLs

### 3. Bucket Configuration
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {"AWS": "arn:aws:iam::ACCOUNT:user/fotomultas-uploader"},
      "Action": ["s3:PutObject", "s3:PutObjectAcl"],
      "Resource": "arn:aws:s3:::sninnovacion-fotomulta/*"
    }
  ]
}
```

## Troubleshooting

### Error: Archivo no encontrado
- Verificar `DETECTION_API_BASE_PATH`
- Comprobar que la API de detección generó las imágenes
- Revisar formato de paths devueltos por la API

### Error: Access Denied S3
- Verificar credenciales AWS
- Comprobar permisos del bucket
- Validar formato de la región

### Error: URL no accesible
- Verificar configuración pública del bucket
- Comprobar CORS si se accede desde navegador
- Validar formato de URL generada

## Monitoreo

### Logs a Vigilar
- `📤 Subiendo imagen a S3: ...`
- `✅ Imagen subida exitosamente: ...`
- `❌ Error subiendo imagen a S3: ...`

### Métricas Recomendadas
- Número de imágenes subidas por día
- Tamaño promedio de archivos subidos
- Tiempo de subida promedio
- Tasa de errores de subida

## Escalabilidad

### Consideraciones
- El servicio maneja subidas concurrentes por diseño
- S3 escala automáticamente
- Considerar CloudFront para CDN si hay mucho tráfico de imágenes
- Para volumen muy alto, implementar cola de subidas (SQS)

### Optimizaciones Futuras
- Compresión de imágenes antes de subida
- Subida multipart para archivos grandes
- Retry logic con backoff exponencial
- Health checks de conectividad S3
