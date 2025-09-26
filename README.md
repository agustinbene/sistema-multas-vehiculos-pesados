# Sistema de Multas a Vehículos Pesados

Sistema modular para detectar camiones en videos de cámaras municipales con arquitectura de microservicios, integrando descarga desde Digifort, análisis de detección y API REST para consultas.

##  Características Principales

- **Arquitectura Modular**: Separación por responsabilidades (servicios, controladores, managers)
- **API REST Completa**: Endpoints para consultas, estadísticas y gestión de datos
- **Procesamiento Concurrente**: Descargas simultáneas con gestión de colas
- **Sistema de Jobs**: Seguimiento en background con polling automático
- **3 Modos de Operación**: Demo, híbrido y producción completa
- **Gestión Avanzada**: Managers especializados para descargas y jobs
- **Base de Datos Robusta**: MySQL con migraciones automáticas
- **Almacenamiento S3**: Subida automática de imágenes de detección a AWS S3
- **URLs Públicas**: Generación de URLs públicas para acceso desde frontend

##  Arquitectura del Sistema

```
src/
├── index.js                  # 🚀 Punto de entrada principal
├── config/
│   └── index.js             # ⚙️ Configuración centralizada y modos
├── api/
│   └── server.js            # 🌐 Servidor Express con endpoints REST
├── controllers/
│   ├── camera.js            # 🎬 Lógica de procesamiento de cámaras
│   └── tasks.js             # 📋 Generación de tareas de descarga
├── managers/
│   ├── downloadManager.js   # 📥 Gestor de descargas concurrentes
│   └── jobManager.js        # 🔄 Gestor de jobs con polling
├── services/
│   ├── digifort.js          # 📹 Servicio de descarga desde Digifort
│   ├── detection.js         # 🤖 Servicio de detección de camiones
│   └── video.js             # 🎞️ Manejo de archivos de video
└── database/
    ├── connection.js        # 🔗 Conexión MySQL singleton
    ├── queries.js           # 📊 Consultas SQL organizadas
    └── migrate.js           # 🗃️ Script de migración de BD

temp_videos/                  # 📁 Videos temporales (auto-creado)
.env                         # 🔧 Variables de entorno
package.json                 # 📦 Dependencias y scripts NPM
```

##  Almacenamiento S3 y URLs Públicas


### **Integración Automática con AWS S3 y Acceso Seguro**
El sistema sube automáticamente las imágenes de detección a AWS S3 y almacena la URL S3 (no pública) en la base de datos. El acceso desde frontend se realiza de forma segura mediante URLs temporales (presigned URLs):

- **Subida Automática**: Las imágenes se suben después de cada detección exitosa
- **URLs S3 Privadas**: Se guarda la URL S3 en la tabla `detecciones` (no pública)
- **Acceso Seguro**: El frontend solicita a la API una presigned URL temporal para acceder a la imagen
- **Organización**: Imágenes organizadas por carpetas usando el ID del job

### **Flujo de Procesamiento con S3**
1. **Detección**: API genera imágenes localmente
2. **Subida**: Sistema sube imágenes a S3 automáticamente
3. **URLs**: Se generan URLs públicas de acceso
4. **Almacenamiento**: URLs se guardan en base de datos
5. **Limpieza** (opcional): Archivos locales se eliminan después de subida exitosa

### **Configuración S3**
```env
# AWS S3 para almacenamiento de imágenes
AWS_REGION=us-east-2
AWS_S3_BUCKET=sninnovacion-fotomulta
AWS_ACCESS_KEY_ID=tu_access_key
AWS_SECRET_ACCESS_KEY=tu_secret_key

# Path donde está la API de detección
DETECTION_API_BASE_PATH=C:\deploy-prd\TruckDetectorApi

# Limpieza automática de archivos locales
DELETE_LOCAL_IMAGES_AFTER_S3=false
```


### **Flujo de Acceso Seguro a Imágenes**
1. **Subida**: El backend sube la imagen a S3 y guarda la URL S3 (privada) en la base de datos.
2. **Solicitud de Acceso**: El frontend pide a la API una URL temporal para la imagen:
   ```http
   GET /detecciones/:id/imagen?tipo=vehiculo|patente|frame
   ```
3. **Respuesta**: La API genera una presigned URL válida por 1 hora y la devuelve al frontend.
4. **Visualización**: El frontend usa esa URL para mostrar la imagen de S3 de forma segura.

Ejemplo de respuesta:
```json
{
  "url": "https://sninnovacion-fotomulta.s3.us-east-2.amazonaws.com/detecciones/J-20250828-61C7/J-20250828-61C7_evt1_vehicle.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=...",
  "expiresIn": 3600
}
```


### **Nuevo Endpoint: Obtener Presigned URL de Imagen**

```http
GET /detecciones/:id/imagen?tipo=vehiculo|patente|frame
```
Devuelve una URL temporal (presigned URL) para acceder a la imagen privada de S3.

Ejemplo de uso en el frontend:
```js
fetch(`/detecciones/123/imagen?tipo=vehiculo`)
  .then(res => res.json())
  .then(data => {
    const url = data.url;
    // Mostrar la imagen en un <img src={url} />
  });
```

##  Modos de Operación

### 1. **MODO DEMO** (por defecto)
- **Descarga**: Simulada con archivos ficticios
- **Análisis**: Simulado con detecciones aleatorias
- **Ideal para**: Desarrollo y pruebas sin APIs externas
- **Configuración**: Usar credenciales placeholder

### 2. **MODO HÍBRIDO** (recomendado para testing)
- **Descarga**: REAL desde Digifort
- **Análisis**: Simulado con lógica inteligente
- **Ideal para**: Testing con Digifort real pero sin API de análisis
- **Configuración**: Credenciales Digifort reales + API key placeholder

### 3. **MODO PRODUCCIÓN**
- **Descarga**: REAL desde Digifort
- **Análisis**: REAL vía API con autenticación JWT
- **Ideal para**: Sistema completamente funcional
- **Configuración**: Todas las credenciales reales

##  Instalación y Configuración

### 1. Instalación Rápida
```bash
# Clonar e instalar dependencias
npm install

# Configurar base de datos
npm run migrate

# Iniciar sistema completo
npm start
```

### 2. Configuración de Variables de Entorno (.env)
```env
# ============================================
# BASE DE DATOS MYSQL
# ============================================
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASS=password
DB_NAME=multas_vehiculos

# ============================================
# DIGIFORT (CÁMARAS)
# ============================================
DIGIFORT_URL=http://10.x.x.x:8601
DIGIFORT_USER=user                    # Cambiar por usuario real
DIGIFORT_PASS=pass                # Cambiar por password real

# ============================================
# API DE DETECCIÓN DE CAMIONES
# ============================================
TRUCK_API_URL=http://localhost:8000
TRUCK_API_MASTER_KEY=TU_MASTER_API_KEY  # Cambiar por key real

# ============================================
# AWS S3 PARA ALMACENAMIENTO DE IMÁGENES
# ============================================
AWS_REGION=us-east-2
AWS_S3_BUCKET=bucket_name
AWS_ACCESS_KEY_ID=AKIA4J...
AWS_SECRET_ACCESS_KEY=N+qDAKrJ...

# Path base donde está instalada la API de detección
DETECTION_API_BASE_PATH=C:\deploy-prd\TruckDetectorApi

# Si eliminar archivos locales después de subirlos a S3
DELETE_LOCAL_IMAGES_AFTER_S3=false

# ============================================
# Configuración del sistema
CAMERAS="Pesados 1, semaforos 1"                     # Cámaras separadas por comas
DOWNLOAD_INTERVAL=30                    # Duracion de los fragmentos de video
DELETE_VIDEOS_AFTER_PROCESS=true        # Limpiar videos automáticamente

# Directorio temporal para videos (opcional)
# TEMP_DIR=C:\temp\videos_pesados       # Ruta absoluta personalizada

# ============================================
# API REST INTEGRADA
# ============================================
API_PORT=3000                          # Puerto del servidor API
HABILITAR_API=true                     # Habilitar/deshabilitar API

# ============================================
# PARÁMETROS AVANZADOS (OPCIONAL)
# ============================================
FRAME_STRIDE=3                         # Salto de frames para análisis
MIN_EVENT_GAP_SECONDS=2.0             # Separación mínima entre eventos
SAVE_IMAGE_LICENSE_PLATE=true         # Guardar imágenes de patentes
SAVE_IMAGE_VEHICLE=true               # Guardar imágenes de vehículos
SAVE_IMAGE_FRAME=false                # Guardar frames individuales
```

##  Opciones de Ejecución

### **Opción 1: Sistema Completo (Recomendado)**
Ejecuta procesamiento + API REST + gestión de jobs en un solo proceso:
```bash
npm start                    # Producción
npm run dev                  # Desarrollo con auto-reload
```

### **Opción 2: Solo Sistema de Procesamiento**
Ejecuta únicamente el motor de procesamiento (sin API REST):
```bash
npm run start:sistema        # Solo procesamiento
npm run dev:sistema          # Desarrollo solo procesamiento
```

### **Opción 3: Solo API REST**
Ejecuta únicamente el servidor API (sin procesamiento):
```bash
npm run start:api            # Solo API REST
npm run dev:api              # Desarrollo solo API
```

### **Opción 4: Migración de Base de Datos**
```bash
npm run migrate              # Crear/actualizar estructura BD
```


##  API REST - Endpoints y Características

La API REST expone los siguientes endpoints principales (base: `http://localhost:3000`):

### Endpoints principales

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET    | /health  | Estado del servicio (healthcheck) |
| GET    | /detecciones | Lista de detecciones (últimas 50 por defecto, admite filtros) |
| GET    | /detecciones/:id | Detalle de una detección específica |
| GET    | /detecciones/:id/imagen?tipo=vehiculo\|patente\|frame | Presigned URL temporal para imagen de S3 |
| GET    | /estadisticas | Estadísticas generales del sistema |
| GET    | /camaras | Lista de cámaras configuradas |
| GET    | /camaras/:codigo/detecciones | Detecciones filtradas por cámara |

### Parámetros de consulta para `/detecciones`

- `fechaInicio` (YYYY-MM-DD): filtra detecciones desde esa fecha
- `fechaFin` (YYYY-MM-DD): filtra hasta esa fecha
- `camara`: código de cámara
- `patente`: filtra por patente
- `limite`: cantidad máxima de resultados (default 50)
- `offset`: desplazamiento para paginación

### Ejemplos de uso

**Consultar detecciones recientes:**
```http
GET /detecciones
```

**Consultar detecciones por cámara y fecha:**
```http
GET /detecciones?camara=Pesados%201&fechaInicio=2025-08-01&fechaFin=2025-08-29
```

**Obtener imagen segura de una detección:**
```http
GET /detecciones/123/imagen?tipo=vehiculo
```
Devuelve una presigned URL válida por 1 hora para la imagen de S3.

**Consultar estadísticas:**
```http
GET /estadisticas
```

**Consultar cámaras:**
```http
GET /camaras
```

**Consultar detecciones de una cámara:**
```http
GET /camaras/Pesados%201/detecciones
```

### Características de la API

- Respuestas en formato JSON
- Filtros avanzados y paginación en `/detecciones`
- Acceso seguro a imágenes privadas de S3 mediante presigned URLs
- Endpoints RESTful estándar y manejo de errores HTTP
- Logging detallado en consola para monitoreo

##  Scripts NPM Disponibles

```bash
# Ejecución
npm start              # Sistema completo (procesamiento + API)
npm run start:sistema  # Solo motor de procesamiento
npm run start:api      # Solo servidor API REST

# Desarrollo
npm run dev            # Desarrollo completo con nodemon
npm run dev:sistema    # Desarrollo solo procesamiento
npm run dev:api        # Desarrollo solo API

# Base de datos
npm run migrate        # Migración de esquema de BD
```

##  Arquitectura de Componentes

### **Managers (Gestores Especializados)**

#### DownloadManager
- **Función**: Gestión de descargas concurrentes
- **Características**:
  - Máximo 4 descargas simultáneas
  - Cola de tareas con procesamiento en background
  - Reintentos automáticos en caso de fallo
  - Integración automática con JobManager

#### JobManager
- **Función**: Seguimiento de jobs de análisis
- **Características**:
  - Polling cada 30 segundos a la API de detección
  - Actualización automática de progreso en BD
  - Procesamiento de resultados cuando se completan
  - Limpieza automática de jobs antiguos

### **Flujo de Procesamiento**

1. **Programación**: Cron ejecuta cada X minutos
2. **Generación de Tareas**: CreateTasks divide el tiempo en fragmentos
3. **Descarga Concurrente**: DownloadManager procesa hasta 4 videos simultáneamente
4. **Envío a API**: Cada video se envía a la API de detección
5. **Seguimiento**: JobManager hace polling del progreso
6. **Almacenamiento**: Resultados se guardan automáticamente en BD
7. **Limpieza**: Videos y jobs se limpian según configuración

### **Base de Datos**

#### Tablas Principales:
- **`camaras`**: Configuración de cámaras monitoreadas
- **`jobs_procesamiento`**: Tracking de jobs enviados a la API
- **`detecciones`**: Resultados finales de detección de camiones

#### Características:
- **Charset**: UTF8MB4 (emojis y caracteres especiales)
- **Integridad**: Foreign keys y constraints
- **Índices**: Optimizados para consultas de fecha y patente
- **Migración**: Script automático de creación/actualización

##  Activación de Modos

### **Para Modo Híbrido:**
```env
# En .env, cambiar por credenciales reales:
DIGIFORT_USER=mi_usuario_real
DIGIFORT_PASS=mi_password_real
# Mantener: TRUCK_API_MASTER_KEY=TU_MASTER_API_KEY
```

### **Para Modo Producción:**
```env
# En .env, cambiar TODO por valores reales:
DIGIFORT_USER=mi_usuario_real
DIGIFORT_PASS=mi_password_real
TRUCK_API_MASTER_KEY=mi_api_key_real
```

## Monitoreo y Logging

El sistema proporciona logging detallado con emojis para fácil identificación:

-  **Inicialización** del sistema
-  **Modo detectado** automáticamente
-  **Cámaras encontradas** en BD
-  **Descargas en progreso** (simultáneas)
-  **Análisis enviados** a API
-  **Progreso de jobs** en tiempo real
-  **Detecciones guardadas** en BD
-  **Limpieza automática** de archivos
-  **Próxima ejecución** programada

##  Características Avanzadas

### **Procesamiento Concurrente**
- Hasta 4 descargas simultáneas por defecto
- Cola inteligente de tareas
- Balanceeo de carga automático
- Reintentos en caso de fallos

### **Sistema de Jobs Robusto**
- Seguimiento en tiempo real
- Persistencia en base de datos
- Recuperación ante fallos
- Limpieza automática de jobs antiguos

### **API REST Completa**
- Endpoints RESTful estándar
- Filtros avanzados de consulta
- Paginación automática
- Manejo de errores HTTP estándar

### **Configuración Flexible**
- Detección automática de modos
- Parámetros de análisis configurables
- Intervalos de ejecución ajustables
- Habilitación/deshabilitación de componentes

##  Notas Técnicas

- **Tecnologías**: Node.js, Express, MySQL2, Axios, node-cron
- **Arquitectura**: Microservicios modulares con managers especializados
- **Concurrencia**: Máximo 4 descargas simultáneas (configurable)
- **Persistencia**: MySQL con charset UTF8MB4
- **Polling**: Jobs consultados cada 30 segundos
- **Limpieza**: Videos y jobs antiguos eliminados automáticamente
- **API**: RESTful con manejo estándar de errores HTTP
- **Logging**: Console con emojis categorizados
- **Intervalo mínimo recomendado**: 10 minutos
- **Escalabilidad**: Preparado para múltiples cámaras y jobs concurrentes

---

**🎉 Sistema listo para usar en modo demo. Configura las credenciales reales en `.env` para activar los modos híbrido o producción.**
