# SISTEMA DE GESTIÓN DE ACCIONES JUDICIALES — GES-JUD
### Versión 2.1 — Estado actual del sistema implementado

---

## 1. STACK TECNOLÓGICO

| Componente | Tecnología |
|------------|------------|
| **Backend** | Python 3.11 + Flask 3.0 (Blueprints) |
| **Frontend** | JavaScript Vanilla + Fetch API (SPA en un solo `index.html`) |
| **Base de datos** | SQLite (dev) → PostgreSQL (prod) vía SQLAlchemy |
| **Autenticación** | Flask-Login + JWT (PyJWT) — hook `before_request` traduce Bearer token a sesión |
| **ORM** | SQLAlchemy 2.0 |
| **Días hábiles** | `workalendar.america.Colombia` (festivos Ley 51/1983) |
| **Export Excel** | openpyxl |
| **Servidor producción** | Waitress (WSGI, sin reloader) |

### Arrancar el servidor

```bash
# Desarrollo (puerto 5000)
python -c "
from waitress import serve
from app import create_app
serve(create_app(), host='0.0.0.0', port=5000)
"

# O con Flask dev server
python run.py
```

**Credenciales por defecto:** `admin` / `admin123`

---

## 2. ESTRUCTURA DE CARPETAS

```
GESJUD/
├── app/
│   ├── __init__.py              ← Factory + JWT middleware + blueprints
│   ├── models/
│   │   ├── accion.py            ← AccionJudicial + enums + tabla junction accionantes
│   │   ├── archivo_accion.py    ← ArchivoAccion (docs adjuntos por sección/instancia)
│   │   ├── insumo.py            ← InsumoTecnico (tipos como JSON array)
│   │   ├── nota_accion.py       ← NotaAccion (texto libre por tab e instancia)
│   │   ├── participante.py      ← Participante (con proceso_id y numero_inscripcion)
│   │   ├── proceso.py           ← Proceso
│   │   ├── responsable.py       ← Responsable (abogados/técnicos sin cuenta)
│   │   ├── respuesta.py         ← Respuesta judicial
│   │   ├── seguimiento.py       ← Seguimiento (log de eventos)
│   │   └── usuario.py           ← Usuario + RolGlobal + ProcesoUsuario
│   ├── blueprints/
│   │   ├── acciones.py          ← CRUD acciones + archivos + notas + accionantes
│   │   ├── auth.py              ← Login / logout / JWT
│   │   ├── insumos.py           ← CRUD insumos técnicos
│   │   ├── participantes.py     ← CRUD + importación masiva Excel
│   │   ├── procesos.py          ← CRUD procesos + estadísticas
│   │   ├── responsables.py      ← CRUD responsables (sin cuenta)
│   │   ├── respuestas.py        ← CRUD respuestas + aprobar
│   │   ├── usuarios.py          ← CRUD usuarios del sistema
│   │   └── utils.py             ← parse_fecha(), helpers compartidos
│   ├── templates/
│   │   └── index.html           ← SPA completa (todos los modales HTML)
│   └── static/
│       ├── css/main.css         ← Tema "Legal War Room" oscuro + semáforos + visor
│       └── js/app.js            ← SPA completa (State, API, Views, Modals, Actions, App)
├── config.py                    ← Config dev/prod (DB en data/gesjud.db)
├── run.py                       ← Entrada Flask
├── requirements.txt
└── data/
    └── gesjud.db                ← SQLite (NO subir a git)
```

---

## 3. MODELO DE BASE DE DATOS — TABLAS IMPLEMENTADAS

### acciones_judiciales
| Campo | Tipo | Notas |
|-------|------|-------|
| id | INTEGER PK | |
| proceso_id | INTEGER FK→procesos | |
| codigo | VARCHAR(20) UNIQUE | TUT-2026-0001, DPT-, PQR-, OTR- |
| tipo_accion | ENUM | TUTELA, DERECHO_PETICION, PQRS, OTROS |
| radicado | VARCHAR(50) | |
| juzgado | VARCHAR(200) | |
| tema | VARCHAR(200) | |
| etapa | ENUM | Ver sección Etapas |
| fecha_recepcion | DATE | |
| fecha_vencimiento | DATE | |
| dias_restantes | INTEGER | Calculado con workalendar |
| semaforo | ENUM | VERDE \| AZUL \| AMARILLO \| ROJO |
| accion_padre_id | INTEGER FK self | Para segunda instancia |
| participante_id | INTEGER FK→participantes | Accionante legacy (un solo) |
| abogado_responsable_id | INTEGER FK→responsables | |
| resp_equipo_tecnico_id | INTEGER FK→responsables | |
| registrado_por_id | INTEGER FK→usuarios | |
| archivo_auto | VARCHAR(500) | Legacy — ahora usar archivos_accion |
| archivo_tutela | VARCHAR(500) | Legacy |
| archivo_anexos | VARCHAR(500) | Legacy |
| reclamacion_previa | BOOLEAN | ¿Presentó reclamación previa? |
| cambio_estado | BOOLEAN | ¿Implica cambio de estado? |
| observaciones | TEXT | |
| created_at / updated_at | DATETIME | |

### accion_participantes (junction table)
Muchos-a-muchos: `accion_id` × `participante_id`. Una acción puede tener múltiples accionantes.

### archivos_accion
| Campo | Tipo | Notas |
|-------|------|-------|
| id | INTEGER PK | |
| accion_id | INTEGER FK | |
| seccion | VARCHAR(20) | DEMANDA \| INSUMOS \| RESPUESTAS |
| tipo | VARCHAR(50) | auto, tutela, insumo, respuesta, anexo |
| instancia | VARCHAR(20) | PRIMERA \| SEGUNDA |
| nombre_original | VARCHAR(300) | |
| ruta | VARCHAR(500) | Ruta física en servidor |
| uploaded_by_id | INTEGER FK→usuarios | |
| created_at | DATETIME | |

### notas_accion
| Campo | Tipo | Notas |
|-------|------|-------|
| id | INTEGER PK | |
| accion_id | INTEGER FK | |
| seccion | VARCHAR(20) | DEMANDA \| INSUMOS \| RESPUESTAS |
| instancia | VARCHAR(20) | PRIMERA \| SEGUNDA |
| contenido | TEXT | Texto libre editable |
| updated_by_id | INTEGER FK→usuarios | |
| updated_at | DATETIME | |
| UNIQUE | (accion_id, seccion, instancia) | Una nota por combinación |

### responsables
Abogados y equipo técnico **sin cuenta de usuario**. FK desde acciones_judiciales.
- `tipo`: ABOGADO \| EQUIPO_TECNICO \| AMBOS

### participantes
- Atados a un `proceso_id`
- `nombre_completo` (campo único, no nombres+apellidos)
- `numero_inscripcion` (clave de búsqueda preferida)
- Único: `(proceso_id, numero_inscripcion, numero_documento)`
- Importación masiva desde Excel con normalización de tildes y códigos de tipo doc

---

## 4. ETAPAS DE UNA ACCIÓN JUDICIAL

```
REGISTRADO
  └→ ESPERA_INSUMOS
       └→ EN_RESPUESTA
            └→ RESPUESTA_ENVIADA
                 └→ ESPERA_FALLO_PRIMERA
                      └→ FALLO_PRIMERA        ← (fallo recibido)
                           ├→ CERRADO
                           └→ IMPUGNACION_RECIBIDA  (segunda instancia opcional)
                                └→ EN_RESPUESTA_SEGUNDA
                                     └→ ESPERA_FALLO_SEGUNDA
                                          └→ FALLO_SEGUNDA
                                               └→ CERRADO
                                          
En cualquier punto: → VENCIDO
```

---

## 5. SEMÁFORO (4 estados)

| Estado | Días hábiles | Color |
|--------|-------------|-------|
| VERDE | > 5 | 🟢 |
| AZUL | 2–5 | 🔵 |
| AMARILLO | 1 (no vencido) | 🟡 |
| ROJO | ≤ 0 (vencido) | 🔴 |

Calculado con `workalendar.america.Colombia.get_working_days_delta()`.

---

## 6. API ENDPOINTS COMPLETOS

### Autenticación
| Método | Ruta | Descripción |
|--------|------|-------------|
| POST | `/api/auth/login` | Login → devuelve JWT token |
| GET | `/api/auth/me` | Usuario logueado |
| PUT | `/api/auth/cambiar-password` | Cambiar contraseña |

### Procesos
| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/procesos/` | Listar procesos |
| POST | `/api/procesos/` | Crear proceso (Admin) |
| PUT | `/api/procesos/{id}` | Editar proceso |
| GET | `/api/procesos/{id}/estadisticas` | Stats del proceso |
| GET | `/api/procesos/{id}/usuarios` | Usuarios asignados |
| POST | `/api/procesos/{id}/usuarios` | Asignar usuario al proceso |

### Acciones Judiciales
| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/procesos/{pid}/acciones` | Listar acciones (filtros: etapa, semaforo) |
| POST | `/api/procesos/{pid}/acciones` | Crear acción (soporta accionantes_ids[]) |
| GET | `/api/acciones/{id}` | Detalle (incluye accionantes[]) |
| PUT | `/api/acciones/{id}` | Actualizar |
| DELETE | `/api/acciones/{id}` | Eliminar (solo ADMIN, borra en cascada) |
| PUT | `/api/acciones/{id}/asignar` | Asignar responsables |
| GET | `/api/acciones/{id}/cronologia` | Historial de eventos |
| GET | `/api/acciones/urgentes` | Acciones ROJO/AZUL/AMARILLO del usuario |
| GET | `/api/acciones/exportar` | Excel con filtros |

### Accionantes múltiples
| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/acciones/{id}/accionantes` | Listar accionantes |
| POST | `/api/acciones/{id}/accionantes` | Agregar accionante |
| DELETE | `/api/acciones/{id}/accionantes/{pid}` | Quitar accionante |

### Archivos adjuntos
| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/acciones/{id}/archivos` | Listar (filtros: seccion, instancia) |
| POST | `/api/acciones/{id}/archivos` | Subir (multipart: archivo, tipo, instancia, seccion) |
| DELETE | `/api/acciones/{id}/archivos/{aid}` | Eliminar archivo + fichero físico |
| GET | `/api/acciones/{id}/archivos/{aid}/descargar` | Descargar como attachment |
| GET | `/api/acciones/{id}/archivos/{aid}/ver` | Servir inline (visor embebido) |

### Notas de sección
| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/acciones/{id}/notas` | Listar (filtros: seccion, instancia) |
| PUT | `/api/acciones/{id}/notas` | Crear/actualizar nota (upsert) |

### Insumos técnicos
| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/acciones/{id}/insumos` | Listar insumos |
| POST | `/api/acciones/{id}/insumos` | Solicitar insumo (tipos_insumo como array JSON) |
| PUT | `/api/insumos/{id}/recibir` | Registrar entrega |
| GET | `/api/insumos/{id}/descargar` | Descargar archivo del insumo |

### Respuestas judiciales
| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/acciones/{id}/respuestas` | Listar respuestas |
| POST | `/api/acciones/{id}/respuestas` | Registrar respuesta |
| PUT | `/api/respuestas/{id}/aprobar` | Aprobar respuesta |

### Participantes
| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/participantes/` | Listar (paginado, filtros: proceso_id, q, nivel, modalidad, estado, genero) |
| POST | `/api/participantes/` | Crear participante |
| GET | `/api/participantes/{id}` | Detalle |
| PUT | `/api/participantes/{id}` | Editar |
| DELETE | `/api/participantes/{id}` | Eliminar (solo ADMIN) |
| GET | `/api/participantes/buscar` | Búsqueda rápida (q, proceso_id) |
| GET | `/api/participantes/{id}/historial` | Historial de acciones |
| GET | `/api/participantes/filtros` | Valores únicos para filtros (nivel, modalidad, estado) |
| POST | `/api/participantes/importar` | Importar desde JSON |
| POST | `/api/participantes/importar-excel` | Importar desde .xlsx (multipart) |
| GET | `/api/participantes/plantilla` | Descargar plantilla Excel |

### Responsables
| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/responsables/` | Listar (filtro: tipo=ABOGADO/EQUIPO_TECNICO) |
| GET | `/api/responsables/{id}` | Detalle |
| POST | `/api/responsables/` | Crear |
| PUT | `/api/responsables/{id}` | Editar (nombre, cargo, tipo, activo) |

### Usuarios del sistema
| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/usuarios/` | Listar |
| POST | `/api/usuarios/` | Crear (Admin) |
| GET | `/api/usuarios/{id}` | Detalle |
| PUT | `/api/usuarios/{id}` | Editar |
| GET | `/api/usuarios/{id}/carga` | Carga de trabajo activa |

---

## 7. FRONTEND — OBJETOS JAVASCRIPT PRINCIPALES

```
State        → user, token, proceso_activo, procesos[], responsables[]
API          → métodos fetch para cada endpoint
Utils        → fmt_fecha, semaforo_html, etapa_html, tipo_accion, dias_label
Modal        → open(id), close(id), closeAll()
Router       → go(view, params)
Toast        → ok/err/info/warn
Views        → dashboard, acciones, detalleAccion, participantes, adminProcesos, adminResponsables
Modals       → nuevaAccion, editarAccion, solicitarInsumo, subirArchivo, nuevoResponsable,
               editarResponsable, agregarAcicionante, cambiarEtapa, asignarResponsables, ...
Actions      → recibirInsumo, aprobarRespuesta, eliminarAccion, eliminarArchivo,
               guardarNota, verArchivo, descargarArchivo, quitarAcicionante, ...
App          → init, start, cargarDatos, cargarProcesos, cargarResponsables
```

### Vista Detalle de Acción — pestañas

Cada pestaña tiene estructura **Primera instancia / Segunda instancia** con:
- Chips de archivos (👁 ver embebido, ⬇ descargar, 🗑 eliminar)
- Área de texto/notas con autoguardado (💾)
- Visor embebido PDF/imagen

| Pestaña | Contenido extra |
|---------|----------------|
| 📋 **Demanda** | Solo archivos + notas |
| 📎 **Insumos** | Tabla de solicitudes técnicas + archivos + notas |
| 📄 **Respuestas** | Tabla de respuestas registradas + archivos + notas |
| 🕒 **Cronología** | Timeline de eventos con usuario y fecha |

---

## 8. SEMÁFORO — CONVENCIÓN VISUAL

```css
.semaforo.VERDE    → fondo verde oscuro,  texto verde claro
.semaforo.AZUL     → fondo azul oscuro,   texto azul claro   (#60a5fa)
.semaforo.AMARILLO → fondo ámbar oscuro,  texto ámbar
.semaforo.ROJO     → fondo rojo oscuro,   texto rojo
```

---

## 9. IMPORTACIÓN MASIVA DE PARTICIPANTES (Excel)

El endpoint `POST /api/participantes/importar-excel` espera:
- `archivo`: fichero .xlsx
- `proceso_id`: int (obligatorio)
- `actualizar_existentes`: bool

Columnas esperadas (normalización de tildes automática):
```
Nº Inscripción | Tipo Doc | Nº Documento | Nombre Completo |
Empleo | Nivel | Modalidad | Género | Estado en el Proceso |
Email | Teléfono | Dirección
```

- Tipo doc se extrae con regex del texto completo: `"Cédula de ciudadanía (CC)"` → `"CC"`
- Unicidad: `(proceso_id, numero_inscripcion, numero_documento)`

---

## 10. FLUJO DE ARCHIVOS ADJUNTOS

```
Repositorio físico:
  repositorio/
  └── PROCESO_{cod}/
      └── ACCION_{cod}/
          ├── Primera_Instancia/
          │   ├── Auto_Admisorio/
          │   ├── Accion_Judicial/
          │   ├── Insumo_Tecnico/
          │   ├── Respuesta/
          │   └── Anexos/
          └── Segunda_Instancia/
              └── (misma estructura)

DB: tabla archivos_accion registra seccion + instancia + ruta
Extensiones permitidas: .pdf .doc .docx .jpg .jpeg .png
```

---

## 11. COMANDOS CLI ÚTILES

```bash
# Crear tablas en DB
flask --app run init-db

# Crear usuario admin inicial
flask --app run seed-admin

# Cargar responsables de ejemplo
flask --app run seed-responsables

# Migraciones manuales SQLite (cuando se agregan columnas)
python -c "
import sqlite3
conn = sqlite3.connect('data/gesjud.db')
conn.execute('ALTER TABLE acciones_judiciales ADD COLUMN nueva_col TYPE DEFAULT val')
conn.commit(); conn.close()
"
```

---

## 12. NOTAS PARA CLAUDE CODE

### Convenciones del proyecto
- Todo el código y comentarios en **español**
- Variables y funciones en **snake_case** (Python) / **camelCase** (JS)
- El frontend es un único `index.html` + `app.js` + `main.css`
- Los modales se definen en `index.html`; la lógica en `app.js`
- Las rutas de la API siempre tienen el prefijo `/api/`
- Los endpoints de archivos usan `multipart/form-data`; el resto `application/json`
- JWT se envía en header `Authorization: Bearer <token>`
- El hook `_auth_desde_jwt()` en `app/__init__.py` convierte el token a sesión Flask-Login

### Patrones clave
```python
# Blueprint con login_required
@blueprint.route("/ruta", methods=["GET"])
@login_required
def funcion():
    from app.models.X import X  # imports locales para evitar circulares
    data = request.get_json(silent=True) or {}
    obj = db.get_or_404(Modelo, id)
    ...
    db.session.commit()
    return jsonify(obj.to_dict()), 200

# parse_fecha en blueprints
from app.blueprints.utils import parse_fecha
fecha = parse_fecha(data.get("fecha_campo"))  # str "YYYY-MM-DD" → date

# Eliminar en cascada (patrón manual para SQLite)
Seguimiento.query.filter_by(accion_id=id).delete()
InsumoTecnico.query.filter_by(accion_id=id).delete()
db.session.delete(accion)
db.session.commit()
```

### Responsables vs Usuarios
- **`responsables`**: abogados y técnicos que NO necesitan cuenta. FK desde `acciones_judiciales`.
- **`usuarios`**: cuentas con login. FK desde `seguimiento`, `insumos`, `respuestas`, etc.
- Los dropdowns de responsable se filtran por `tipo` pero incluyen `tipo=""` (legacy) y `tipo="AMBOS"`

### Semáforo
```python
# app/models/accion.py
def _calcular_semaforo(dias: int) -> str:
    if dias > 5:  return Semaforo.VERDE.value
    if dias >= 2: return Semaforo.AZUL.value
    if dias > 0:  return Semaforo.AMARILLO.value
    return Semaforo.ROJO.value
```

### DB no se sube a git
`data/gesjud.db` está en `.gitignore`. En producción la DB se crea con `flask init-db`.

---

## 13. DESPLIEGUE EN VPS

Ver archivo `deploy/README_VPS.md` (generado junto con los scripts de despliegue).

Stack de producción recomendado:
- **OS**: Ubuntu 22.04 LTS
- **WSGI**: Waitress (ya incluido en requirements)
- **Proxy inverso**: Nginx
- **Proceso**: systemd service
- **DB**: SQLite (suficiente para < 50 usuarios) o migrar a PostgreSQL
- **SSL**: Certbot (Let's Encrypt)
