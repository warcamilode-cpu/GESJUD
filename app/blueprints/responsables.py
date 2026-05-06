from flask import Blueprint, jsonify, request
from flask_login import login_required

from app import db
from app.models.responsable import Responsable

responsables_bp = Blueprint("responsables", __name__)


@responsables_bp.route("/", methods=["GET"])
@login_required
def listar_responsables():
    tipo = request.args.get("tipo", "").strip()  # ABOGADO | EQUIPO_TECNICO
    query = Responsable.query.filter_by(activo=True)
    if tipo:
        query = query.filter(
            db.or_(Responsable.tipo == tipo, Responsable.tipo == "AMBOS")
        )
    responsables = query.order_by(Responsable.nombre).all()
    return jsonify([r.to_dict() for r in responsables]), 200


@responsables_bp.route("/", methods=["POST"])
@login_required
def crear_responsable():
    data = request.get_json(silent=True) or {}
    if not data.get("nombre"):
        return jsonify({"error": "El nombre es requerido"}), 400

    r = Responsable(
        nombre=data["nombre"].strip(),
        cargo=data.get("cargo", "").strip() or None,
        tipo=data.get("tipo", "AMBOS"),
    )
    db.session.add(r)
    db.session.commit()
    return jsonify(r.to_dict()), 201


@responsables_bp.route("/<int:resp_id>", methods=["GET"])
@login_required
def detalle_responsable(resp_id):
    r = db.get_or_404(Responsable, resp_id)
    return jsonify(r.to_dict()), 200


@responsables_bp.route("/<int:resp_id>", methods=["PUT"])
@login_required
def actualizar_responsable(resp_id):
    r    = db.get_or_404(Responsable, resp_id)
    data = request.get_json(silent=True) or {}
    for campo in ["nombre", "cargo", "tipo"]:
        if campo in data:
            setattr(r, campo, data[campo])
    if "activo" in data:
        r.activo = bool(data["activo"])
    db.session.commit()
    return jsonify(r.to_dict()), 200


@responsables_bp.route("/<int:resp_id>", methods=["DELETE"])
@login_required
def eliminar_responsable(resp_id):
    from app.models.usuario import RolGlobal
    if current_user.rol_global != RolGlobal.ADMIN:
        return jsonify({"error": "Solo administradores"}), 403
    r = db.get_or_404(Responsable, resp_id)
    db.session.delete(r)
    db.session.commit()
    return jsonify({"mensaje": "Eliminado"}), 200
