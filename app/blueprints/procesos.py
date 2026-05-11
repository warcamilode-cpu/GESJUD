from datetime import datetime, timezone

from flask import Blueprint, jsonify, request
from flask_login import current_user, login_required

from app import db
from app.blueprints.utils import parse_fecha
from app.models.proceso import EstadoProceso, Proceso, TipoProceso
from app.models.usuario import ProcesoUsuario, RolGlobal, RolProceso, Usuario

procesos_bp = Blueprint("procesos", __name__)


@procesos_bp.route("/", methods=["GET"])
@login_required
def listar_procesos():
    if current_user.rol_global == RolGlobal.ADMIN:
        procesos = Proceso.query.all()
    else:
        ids = [pu.proceso_id for pu in
               current_user.procesos_asignados.filter_by(activo=True).all()]
        procesos = Proceso.query.filter(Proceso.id.in_(ids)).all()
    return jsonify([p.to_dict() for p in procesos]), 200


@procesos_bp.route("/<int:proceso_id>", methods=["GET"])
@login_required
def detalle_proceso(proceso_id):
    proceso = db.get_or_404(Proceso, proceso_id)
    return jsonify(proceso.to_dict()), 200


@procesos_bp.route("/", methods=["POST"])
@login_required
def crear_proceso():
    if current_user.rol_global != RolGlobal.ADMIN:
        return jsonify({"error": "Solo administradores pueden crear procesos"}), 403

    data = request.get_json(silent=True) or {}
    campos_requeridos = ["codigo", "nombre", "tipo_proceso", "entidad"]
    for campo in campos_requeridos:
        if not data.get(campo):
            return jsonify({"error": f"Campo requerido: {campo}"}), 400

    if Proceso.query.filter_by(codigo=data["codigo"]).first():
        return jsonify({"error": "El código de proceso ya existe"}), 409

    proceso = Proceso(
        codigo=data["codigo"].upper(),
        nombre=data["nombre"],
        tipo_proceso=TipoProceso(data["tipo_proceso"]),
        entidad=data["entidad"],
        descripcion=data.get("descripcion"),
        fecha_inicio=parse_fecha(data.get("fecha_inicio")),
        fecha_cierre=parse_fecha(data.get("fecha_cierre")),
        estado=EstadoProceso(data.get("estado", EstadoProceso.ACTIVO.value)),
        created_by=current_user.id,
    )
    db.session.add(proceso)
    db.session.commit()
    return jsonify(proceso.to_dict()), 201


@procesos_bp.route("/<int:proceso_id>", methods=["PUT"])
@login_required
def actualizar_proceso(proceso_id):
    proceso = db.get_or_404(Proceso, proceso_id)
    data = request.get_json(silent=True) or {}

    for campo in ["codigo", "nombre", "descripcion", "entidad"]:
        if campo in data and data[campo]:
            setattr(proceso, campo, data[campo].upper() if campo == "codigo" else data[campo])
    for campo in ["fecha_inicio", "fecha_cierre"]:
        if campo in data:
            setattr(proceso, campo, parse_fecha(data[campo]))

    if "estado" in data:
        proceso.estado = EstadoProceso(data["estado"])
    if "tipo_proceso" in data:
        proceso.tipo_proceso = TipoProceso(data["tipo_proceso"])

    proceso.updated_at = datetime.now(timezone.utc)
    db.session.commit()
    return jsonify(proceso.to_dict()), 200


@procesos_bp.route("/<int:proceso_id>/usuarios", methods=["GET"])
@login_required
def usuarios_del_proceso(proceso_id):
    db.get_or_404(Proceso, proceso_id)
    asignaciones = ProcesoUsuario.query.filter_by(proceso_id=proceso_id, activo=True).all()
    return jsonify([a.to_dict() for a in asignaciones]), 200


@procesos_bp.route("/<int:proceso_id>/usuarios", methods=["POST"])
@login_required
def asignar_usuario(proceso_id):
    if current_user.rol_global not in [RolGlobal.ADMIN, RolGlobal.GESTOR]:
        return jsonify({"error": "Sin permisos para asignar usuarios"}), 403

    db.get_or_404(Proceso, proceso_id)
    data = request.get_json(silent=True) or {}

    usuario_id = data.get("usuario_id")
    rol = data.get("rol_proceso")
    if not usuario_id or not rol:
        return jsonify({"error": "usuario_id y rol_proceso son requeridos"}), 400

    db.get_or_404(Usuario, usuario_id)

    existente = ProcesoUsuario.query.filter_by(
        proceso_id=proceso_id, usuario_id=usuario_id, activo=True
    ).first()
    if existente:
        return jsonify({"error": "El usuario ya está asignado a este proceso"}), 409

    asignacion = ProcesoUsuario(
        proceso_id=proceso_id,
        usuario_id=usuario_id,
        rol_proceso=RolProceso(rol),
    )
    db.session.add(asignacion)
    db.session.commit()
    return jsonify(asignacion.to_dict()), 201


@procesos_bp.route("/<int:proceso_id>/estadisticas", methods=["GET"])
@login_required
def estadisticas_proceso(proceso_id):
    from app.models.accion import AccionJudicial, EtapaAccion, Semaforo

    db.get_or_404(Proceso, proceso_id)
    acciones = AccionJudicial.query.filter_by(proceso_id=proceso_id).all()
    total = len(acciones)

    por_etapa = {}
    por_semaforo = {"VERDE": 0, "AZUL": 0, "AMARILLO": 0, "ROJO": 0, "GRIS": 0}
    for a in acciones:
        etapa = a.etapa.value
        por_etapa[etapa] = por_etapa.get(etapa, 0) + 1
        if a.semaforo:
            key = a.semaforo.value
            por_semaforo[key] = por_semaforo.get(key, 0) + 1

    return jsonify({
        "proceso_id": proceso_id,
        "total_acciones": total,
        "por_etapa": por_etapa,
        "por_semaforo": por_semaforo,
    }), 200
