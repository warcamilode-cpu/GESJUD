from flask import Blueprint, jsonify, request
from flask_login import current_user, login_required

from app import db
from app.models.accion import AccionJudicial, EtapaAccion
from app.models.insumo import EstadoInsumo, InsumoTecnico
from app.models.usuario import RolGlobal, RolProceso, Usuario

usuarios_bp = Blueprint("usuarios", __name__)


@usuarios_bp.route("/", methods=["GET"])
@login_required
def listar_usuarios():
    usuarios = Usuario.query.filter_by(activo=True).all()
    return jsonify([u.to_dict() for u in usuarios]), 200


@usuarios_bp.route("/<int:usuario_id>", methods=["GET"])
@login_required
def detalle_usuario(usuario_id):
    usuario = db.get_or_404(Usuario, usuario_id)
    return jsonify(usuario.to_dict()), 200


@usuarios_bp.route("/", methods=["POST"])
@login_required
def crear_usuario():
    if current_user.rol_global != RolGlobal.ADMIN:
        return jsonify({"error": "Solo administradores pueden crear usuarios"}), 403

    data = request.get_json(silent=True) or {}
    campos_requeridos = ["nombres", "apellidos", "email", "username", "password"]
    for campo in campos_requeridos:
        if not data.get(campo):
            return jsonify({"error": f"Campo requerido: {campo}"}), 400

    if Usuario.query.filter_by(username=data["username"]).first():
        return jsonify({"error": "El username ya existe"}), 409
    if Usuario.query.filter_by(email=data["email"]).first():
        return jsonify({"error": "El email ya está registrado"}), 409

    usuario = Usuario(
        nombres=data["nombres"],
        apellidos=data["apellidos"],
        email=data["email"],
        username=data["username"],
        rol_global=RolGlobal(data.get("rol_global", RolGlobal.GESTOR.value)),
        cargo=data.get("cargo"),
        especialidad=data.get("especialidad"),
    )
    usuario.set_password(data["password"])
    db.session.add(usuario)
    db.session.commit()
    return jsonify(usuario.to_dict()), 201


@usuarios_bp.route("/<int:usuario_id>", methods=["PUT"])
@login_required
def actualizar_usuario(usuario_id):
    if current_user.rol_global != RolGlobal.ADMIN and current_user.id != usuario_id:
        return jsonify({"error": "Sin permisos"}), 403

    usuario = db.get_or_404(Usuario, usuario_id)
    data = request.get_json(silent=True) or {}

    for campo in ["nombres", "apellidos", "email", "cargo", "especialidad"]:
        if campo in data:
            setattr(usuario, campo, data[campo])

    if "rol_global" in data and current_user.rol_global == RolGlobal.ADMIN:
        usuario.rol_global = RolGlobal(data["rol_global"])
    if "activo" in data and current_user.rol_global == RolGlobal.ADMIN:
        usuario.activo = data["activo"]

    db.session.commit()
    return jsonify(usuario.to_dict()), 200


@usuarios_bp.route("/<int:usuario_id>/carga", methods=["GET"])
@login_required
def carga_trabajo(usuario_id):
    db.get_or_404(Usuario, usuario_id)
    etapas_activas = [
        EtapaAccion.REGISTRADO,        EtapaAccion.ESPERA_INSUMOS,
        EtapaAccion.EN_RESPUESTA,      EtapaAccion.RESPUESTA_ENVIADA,
        EtapaAccion.ESPERA_FALLO_PRIMERA, EtapaAccion.IMPUGNACION_RECIBIDA,
        EtapaAccion.EN_RESPUESTA_SEGUNDA, EtapaAccion.ESPERA_FALLO_SEGUNDA,
    ]
    acciones = AccionJudicial.query.filter(
        AccionJudicial.abogado_responsable_id == usuario_id,
        AccionJudicial.etapa.in_(etapas_activas),
    ).all()
    insumos = InsumoTecnico.query.filter(
        InsumoTecnico.responsable_id == usuario_id,
        InsumoTecnico.estado == EstadoInsumo.SOLICITADO,
    ).all()

    return jsonify({
        "usuario_id": usuario_id,
        "acciones_activas": len(acciones),
        "insumos_pendientes": len(insumos),
        "acciones": [a.to_dict() for a in acciones],
    }), 200


@usuarios_bp.route("/mi-bandeja", methods=["GET"])
@login_required
def mi_bandeja():
    etapas_activas = [
        EtapaAccion.REGISTRADO,        EtapaAccion.ESPERA_INSUMOS,
        EtapaAccion.EN_RESPUESTA,      EtapaAccion.RESPUESTA_ENVIADA,
        EtapaAccion.ESPERA_FALLO_PRIMERA, EtapaAccion.IMPUGNACION_RECIBIDA,
        EtapaAccion.EN_RESPUESTA_SEGUNDA, EtapaAccion.ESPERA_FALLO_SEGUNDA,
    ]
    acciones = AccionJudicial.query.filter(
        AccionJudicial.abogado_responsable_id == current_user.id,
        AccionJudicial.etapa.in_(etapas_activas),
    ).order_by(AccionJudicial.dias_restantes.asc()).all()

    insumos = InsumoTecnico.query.filter(
        InsumoTecnico.responsable_id == current_user.id,
        InsumoTecnico.estado == EstadoInsumo.SOLICITADO,
    ).all()

    return jsonify({
        "acciones": [a.to_dict() for a in acciones],
        "insumos_pendientes": [i.to_dict() for i in insumos],
    }), 200
