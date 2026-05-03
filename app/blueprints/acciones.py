from datetime import datetime, timezone

from flask import Blueprint, jsonify, request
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
        TipoAccion.TUTELA_PRIMERA: "TUT1",
        TipoAccion.TUTELA_SEGUNDA: "TUT2",
        TipoAccion.IMPUGNACION: "IMP",
        TipoAccion.DESACATO: "DES",
        TipoAccion.OTROS: "OTR",
    }
    prefijo = prefijos.get(tipo, "ACC")
    anio = datetime.now().year
    total = AccionJudicial.query.filter_by(proceso_id=proceso_id).count() + 1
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
        AccionJudicial.semaforo.in_([Semaforo.ROJO, Semaforo.AMARILLO]),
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
    if "supervisor_id" in data:
        accion.supervisor_id = data["supervisor_id"]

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
    from app.models.insumo import InsumoTecnico, TipoInsumo

    accion = db.get_or_404(AccionJudicial, accion_id)
    data = request.get_json(silent=True) or {}

    if not data.get("tipo_insumo"):
        return jsonify({"error": "tipo_insumo es requerido"}), 400

    insumo = InsumoTecnico(
        accion_id=accion_id,
        tipo_insumo=TipoInsumo(data["tipo_insumo"]),
        otro_tipo=data.get("otro_tipo"),
        equipo_responsable=data.get("equipo_responsable"),
        responsable_id=data.get("responsable_id"),
        solicitado_por_id=current_user.id,
        fecha_solicitud=parse_fecha(data.get("fecha_solicitud")),
        fecha_limite=parse_fecha(data.get("fecha_limite")),
        observaciones=data.get("observaciones"),
    )
    db.session.add(insumo)

    if accion.etapa == EtapaAccion.REGISTRADO:
        accion.etapa = EtapaAccion.ESPERA_INSUMOS

    db.session.flush()
    _registrar_evento(
        accion_id,
        "INSUMO_SOLICITADO",
        f"Insumo tipo {insumo.tipo_insumo.value} solicitado por {current_user.nombre_completo()}",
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
    accion.etapa = EtapaAccion.ENVIADO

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
        supervisor_id=data.get("supervisor_id"),
        registrado_por_id=current_user.id,
        observaciones=data.get("observaciones"),
    )
    accion.actualizar_semaforo()
    db.session.add(accion)
    db.session.flush()

    _registrar_evento(
        accion.id,
        "REGISTRO",
        f"Acción registrada por {current_user.nombre_completo()}",
        current_user.id,
    )
    db.session.commit()
    return jsonify(accion.to_dict()), 201
