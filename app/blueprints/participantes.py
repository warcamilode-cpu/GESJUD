import io
import json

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


# ════════════════════════════════════════════════════════════
#  LISTADO COMPLETO  (paginado + filtros)
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/", methods=["GET"])
@login_required
def listar_participantes():
    q          = request.args.get("q", "").strip()
    nivel      = request.args.get("nivel", "").strip()
    modalidad  = request.args.get("modalidad", "").strip()
    estado     = request.args.get("estado", "").strip()
    genero     = request.args.get("genero", "").strip()
    page       = max(int(request.args.get("page",  1)), 1)
    per_page   = min(int(request.args.get("per_page", 50)), 200)

    query = Participante.query

    if q:
        like = f"%{q}%"
        query = query.filter(
            db.or_(
                Participante.numero_documento.ilike(like),
                Participante.nombres.ilike(like),
                Participante.apellidos.ilike(like),
                Participante.numero_inscripcion.ilike(like),
                Participante.empleo.ilike(like),
            )
        )
    if nivel:
        query = query.filter(Participante.nivel.ilike(f"%{nivel}%"))
    if modalidad:
        query = query.filter(Participante.modalidad.ilike(f"%{modalidad}%"))
    if estado:
        query = query.filter(Participante.estado_proceso.ilike(f"%{estado}%"))
    if genero:
        query = query.filter(Participante.genero.ilike(f"%{genero}%"))

    total     = query.count()
    registros = query.order_by(Participante.apellidos, Participante.nombres) \
                     .offset((page - 1) * per_page).limit(per_page).all()

    return jsonify({
        "total":    total,
        "page":     page,
        "per_page": per_page,
        "pages":    (total + per_page - 1) // per_page,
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

    resultados = Participante.query.filter(
        db.or_(
            Participante.numero_documento.ilike(f"%{q}%"),
            Participante.nombres.ilike(f"%{q}%"),
            Participante.apellidos.ilike(f"%{q}%"),
            Participante.numero_inscripcion.ilike(f"%{q}%"),
        )
    ).limit(20).all()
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

    existente = Participante.query.filter_by(
        tipo_documento=data["tipo_documento"],
        numero_documento=data["numero_documento"],
    ).first()
    if existente:
        return jsonify({
            "error":        "El participante ya existe",
            "participante": existente.to_dict(),
        }), 409

    p = Participante(**{c: data.get(c) for c in _CAMPOS_ESCRITURA if data.get(c) is not None})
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
            setattr(p, campo, data[campo])

    db.session.commit()
    return jsonify(p.to_dict()), 200


# ════════════════════════════════════════════════════════════
#  IMPORTACIÓN MASIVA  (JSON array)
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/importar", methods=["POST"])
@login_required
def importar_participantes():
    """
    Acepta un JSON array de empleados.
    Retorna resumen: creados, actualizados, errores.
    Si 'actualizar_existentes' es True, sobrescribe registros duplicados.
    """
    data = request.get_json(silent=True)
    if not data or not isinstance(data, dict):
        return jsonify({"error": "Body inválido. Enviar {registros:[...], actualizar_existentes:bool}"}), 400

    registros           = data.get("registros", [])
    actualizar_existentes = data.get("actualizar_existentes", False)

    if not isinstance(registros, list) or not registros:
        return jsonify({"error": "El campo 'registros' debe ser una lista no vacía"}), 400

    creados = 0; actualizados = 0; errores = []

    for i, fila in enumerate(registros):
        try:
            if not fila.get("tipo_documento") or not fila.get("numero_documento"):
                errores.append({"fila": i + 1, "error": "tipo_documento y numero_documento son obligatorios"})
                continue
            if not fila.get("nombres") or not fila.get("apellidos"):
                errores.append({"fila": i + 1, "error": "nombres y apellidos son obligatorios"})
                continue

            existente = Participante.query.filter_by(
                tipo_documento=fila["tipo_documento"],
                numero_documento=str(fila["numero_documento"]),
            ).first()

            if existente:
                if actualizar_existentes:
                    for campo in _CAMPOS_ESCRITURA:
                        if campo in fila and fila[campo] is not None:
                            setattr(existente, campo, str(fila[campo]) if fila[campo] else None)
                    actualizados += 1
                # si no se actualiza, simplemente se omite (no es error)
            else:
                kwargs = {}
                for campo in _CAMPOS_ESCRITURA:
                    val = fila.get(campo)
                    kwargs[campo] = str(val) if val is not None else None
                db.session.add(Participante(**kwargs))
                creados += 1

        except Exception as e:
            errores.append({"fila": i + 1, "error": str(e)})

    db.session.commit()

    return jsonify({
        "mensaje":     f"Importación completada: {creados} creados, {actualizados} actualizados, {len(errores)} errores",
        "creados":     creados,
        "actualizados": actualizados,
        "errores":     errores,
    }), 200


# ════════════════════════════════════════════════════════════
#  PLANTILLA EXCEL  (para descargar y llenar)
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

        for col, (campo, titulo) in enumerate(encabezados, start=1):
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
#  IMPORTAR DESDE EXCEL  (multipart/form-data)
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/importar-excel", methods=["POST"])
@login_required
def importar_excel():
    if "archivo" not in request.files:
        return jsonify({"error": "No se envió ningún archivo"}), 400

    archivo             = request.files["archivo"]
    actualizar_existentes = request.form.get("actualizar_existentes", "false").lower() == "true"

    try:
        from openpyxl import load_workbook
        wb = load_workbook(filename=io.BytesIO(archivo.read()), read_only=True, data_only=True)
        ws = wb.active

        columnas_esperadas = [
            "numero_inscripcion", "tipo_documento", "numero_documento",
            "nombres", "apellidos", "empleo", "nivel", "modalidad",
            "genero", "estado_proceso", "email", "telefono", "direccion",
        ]

        # Leer encabezados de la primera fila
        encabezados = [str(c.value).strip().lower().replace(" ", "_").replace("*", "").strip()
                       if c.value else "" for c in next(ws.iter_rows(min_row=1, max_row=1))]

        registros = []
        for fila in ws.iter_rows(min_row=2, values_only=True):
            if not any(fila):
                continue
            registro = {}
            for idx, campo in enumerate(encabezados):
                if campo in columnas_esperadas and idx < len(fila):
                    val = fila[idx]
                    registro[campo] = str(val).strip() if val is not None else None
            if registro:
                registros.append(registro)

    except Exception as e:
        return jsonify({"error": f"Error leyendo el archivo Excel: {e}"}), 400

    # Reusar lógica de importar_participantes
    with db.session.begin_nested() if False else db.session.no_autoflush:
        pass  # dummy

    creados = 0; actualizados = 0; errores = []

    for i, fila in enumerate(registros):
        try:
            if not fila.get("tipo_documento") or not fila.get("numero_documento"):
                errores.append({"fila": i + 2, "error": "tipo_documento y numero_documento son obligatorios"})
                continue
            if not fila.get("nombres") or not fila.get("apellidos"):
                errores.append({"fila": i + 2, "error": "nombres y apellidos son obligatorios"})
                continue

            existente = Participante.query.filter_by(
                tipo_documento=fila["tipo_documento"],
                numero_documento=fila["numero_documento"],
            ).first()

            if existente:
                if actualizar_existentes:
                    for campo in _CAMPOS_ESCRITURA:
                        if campo in fila and fila[campo]:
                            setattr(existente, campo, fila[campo])
                    actualizados += 1
            else:
                db.session.add(Participante(**{c: fila.get(c) for c in _CAMPOS_ESCRITURA}))
                creados += 1
        except Exception as e:
            errores.append({"fila": i + 2, "error": str(e)})

    db.session.commit()

    return jsonify({
        "mensaje":      f"Importación completada: {creados} creados, {actualizados} actualizados, {len(errores)} errores",
        "creados":      creados,
        "actualizados": actualizados,
        "errores":      errores[:50],
    }), 200


# ════════════════════════════════════════════════════════════
#  HISTORIAL DE UN PARTICIPANTE  (en todos los procesos)
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/<int:participante_id>", methods=["GET"])
@login_required
def detalle_participante(participante_id):
    p = db.get_or_404(Participante, participante_id)
    return jsonify(p.to_dict()), 200


@participantes_bp.route("/<int:participante_id>/historial", methods=["GET"])
@login_required
def historial_participante(participante_id):
    p       = db.get_or_404(Participante, participante_id)
    acciones = p.acciones.all()

    historial = []
    for a in acciones:
        item         = a.to_dict()
        item["proceso"] = a.proceso.to_dict() if a.proceso else None
        historial.append(item)

    return jsonify({
        "participante":    p.to_dict(),
        "total_acciones":  len(acciones),
        "historial":       historial,
    }), 200


# ════════════════════════════════════════════════════════════
#  FILTROS ÚNICOS  (para poblar los selects de la UI)
# ════════════════════════════════════════════════════════════
@participantes_bp.route("/filtros", methods=["GET"])
@login_required
def filtros_disponibles():
    niveles    = db.session.query(Participante.nivel).filter(
                     Participante.nivel.isnot(None)).distinct().all()
    modalidades = db.session.query(Participante.modalidad).filter(
                     Participante.modalidad.isnot(None)).distinct().all()
    estados    = db.session.query(Participante.estado_proceso).filter(
                     Participante.estado_proceso.isnot(None)).distinct().all()

    return jsonify({
        "niveles":     sorted([r[0] for r in niveles if r[0]]),
        "modalidades": sorted([r[0] for r in modalidades if r[0]]),
        "estados":     sorted([r[0] for r in estados if r[0]]),
    }), 200
