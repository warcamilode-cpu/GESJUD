import enum
from datetime import date, datetime, timezone

from workalendar.america import Colombia

from app import db

_cal = Colombia()


class TipoAccion(str, enum.Enum):
    TUTELA_PRIMERA = "TUTELA_PRIMERA"
    TUTELA_SEGUNDA = "TUTELA_SEGUNDA"
    IMPUGNACION = "IMPUGNACION"
    DESACATO = "DESACATO"
    OTROS = "OTROS"


class EtapaAccion(str, enum.Enum):
    REGISTRADO = "REGISTRADO"
    ESPERA_INSUMOS = "ESPERA_INSUMOS"
    EN_RESPUESTA = "EN_RESPUESTA"
    ENVIADO = "ENVIADO"
    CERRADO = "CERRADO"
    VENCIDO = "VENCIDO"
    EN_ESPERA_FALLO = "EN_ESPERA_FALLO"


class Semaforo(str, enum.Enum):
    VERDE = "VERDE"
    AMARILLO = "AMARILLO"
    ROJO = "ROJO"


def _calcular_dias_habiles(desde: date, hasta: date) -> int:
    if hasta < desde:
        return 0
    return _cal.get_working_days_delta(desde, hasta)


def _calcular_semaforo(dias: int) -> str:
    if dias > 5:
        return Semaforo.VERDE.value
    if dias >= 2:
        return Semaforo.AMARILLO.value
    return Semaforo.ROJO.value


class AccionJudicial(db.Model):
    __tablename__ = "acciones_judiciales"

    id = db.Column(db.Integer, primary_key=True)
    proceso_id = db.Column(db.Integer, db.ForeignKey("procesos.id"), nullable=False)
    codigo = db.Column(db.String(20), unique=True, nullable=False)
    tipo_accion = db.Column(db.Enum(TipoAccion), nullable=False)
    radicado = db.Column(db.String(50))
    juzgado = db.Column(db.String(200))
    tema = db.Column(db.String(200))
    etapa = db.Column(db.Enum(EtapaAccion), default=EtapaAccion.REGISTRADO, nullable=False)
    fecha_recepcion = db.Column(db.Date)
    fecha_vencimiento = db.Column(db.Date)
    dias_restantes = db.Column(db.Integer)
    semaforo = db.Column(db.Enum(Semaforo), default=Semaforo.VERDE)
    accion_padre_id = db.Column(db.Integer, db.ForeignKey("acciones_judiciales.id"))
    participante_id = db.Column(db.Integer, db.ForeignKey("participantes.id"))
    abogado_responsable_id = db.Column(db.Integer, db.ForeignKey("usuarios.id"))
    supervisor_id = db.Column(db.Integer, db.ForeignKey("usuarios.id"))
    registrado_por_id = db.Column(db.Integer, db.ForeignKey("usuarios.id"))
    archivo_auto = db.Column(db.String(500))
    archivo_tutela = db.Column(db.String(500))
    archivo_anexos = db.Column(db.String(500))
    observaciones = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc),
                           onupdate=lambda: datetime.now(timezone.utc))

    proceso = db.relationship("Proceso", back_populates="acciones")
    participante = db.relationship("Participante", back_populates="acciones")
    abogado_responsable = db.relationship("Usuario", foreign_keys=[abogado_responsable_id])
    supervisor = db.relationship("Usuario", foreign_keys=[supervisor_id])
    registrado_por = db.relationship("Usuario", foreign_keys=[registrado_por_id])
    accion_padre = db.relationship("AccionJudicial", remote_side=[id],
                                   foreign_keys=[accion_padre_id])
    insumos = db.relationship("InsumoTecnico", back_populates="accion", lazy="dynamic")
    respuestas = db.relationship("Respuesta", back_populates="accion", lazy="dynamic")
    seguimiento = db.relationship("Seguimiento", back_populates="accion",
                                  order_by="Seguimiento.fecha_evento", lazy="dynamic")

    def actualizar_semaforo(self):
        if self.fecha_vencimiento:
            hoy = date.today()
            self.dias_restantes = _calcular_dias_habiles(hoy, self.fecha_vencimiento)
            self.semaforo = _calcular_semaforo(self.dias_restantes)

    def to_dict(self):
        return {
            "id": self.id,
            "proceso_id": self.proceso_id,
            "codigo": self.codigo,
            "tipo_accion": self.tipo_accion.value,
            "radicado": self.radicado,
            "juzgado": self.juzgado,
            "tema": self.tema,
            "etapa": self.etapa.value,
            "fecha_recepcion": str(self.fecha_recepcion) if self.fecha_recepcion else None,
            "fecha_vencimiento": str(self.fecha_vencimiento) if self.fecha_vencimiento else None,
            "dias_restantes": self.dias_restantes,
            "semaforo": self.semaforo.value if self.semaforo else None,
            "accion_padre_id": self.accion_padre_id,
            "participante_id": self.participante_id,
            "participante": self.participante.to_dict() if self.participante else None,
            "abogado_responsable_id": self.abogado_responsable_id,
            "abogado_responsable": (self.abogado_responsable.to_dict()
                                    if self.abogado_responsable else None),
            "supervisor_id": self.supervisor_id,
            "supervisor": self.supervisor.to_dict() if self.supervisor else None,
            "registrado_por_id": self.registrado_por_id,
            "observaciones": self.observaciones,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
