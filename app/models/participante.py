from datetime import datetime, timezone

from app import db


class Participante(db.Model):
    __tablename__ = "participantes"

    id = db.Column(db.Integer, primary_key=True)

    # ── Campos de identificación ──────────────────────────
    numero_inscripcion = db.Column(db.String(50), index=True)
    tipo_documento     = db.Column(db.String(5),  nullable=False)   # CC, CE, TI, NIT, PAS
    numero_documento   = db.Column(db.String(20), nullable=False, index=True)
    nombres            = db.Column(db.String(100), nullable=False)
    apellidos          = db.Column(db.String(100), nullable=False)

    # ── Campos de empleo / proceso ────────────────────────
    empleo         = db.Column(db.String(200))   # Denominación del empleo
    nivel          = db.Column(db.String(100))   # Técnico, Profesional, Directivo…
    modalidad      = db.Column(db.String(100))   # Concurso de méritos, Encargo…
    genero         = db.Column(db.String(20))    # Masculino, Femenino, Otro
    estado_proceso = db.Column(db.String(100))   # Inscrito, Aceptado, Citado…

    # ── Contacto (opcionales) ─────────────────────────────
    email    = db.Column(db.String(150))
    telefono = db.Column(db.String(20))
    direccion = db.Column(db.String(200))

    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc),
                           onupdate=lambda: datetime.now(timezone.utc))

    acciones = db.relationship("AccionJudicial", back_populates="participante", lazy="dynamic")

    __table_args__ = (
        # Un mismo documento puede tener varias inscripciones distintas en el proceso.
        # La clave única es (numero_inscripcion, numero_documento).
        # Filas sin numero_inscripcion siguen siendo únicas por (tipo_documento, numero_documento)
        # gracias a la lógica del blueprint (no se impone en BD para permitir nulls múltiples).
        db.Index("ix_participantes_inscripcion_doc", "numero_inscripcion", "numero_documento"),
    )

    def nombre_completo(self) -> str:
        return f"{self.nombres} {self.apellidos}"

    def to_dict(self):
        return {
            "id":                  self.id,
            "numero_inscripcion":  self.numero_inscripcion,
            "tipo_documento":      self.tipo_documento,
            "numero_documento":    self.numero_documento,
            "nombres":             self.nombres,
            "apellidos":           self.apellidos,
            "nombre_completo":     self.nombre_completo(),
            "empleo":              self.empleo,
            "nivel":               self.nivel,
            "modalidad":           self.modalidad,
            "genero":              self.genero,
            "estado_proceso":      self.estado_proceso,
            "email":               self.email,
            "telefono":            self.telefono,
            "direccion":           self.direccion,
        }
