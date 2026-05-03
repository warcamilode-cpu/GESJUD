import enum
from datetime import datetime, timezone

import bcrypt
from flask_login import UserMixin

from app import db, login_manager


class RolGlobal(str, enum.Enum):
    ADMIN = "ADMIN"
    GESTOR = "GESTOR"
    CONSULTOR = "CONSULTOR"


class RolProceso(str, enum.Enum):
    COORDINADOR = "COORDINADOR"
    ABOGADO_PRINCIPAL = "ABOGADO_PRINCIPAL"
    ABOGADO_APOYO = "ABOGADO_APOYO"
    TECNICO_INSUMOS = "TECNICO_INSUMOS"
    SUPERVISOR = "SUPERVISOR"
    CONSULTOR = "CONSULTOR"


class Usuario(UserMixin, db.Model):
    __tablename__ = "usuarios"

    id = db.Column(db.Integer, primary_key=True)
    nombres = db.Column(db.String(100), nullable=False)
    apellidos = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False)
    username = db.Column(db.String(50), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    rol_global = db.Column(db.Enum(RolGlobal), nullable=False, default=RolGlobal.GESTOR)
    cargo = db.Column(db.String(100))
    especialidad = db.Column(db.String(100))
    activo = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc),
                           onupdate=lambda: datetime.now(timezone.utc))

    procesos_asignados = db.relationship("ProcesoUsuario", back_populates="usuario",
                                         lazy="dynamic")

    def set_password(self, password: str):
        self.password_hash = bcrypt.hashpw(
            password.encode("utf-8"), bcrypt.gensalt()
        ).decode("utf-8")

    def check_password(self, password: str) -> bool:
        return bcrypt.checkpw(
            password.encode("utf-8"), self.password_hash.encode("utf-8")
        )

    def nombre_completo(self) -> str:
        return f"{self.nombres} {self.apellidos}"

    def to_dict(self):
        return {
            "id": self.id,
            "nombres": self.nombres,
            "apellidos": self.apellidos,
            "nombre_completo": self.nombre_completo(),
            "email": self.email,
            "username": self.username,
            "rol_global": self.rol_global.value,
            "cargo": self.cargo,
            "especialidad": self.especialidad,
            "activo": self.activo,
        }


class ProcesoUsuario(db.Model):
    __tablename__ = "proceso_usuario"

    id = db.Column(db.Integer, primary_key=True)
    proceso_id = db.Column(db.Integer, db.ForeignKey("procesos.id"), nullable=False)
    usuario_id = db.Column(db.Integer, db.ForeignKey("usuarios.id"), nullable=False)
    rol_proceso = db.Column(db.Enum(RolProceso), nullable=False)
    fecha_asignacion = db.Column(db.Date, default=lambda: datetime.now(timezone.utc).date())
    activo = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    proceso = db.relationship("Proceso", back_populates="usuarios_asignados")
    usuario = db.relationship("Usuario", back_populates="procesos_asignados")

    def to_dict(self):
        return {
            "id": self.id,
            "proceso_id": self.proceso_id,
            "usuario_id": self.usuario_id,
            "usuario": self.usuario.to_dict() if self.usuario else None,
            "rol_proceso": self.rol_proceso.value,
            "fecha_asignacion": str(self.fecha_asignacion),
            "activo": self.activo,
        }


@login_manager.user_loader
def load_user(user_id):
    return db.session.get(Usuario, int(user_id))
