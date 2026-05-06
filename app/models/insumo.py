import enum
import json
from datetime import datetime, timezone

from app import db


# Tipos disponibles (para validación y UI)
TIPOS_INSUMO_OPCIONES = [
    ("EDUCACION",                "Educación"),
    ("EXPERIENCIA",              "Experiencia"),
    ("LICENCIA_CONDUCCION",      "Licencia de conducción"),
    ("CONDICIONES_PARTICIPACION","Condiciones de participación"),
    ("CERTIFICADOS",             "Certificados"),
    ("OTROS",                    "Otros"),
]


class EstadoInsumo(str, enum.Enum):
    SOLICITADO       = "SOLICITADO"
    RECIBIDO         = "RECIBIDO"
    RECIBIDO_COMPLETO= "RECIBIDO_COMPLETO"
    PENDIENTE        = "PENDIENTE"
    RECHAZADO        = "RECHAZADO"


class InsumoTecnico(db.Model):
    __tablename__ = "insumos_tecnicos"

    id        = db.Column(db.Integer, primary_key=True)
    accion_id = db.Column(db.Integer, db.ForeignKey("acciones_judiciales.id"), nullable=False)
    instancia = db.Column(db.String(10), default="PRIMERA", nullable=False)  # PRIMERA | SEGUNDA

    # Múltiples tipos almacenados como JSON: '["EDUCACION","EXPERIENCIA"]'
    tipos_insumo    = db.Column(db.Text, nullable=False, default='[]')
    otro_tipo       = db.Column(db.String(200))
    equipo_responsable = db.Column(db.String(100))

    # El responsable es ahora texto libre (no requiere usuario del sistema)
    responsable_nombre  = db.Column(db.String(200))
    solicitado_por_id   = db.Column(db.Integer, db.ForeignKey("usuarios.id"))

    fecha_solicitud  = db.Column(db.Date)
    fecha_limite     = db.Column(db.Date)
    fecha_recepcion  = db.Column(db.Date)
    estado           = db.Column(db.Enum(EstadoInsumo), default=EstadoInsumo.SOLICITADO, nullable=False)
    entregado_por    = db.Column(db.String(100))
    archivo          = db.Column(db.String(500))
    observaciones    = db.Column(db.Text)
    created_at       = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    accion         = db.relationship("AccionJudicial", back_populates="insumos")
    solicitado_por = db.relationship("Usuario", foreign_keys=[solicitado_por_id])

    def get_tipos(self) -> list:
        try:
            return json.loads(self.tipos_insumo or "[]")
        except Exception:
            return []

    def set_tipos(self, lista: list):
        self.tipos_insumo = json.dumps(lista)

    def tipos_label(self) -> str:
        labels = dict(TIPOS_INSUMO_OPCIONES)
        return ", ".join(labels.get(t, t) for t in self.get_tipos())

    def to_dict(self):
        return {
            "id":               self.id,
            "accion_id":        self.accion_id,
            "instancia":        self.instancia,
            "tipos_insumo":     self.get_tipos(),
            "tipos_label":      self.tipos_label(),
            "otro_tipo":        self.otro_tipo,
            "equipo_responsable": self.equipo_responsable,
            "responsable_nombre": self.responsable_nombre,
            "solicitado_por_id":  self.solicitado_por_id,
            "fecha_solicitud":  str(self.fecha_solicitud)  if self.fecha_solicitud  else None,
            "fecha_limite":     str(self.fecha_limite)     if self.fecha_limite     else None,
            "fecha_recepcion":  str(self.fecha_recepcion)  if self.fecha_recepcion  else None,
            "estado":           self.estado.value,
            "entregado_por":    self.entregado_por,
            "archivo":          self.archivo,
            "observaciones":    self.observaciones,
        }
