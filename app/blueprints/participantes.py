import io
import re
import unicodedata

from flask import Blueprint, jsonify, request, send_file
from flask_login import current_user, login_required

from app import db
from app.models.participante import Participante
from app.models.proceso import Proceso


# ── Normalizar tipo de documento ──────────────────────────
_TIPO_DOC_MAP = {
    "cc": "CC", "cedula de ciudadania": "CC", "cedula ciudadania": "CC",
    "ce": "CE", "cedula de extranjeria": "CE",
    "ti": "TI", "tarjeta de identidad": "TI",
    "nit": "NIT",
    "pas": "PAS", "pasaporte": "PAS",
    "pep": "PEP",
}

def _normalizar_tipo_doc(valor: str) -> str:
    """Extrae el código del tipo de documento del texto completo."""
    if not valor:
        return "CC"
    v = str(valor).strip()
    # Buscar código entre paréntesis: "Cédula de ciudadanía (CC)" → "CC"
    m = re.search(r'\(([A-Z]+)\)', v.upper())
    if m:
        return m.group(1)
    # Normalizar acentos y buscar en el mapa
    sin_tildes = unicodedata.normalize('NFD', v.lower())
    sin_tildes = ''.join(c for c in sin_tildes if unicodedata.category(c) != 'Mn')
    for clave, codigo in _TIPO_DOC_MAP.items():
        if clave in sin_tildes:
            return codigo
    # Si ya es un código corto válido, devolverlo en mayúsculas
    upper = v.upper()
    if upper in ("CC", "CE", "TI", "NIT", "PAS", "PEP"):
        return upper
    return v.upper()[:5]  # fallback

def _quitar_tildes(texto: str) -> str:
    """Elimina acentos/tildes de un string."""
    nfkd = unicodedata.normalize('NFD', texto)
    return ''.join(c for c in nfkd if unicodedata.category(c) != 'Mn')

participantes_bp = Blueprint("participantes", __name__)

# ── Campos para escritura ─────────────────────────────────
_CAMPOS = [
    "numero_inscripcion", "tipo_documento", "numero_documento",
    "nombre_completo", "empleo", "nivel", "modalidad",
    "genero", "estado_proceso", "email", "telefono", "direccion",
]
_REQUERIDOS = ["proceso_id", "tipo_documento", "numero_documento", "nombre_completo"]


def _buscar_existente(proceso_id: int, tipo_doc: str, num_doc: str,
                      num_insc: str | None) -> "Participante | None":
    """
    Regla de unicidad:
    - Con inscripción → clave = (proceso_id, numero_inscripcion, numero_documento)
    - Sin inscripción → clave = (proceso_id, tipo_documento, numero_documento)
    Un mismo aspirante puede tener varias inscripciones distintas en el mismo proceso.
    """
    if num_insc:
        return Participante.query.filter_by(
            proceso_id=proceso_id,
            numero_inscripcion=num_insc,
            numero_documento=num_doc,
        ).first()
    return Participante.query.filter_by(
        proceso_id=proceso_id,
        tipo_documento=tipo_doc,
        numero_documento=num_doc,
        numero_inscripcion=None,
    ).first()


def _get_proceso_or_404(proceso_id):
    return db.get_or_404(Proceso, proceso_id)


# ════════════════════════════════════════════════════════════
#  LISTADO  (paginado + filtros, REQUIERE proceso_id)
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/", methods=["GET"])
@login_required
def listar_participantes():
    proceso_id = request.args.get("proceso_id", type=int)
    if not proceso_id:
        return jsonify({"error": "Se requiere proceso_id"}), 400

    q         = request.args.get("q",         "").strip()
    nivel     = request.args.get("nivel",     "").strip()
    modalidad = request.args.get("modalidad", "").strip()
    estado    = request.args.get("estado",    "").strip()
    genero    = request.args.get("genero",    "").strip()
    page      = max(int(request.args.get("page",     1)), 1)
    per_page  = min(int(request.args.get("per_page", 50)), 200)

    query = Participante.query.filter_by(proceso_id=proceso_id)

    if q:
        like = f"%{q}%"
        query = query.filter(db.or_(
            Participante.numero_documento.ilike(like),
            Participante.nombre_completo.ilike(like),
            Participante.numero_inscripcion.ilike(like),
            Participante.empleo.ilike(like),
        ))
    if nivel:
        query = query.filter(Participante.nivel.ilike(f"%{nivel}%"))
    if modalidad:
        query = query.filter(Participante.modalidad.ilike(f"%{modalidad}%"))
    if estado:
        query = query.filter(Participante.estado_proceso.ilike(f"%{estado}%"))
    if genero:
        query = query.filter(Participante.genero.ilike(f"%{genero}%"))

    total     = query.count()
    registros = (query
                 .order_by(Participante.nombre_completo)
                 .offset((page - 1) * per_page).limit(per_page).all())

    return jsonify({
        "total":    total,
        "page":     page,
        "per_page": per_page,
        "pages":    max((total + per_page - 1) // per_page, 1),
        "items":    [p.to_dict() for p in registros],
    }), 200


# ════════════════════════════════════════════════════════════
#  BÚSQUEDA RÁPIDA  (para vincular accionante en acciones)
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/buscar", methods=["GET"])
@login_required
def buscar_participante():
    q          = request.args.get("q", "").strip()
    proceso_id = request.args.get("proceso_id", type=int)

    if len(q) < 2:
        return jsonify({"error": "Ingrese al menos 2 caracteres"}), 400

    query = Participante.query.filter(db.or_(
        Participante.numero_documento.ilike(f"%{q}%"),
        Participante.nombre_completo.ilike(f"%{q}%"),
        Participante.numero_inscripcion.ilike(f"%{q}%"),
    ))
    if proceso_id:
        query = query.filter_by(proceso_id=proceso_id)

    resultados = query.limit(20).all()
    return jsonify([p.to_dict() for p in resultados]), 200


# ════════════════════════════════════════════════════════════
#  DETALLE E HISTORIAL
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/<int:participante_id>", methods=["GET"])
@login_required
def detalle_participante(participante_id):
    p = db.get_or_404(Participante, participante_id)
    return jsonify(p.to_dict()), 200


@participantes_bp.route("/<int:participante_id>", methods=["DELETE"])
@login_required
def eliminar_participante(participante_id):
    from app.models.usuario import RolGlobal
    if current_user.rol_global != RolGlobal.ADMIN:
        return jsonify({"error": "Solo administradores pueden eliminar aspirantes"}), 403
    p = db.get_or_404(Participante, participante_id)
    db.session.delete(p)
    db.session.commit()
    return jsonify({"mensaje": "Aspirante eliminado"}), 200


@participantes_bp.route("/eliminar-proceso/<int:proceso_id>", methods=["DELETE"])
@login_required
def eliminar_todos_proceso(proceso_id):
    """Elimina TODOS los aspirantes de un proceso (solo admin)."""
    from app.models.usuario import RolGlobal
    if current_user.rol_global != RolGlobal.ADMIN:
        return jsonify({"error": "Solo administradores pueden eliminar aspirantes"}), 403
    total = Participante.query.filter_by(proceso_id=proceso_id).delete()
    db.session.commit()
    return jsonify({"mensaje": f"{total} aspirantes eliminados del proceso"}), 200


@participantes_bp.route("/<int:participante_id>/historial", methods=["GET"])
@login_required
def historial_participante(participante_id):
    p        = db.get_or_404(Participante, participante_id)
    acciones = p.acciones.all()
    historial = []
    for a in acciones:
        item = a.to_dict()
        item["proceso"] = a.proceso.to_dict() if a.proceso else None
        historial.append(item)
    return jsonify({
        "participante":   p.to_dict(),
        "total_acciones": len(acciones),
        "historial":      historial,
    }), 200


# ════════════════════════════════════════════════════════════
#  ACTUALIZAR UNO
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/<int:participante_id>", methods=["PUT"])
@login_required
def actualizar_participante(participante_id):
    p    = db.get_or_404(Participante, participante_id)
    data = request.get_json(silent=True) or {}
    for campo in _CAMPOS:
        if campo in data:
            setattr(p, campo, data[campo] or None)
    db.session.commit()
    return jsonify(p.to_dict()), 200


# ════════════════════════════════════════════════════════════
#  IMPORTACIÓN MASIVA JSON  (atada a un proceso)
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/importar", methods=["POST"])
@login_required
def importar_participantes():
    data = request.get_json(silent=True)
    if not data or not isinstance(data, dict):
        return jsonify({"error": "Body inválido"}), 400

    proceso_id            = data.get("proceso_id")
    registros             = data.get("registros", [])
    actualizar_existentes = bool(data.get("actualizar_existentes", False))

    if not proceso_id:
        return jsonify({"error": "proceso_id es requerido"}), 400
    _get_proceso_or_404(proceso_id)

    if not isinstance(registros, list) or not registros:
        return jsonify({"error": "El campo 'registros' debe ser una lista no vacía"}), 400

    creados = 0; actualizados = 0; omitidos = 0; errores = []

    for i, fila in enumerate(registros):
        try:
            tipo_doc        = str(fila.get("tipo_documento", "")).strip()
            num_doc         = str(fila.get("numero_documento", "")).strip()
            num_insc        = str(fila.get("numero_inscripcion", "")).strip() or None
            nombre_completo = str(fila.get("nombre_completo", "")).strip()

            if not tipo_doc or not num_doc:
                errores.append({"fila": i + 1, "error": "tipo_documento y numero_documento son obligatorios"})
                continue
            if not nombre_completo:
                errores.append({"fila": i + 1, "error": "nombre_completo es obligatorio"})
                continue

            existente = _buscar_existente(proceso_id, tipo_doc, num_doc, num_insc)

            if existente:
                if actualizar_existentes:
                    for campo in _CAMPOS:
                        val = fila.get(campo)
                        if val is not None and str(val).strip():
                            setattr(existente, campo, str(val).strip())
                    actualizados += 1
                else:
                    omitidos += 1
            else:
                kwargs = {"proceso_id": proceso_id}
                for campo in _CAMPOS:
                    val = fila.get(campo)
                    kwargs[campo] = str(val).strip() if val else None
                db.session.add(Participante(**kwargs))
                creados += 1

        except Exception as e:
            db.session.rollback()
            errores.append({"fila": i + 1, "error": str(e)})

    db.session.commit()
    partes = [f"{creados} creados", f"{actualizados} actualizados"]
    if omitidos:
        partes.append(f"{omitidos} omitidos")
    if errores:
        partes.append(f"{len(errores)} errores")

    return jsonify({
        "mensaje":      f"Importación completada: {', '.join(partes)}",
        "creados":      creados,
        "actualizados": actualizados,
        "omitidos":     omitidos,
        "errores":      errores,
    }), 200


# ════════════════════════════════════════════════════════════
#  IMPORTAR DESDE EXCEL  (atada a un proceso)
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/importar-excel", methods=["POST"])
@login_required
def importar_excel():
    if "archivo" not in request.files:
        return jsonify({"error": "No se envió ningún archivo"}), 400

    proceso_id            = request.form.get("proceso_id", type=int)
    actualizar_existentes = request.form.get("actualizar_existentes", "false").lower() == "true"

    if not proceso_id:
        return jsonify({"error": "proceso_id es requerido"}), 400
    _get_proceso_or_404(proceso_id)

    archivo = request.files["archivo"]

    try:
        from openpyxl import load_workbook
        wb = load_workbook(filename=io.BytesIO(archivo.read()), read_only=True, data_only=True)
        ws = wb.active

        _COLS_EXCEL = [
            "numero_inscripcion", "tipo_documento", "numero_documento",
            "nombre_completo", "empleo", "nivel", "modalidad",
            "genero", "estado_proceso", "email", "telefono", "direccion",
        ]
        # Mapeo normalizado (sin tildes) → campo interno
        _MAP = {
            "numero_inscripcion":   "numero_inscripcion",
            "inscripcion":          "numero_inscripcion",
            "n_inscripcion":        "numero_inscripcion",
            "tipo_doc":             "tipo_documento",
            "tipo_documento":       "tipo_documento",
            "numero_documento":     "numero_documento",
            "n_documento":          "numero_documento",
            "nombre_completo":      "nombre_completo",
            "nombre":               "nombre_completo",
            "empleo":               "empleo",
            "nivel":                "nivel",
            "modalidad":            "modalidad",
            "genero":               "genero",
            "estado_en_el_proceso": "estado_proceso",
            "estado_proceso":       "estado_proceso",
            "email":                "email",
            "telefono":             "telefono",
            "direccion":            "direccion",
        }

        def _procesar_header(val):
            if not val:
                return ""
            # Quitar tildes antes de mapear
            s = _quitar_tildes(str(val)).strip().lower()
            s = s.replace("nº ", "numero_").replace("n° ", "numero_").replace("n. ", "numero_")
            s = s.replace("*", "").strip().replace(" ", "_")
            return s

        raw_headers = [_procesar_header(c.value)
                       for c in next(ws.iter_rows(min_row=1, max_row=1))]
        headers = [_MAP.get(h, h) for h in raw_headers]

        registros = []
        for fila in ws.iter_rows(min_row=2, values_only=True):
            if not any(fila):
                continue
            reg = {}
            for idx, campo in enumerate(headers):
                if campo in _COLS_EXCEL and idx < len(fila):
                    val = fila[idx]
                    if val is not None:
                        reg[campo] = str(int(val)) if isinstance(val, float) and val == int(val) \
                                     else str(val).strip()
                    else:
                        reg[campo] = None
            if reg.get("numero_documento") or reg.get("nombre_completo"):
                registros.append(reg)

    except Exception as e:
        return jsonify({"error": f"Error leyendo Excel: {e}"}), 400

    creados = 0; actualizados = 0; omitidos = 0; errores = []

    for i, fila in enumerate(registros):
        try:
            # Normalizar tipo de documento
            tipo_doc_raw    = str(fila.get("tipo_documento") or "").strip()
            tipo_doc        = _normalizar_tipo_doc(tipo_doc_raw)
            num_doc         = str(fila.get("numero_documento") or "").strip().split(".")[0]  # quita decimal si es int
            num_insc_raw    = fila.get("numero_inscripcion")
            num_insc        = str(int(float(num_insc_raw))) if num_insc_raw else None
            nombre_completo = str(fila.get("nombre_completo") or "").strip()

            if not tipo_doc or not num_doc:
                errores.append({"fila": i + 2, "error": "tipo_documento y numero_documento son obligatorios"})
                continue
            if not nombre_completo:
                errores.append({"fila": i + 2, "error": "nombre_completo es obligatorio"})
                continue

            existente = _buscar_existente(proceso_id, tipo_doc, num_doc, num_insc)

            if existente:
                if actualizar_existentes:
                    existente.tipo_documento = tipo_doc
                    for campo in _COLS_EXCEL:
                        if campo in ("tipo_documento", "numero_documento", "numero_inscripcion"):
                            continue
                        val = fila.get(campo)
                        if val:
                            setattr(existente, campo, str(val).strip())
                    actualizados += 1
                else:
                    omitidos += 1
            else:
                kwargs = {
                    "proceso_id":       proceso_id,
                    "tipo_documento":   tipo_doc,
                    "numero_documento": num_doc,
                    "numero_inscripcion": num_insc,
                    "nombre_completo":  nombre_completo,
                    "empleo":    str(fila.get("empleo")  or "").strip() or None,
                    "nivel":     str(fila.get("nivel")   or "").strip() or None,
                    "modalidad": str(fila.get("modalidad") or "").strip() or None,
                    "genero":    str(fila.get("genero")  or "").strip() or None,
                    "estado_proceso": str(fila.get("estado_proceso") or "").strip() or None,
                    "email":     str(fila.get("email")   or "").strip() or None,
                    "telefono":  str(fila.get("telefono") or "").strip() or None,
                    "direccion": str(fila.get("direccion") or "").strip() or None,
                }
                db.session.add(Participante(**kwargs))
                creados += 1

            # Commit en lotes para mejorar rendimiento
            if (creados + actualizados) % 500 == 0:
                db.session.flush()

        except Exception as e:
            db.session.rollback()
            errores.append({"fila": i + 2, "error": str(e)})

    db.session.commit()
    partes = [f"{creados} creados", f"{actualizados} actualizados"]
    if omitidos:
        partes.append(f"{omitidos} omitidos")
    if errores:
        partes.append(f"{len(errores)} errores")

    return jsonify({
        "mensaje":      f"Importación completada: {', '.join(partes)}",
        "creados":      creados,
        "actualizados": actualizados,
        "omitidos":     omitidos,
        "errores":      errores[:50],
    }), 200


# ════════════════════════════════════════════════════════════
#  PLANTILLA EXCEL
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/plantilla", methods=["GET"])
@login_required
def descargar_plantilla():
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Alignment, Font, PatternFill

        wb = Workbook()
        ws = wb.active
        ws.title = "Aspirantes"

        encabezados = [
            ("numero_inscripcion", "Nº Inscripción"),
            ("tipo_documento",     "Tipo Doc *"),
            ("numero_documento",   "Nº Documento *"),
            ("nombre_completo",    "Nombre Completo *"),
            ("empleo",             "Empleo"),
            ("nivel",              "Nivel"),
            ("modalidad",          "Modalidad"),
            ("genero",             "Género"),
            ("estado_proceso",     "Estado en el Proceso"),
            ("email",              "Email"),
            ("telefono",           "Teléfono"),
            ("direccion",          "Dirección"),
        ]

        header_fill = PatternFill("solid", fgColor="1a2333")
        header_font = Font(bold=True, color="c9923a", name="Calibri")
        nota_font   = Font(color="555555", italic=True, size=9, name="Calibri")

        for col, (_, titulo) in enumerate(encabezados, start=1):
            celda = ws.cell(row=1, column=col, value=titulo)
            celda.fill = header_fill
            celda.font = header_font
            celda.alignment = Alignment(horizontal="center")
            ws.column_dimensions[celda.column_letter].width = max(len(titulo) + 4, 18)

        # Fila de ejemplo
        ejemplo = [
            "INS-001", "CC", "12345678", "Juan Pérez García",
            "Técnico Operativo", "Técnico", "Concurso de Méritos",
            "Masculino", "Inscrito", "juan.perez@ejemplo.com", "3001234567", "Bogotá",
        ]
        for col, val in enumerate(ejemplo, start=1):
            celda = ws.cell(row=2, column=col, value=val)
            celda.font = Font(color="7a8fa6", italic=True, name="Calibri")

        ws.freeze_panes = "A2"
        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)

        return send_file(
            buf,
            mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            as_attachment=True,
            download_name="plantilla_aspirantes.xlsx",
        )
    except ImportError:
        return jsonify({"error": "openpyxl no instalado"}), 500


# ════════════════════════════════════════════════════════════
#  FILTROS ÚNICOS (para poblar selects)
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/filtros", methods=["GET"])
@login_required
def filtros_disponibles():
    proceso_id = request.args.get("proceso_id", type=int)
    query_base = Participante.query
    if proceso_id:
        query_base = query_base.filter_by(proceso_id=proceso_id)

    niveles    = query_base.with_entities(Participante.nivel).filter(
                     Participante.nivel.isnot(None)).distinct().all()
    modalidades = query_base.with_entities(Participante.modalidad).filter(
                     Participante.modalidad.isnot(None)).distinct().all()
    estados    = query_base.with_entities(Participante.estado_proceso).filter(
                     Participante.estado_proceso.isnot(None)).distinct().all()

    return jsonify({
        "niveles":     sorted([r[0] for r in niveles    if r[0]]),
        "modalidades": sorted([r[0] for r in modalidades if r[0]]),
        "estados":     sorted([r[0] for r in estados    if r[0]]),
    }), 200
