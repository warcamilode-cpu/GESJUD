from datetime import datetime, timezone

from app import db


class Participante(db.Model):
    __tablename__ = "participantes"

    id         = db.Column(db.Integer, primary_key=True)
    proceso_id = db.Column(db.Integer, db.ForeignKey("procesos.id"), nullable=False, index=True)

    # ── Identificación ────────────────────────────────────
    numero_inscripcion = db.Column(db.String(50),  index=True)
    tipo_documento     = db.Column(db.String(5),   nullable=False)  # CC, CE, TI, NIT, PAS
    numero_documento   = db.Column(db.String(20),  nullable=False, index=True)
    nombre_completo    = db.Column(db.String(200),  nullable=False)

    # ── Datos del empleo / concurso ───────────────────────
    empleo         = db.Column(db.String(200))   # Denominación del empleo
    nivel          = db.Column(db.String(100))   # Técnico, Profesional, Directivo…
    modalidad      = db.Column(db.String(100))   # Concurso de méritos, Encargo…
    genero         = db.Column(db.String(20))    # Masculino, Femenino, Otro
    estado_proceso = db.Column(db.String(100))   # Inscrito, Aceptado, Citado…

    # ── Contacto (opcionales) ─────────────────────────────
    email     = db.Column(db.String(150))
    telefono  = db.Column(db.String(20))
    direccion = db.Column(db.String(200))

    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc),
                           onupdate=lambda: datetime.now(timezone.utc))

    proceso  = db.relationship("Proceso", foreign_keys=[proceso_id])
    acciones = db.relationship("AccionJudicial", back_populates="participante", lazy="dynamic")

    __table_args__ = (
        # Clave única: (proceso, inscripción, documento)
        # Si inscripcion es NULL, SQLite trata cada NULL como distinto → se permite
        # la misma cédula con distintas inscripciones dentro del mismo proceso.
        db.UniqueConstraint("proceso_id", "numero_inscripcion", "numero_documento",
                            name="uq_proceso_inscripcion_doc"),
        db.Index("ix_part_proceso_doc", "proceso_id", "numero_documento"),
    )

    def to_dict(self):
        return {
            "id":                  self.id,
            "proceso_id":          self.proceso_id,
            "numero_inscripcion":  self.numero_inscripcion,
            "tipo_documento":      self.tipo_documento,
            "numero_documento":    self.numero_documento,
            "nombre_completo":     self.nombre_completo,
            "empleo":              self.empleo,
            "nivel":               self.nivel,
            "modalidad":           self.modalidad,
            "genero":              self.genero,
            "estado_proceso":      self.estado_proceso,
            "email":               self.email,
            "telefono":            self.telefono,
            "direccion":           self.direccion,
        }
