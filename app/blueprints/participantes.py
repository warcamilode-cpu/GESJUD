import io

from flask import Blueprint, jsonify, request, send_file
from flask_login import login_required

from app import db
from app.models.participante import Participante

participantes_bp = Blueprint("participantes", __name__)

# ── Campos permitidos para crear / actualizar ─────────────
_CAMPOS_ESCRITURA = [
    "numero_inscripcion", "tipo_documento", "numero_documento",
    "nombres", "apellidos", "empleo", "nivel", "modalidad",
    "genero", "estado_proceso", "email", "telefono", "direccion",
]
_CAMPOS_REQUERIDOS = ["tipo_documento", "numero_documento", "nombres", "apellidos"]


def _buscar_existente(tipo_doc: str, num_doc: str, num_inscripcion: str | None) -> Participante | None:
    """
    Regla de unicidad:
    - Si se provee numero_inscripcion → clave = (inscripcion, numero_documento)
    - Si NO se provee                 → clave = (tipo_documento, numero_documento)
    Un mismo documento puede tener varias inscripciones distintas.
    """
    num_doc = str(num_doc).strip()
    if num_inscripcion:
        return Participante.query.filter_by(
            numero_inscripcion=str(num_inscripcion).strip(),
            numero_documento=num_doc,
        ).first()
    return Participante.query.filter_by(
        tipo_documento=tipo_doc,
        numero_documento=num_doc,
        numero_inscripcion=None,          # solo filas sin inscripción
    ).first()


# ════════════════════════════════════════════════════════════
#  LISTADO COMPLETO  (paginado + filtros)
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/", methods=["GET"])
@login_required
def listar_participantes():
    q         = request.args.get("q", "").strip()
    nivel     = request.args.get("nivel", "").strip()
    modalidad = request.args.get("modalidad", "").strip()
    estado    = request.args.get("estado", "").strip()
    genero    = request.args.get("genero", "").strip()
    page      = max(int(request.args.get("page", 1)), 1)
    per_page  = min(int(request.args.get("per_page", 50)), 200)

    query = Participante.query
    if q:
        like = f"%{q}%"
        query = query.filter(db.or_(
            Participante.numero_documento.ilike(like),
            Participante.nombres.ilike(like),
            Participante.apellidos.ilike(like),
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
                 .order_by(Participante.apellidos, Participante.nombres)
                 .offset((page - 1) * per_page).limit(per_page).all())

    return jsonify({
        "total":    total,
        "page":     page,
        "per_page": per_page,
        "pages":    max((total + per_page - 1) // per_page, 1),
        "items":    [p.to_dict() for p in registros],
    }), 200


# ════════════════════════════════════════════════════════════
#  BÚSQUEDA RÁPIDA  (para el selector en acciones judiciales)
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/buscar", methods=["GET"])
@login_required
def buscar_participante():
    q = request.args.get("q", "").strip()
    if len(q) < 2:
        return jsonify({"error": "Ingrese al menos 2 caracteres"}), 400

    resultados = Participante.query.filter(db.or_(
        Participante.numero_documento.ilike(f"%{q}%"),
        Participante.nombres.ilike(f"%{q}%"),
        Participante.apellidos.ilike(f"%{q}%"),
        Participante.numero_inscripcion.ilike(f"%{q}%"),
    )).limit(20).all()
    return jsonify([p.to_dict() for p in resultados]), 200


# ════════════════════════════════════════════════════════════
#  CREAR UNO
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/", methods=["POST"])
@login_required
def crear_participante():
    data = request.get_json(silent=True) or {}

    for campo in _CAMPOS_REQUERIDOS:
        if not data.get(campo):
            return jsonify({"error": f"Campo requerido: {campo}"}), 400

    existente = _buscar_existente(
        data["tipo_documento"],
        data["numero_documento"],
        data.get("numero_inscripcion"),
    )
    if existente:
        return jsonify({
            "error":        "Ya existe un registro con esa inscripción y documento",
            "participante": existente.to_dict(),
        }), 409

    p = Participante(**{c: data.get(c) or None for c in _CAMPOS_ESCRITURA})
    db.session.add(p)
    db.session.commit()
    return jsonify(p.to_dict()), 201


# ════════════════════════════════════════════════════════════
#  ACTUALIZAR UNO
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/<int:participante_id>", methods=["PUT"])
@login_required
def actualizar_participante(participante_id):
    p    = db.get_or_404(Participante, participante_id)
    data = request.get_json(silent=True) or {}
    for campo in _CAMPOS_ESCRITURA:
        if campo in data:
            setattr(p, campo, data[campo] or None)
    db.session.commit()
    return jsonify(p.to_dict()), 200


# ════════════════════════════════════════════════════════════
#  IMPORTACIÓN MASIVA  (JSON array)
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/importar", methods=["POST"])
@login_required
def importar_participantes():
    data = request.get_json(silent=True)
    if not data or not isinstance(data, dict):
        return jsonify({"error": "Body inválido. Enviar {registros:[...], actualizar_existentes:bool}"}), 400

    registros             = data.get("registros", [])
    actualizar_existentes = bool(data.get("actualizar_existentes", False))

    if not isinstance(registros, list) or not registros:
        return jsonify({"error": "El campo 'registros' debe ser una lista no vacía"}), 400

    creados = 0; actualizados = 0; omitidos = 0; errores = []

    for i, fila in enumerate(registros):
        try:
            tipo_doc  = str(fila.get("tipo_documento", "")).strip()
            num_doc   = str(fila.get("numero_documento", "")).strip()
            num_insc  = str(fila.get("numero_inscripcion", "")).strip() or None
            nombres   = str(fila.get("nombres", "")).strip()
            apellidos = str(fila.get("apellidos", "")).strip()

            if not tipo_doc or not num_doc:
                errores.append({"fila": i + 1, "error": "tipo_documento y numero_documento son obligatorios"})
                continue
            if not nombres or not apellidos:
                errores.append({"fila": i + 1, "error": "nombres y apellidos son obligatorios"})
                continue

            existente = _buscar_existente(tipo_doc, num_doc, num_insc)

            if existente:
                if actualizar_existentes:
                    for campo in _CAMPOS_ESCRITURA:
                        val = fila.get(campo)
                        setattr(existente, campo, str(val).strip() if val is not None and str(val).strip() else getattr(existente, campo))
                    actualizados += 1
                else:
                    omitidos += 1
            else:
                kwargs = {c: str(fila[c]).strip() if fila.get(c) else None for c in _CAMPOS_ESCRITURA}
                db.session.add(Participante(**kwargs))
                creados += 1

        except Exception as e:
            db.session.rollback()
            errores.append({"fila": i + 1, "error": str(e)})

    db.session.commit()

    partes = [f"{creados} creados", f"{actualizados} actualizados"]
    if omitidos:
        partes.append(f"{omitidos} omitidos (ya existen)")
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
#  IMPORTAR DESDE EXCEL
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/importar-excel", methods=["POST"])
@login_required
def importar_excel():
    if "archivo" not in request.files:
        return jsonify({"error": "No se envió ningún archivo"}), 400

    archivo               = request.files["archivo"]
    actualizar_existentes = request.form.get("actualizar_existentes", "false").lower() == "true"

    try:
        from openpyxl import load_workbook
        wb = load_workbook(filename=io.BytesIO(archivo.read()), read_only=True, data_only=True)
        ws = wb.active

        _COLS_EXCEL = [
            "numero_inscripcion", "tipo_documento", "numero_documento",
            "nombres", "apellidos", "empleo", "nivel", "modalidad",
            "genero", "estado_proceso", "email", "telefono", "direccion",
        ]

        # Leer encabezados de la primera fila para mapeo flexible
        raw_headers = [
            str(c.value).strip().lower()
                        .replace("nº ", "numero_")
                        .replace("n° ", "numero_")
                        .replace("*", "").strip()
                        .replace(" ", "_")
            if c.value else ""
            for c in next(ws.iter_rows(min_row=1, max_row=1))
        ]
        # Mapeo manual de encabezados del template a nombres internos
        _MAP = {
            "inscripcion":     "numero_inscripcion",
            "tipo_doc":        "tipo_documento",
            "numero_inscripcion": "numero_inscripcion",
            "tipo_documento":  "tipo_documento",
            "numero_documento": "numero_documento",
            "nombres":         "nombres",
            "apellidos":       "apellidos",
            "empleo":          "empleo",
            "nivel":           "nivel",
            "modalidad":       "modalidad",
            "genero":          "genero",
            "género":          "genero",
            "estado_en_el_proceso": "estado_proceso",
            "estado_proceso":  "estado_proceso",
            "email":           "email",
            "telefono":        "telefono",
            "teléfono":        "telefono",
            "direccion":       "direccion",
            "dirección":       "direccion",
        }
        headers = [_MAP.get(h, h) for h in raw_headers]

        registros = []
        for fila in ws.iter_rows(min_row=2, values_only=True):
            if not any(fila):
                continue
            registro = {}
            for idx, campo in enumerate(headers):
                if campo in _COLS_EXCEL and idx < len(fila):
                    val = fila[idx]
                    registro[campo] = str(val).strip() if val is not None else None
            if registro.get("numero_documento") or registro.get("nombres"):
                registros.append(registro)

    except Exception as e:
        return jsonify({"error": f"Error leyendo el archivo Excel: {e}"}), 400

    creados = 0; actualizados = 0; omitidos = 0; errores = []

    for i, fila in enumerate(registros):
        try:
            tipo_doc  = str(fila.get("tipo_documento") or "").strip()
            num_doc   = str(fila.get("numero_documento") or "").strip()
            num_insc  = str(fila.get("numero_inscripcion") or "").strip() or None
            nombres   = str(fila.get("nombres") or "").strip()
            apellidos = str(fila.get("apellidos") or "").strip()

            if not tipo_doc or not num_doc:
                errores.append({"fila": i + 2, "error": "tipo_documento y numero_documento son obligatorios"})
                continue
            if not nombres or not apellidos:
                errores.append({"fila": i + 2, "error": "nombres y apellidos son obligatorios"})
                continue

            existente = _buscar_existente(tipo_doc, num_doc, num_insc)

            if existente:
                if actualizar_existentes:
                    for campo in _COLS_EXCEL:
                        val = fila.get(campo)
                        if val:
                            setattr(existente, campo, val)
                    actualizados += 1
                else:
                    omitidos += 1
            else:
                kwargs = {c: fila.get(c) or None for c in _COLS_EXCEL}
                db.session.add(Participante(**kwargs))
                creados += 1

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
        ws.title = "Empleados"

        encabezados = [
            ("numero_inscripcion", "Nº Inscripción"),
            ("tipo_documento",     "Tipo Doc *"),
            ("numero_documento",   "Nº Documento *"),
            ("nombres",            "Nombres *"),
            ("apellidos",          "Apellidos *"),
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
            "INS-001", "CC", "12345678", "Juan", "Pérez",
            "Técnico Operativo", "Técnico", "Concurso de Méritos",
            "Masculino", "Inscrito", "juan@ejemplo.com", "3001234567", "Bogotá",
        ]
        for col, val in enumerate(ejemplo, start=1):
            celda = ws.cell(row=2, column=col, value=val)
            celda.font = Font(color="7a8fa6", italic=True, name="Calibri")

        # Fila de nota sobre múltiples inscripciones
        ws.cell(row=3, column=1, value="INS-002").font = Font(color="7a8fa6", italic=True, name="Calibri")
        ws.cell(row=3, column=2, value="CC").font = nota_font
        ws.cell(row=3, column=3, value="12345678").font = nota_font  # mismo documento
        ws.cell(row=3, column=4, value="Juan").font = nota_font
        ws.cell(row=3, column=5, value="Pérez").font = nota_font
        ws.cell(row=3, column=6, value="Profesional Universitario").font = nota_font
        ws.cell(row=3, column=7, value="Profesional").font = nota_font
        ws.cell(row=3, column=8, value="Encargo").font = nota_font
        ws.cell(row=3, column=9, value="Masculino").font = nota_font
        ws.cell(row=3, column=10, value="Inscrito").font = nota_font

        ws.freeze_panes = "A2"

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)

        return send_file(
            buf,
            mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            as_attachment=True,
            download_name="plantilla_empleados.xlsx",
        )
    except ImportError:
        return jsonify({"error": "openpyxl no instalado"}), 500


# ════════════════════════════════════════════════════════════
#  DETALLE e HISTORIAL
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/<int:participante_id>", methods=["GET"])
@login_required
def detalle_participante(participante_id):
    p = db.get_or_404(Participante, participante_id)
    return jsonify(p.to_dict()), 200


@participantes_bp.route("/<int:participante_id>/historial", methods=["GET"])
@login_required
def historial_participante(participante_id):
    p        = db.get_or_404(Participante, participante_id)
    acciones = p.acciones.all()
    historial = []
    for a in acciones:
        item          = a.to_dict()
        item["proceso"] = a.proceso.to_dict() if a.proceso else None
        historial.append(item)
    return jsonify({
        "participante":   p.to_dict(),
        "total_acciones": len(acciones),
        "historial":      historial,
    }), 200


# ════════════════════════════════════════════════════════════
#  FILTROS ÚNICOS  (para poblar los selects del frontend)
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/filtros", methods=["GET"])
@login_required
def filtros_disponibles():
    niveles     = db.session.query(Participante.nivel).filter(Participante.nivel.isnot(None)).distinct().all()
    modalidades = db.session.query(Participante.modalidad).filter(Participante.modalidad.isnot(None)).distinct().all()
    estados     = db.session.query(Participante.estado_proceso).filter(Participante.estado_proceso.isnot(None)).distinct().all()
    return jsonify({
        "niveles":     sorted([r[0] for r in niveles if r[0]]),
        "modalidades": sorted([r[0] for r in modalidades if r[0]]),
        "estados":     sorted([r[0] for r in estados if r[0]]),
    }), 200
