from datetime import datetime, timezone

from app import db


class NotaAccion(db.Model):
    """
    Texto libre asociado a una sección e instancia de una acción judicial.
    Cada combinación (accion_id, seccion, instancia) tiene una nota.
    """
    __tablename__ = "notas_accion"

    id             = db.Column(db.Integer, primary_key=True)
    accion_id      = db.Column(db.Integer, db.ForeignKey("acciones_judiciales.id"), nullable=False)
    seccion        = db.Column(db.String(20), nullable=False)   # DEMANDA | INSUMOS | RESPUESTAS
    instancia      = db.Column(db.String(20), nullable=False)   # PRIMERA | SEGUNDA
    contenido      = db.Column(db.Text)
    updated_by_id  = db.Column(db.Integer, db.ForeignKey("usuarios.id"))
    updated_at     = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc),
                               onupdate=lambda: datetime.now(timezone.utc))

    updated_by = db.relationship("Usuario", foreign_keys=[updated_by_id])

    __table_args__ = (
        db.UniqueConstraint("accion_id", "seccion", "instancia", name="uq_nota_accion"),
    )

    def to_dict(self):
        return {
            "id":        self.id,
            "accion_id": self.accion_id,
            "seccion":   self.seccion,
            "instancia": self.instancia,
            "contenido": self.contenido or "",
            "updated_by": self.updated_by.nombre_completo() if self.updated_by else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
