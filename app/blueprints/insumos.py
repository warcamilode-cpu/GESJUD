from datetime import datetime, timezone

from flask import Blueprint, jsonify, request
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
    insumo.estado = EstadoInsumo.RECIBIDO_COMPLETO
    insumo.fecha_recepcion = datetime.now(timezone.utc).date()
    insumo.entregado_por = current_user.nombre_completo()

    accion = insumo.accion
    insumos_pendientes = InsumoTecnico.query.filter(
        InsumoTecnico.accion_id == accion.id,
        InsumoTecnico.id != insumo_id,
        InsumoTecnico.estado == EstadoInsumo.SOLICITADO,
    ).count()

    if insumos_pendientes == 0 and accion.etapa == EtapaAccion.ESPERA_INSUMOS:
        accion.etapa = EtapaAccion.EN_RESPUESTA

    evento = Seguimiento(
        accion_id=accion.id,
        tipo_evento="INSUMO_RECIBIDO",
        descripcion=f"Insumo recibido — entregado por {current_user.nombre_completo()}",
        usuario_id=current_user.id,
    )
    db.session.add(evento)
    db.session.commit()
    return jsonify(insumo.to_dict()), 200


@insumos_bp.route("/<int:insumo_id>/responsable", methods=["PUT"])
@login_required
def cambiar_responsable(insumo_id):
    insumo = db.get_or_404(InsumoTecnico, insumo_id)
    data = request.get_json(silent=True) or {}

    if "responsable_id" in data:
        insumo.responsable_id = data["responsable_id"]
    if "equipo_responsable" in data:
        insumo.equipo_responsable = data["equipo_responsable"]

    db.session.commit()
    return jsonify(insumo.to_dict()), 200
