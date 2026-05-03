# SISTEMA DE GESTIÓN DE ACCIONES JUDICIALES — GES-JUD
### Versión 2.0 — Multi-Proceso con Responsables por Nivel

---

## 1. MODELO DE BASE DE DATOS RELACIONAL

```
PROCESOS (1) ─────────────────────────────────── (N) ACCIONES_JUDICIALES
     │                                                        │
     │                                               ┌────────┴─────────┐
     │                                               │                  │
USUARIOS (1) ──── (N) PROCESO_USUARIO          (N) INSUMOS_TECNICOS  (N) RESPUESTAS
     │                  (rol por proceso)             │                  │
     │                                           responsable_id     responsable_id
     │                                           (FK → USUARIOS)    (FK → USUARIOS)
     └── abogado_responsable_id (FK en ACCIONES_JUDICIALES)
     └── supervisor_id          (FK en ACCIONES_JUDICIALES)

PARTICIPANTES (1) ────── (N) ACCIONES_JUDICIALES

ACCIONES_JUDICIALES (1) ──── (N) SEGUIMIENTO
```

### Registro Automático de Seguimiento

La tabla `SEGUIMIENTO` registrará automáticamente cada cambio de estado con el usuario responsable:

- `"Acción registrada por [Usuario] — 15/01/2024 10:30"`
- `"Auto admisorio recibido — 16/01/2024 09:15"`
- `"Insumo VRM solicitado a [Equipo] por [Usuario] — 16/01/2024 11:00"`
- `"Insumo recibido — entregado por [Responsable Técnico] — 17/01/2024 16:45"`
- `"Respuesta elaborada por [Abogado] y enviada — 18/01/2024 14:20"`

---

## 2. ESTRUCTURA DE TABLAS

### PROCESOS *(TABLA NUEVA)*
| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | INT (PK) | Identificador único |
| codigo | VARCHAR(20) | Código del proceso (ej: CONC-2024-001) |
| nombre | VARCHAR(200) | Nombre completo del proceso |
| tipo_proceso | ENUM | CONCURSO_MERITOS, ENCARGO, ASCENSO, CONVOCATORIA_ESPECIAL, OTRO |
| entidad | VARCHAR(200) | Entidad convocante (EAAB-ESP, INPEC, etc.) |
| descripcion | TEXT | Descripción general |
| fecha_inicio | DATE | Inicio del proceso |
| fecha_cierre | DATE | Cierre estimado |
| estado | ENUM | ACTIVO, SUSPENDIDO, CERRADO |
| created_by | INT (FK → USUARIOS) | Usuario que creó el proceso |
| created_at | TIMESTAMP | Fecha de creación |
| updated_at | TIMESTAMP | Fecha de actualización |

---

### USUARIOS *(TABLA NUEVA — reemplaza autenticación simple)*
| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | INT (PK) | Identificador único |
| nombres | VARCHAR(100) | Nombres completos |
| apellidos | VARCHAR(100) | Apellidos completos |
| email | VARCHAR(150) | Correo institucional |
| username | VARCHAR(50) | Usuario de acceso |
| password_hash | VARCHAR(255) | Contraseña cifrada |
| rol_global | ENUM | ADMIN, GESTOR, CONSULTOR | Rol base en el sistema |
| cargo | VARCHAR(100) | Cargo institucional |
| especialidad | VARCHAR(100) | Área de especialidad (Abogado, Técnico VRM, Analista, etc.) |
| activo | BOOLEAN | Si está habilitado |
| created_at | TIMESTAMP | Fecha de creación |
| updated_at | TIMESTAMP | Fecha de actualización |

---

### PROCESO_USUARIO *(TABLA NUEVA — rol de cada usuario en cada proceso)*
| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | INT (PK) | Identificador único |
| proceso_id | INT (FK → PROCESOS) | Proceso asignado |
| usuario_id | INT (FK → USUARIOS) | Usuario asignado |
| rol_proceso | ENUM | COORDINADOR, ABOGADO_PRINCIPAL, ABOGADO_APOYO, TECNICO_INSUMOS, SUPERVISOR, CONSULTOR | Rol específico en este proceso |
| fecha_asignacion | DATE | Desde cuándo está asignado |
| activo | BOOLEAN | Si la asignación está vigente |
| created_at | TIMESTAMP | Fecha de creación |

> **Nota:** Un mismo usuario puede tener rol diferente en cada proceso. Ej: María es ABOGADO_PRINCIPAL en el proceso EAAB-2024 y CONSULTOR en INPEC-2024.

---

### PARTICIPANTES
| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | INT (PK) | Identificador único |
| tipo_documento | VARCHAR(5) | CC, CE, TI, NIT |
| numero_documento | VARCHAR(20) | Número de identificación |
| nombres | VARCHAR(100) | Nombres completos |
| apellidos | VARCHAR(100) | Apellidos completos |
| email | VARCHAR(150) | Correo electrónico |
| telefono | VARCHAR(20) | Número de contacto |
| direccion | VARCHAR(200) | Dirección física |
| created_at | TIMESTAMP | Fecha de creación |
| updated_at | TIMESTAMP | Fecha de actualización |

---

### ACCIONES_JUDICIALES *(actualizada)*
| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | INT (PK) | Identificador único |
| proceso_id | INT (FK → PROCESOS) | **Proceso al que pertenece** |
| codigo | VARCHAR(20) | Código único (TUT-2024-XXX) |
| tipo_accion | ENUM | TUTELA_PRIMERA, TUTELA_SEGUNDA, IMPUGNACION, DESACATO, OTROS |
| radicado | VARCHAR(50) | Número de radicado judicial |
| juzgado | VARCHAR(200) | Juzgado de origen |
| tema | VARCHAR(200) | Tema de la acción |
| etapa | ENUM | REGISTRADO, ESPERA_INSUMOS, EN_RESPUESTA, ENVIADO, CERRADO, VENCIDO, EN_ESPERA_FALLO |
| fecha_recepcion | DATE | Fecha de recepción |
| fecha_vencimiento | DATE | Fecha límite de respuesta |
| dias_restantes | INT | Días para vencer (calculado) |
| semaforo | ENUM | VERDE, AMARILLO, ROJO (calculado) |
| accion_padre_id | INT (FK) | Referencia a acción original (segunda instancia) |
| participante_id | INT (FK → PARTICIPANTES) | Accionante |
| **abogado_responsable_id** | **INT (FK → USUARIOS)** | **Abogado que elabora la respuesta** |
| **supervisor_id** | **INT (FK → USUARIOS)** | **Supervisor que revisa y aprueba** |
| **registrado_por_id** | **INT (FK → USUARIOS)** | **Usuario que registró la acción** |
| archivo_auto | VARCHAR(500) | Ruta archivo auto admisorio |
| archivo_tutela | VARCHAR(500) | Ruta archivo tutela |
| archivo_anexos | VARCHAR(500) | Ruta archivos anexos |
| observaciones | TEXT | Notas generales |
| created_at | TIMESTAMP | Fecha de creación |
| updated_at | TIMESTAMP | Fecha de actualización |

---

### INSUMOS_TECNICOS *(actualizada)*
| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | INT (PK) | Identificador único |
| accion_id | INT (FK → ACCIONES_JUDICIALES) | Acción relacionada |
| tipo_insumo | ENUM | EDUCACION, EXPERIENCIA, EDUCACION_EXPERIENCIA, LICENCIA_CONDUCCION, CONDICIONES_PARTICIPACION, OTROS |
| otro_tipo | VARCHAR(200) | Especificación si tipo es OTROS |
| equipo_responsable | VARCHAR(100) | Equipo/área asignada (VRM, Gestión Humana, etc.) |
| **responsable_id** | **INT (FK → USUARIOS)** | **Usuario responsable de entregar el insumo** |
| **solicitado_por_id** | **INT (FK → USUARIOS)** | **Usuario que realizó la solicitud** |
| fecha_solicitud | DATE | Fecha de solicitud |
| fecha_limite | DATE | Fecha límite de entrega |
| fecha_recepcion | DATE | Fecha real de recepción |
| estado | ENUM | SOLICITADO, RECIBIDO, RECIBIDO_COMPLETO, PENDIENTE, RECHAZADO |
| entregado_por | VARCHAR(100) | Nombre de quien entregó (si es externo al sistema) |
| archivo | VARCHAR(500) | Ruta del informe técnico |
| observaciones | TEXT | Notas adicionales |
| created_at | TIMESTAMP | Fecha de creación |

---

### RESPUESTAS *(actualizada)*
| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | INT (PK) | Identificador único |
| accion_id | INT (FK → ACCIONES_JUDICIALES) | Acción relacionada |
| tipo_respuesta | ENUM | MEMORANDO, CONTESTACION, IMPUGNACION, RECURSO, OTROS |
| postura | ENUM | ALLANAMIENTO, DEFENSA |
| documento | VARCHAR(500) | Ruta del documento generado |
| fecha_envio | DATE | Fecha de envío |
| **elaborado_por_id** | **INT (FK → USUARIOS)** | **Abogado que elaboró la respuesta** |
| **revisado_por_id** | **INT (FK → USUARIOS)** | **Supervisor que revisó y aprobó** |
| **enviado_por_id** | **INT (FK → USUARIOS)** | **Usuario que realizó el envío físico/virtual** |
| observaciones | TEXT | Notas adicionales |
| created_at | TIMESTAMP | Fecha de creación |

---

### SEGUIMIENTO *(actualizada)*
| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | INT (PK) | Identificador único |
| accion_id | INT (FK → ACCIONES_JUDICIALES) | Acción relacionada |
| fecha_evento | DATETIME | Fecha y hora del evento |
| tipo_evento | VARCHAR(100) | Tipo de evento registrado |
| descripcion | TEXT | Descripción detallada |
| **usuario_id** | **INT (FK → USUARIOS)** | **Usuario que generó el evento** |
| created_at | TIMESTAMP | Fecha de creación automática |

---

## 3. FLUJOS DE TRABAJO PRINCIPALES

### FLUJO 1: LLEGA UNA TUTELA DE PRIMERA INSTANCIA

1. **Recepción**: El usuario recibe el auto admisorio
2. **Registro en sistema**:
   - Hace clic en **"Nueva Acción"**
   - **Selecciona el Proceso** al que corresponde (EAAB-2024, INPEC-2024, etc.)
   - Selecciona tipo **"TUTELA_PRIMERA"**
   - Ingresa datos: radicado, juzgado, accionante, tema
   - **Asigna abogado responsable** (lista filtrada por usuarios del proceso activo)
   - **Asigna supervisor** (opcional, puede definirse después)
   - Sube archivos: auto admisorio, tutela, anexos
   - El sistema genera código `TUT-2024-XXX`
3. **Verificación automática**:
   - El sistema busca al accionante en tabla `PARTICIPANTES`
   - Si existe, vincula y muestra historial previo **en todos los procesos**
   - Si no existe, permite crearlo
4. **Solicitud de insumos**:
   - El abogado responsable selecciona tipo de insumo
   - **Asigna responsable específico del insumo** (usuario del sistema o equipo externo)
   - Define fecha límite de entrega
5. **Seguimiento**:
   - La acción queda en etapa `ESPERA_INSUMOS`
   - Aparece en el dashboard del **proceso seleccionado** con semáforo **amarillo**
   - Aparece en la bandeja del **abogado asignado**

---

### FLUJO 2: EL EQUIPO TÉCNICO ENTREGA INSUMO

1. **Recepción del insumo**:
   - El responsable técnico accede al sistema
   - En su **bandeja personal** ve los insumos que tiene pendientes
   - Hace clic en **"Registrar Entrega"**
2. **Registro**:
   - Sube el archivo del informe técnico
   - El sistema registra automáticamente quién lo entregó (usuario logueado) y la fecha
   - Cambia estado a `RECIBIDO_COMPLETO`
3. **Actualización automática**:
   - Etapa de la acción cambia a `EN_RESPUESTA`
   - Se notifica al **abogado responsable** asignado
   - Se registra en seguimiento con nombre del técnico

---

### FLUJO 3: GENERACIÓN DE RESPUESTA

1. **Elaboración** (abogado responsable):
   - El abogado ve en su bandeja las acciones **asignadas a él** en `EN_RESPUESTA`
   - Revisa insumos técnicos
   - Define postura: `ALLANAMIENTO` o `DEFENSA`
   - Genera el documento externamente o con plantilla
2. **Registro de respuesta**:
   - Sube el documento final
   - Registra fecha de envío
   - El sistema registra automáticamente como `elaborado_por` al usuario logueado
3. **Revisión por supervisor** *(si aplica)*:
   - El supervisor asignado recibe notificación
   - Aprueba o devuelve con observaciones
   - Se registra `revisado_por` en la tabla RESPUESTAS
4. **Cierre de ciclo**:
   - La acción pasa a `ENVIADO` → `CERRADO` o `EN_ESPERA_FALLO`

---

### FLUJO 4: SEGUNDA INSTANCIA O IMPUGNACIÓN

1. Cuando llega impugnación, se crea una **nueva acción vinculada** dentro del mismo proceso
2. Se relaciona con la acción original mediante `accion_padre_id`
3. **Puede asignarse a un abogado diferente** al de primera instancia
4. Permite trazabilidad completa del caso

---

## 4. CARACTERÍSTICAS ESPECIALES DEL SISTEMA

### Dashboard Multi-Proceso

- Al ingresar, el usuario ve un **selector de proceso activo** (si tiene acceso a varios)
- El dashboard filtra automáticamente todas las vistas al proceso seleccionado
- Vista global disponible para **ADMIN** con resumen de todos los procesos
- Semáforo por colores según días restantes:
  - 🟢 **Verde**: > 5 días hábiles
  - 🟡 **Amarillo**: 2–5 días hábiles
  - 🔴 **Rojo**: < 2 días hábiles o vencido

> **Nota:** El cálculo de días usa **días hábiles colombianos**, excluyendo festivos según la Ley 51/1983.

---

### Bandejas Personales por Responsable

Cada usuario ve únicamente lo que le corresponde:

| Rol | Vista en bandeja |
|-----|-----------------|
| Abogado | Acciones donde es `abogado_responsable` + insumos en espera |
| Técnico | Insumos donde es `responsable_id` |
| Supervisor | Acciones de sus abogados pendientes de revisión |
| Coordinador | Todo el proceso asignado |
| Admin | Vista global todos los procesos |

---

### Indicador de Carga de Trabajo

- Vista por usuario que muestra cuántas acciones activas tiene asignadas
- Permite balancear la asignación antes de registrar una nueva acción
- Útil para coordinadores al momento de repartir nuevas tutelas

---

### Sistema de Búsqueda Global

- Busca en todos los procesos a los que el usuario tiene acceso:
  - Número de radicado
  - Nombre del accionante / cédula
  - Código de acción
  - Nombre del abogado responsable
- Muestra resultados en tiempo real *(debounce de 300ms)*

---

### Control de Vencimientos

- Colores en tablas según proximidad al vencimiento
- Ordenamiento automático por urgencia
- Contador visible de días/horas hábiles restantes
- **Los abogados responsables ven sus acciones ordenadas por urgencia en su bandeja**

---

### Trazabilidad Completa

Cada acción registra al responsable en cada paso:

```
Registrado por:  [Juan Pérez]          — 15/01/2024
Insumo solicitado a: [VRM / María García]  — 16/01/2024
Insumo recibido de:  [María García]    — 17/01/2024
Respuesta elaborada: [Carlos López]    — 18/01/2024
Revisada por:        [Ana Torres]      — 18/01/2024
```

---

### Indicador de Reincidencia del Accionante

- Al registrar un accionante, el sistema muestra cuántas veces ha accionado y **en qué procesos**
- Útil para identificar patrones y preparar defensas más robustas

---

### Exportación de Datos

- Exportar acciones del proceso activo a **Excel** con columnas de responsables
- Reporte de gestión **PDF con estadísticas** por proceso y por abogado
- Exportar cronología de una acción con todos los responsables
- **Reporte de carga de trabajo** por usuario (cuántas acciones, en qué etapas, tiempos de respuesta)

---

## 5. SEGURIDAD Y ACCESO

### Autenticación y Roles

- Login con usuario/contraseña (hash bcrypt)
- JWT con expiración configurable
- **Dos niveles de rol:**
  1. **Rol global** (en el sistema general)
  2. **Rol por proceso** (específico en cada proceso asignado)

### Tabla de Permisos

| Acción | Admin | Coordinador | Abogado Principal | Abogado Apoyo | Técnico | Consultor |
|--------|:-----:|:-----------:|:-----------------:|:-------------:|:-------:|:---------:|
| Crear proceso | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Asignar usuarios a proceso | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Registrar acción | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Asignar abogado responsable | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Registrar insumo | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Registrar respuesta | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Aprobar respuesta | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Solo lectura | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Exportar datos | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Administrar usuarios | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |

---

## 6. REPOSITORIO DE ARCHIVOS

### Estructura de Carpetas

```
REPOSITORIO_GES_JUD/
│
├── PROCESO_[CÓDIGO]/                        ← Un directorio por proceso
│   │
│   ├── INSCRIPCION_[NÚMERO]/
│   │   └── ACCION_JUDICIAL_[CÓDIGO]/
│   │       ├── Primera_Instancia/
│   │       │   ├── Auto_Admisorio.pdf
│   │       │   ├── Tutela.pdf
│   │       │   └── Anexos/
│   │       │
│   │       ├── Segunda_Instancia/           (si aplica)
│   │       │   ├── Impugnacion.pdf
│   │       │   └── Fallo_Segunda_Instancia.pdf
│   │       │
│   │       ├── Insumo_Tecnico/
│   │       │   ├── Informe_Educacion.pdf
│   │       │   ├── Informe_Experiencia.pdf
│   │       │   └── Otros_Documentos/
│   │       │
│   │       └── Respuestas/
│   │           ├── Memorando_Respuesta.pdf
│   │           └── Contestacion_Tutela.pdf
│   │
│   └── INSCRIPCION_[NÚMERO]/
│       └── ...
│
└── PLANTILLAS/
    ├── Plantilla_Contestacion.docx
    └── Plantilla_Memorando.docx
```

### Convención de Nombres de Archivo

```
[FECHA_AAAAMMDD]_[TIPO_DOCUMENTO]_[ACCIONANTE]_[RADICADO].[ext]
```

**Ejemplo:**
```
20240115_Auto_Admisorio_Perez_Juan_2024-00123.pdf
20240117_Informe_Tecnico_VRM_Perez_Juan_2024-00123.pdf
20240118_Contestacion_Lopez_Carlos_Perez_Juan_2024-00123.pdf
                        ↑ abogado responsable
```

---

## 7. API ENDPOINTS

### Procesos *(NUEVO)*
| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/api/procesos` | Listar procesos del usuario logueado |
| GET | `/api/procesos/{id}` | Detalle del proceso |
| POST | `/api/procesos` | Crear nuevo proceso (Admin) |
| PUT | `/api/procesos/{id}` | Actualizar proceso |
| GET | `/api/procesos/{id}/usuarios` | Usuarios asignados al proceso |
| POST | `/api/procesos/{id}/usuarios` | Asignar usuario al proceso |
| GET | `/api/procesos/{id}/estadisticas` | Estadísticas del proceso |

### Usuarios *(NUEVO)*
| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/api/usuarios` | Listar usuarios activos |
| GET | `/api/usuarios/{id}` | Detalle del usuario |
| POST | `/api/usuarios` | Crear usuario (Admin) |
| PUT | `/api/usuarios/{id}` | Actualizar usuario |
| GET | `/api/usuarios/{id}/carga` | Carga de trabajo actual |
| GET | `/api/usuarios/mi-bandeja` | Bandeja personal del usuario logueado |

### Acciones Judiciales *(actualizada)*
| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/api/procesos/{proceso_id}/acciones` | Listar acciones del proceso |
| GET | `/api/acciones/{id}` | Detalle de acción |
| POST | `/api/procesos/{proceso_id}/acciones` | Crear nueva acción |
| PUT | `/api/acciones/{id}` | Actualizar acción |
| PUT | `/api/acciones/{id}/asignar` | Asignar/reasignar responsables |
| GET | `/api/acciones/urgentes` | Acciones próximas a vencer (todos los procesos del usuario) |
| GET | `/api/acciones/{id}/cronologia` | Historial completo con responsables |

### Insumos Técnicos
| Método | Endpoint | Descripción |
|--------|----------|-------------|
| POST | `/api/acciones/{id}/insumos` | Solicitar insumo y asignar responsable |
| PUT | `/api/insumos/{id}/recibir` | Registrar recepción (registra usuario logueado) |
| PUT | `/api/insumos/{id}/responsable` | Cambiar responsable del insumo |

### Respuestas
| Método | Endpoint | Descripción |
|--------|----------|-------------|
| POST | `/api/acciones/{id}/respuestas` | Registrar respuesta (registra elaborado_por automáticamente) |
| PUT | `/api/respuestas/{id}/aprobar` | Aprobar respuesta (registra revisado_por) |
| GET | `/api/acciones/{id}/respuestas` | Ver respuestas con responsables |

### Participantes
| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/api/participantes/buscar` | Búsqueda por cédula/nombre |
| GET | `/api/participantes/{id}/historial` | Historial en **todos los procesos** |

### Autenticación
| Método | Endpoint | Descripción |
|--------|----------|-------------|
| POST | `/api/auth/login` | Iniciar sesión |
| POST | `/api/auth/logout` | Cerrar sesión |
| GET | `/api/auth/me` | Datos del usuario logueado + procesos asignados |
| PUT | `/api/auth/cambiar-password` | Cambiar contraseña |

---

## 8. ESTADOS Y TRANSICIONES

```
REGISTRADO ──→ ESPERA_INSUMOS ──→ EN_RESPUESTA ──→ ENVIADO ──→ CERRADO
    │                │                  │               │
    │                │                  │               └──→ EN_ESPERA_FALLO
    │                │                  │
    └────────────────┴──────────────────┴──→ VENCIDO (si excede fecha límite)

Cada transición registra en SEGUIMIENTO:
  → usuario_id (quién lo hizo)
  → fecha_evento (cuándo)
  → descripcion (qué cambió)
```

---

## 9. TECNOLOGÍAS — STACK DEFINIDO

| Componente | Tecnología | Justificación |
|------------|------------|---------------|
| **Backend** | Python + Flask (Blueprints) | Consistente con apps SoiTTech existentes |
| **Frontend** | JavaScript Vanilla + Fetch API | Sin dependencia de frameworks, liviano |
| **Base de Datos** | SQLite (dev) → PostgreSQL (prod) | SQLAlchemy para ORM |
| **Autenticación** | Flask-Login + JWT (PyJWT) | Simple para < 50 usuarios |
| **ORM** | SQLAlchemy | Consultas complejas de responsables y procesos |
| **Reportes PDF** | WeasyPrint / ReportLab | Estadísticas y cronologías |
| **Export Excel** | OpenPyXL | Ya dominado, integrado en herramientas existentes |
| **Plantillas** | python-docx | Generación de respuestas con variables dinámicas |
| **Días hábiles** | workalendar (Colombia) | Cálculo correcto de plazos judiciales |

### Estructura de Carpetas del Proyecto (Flask)

```
ges_jud/
│
├── app/
│   ├── __init__.py
│   ├── models/
│   │   ├── proceso.py
│   │   ├── usuario.py
│   │   ├── accion.py
│   │   ├── insumo.py
│   │   ├── respuesta.py
│   │   ├── participante.py
│   │   └── seguimiento.py
│   │
│   ├── blueprints/
│   │   ├── auth.py
│   │   ├── procesos.py
│   │   ├── usuarios.py
│   │   ├── acciones.py
│   │   ├── insumos.py
│   │   ├── respuestas.py
│   │   └── participantes.py
│   │
│   ├── templates/
│   │   ├── base.html
│   │   ├── dashboard.html
│   │   ├── bandeja.html
│   │   └── ...
│   │
│   └── static/
│       ├── css/
│       ├── js/
│       └── img/
│
├── config.py
├── run.py
└── requirements.txt
```