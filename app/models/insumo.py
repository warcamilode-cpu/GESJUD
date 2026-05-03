import enum
from datetime import datetime, timezone

from app import db


class TipoInsumo(str, enum.Enum):
    EDUCACION = "EDUCACION"
    EXPERIENCIA = "EXPERIENCIA"
    EDUCACION_EXPERIENCIA = "EDUCACION_EXPERIENCIA"
    LICENCIA_CONDUCCION = "LICENCIA_CONDUCCION"
    CONDICIONES_PARTICIPACION = "CONDICIONES_PARTICIPACION"
    OTROS = "OTROS"


class EstadoInsumo(str, enum.Enum):
    SOLICITADO = "SOLICITADO"
    RECIBIDO = "RECIBIDO"
    RECIBIDO_COMPLETO = "RECIBIDO_COMPLETO"
    PENDIENTE = "PENDIENTE"
    RECHAZADO = "RECHAZADO"


class InsumoTecnico(db.Model):
    __tablename__ = "insumos_tecnicos"

    id = db.Column(db.Integer, primary_key=True)
    accion_id = db.Column(db.Integer, db.ForeignKey("acciones_judiciales.id"), nullable=False)
    tipo_insumo = db.Column(db.Enum(TipoInsumo), nullable=False)
    otro_tipo = db.Column(db.String(200))
    equipo_responsable = db.Column(db.String(100))
    responsable_id = db.Column(db.Integer, db.ForeignKey("usuarios.id"))
    solicitado_por_id = db.Column(db.Integer, db.ForeignKey("usuarios.id"))
    fecha_solicitud = db.Column(db.Date)
    fecha_limite = db.Column(db.Date)
    fecha_recepcion = db.Column(db.Date)
    estado = db.Column(db.Enum(EstadoInsumo), default=EstadoInsumo.SOLICITADO, nullable=False)
    entregado_por = db.Column(db.String(100))
    archivo = db.Column(db.String(500))
    observaciones = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    accion = db.relationship("AccionJudicial", back_populates="insumos")
    responsable = db.relationship("Usuario", foreign_keys=[responsable_id])
    solicitado_por = db.relationship("Usuario", foreign_keys=[solicitado_por_id])

    def to_dict(self):
        return {
            "id": self.id,
            "accion_id": self.accion_id,
            "tipo_insumo": self.tipo_insumo.value,
            "otro_tipo": self.otro_tipo,
            "equipo_responsable": self.equipo_responsable,
            "responsable_id": self.responsable_id,
            "responsable": self.responsable.to_dict() if self.responsable else None,
            "solicitado_por_id": self.solicitado_por_id,
            "fecha_solicitud": str(self.fecha_solicitud) if self.fecha_solicitud else None,
            "fecha_limite": str(self.fecha_limite) if self.fecha_limite else None,
            "fecha_recepcion": str(self.fecha_recepcion) if self.fecha_recepcion else None,
            "estado": self.estado.value,
            "entregado_por": self.entregado_por,
            "archivo": self.archivo,
            "observaciones": self.observaciones,
        }
