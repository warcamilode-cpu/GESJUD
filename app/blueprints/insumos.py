import os
from datetime import datetime, timezone

from flask import Blueprint, current_app, jsonify, request, send_file
from flask_login import current_user, login_required

from app import db
from app.models.insumo import EstadoInsumo, InsumoTecnico

insumos_bp = Blueprint("insumos", __name__)


@insumos_bp.route("/<int:insumo_id>/recibir", methods=["PUT"])
@login_required
def recibir_insumo(insumo_id):
    from app.models.accion import AccionJudicial, EtapaAccion
    from app.models.seguimiento import Seguimiento

    insumo = db.get_or_404(InsumoTecnico, insumo_id)
    insumo.estado         = EstadoInsumo.RECIBIDO_COMPLETO
    insumo.fecha_recepcion = datetime.now(timezone.utc).date()
    insumo.entregado_por  = current_user.nombre_completo()

    accion = insumo.accion
    pendientes = InsumoTecnico.query.filter(
        InsumoTecnico.accion_id == accion.id,
        InsumoTecnico.id != insumo_id,
        InsumoTecnico.estado == EstadoInsumo.SOLICITADO,
    ).count()

    if pendientes == 0 and accion.etapa == EtapaAccion.ESPERA_INSUMOS:
        accion.etapa = EtapaAccion.EN_RESPUESTA

    db.session.add(Seguimiento(
        accion_id=accion.id,
        tipo_evento="INSUMO_RECIBIDO",
        descripcion=f"Insumo recibido — entregado por {current_user.nombre_completo()}",
        usuario_id=current_user.id,
    ))
    db.session.commit()
    return jsonify(insumo.to_dict()), 200


@insumos_bp.route("/<int:insumo_id>/archivo", methods=["POST"])
@login_required
def subir_archivo_insumo(insumo_id):
    """Sube un archivo y lo asocia al insumo."""
    insumo = db.get_or_404(InsumoTecnico, insumo_id)
    if "archivo" not in request.files:
        return jsonify({"error": "No se envió ningún archivo"}), 400

    archivo = request.files["archivo"]
    ext = os.path.splitext(archivo.filename)[1].lower()
    if ext not in {".pdf", ".doc", ".docx", ".jpg", ".jpeg", ".png", ".xlsx"}:
        return jsonify({"error": "Extensión no permitida"}), 400

    # Ruta: repositorio/PROCESO_cod/ACCION_cod/Insumo_Tecnico/
    repo    = current_app.config.get("REPOSITORIO_BASE", "repositorio")
    accion  = insumo.accion
    proc_cod = accion.proceso.codigo if accion.proceso else f"P{accion.proceso_id}"
    carpeta  = os.path.join(repo, f"PROCESO_{proc_cod}", f"ACCION_{accion.codigo}", "Insumo_Tecnico")
    os.makedirs(carpeta, exist_ok=True)

    nombre = archivo.filename.replace(" ", "_")
    ruta   = os.path.join(carpeta, nombre)
    archivo.save(ruta)
    insumo.archivo = ruta
    db.session.commit()
    return jsonify({"mensaje": "Archivo guardado", "ruta": ruta}), 200


@insumos_bp.route("/<int:insumo_id>/descargar", methods=["GET"])
@login_required
def descargar_insumo(insumo_id):
    """Descarga el archivo adjunto del insumo."""
    insumo = db.get_or_404(InsumoTecnico, insumo_id)
    if not insumo.archivo or not os.path.isfile(insumo.archivo):
        return jsonify({"error": "Sin archivo adjunto"}), 404
    return send_file(insumo.archivo, as_attachment=True,
                     download_name=os.path.basename(insumo.archivo))
