from datetime import datetime, timezone

from app import db


class Seguimiento(db.Model):
    __tablename__ = "seguimiento"

    id = db.Column(db.Integer, primary_key=True)
    accion_id = db.Column(db.Integer, db.ForeignKey("acciones_judiciales.id"), nullable=False)
    fecha_evento = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc),
                             nullable=False)
    tipo_evento = db.Column(db.String(100), nullable=False)
    descripcion = db.Column(db.Text, nullable=False)
    usuario_id = db.Column(db.Integer, db.ForeignKey("usuarios.id"))
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    accion = db.relationship("AccionJudicial", back_populates="seguimiento")
    usuario = db.relationship("Usuario", foreign_keys=[usuario_id])

    def to_dict(self):
        return {
            "id": self.id,
            "accion_id": self.accion_id,
            "fecha_evento": self.fecha_evento.isoformat() if self.fecha_evento else None,
            "tipo_evento": self.tipo_evento,
            "descripcion": self.descripcion,
            "usuario_id": self.usuario_id,
            "usuario": self.usuario.nombre_completo() if self.usuario else None,
        }
