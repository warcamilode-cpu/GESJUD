import os
from datetime import datetime, timezone

from flask import Blueprint, current_app, jsonify, request
from flask_login import current_user, login_required

from app import db
from app.blueprints.utils import parse_fecha
from app.models.accion import AccionJudicial, EtapaAccion, TipoAccion
from app.models.seguimiento import Seguimiento

acciones_bp = Blueprint("acciones", __name__)


def _registrar_evento(accion_id: int, tipo: str, descripcion: str, usuario_id: int | None = None):
    evento = Seguimiento(
        accion_id=accion_id,
        tipo_evento=tipo,
        descripcion=descripcion,
        usuario_id=usuario_id,
    )
    db.session.add(evento)


def _generar_codigo(proceso_id: int, tipo: TipoAccion) -> str:
    prefijos = {
        TipoAccion.TUTELA:           "TUT",
        TipoAccion.DERECHO_PETICION: "DPT",
        TipoAccion.PQRS:             "PQR",
        TipoAccion.OTROS:            "OTR",
    }
    prefijo = prefijos.get(tipo, "ACC")
    anio    = datetime.now().year
    total   = AccionJudicial.query.filter_by(proceso_id=proceso_id).count() + 1
    return f"{prefijo}-{anio}-{total:04d}"


@acciones_bp.route("/urgentes", methods=["GET"])
@login_required
def acciones_urgentes():
    from app.models.accion import Semaforo
    from app.models.usuario import ProcesoUsuario

    ids_proceso = [pu.proceso_id for pu in
                   current_user.procesos_asignados.filter_by(activo=True).all()]
    acciones = AccionJudicial.query.filter(
        AccionJudicial.proceso_id.in_(ids_proceso),
        AccionJudicial.semaforo.in_([Semaforo.ROJO, Semaforo.AMARILLO, Semaforo.AZUL]),
        AccionJudicial.etapa.notin_([EtapaAccion.CERRADO, EtapaAccion.VENCIDO]),
    ).order_by(AccionJudicial.dias_restantes.asc()).all()
    return jsonify([a.to_dict() for a in acciones]), 200


@acciones_bp.route("/<int:accion_id>", methods=["GET"])
@login_required
def detalle_accion(accion_id):
    accion = db.get_or_404(AccionJudicial, accion_id)
    return jsonify(accion.to_dict()), 200


@acciones_bp.route("/<int:accion_id>", methods=["PUT"])
@login_required
def actualizar_accion(accion_id):
    accion = db.get_or_404(AccionJudicial, accion_id)
    data = request.get_json(silent=True) or {}
    etapa_anterior = accion.etapa.value

    for campo in ["radicado", "juzgado", "tema", "observaciones",
                  "archivo_auto", "archivo_tutela", "archivo_anexos"]:
        if campo in data:
            setattr(accion, campo, data[campo])
    for campo_bool in ["reclamacion_previa", "cambio_estado"]:
        if campo_bool in data:
            setattr(accion, campo_bool, bool(data[campo_bool]))
    for campo in ["fecha_recepcion", "fecha_vencimiento"]:
        if campo in data:
            setattr(accion, campo, parse_fecha(data[campo]))

    if "etapa" in data:
        accion.etapa = EtapaAccion(data["etapa"])

    accion.actualizar_semaforo()
    accion.updated_at = datetime.now(timezone.utc)
    db.session.flush()

    if etapa_anterior != accion.etapa.value:
        _registrar_evento(
            accion.id,
            "CAMBIO_ETAPA",
            f"Etapa cambiada de {etapa_anterior} a {accion.etapa.value}",
            current_user.id,
        )

    db.session.commit()
    return jsonify(accion.to_dict()), 200


@acciones_bp.route("/<int:accion_id>/asignar", methods=["PUT"])
@login_required
def asignar_responsables(accion_id):
    accion = db.get_or_404(AccionJudicial, accion_id)
    data = request.get_json(silent=True) or {}

    if "abogado_responsable_id" in data:
        accion.abogado_responsable_id = data["abogado_responsable_id"]
    if "resp_equipo_tecnico_id" in data:
        accion.resp_equipo_tecnico_id = data["resp_equipo_tecnico_id"]

    db.session.flush()
    _registrar_evento(
        accion.id,
        "ASIGNACION",
        "Responsables actualizados",
        current_user.id,
    )
    db.session.commit()
    return jsonify(accion.to_dict()), 200


@acciones_bp.route("/<int:accion_id>/cronologia", methods=["GET"])
@login_required
def cronologia(accion_id):
    accion = db.get_or_404(AccionJudicial, accion_id)
    eventos = accion.seguimiento.all()
    return jsonify([e.to_dict() for e in eventos]), 200


@acciones_bp.route("/<int:accion_id>/insumos", methods=["POST"])
@login_required
def solicitar_insumo(accion_id):
    from app.models.insumo import InsumoTecnico

    accion = db.get_or_404(AccionJudicial, accion_id)
    data = request.get_json(silent=True) or {}

    tipos = data.get("tipos_insumo", [])
    if not tipos:
        return jsonify({"error": "Selecciona al menos un tipo de insumo"}), 400
    if isinstance(tipos, str):
        tipos = [tipos]

    insumo = InsumoTecnico(
        accion_id=accion_id,
        instancia=data.get("instancia", "PRIMERA"),
        otro_tipo=data.get("otro_tipo"),
        equipo_responsable=data.get("equipo_responsable"),
        responsable_nombre=data.get("responsable_nombre"),
        solicitado_por_id=current_user.id,
        fecha_solicitud=parse_fecha(data.get("fecha_solicitud")),
        fecha_limite=parse_fecha(data.get("fecha_limite")),
        observaciones=data.get("observaciones"),
    )
    insumo.set_tipos(tipos)
    db.session.add(insumo)

    if accion.etapa == EtapaAccion.REGISTRADO:
        accion.etapa = EtapaAccion.ESPERA_INSUMOS

    db.session.flush()
    _registrar_evento(
        accion_id,
        "INSUMO_SOLICITADO",
        f"Insumo ({insumo.tipos_label()}) solicitado por {current_user.nombre_completo()}",
        current_user.id,
    )
    db.session.commit()
    return jsonify(insumo.to_dict()), 201


@acciones_bp.route("/<int:accion_id>/respuestas", methods=["POST"])
@login_required
def registrar_respuesta(accion_id):
    from app.models.respuesta import Postura, Respuesta, TipoRespuesta

    accion = db.get_or_404(AccionJudicial, accion_id)
    data = request.get_json(silent=True) or {}

    if not data.get("tipo_respuesta"):
        return jsonify({"error": "tipo_respuesta es requerido"}), 400

    respuesta = Respuesta(
        accion_id=accion_id,
        tipo_respuesta=TipoRespuesta(data["tipo_respuesta"]),
        postura=Postura(data["postura"]) if data.get("postura") else None,
        documento=data.get("documento"),
        fecha_envio=parse_fecha(data.get("fecha_envio")),
        elaborado_por_id=current_user.id,
        observaciones=data.get("observaciones"),
    )
    db.session.add(respuesta)
    accion.etapa = EtapaAccion.RESPUESTA_ENVIADA

    db.session.flush()
    _registrar_evento(
        accion_id,
        "RESPUESTA_REGISTRADA",
        f"Respuesta elaborada por {current_user.nombre_completo()}",
        current_user.id,
    )
    db.session.commit()
    return jsonify(respuesta.to_dict()), 201


@acciones_bp.route("/<int:accion_id>/respuestas", methods=["GET"])
@login_required
def ver_respuestas(accion_id):
    accion = db.get_or_404(AccionJudicial, accion_id)
    return jsonify([r.to_dict() for r in accion.respuestas.all()]), 200


# --- Rutas anidadas bajo /api/procesos/{proceso_id}/acciones ---

from app.blueprints.procesos import procesos_bp  # noqa: E402
from app.models.proceso import Proceso  # noqa: E402


@procesos_bp.route("/<int:proceso_id>/acciones", methods=["GET"])
@login_required
def listar_acciones(proceso_id):
    db.get_or_404(Proceso, proceso_id)
    q = AccionJudicial.query.filter_by(proceso_id=proceso_id)

    etapa = request.args.get("etapa")
    semaforo = request.args.get("semaforo")
    if etapa:
        q = q.filter(AccionJudicial.etapa == EtapaAccion(etapa))
    if semaforo:
        from app.models.accion import Semaforo
        q = q.filter(AccionJudicial.semaforo == Semaforo(semaforo))

    acciones = q.order_by(AccionJudicial.dias_restantes.asc()).all()
    return jsonify([a.to_dict() for a in acciones]), 200


@procesos_bp.route("/<int:proceso_id>/acciones", methods=["POST"])
@login_required
def crear_accion(proceso_id):
    db.get_or_404(Proceso, proceso_id)
    data = request.get_json(silent=True) or {}

    if not data.get("tipo_accion"):
        return jsonify({"error": "tipo_accion es requerido"}), 400

    tipo = TipoAccion(data["tipo_accion"])
    accion = AccionJudicial(
        proceso_id=proceso_id,
        codigo=_generar_codigo(proceso_id, tipo),
        tipo_accion=tipo,
        radicado=data.get("radicado"),
        juzgado=data.get("juzgado"),
        tema=data.get("tema"),
        fecha_recepcion=parse_fecha(data.get("fecha_recepcion")),
        fecha_vencimiento=parse_fecha(data.get("fecha_vencimiento")),
        accion_padre_id=data.get("accion_padre_id"),
        participante_id=data.get("participante_id"),
        abogado_responsable_id=data.get("abogado_responsable_id"),
        resp_equipo_tecnico_id=data.get("resp_equipo_tecnico_id"),
        registrado_por_id=current_user.id,
        observaciones=data.get("observaciones"),
        reclamacion_previa=bool(data.get("reclamacion_previa", False)),
        cambio_estado=bool(data.get("cambio_estado", False)),
    )
    accion.actualizar_semaforo()
    db.session.add(accion)
    db.session.flush()

    # Accionantes múltiples
    accionantes_ids = data.get("accionantes_ids", [])
    if accionantes_ids:
        from app.models.participante import Participante
        for pid in accionantes_ids:
            p = db.session.get(Participante, pid)
            if p:
                accion.accionantes.append(p)

    _registrar_evento(
        accion.id,
        "REGISTRO",
        f"Acción registrada por {current_user.nombre_completo()}",
        current_user.id,
    )
    db.session.commit()
    return jsonify(accion.to_dict()), 201


# ════════════════════════════════════════════════════════════
#  DESCARGAR ARCHIVO DE LA ACCIÓN
# ════════════════════════════════════════════════════════════
@acciones_bp.route("/<int:accion_id>/archivos/<tipo>", methods=["GET"])
@login_required
def descargar_archivo(accion_id, tipo):
    from flask import send_file
    accion = db.get_or_404(AccionJudicial, accion_id)
    rutas = {
        "auto":      accion.archivo_auto,
        "tutela":    accion.archivo_tutela,
        "anexo":     accion.archivo_anexos,
        "insumo":    accion.archivo_auto,
        "respuesta": accion.archivo_tutela,
    }
    ruta = rutas.get(tipo)
    if not ruta or not os.path.isfile(ruta):
        return jsonify({"error": "Archivo no encontrado"}), 404
    return send_file(ruta, as_attachment=True,
                     download_name=os.path.basename(ruta))


# ════════════════════════════════════════════════════════════
#  ELIMINAR ACCIÓN (solo admin)
# ════════════════════════════════════════════════════════════
@acciones_bp.route("/<int:accion_id>", methods=["DELETE"])
@login_required
def eliminar_accion(accion_id):
    from app.models.usuario import RolGlobal
    from app.models.seguimiento import Seguimiento
    from app.models.insumo import InsumoTecnico
    from app.models.respuesta import Respuesta
    from app.models.archivo_accion import ArchivoAccion

    if current_user.rol_global != RolGlobal.ADMIN:
        return jsonify({"error": "Solo administradores pueden eliminar acciones"}), 403

    accion = db.get_or_404(AccionJudicial, accion_id)

    # Eliminar registros dependientes (en orden)
    Seguimiento.query.filter_by(accion_id=accion_id).delete()
    InsumoTecnico.query.filter_by(accion_id=accion_id).delete()
    Respuesta.query.filter_by(accion_id=accion_id).delete()
    # Archivos: eliminar físicos + registros
    for arch in ArchivoAccion.query.filter_by(accion_id=accion_id).all():
        if os.path.isfile(arch.ruta):
            try: os.remove(arch.ruta)
            except OSError: pass
        db.session.delete(arch)
    # Accionantes: limpiar junction table
    accion.accionantes = []
    db.session.flush()

    db.session.delete(accion)
    db.session.commit()
    return jsonify({"mensaje": "Acción eliminada correctamente"}), 200


# ════════════════════════════════════════════════════════════
#  EXPORTAR REPORTE EXCEL
# ════════════════════════════════════════════════════════════
@acciones_bp.route("/exportar", methods=["GET"])
@login_required
def exportar_acciones():
    import io as _io
    from flask import send_file
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Alignment, Font, PatternFill
    except ImportError:
        return jsonify({"error": "openpyxl no instalado"}), 500

    proceso_id  = request.args.get("proceso_id",  type=int)
    tipo_accion = request.args.get("tipo_accion",  "").strip()
    etapa       = request.args.get("etapa",        "").strip()

    query = AccionJudicial.query
    if proceso_id:
        query = query.filter_by(proceso_id=proceso_id)
    if tipo_accion:
        query = query.filter(AccionJudicial.tipo_accion == TipoAccion(tipo_accion))
    if etapa:
        query = query.filter(AccionJudicial.etapa == EtapaAccion(etapa))

    acciones = query.order_by(AccionJudicial.dias_restantes.asc()).all()

    wb = Workbook()
    ws = wb.active
    ws.title = "Acciones Judiciales"

    encabezados = [
        "Código", "Tipo Acción", "Radicado", "Juzgado", "Tema",
        "Accionante(s)", "Nº Inscripción", "Documento Accionante",
        "Abogado Responsable", "Resp. Equipo Técnico",
        "Fecha Recepción", "Fecha Vencimiento", "Días Restantes",
        "Semáforo", "Etapa", "Proceso",
    ]
    hfill = PatternFill("solid", fgColor="1a2333")
    hfont = Font(bold=True, color="c9923a", name="Calibri")
    for col, h in enumerate(encabezados, start=1):
        c = ws.cell(row=1, column=col, value=h)
        c.fill = hfill; c.font = hfont
        c.alignment = Alignment(horizontal="center")
        ws.column_dimensions[c.column_letter].width = max(len(h) + 4, 16)

    for row_idx, a in enumerate(acciones, start=2):
        # Accionantes múltiples
        accionantes_list = a.accionantes.all()
        nombres_acc   = " | ".join(p.nombre_completo for p in accionantes_list) if accionantes_list else (a.participante.nombre_completo if a.participante else "")
        inscripciones = " | ".join(p.numero_inscripcion or "" for p in accionantes_list) if accionantes_list else ""
        documentos    = " | ".join(f"{p.tipo_documento} {p.numero_documento}" for p in accionantes_list) if accionantes_list else (f"{a.participante.tipo_documento} {a.participante.numero_documento}" if a.participante else "")

        ws.cell(row=row_idx, column=1,  value=a.codigo)
        ws.cell(row=row_idx, column=2,  value=a.tipo_accion.value)
        ws.cell(row=row_idx, column=3,  value=a.radicado)
        ws.cell(row=row_idx, column=4,  value=a.juzgado)
        ws.cell(row=row_idx, column=5,  value=a.tema)
        ws.cell(row=row_idx, column=6,  value=nombres_acc)
        ws.cell(row=row_idx, column=7,  value=inscripciones)
        ws.cell(row=row_idx, column=8,  value=documentos)
        ws.cell(row=row_idx, column=9,  value=a.abogado_responsable.nombre if a.abogado_responsable else "")
        ws.cell(row=row_idx, column=10, value=a.resp_equipo_tecnico.nombre if a.resp_equipo_tecnico else "")
        ws.cell(row=row_idx, column=11, value=str(a.fecha_recepcion) if a.fecha_recepcion else "")
        ws.cell(row=row_idx, column=12, value=str(a.fecha_vencimiento) if a.fecha_vencimiento else "")
        ws.cell(row=row_idx, column=13, value=a.dias_restantes)
        ws.cell(row=row_idx, column=14, value=a.semaforo.value if a.semaforo else "")
        ws.cell(row=row_idx, column=15, value=a.etapa.value)
        ws.cell(row=row_idx, column=16, value=a.proceso.codigo if a.proceso else "")

    ws.freeze_panes = "A2"
    buf = _io.BytesIO()
    wb.save(buf); buf.seek(0)

    nombre = f"acciones{'_'+str(proceso_id) if proceso_id else ''}.xlsx"
    return send_file(buf,
        mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        as_attachment=True, download_name=nombre)


# ════════════════════════════════════════════════════════════
#  ACCIONANTES MÚLTIPLES
# ════════════════════════════════════════════════════════════

@acciones_bp.route("/<int:accion_id>/accionantes", methods=["GET"])
@login_required
def listar_accionantes(accion_id):
    accion = db.get_or_404(AccionJudicial, accion_id)
    return jsonify([p.to_dict() for p in accion.accionantes.all()]), 200


@acciones_bp.route("/<int:accion_id>/accionantes", methods=["POST"])
@login_required
def agregar_accionante(accion_id):
    from app.models.participante import Participante
    accion = db.get_or_404(AccionJudicial, accion_id)
    data = request.get_json(silent=True) or {}
    pid = data.get("participante_id")
    if not pid:
        return jsonify({"error": "participante_id es requerido"}), 400
    p = db.get_or_404(Participante, pid)
    if p not in accion.accionantes.all():
        accion.accionantes.append(p)
        db.session.commit()
    return jsonify([a.to_dict() for a in accion.accionantes.all()]), 200


@acciones_bp.route("/<int:accion_id>/accionantes/<int:participante_id>", methods=["DELETE"])
@login_required
def quitar_accionante(accion_id, participante_id):
    from app.models.participante import Participante
    accion = db.get_or_404(AccionJudicial, accion_id)
    p = db.get_or_404(Participante, participante_id)
    if p in accion.accionantes.all():
        accion.accionantes.remove(p)
        db.session.commit()
    return jsonify([a.to_dict() for a in accion.accionantes.all()]), 200


# ════════════════════════════════════════════════════════════
#  ARCHIVOS ADJUNTOS
# ════════════════════════════════════════════════════════════
_TIPOS_ARCHIVO   = {"auto", "tutela", "insumo", "respuesta", "anexo", "fallo"}
_EXTENSIONES_OK  = {".pdf", ".doc", ".docx", ".jpg", ".jpeg", ".png"}
_TIPO_CARPETA    = {
    "auto":      "Auto_Admisorio",
    "tutela":    "Accion_Judicial",
    "insumo":    "Insumo_Tecnico",
    "respuesta": "Respuesta",
    "anexo":     "Anexos",
    "fallo":     "Fallo",
}


@acciones_bp.route("/<int:accion_id>/insumos", methods=["GET"])
@login_required
def listar_insumos(accion_id):
    from app.models.insumo import InsumoTecnico
    accion = db.get_or_404(AccionJudicial, accion_id)
    return jsonify([i.to_dict() for i in accion.insumos.all()]), 200


@acciones_bp.route("/<int:accion_id>/archivos", methods=["GET"])
@login_required
def listar_archivos(accion_id):
    from app.models.archivo_accion import ArchivoAccion
    db.get_or_404(AccionJudicial, accion_id)
    q = ArchivoAccion.query.filter_by(accion_id=accion_id)
    seccion  = request.args.get("seccion", "").upper()
    instancia = request.args.get("instancia", "").upper()
    if seccion:
        q = q.filter(ArchivoAccion.seccion == seccion)
    if instancia:
        q = q.filter(ArchivoAccion.instancia == instancia)
    return jsonify([a.to_dict() for a in q.order_by(ArchivoAccion.created_at).all()]), 200


@acciones_bp.route("/<int:accion_id>/archivos", methods=["POST"])
@login_required
def subir_archivo(accion_id):
    from app.models.archivo_accion import ArchivoAccion
    accion = db.get_or_404(AccionJudicial, accion_id)

    if "archivo" not in request.files:
        return jsonify({"error": "No se envió ningún archivo"}), 400

    archivo   = request.files["archivo"]
    tipo      = request.form.get("tipo", "anexo").lower()
    instancia = request.form.get("instancia", "PRIMERA").upper()
    if instancia not in ("PRIMERA", "SEGUNDA"):
        instancia = "PRIMERA"
    seccion = request.form.get("seccion", "INSUMOS").upper()
    if seccion not in ("DEMANDA", "INSUMOS", "RESPUESTAS"):
        seccion = "INSUMOS"

    if tipo not in _TIPOS_ARCHIVO:
        return jsonify({"error": f"Tipo inválido. Use: {list(_TIPOS_ARCHIVO)}"}), 400

    ext = os.path.splitext(archivo.filename)[1].lower()
    if ext not in _EXTENSIONES_OK:
        return jsonify({"error": f"Extensión no permitida. Use: {_EXTENSIONES_OK}"}), 400

    # Ruta: repositorio/PROCESO_X/ACCION_Y/Primera_Instancia/Tipo/
    repo      = current_app.config.get("REPOSITORIO_BASE", "repositorio")
    proc_cod  = accion.proceso.codigo if accion.proceso else f"P{accion.proceso_id}"
    inst_dir  = "Primera_Instancia" if instancia == "PRIMERA" else "Segunda_Instancia"
    tipo_dir  = _TIPO_CARPETA.get(tipo, "Anexos")
    carpeta   = os.path.join(repo, f"PROCESO_{proc_cod}", f"ACCION_{accion.codigo}", inst_dir, tipo_dir)
    os.makedirs(carpeta, exist_ok=True)

    nombre_limpio = archivo.filename.replace(" ", "_")
    ruta_completa = os.path.join(carpeta, nombre_limpio)
    archivo.save(ruta_completa)

    registro = ArchivoAccion(
        accion_id=accion_id,
        seccion=seccion,
        tipo=tipo,
        instancia=instancia,
        nombre_original=archivo.filename,
        ruta=ruta_completa,
        uploaded_by_id=current_user.id,
    )
    db.session.add(registro)
    db.session.flush()

    _registrar_evento(
        accion_id, "ARCHIVO_SUBIDO",
        f"Archivo '{archivo.filename}' ({tipo} — {instancia}) subido por {current_user.nombre_completo()}",
        current_user.id,
    )
    db.session.commit()
    return jsonify(registro.to_dict()), 201


@acciones_bp.route("/<int:accion_id>/archivos/<int:archivo_id>", methods=["DELETE"])
@login_required
def eliminar_archivo(accion_id, archivo_id):
    from app.models.archivo_accion import ArchivoAccion
    arch = db.get_or_404(ArchivoAccion, archivo_id)
    if arch.accion_id != accion_id:
        return jsonify({"error": "Archivo no pertenece a esta acción"}), 403
    # Eliminar fichero físico
    if os.path.isfile(arch.ruta):
        try:
            os.remove(arch.ruta)
        except OSError:
            pass
    db.session.delete(arch)
    db.session.commit()
    return jsonify({"mensaje": "Archivo eliminado"}), 200


# Servir archivo para descarga (como attachment)
@acciones_bp.route("/<int:accion_id>/archivos/<int:archivo_id>/descargar", methods=["GET"])
@login_required
def descargar_archivo_nuevo(accion_id, archivo_id):
    from app.models.archivo_accion import ArchivoAccion
    from flask import send_file
    arch = db.get_or_404(ArchivoAccion, archivo_id)
    if not os.path.isfile(arch.ruta):
        return jsonify({"error": "Archivo no encontrado en disco"}), 404
    return send_file(arch.ruta, as_attachment=True, download_name=arch.nombre_original)


# Servir archivo inline (para visor embebido)
@acciones_bp.route("/<int:accion_id>/archivos/<int:archivo_id>/ver", methods=["GET"])
@login_required
def ver_archivo_inline(accion_id, archivo_id):
    from app.models.archivo_accion import ArchivoAccion
    from flask import send_file
    arch = db.get_or_404(ArchivoAccion, archivo_id)
    if not os.path.isfile(arch.ruta):
        return jsonify({"error": "Archivo no encontrado en disco"}), 404
    return send_file(arch.ruta, as_attachment=False, download_name=arch.nombre_original)


# ════════════════════════════════════════════════════════════
#  NOTAS DE SECCIÓN (texto libre por tab e instancia)
# ════════════════════════════════════════════════════════════

@acciones_bp.route("/<int:accion_id>/notas", methods=["GET"])
@login_required
def listar_notas(accion_id):
    from app.models.nota_accion import NotaAccion
    db.get_or_404(AccionJudicial, accion_id)
    q = NotaAccion.query.filter_by(accion_id=accion_id)
    seccion   = request.args.get("seccion",   "").upper()
    instancia = request.args.get("instancia", "").upper()
    if seccion:
        q = q.filter(NotaAccion.seccion == seccion)
    if instancia:
        q = q.filter(NotaAccion.instancia == instancia)
    notas = q.all()
    # Si se filtra por seccion+instancia devolvemos el objeto directamente
    if seccion and instancia:
        return jsonify(notas[0].to_dict() if notas else {"contenido": ""}), 200
    return jsonify([n.to_dict() for n in notas]), 200


@acciones_bp.route("/<int:accion_id>/notas", methods=["PUT"])
@login_required
def guardar_nota(accion_id):
    from app.models.nota_accion import NotaAccion
    from datetime import datetime, timezone
    db.get_or_404(AccionJudicial, accion_id)
    data      = request.get_json(silent=True) or {}
    seccion   = data.get("seccion",   "").upper()
    instancia = data.get("instancia", "").upper()
    contenido = data.get("contenido", "")

    if seccion not in ("DEMANDA", "INSUMOS", "RESPUESTAS"):
        return jsonify({"error": "seccion inválida"}), 400
    if instancia not in ("PRIMERA", "SEGUNDA"):
        return jsonify({"error": "instancia inválida"}), 400

    nota = NotaAccion.query.filter_by(
        accion_id=accion_id, seccion=seccion, instancia=instancia
    ).first()

    if nota:
        nota.contenido     = contenido
        nota.updated_by_id = current_user.id
        nota.updated_at    = datetime.now(timezone.utc)
    else:
        nota = NotaAccion(
            accion_id=accion_id,
            seccion=seccion,
            instancia=instancia,
            contenido=contenido,
            updated_by_id=current_user.id,
            updated_at=datetime.now(timezone.utc),
        )
        db.session.add(nota)

    db.session.commit()
    return jsonify(nota.to_dict()), 200
