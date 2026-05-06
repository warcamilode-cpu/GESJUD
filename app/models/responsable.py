from datetime import datetime, timezone

from app import db


class Responsable(db.Model):
    """
    Lista de abogados y técnicos que pueden asignarse a acciones judiciales.
    No requieren cuenta de usuario en el sistema — solo sirven para
    registrar la trazabilidad de quién lleva cada acción.
    """
    __tablename__ = "responsables"

    id     = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(200), nullable=False)
    cargo  = db.Column(db.String(100))
    # ABOGADO | EQUIPO_TECNICO | AMBOS
    tipo   = db.Column(db.String(20),  nullable=False, default="AMBOS")
    activo = db.Column(db.Boolean,     default=True,   nullable=False)

    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            "id":     self.id,
            "nombre": self.nombre,
            "cargo":  self.cargo,
            "tipo":   self.tipo,
            "activo": self.activo,
        }
