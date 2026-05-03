import enum
from datetime import datetime, timezone

from app import db


class TipoProceso(str, enum.Enum):
    CONCURSO_MERITOS = "CONCURSO_MERITOS"
    ENCARGO = "ENCARGO"
    ASCENSO = "ASCENSO"
    CONVOCATORIA_ESPECIAL = "CONVOCATORIA_ESPECIAL"
    OTRO = "OTRO"


class EstadoProceso(str, enum.Enum):
    ACTIVO = "ACTIVO"
    SUSPENDIDO = "SUSPENDIDO"
    CERRADO = "CERRADO"


class Proceso(db.Model):
    __tablename__ = "procesos"

    id = db.Column(db.Integer, primary_key=True)
    codigo = db.Column(db.String(20), unique=True, nullable=False)
    nombre = db.Column(db.String(200), nullable=False)
    tipo_proceso = db.Column(db.Enum(TipoProceso), nullable=False)
    entidad = db.Column(db.String(200), nullable=False)
    descripcion = db.Column(db.Text)
    fecha_inicio = db.Column(db.Date)
    fecha_cierre = db.Column(db.Date)
    estado = db.Column(db.Enum(EstadoProceso), default=EstadoProceso.ACTIVO, nullable=False)
    created_by = db.Column(db.Integer, db.ForeignKey("usuarios.id"))
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc),
                           onupdate=lambda: datetime.now(timezone.utc))

    creado_por = db.relationship("Usuario", foreign_keys=[created_by])
    usuarios_asignados = db.relationship("ProcesoUsuario", back_populates="proceso",
                                         lazy="dynamic")
    acciones = db.relationship("AccionJudicial", back_populates="proceso", lazy="dynamic")

    def to_dict(self):
        return {
            "id": self.id,
            "codigo": self.codigo,
            "nombre": self.nombre,
            "tipo_proceso": self.tipo_proceso.value,
            "entidad": self.entidad,
            "descripcion": self.descripcion,
            "fecha_inicio": str(self.fecha_inicio) if self.fecha_inicio else None,
            "fecha_cierre": str(self.fecha_cierre) if self.fecha_cierre else None,
            "estado": self.estado.value,
            "created_by": self.created_by,
        }
