from flask import Blueprint, jsonify, request
from flask_login import current_user, login_required

from app import db
from app.models.respuesta import Respuesta
from app.models.seguimiento import Seguimiento

respuestas_bp = Blueprint("respuestas", __name__)


@respuestas_bp.route("/<int:respuesta_id>/aprobar", methods=["PUT"])
@login_required
def aprobar_respuesta(respuesta_id):
    from app.models.accion import EtapaAccion
    from app.models.usuario import RolGlobal

    respuesta = db.get_or_404(Respuesta, respuesta_id)
    respuesta.revisado_por_id = current_user.id

    data = request.get_json(silent=True) or {}
    if data.get("observaciones"):
        respuesta.observaciones = data["observaciones"]

    evento = Seguimiento(
        accion_id=respuesta.accion_id,
        tipo_evento="RESPUESTA_APROBADA",
        descripcion=f"Respuesta revisada y aprobada por {current_user.nombre_completo()}",
        usuario_id=current_user.id,
    )
    db.session.add(evento)
    db.session.commit()
    return jsonify(respuesta.to_dict()), 200
