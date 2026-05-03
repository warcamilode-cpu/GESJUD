import enum
from datetime import datetime, timezone

from app import db


class TipoRespuesta(str, enum.Enum):
    MEMORANDO = "MEMORANDO"
    CONTESTACION = "CONTESTACION"
    IMPUGNACION = "IMPUGNACION"
    RECURSO = "RECURSO"
    OTROS = "OTROS"


class Postura(str, enum.Enum):
    ALLANAMIENTO = "ALLANAMIENTO"
    DEFENSA = "DEFENSA"


class Respuesta(db.Model):
    __tablename__ = "respuestas"

    id = db.Column(db.Integer, primary_key=True)
    accion_id = db.Column(db.Integer, db.ForeignKey("acciones_judiciales.id"), nullable=False)
    tipo_respuesta = db.Column(db.Enum(TipoRespuesta), nullable=False)
    postura = db.Column(db.Enum(Postura))
    documento = db.Column(db.String(500))
    fecha_envio = db.Column(db.Date)
    elaborado_por_id = db.Column(db.Integer, db.ForeignKey("usuarios.id"))
    revisado_por_id = db.Column(db.Integer, db.ForeignKey("usuarios.id"))
    enviado_por_id = db.Column(db.Integer, db.ForeignKey("usuarios.id"))
    observaciones = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    accion = db.relationship("AccionJudicial", back_populates="respuestas")
    elaborado_por = db.relationship("Usuario", foreign_keys=[elaborado_por_id])
    revisado_por = db.relationship("Usuario", foreign_keys=[revisado_por_id])
    enviado_por = db.relationship("Usuario", foreign_keys=[enviado_por_id])

    def to_dict(self):
        return {
            "id": self.id,
            "accion_id": self.accion_id,
            "tipo_respuesta": self.tipo_respuesta.value,
            "postura": self.postura.value if self.postura else None,
            "documento": self.documento,
            "fecha_envio": str(self.fecha_envio) if self.fecha_envio else None,
            "elaborado_por_id": self.elaborado_por_id,
            "elaborado_por": self.elaborado_por.to_dict() if self.elaborado_por else None,
            "revisado_por_id": self.revisado_por_id,
            "revisado_por": self.revisado_por.to_dict() if self.revisado_por else None,
            "enviado_por_id": self.enviado_por_id,
            "observaciones": self.observaciones,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
