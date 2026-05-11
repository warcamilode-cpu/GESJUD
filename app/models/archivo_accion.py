import os
from datetime import datetime, timezone

from app import db


class ArchivoAccion(db.Model):
    """
    Archivos adjuntos a una acción judicial.
    Reemplaza los campos archivo_auto / archivo_tutela / archivo_anexos
    del modelo AccionJudicial, permitiendo múltiples archivos por tipo
    y clasificación por instancia.
    """
    __tablename__ = "archivos_accion"

    id              = db.Column(db.Integer, primary_key=True)
    accion_id       = db.Column(db.Integer, db.ForeignKey("acciones_judiciales.id"), nullable=False)
    seccion         = db.Column(db.String(20),  default="INSUMOS")  # DEMANDA | INSUMOS | RESPUESTAS
    tipo            = db.Column(db.String(50),  nullable=False)   # auto|tutela|insumo|respuesta|anexo
    instancia       = db.Column(db.String(20),  default="PRIMERA")  # PRIMERA | SEGUNDA
    nombre_original = db.Column(db.String(300), nullable=False)
    ruta            = db.Column(db.String(500), nullable=False)
    uploaded_by_id  = db.Column(db.Integer, db.ForeignKey("usuarios.id"))
    created_at      = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    accion       = db.relationship("AccionJudicial", back_populates="archivos")
    uploaded_by  = db.relationship("Usuario", foreign_keys=[uploaded_by_id])

    # Etiquetas amigables
    TIPO_LABELS = {
        "auto":      "Auto admisorio",
        "tutela":    "Acción judicial / Escrito",
        "insumo":    "Insumo técnico",
        "respuesta": "Respuesta elaborada",
        "fallo":     "Fallo judicial",
        "anexo":     "Anexo",
    }

    @property
    def extension(self):
        return os.path.splitext(self.nombre_original)[1].lower()

    @property
    def es_pdf(self):
        return self.extension == ".pdf"

    @property
    def es_imagen(self):
        return self.extension in {".jpg", ".jpeg", ".png", ".gif", ".webp"}

    @property
    def tipo_label(self):
        return self.TIPO_LABELS.get(self.tipo, self.tipo)

    def to_dict(self):
        return {
            "id":               self.id,
            "accion_id":        self.accion_id,
            "seccion":          self.seccion or "INSUMOS",
            "tipo":             self.tipo,
            "tipo_label":       self.tipo_label,
            "instancia":        self.instancia or "PRIMERA",
            "nombre_original":  self.nombre_original,
            "extension":        self.extension,
            "es_pdf":           self.es_pdf,
            "es_imagen":        self.es_imagen,
            "uploaded_by":      self.uploaded_by.nombre_completo() if self.uploaded_by else None,
            "created_at":       self.created_at.isoformat() if self.created_at else None,
        }
