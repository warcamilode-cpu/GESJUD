import enum
from datetime import date, datetime, timezone

from workalendar.america import Colombia

from app import db

_cal = Colombia()

# ── Tabla de asociación (muchos-a-muchos) accionantes ──
accion_participantes = db.Table(
    "accion_participantes",
    db.Column("accion_id",       db.Integer, db.ForeignKey("acciones_judiciales.id"), primary_key=True),
    db.Column("participante_id", db.Integer, db.ForeignKey("participantes.id"),       primary_key=True),
)


class TipoAccion(str, enum.Enum):
    TUTELA             = "TUTELA"
    DERECHO_PETICION   = "DERECHO_PETICION"
    PQRS               = "PQRS"
    OTROS              = "OTROS"


class EtapaAccion(str, enum.Enum):
    # ── Flujo obligatorio ────────────────────────────────
    REGISTRADO           = "REGISTRADO"           # 1. Tutela recibida
    ESPERA_INSUMOS       = "ESPERA_INSUMOS"       # 2. Esperando insumos técnicos
    EN_RESPUESTA         = "EN_RESPUESTA"          # 3. Elaborando respuesta
    RESPUESTA_ENVIADA    = "RESPUESTA_ENVIADA"     # 4. Respuesta enviada al juzgado
    ESPERA_FALLO_PRIMERA = "ESPERA_FALLO_PRIMERA" # 5. Esperando fallo 1ª instancia
    FALLO_PRIMERA        = "FALLO_PRIMERA"         # 6. Fallo de primera instancia recibido

    # ── Flujo opcional (segunda instancia) ───────────────
    IMPUGNACION_RECIBIDA  = "IMPUGNACION_RECIBIDA"  # 7. Llegó impugnación
    EN_RESPUESTA_SEGUNDA  = "EN_RESPUESTA_SEGUNDA"  # 8. Respondiendo impugnación
    ESPERA_FALLO_SEGUNDA  = "ESPERA_FALLO_SEGUNDA"  # 9. Esperando fallo 2ª instancia
    FALLO_SEGUNDA         = "FALLO_SEGUNDA"          # 10. Fallo de segunda instancia recibido

    # ── Estados finales ──────────────────────────────────
    CERRADO = "CERRADO"
    VENCIDO = "VENCIDO"


class Semaforo(str, enum.Enum):
    VERDE    = "VERDE"     # > 5 días hábiles
    AZUL     = "AZUL"      # 2–5 días hábiles
    AMARILLO = "AMARILLO"  # < 2 días hábiles (pero no vencido)
    ROJO     = "ROJO"      # vencido (≤ 0 días)
    GRIS     = "GRIS"      # acción CERRADA (términos terminados)


# ── Orden del flujo para validaciones ──────────────────
FLUJO_ETAPAS = [
    EtapaAccion.REGISTRADO,
    EtapaAccion.ESPERA_INSUMOS,
    EtapaAccion.EN_RESPUESTA,
    EtapaAccion.RESPUESTA_ENVIADA,
    EtapaAccion.ESPERA_FALLO_PRIMERA,
    EtapaAccion.FALLO_PRIMERA,
    EtapaAccion.IMPUGNACION_RECIBIDA,
    EtapaAccion.EN_RESPUESTA_SEGUNDA,
    EtapaAccion.ESPERA_FALLO_SEGUNDA,
    EtapaAccion.FALLO_SEGUNDA,
    EtapaAccion.CERRADO,
]

ETAPAS_ACTIVAS = {
    EtapaAccion.REGISTRADO,
    EtapaAccion.ESPERA_INSUMOS,
    EtapaAccion.EN_RESPUESTA,
    EtapaAccion.RESPUESTA_ENVIADA,
    EtapaAccion.ESPERA_FALLO_PRIMERA,
    EtapaAccion.FALLO_PRIMERA,
    EtapaAccion.IMPUGNACION_RECIBIDA,
    EtapaAccion.EN_RESPUESTA_SEGUNDA,
    EtapaAccion.ESPERA_FALLO_SEGUNDA,
    EtapaAccion.FALLO_SEGUNDA,
}


def _calcular_dias_habiles(desde: date, hasta: date) -> int:
    if hasta < desde:
        return 0
    return _cal.get_working_days_delta(desde, hasta)


def _calcular_semaforo(dias: int) -> str:
    if dias > 5:
        return Semaforo.VERDE.value
    if dias >= 2:
        return Semaforo.AZUL.value
    if dias > 0:
        return Semaforo.AMARILLO.value
    return Semaforo.ROJO.value


class AccionJudicial(db.Model):
    __tablename__ = "acciones_judiciales"

    id          = db.Column(db.Integer, primary_key=True)
    proceso_id  = db.Column(db.Integer, db.ForeignKey("procesos.id"), nullable=False)
    codigo      = db.Column(db.String(20), unique=True, nullable=False)
    tipo_accion = db.Column(db.Enum(TipoAccion), nullable=False)
    radicado    = db.Column(db.String(50))
    juzgado     = db.Column(db.String(200))
    tema        = db.Column(db.String(200))
    etapa       = db.Column(db.Enum(EtapaAccion), default=EtapaAccion.REGISTRADO, nullable=False)

    fecha_recepcion   = db.Column(db.Date)
    fecha_vencimiento = db.Column(db.Date)
    dias_restantes    = db.Column(db.Integer)
    semaforo          = db.Column(db.Enum(Semaforo), default=Semaforo.VERDE)

    accion_padre_id = db.Column(db.Integer, db.ForeignKey("acciones_judiciales.id"))
    participante_id = db.Column(db.Integer, db.ForeignKey("participantes.id"))

    abogado_responsable_id    = db.Column(db.Integer, db.ForeignKey("responsables.id"))
    resp_equipo_tecnico_id    = db.Column(db.Integer, db.ForeignKey("responsables.id"))
    registrado_por_id         = db.Column(db.Integer, db.ForeignKey("usuarios.id"))

    # ── Archivos ─────────────────────────────────────────
    archivo_auto    = db.Column(db.String(500))
    archivo_tutela  = db.Column(db.String(500))
    archivo_anexos  = db.Column(db.String(500))

    # ── Campos adicionales ────────────────────────────────
    reclamacion_previa = db.Column(db.Boolean, default=False, nullable=False)
    cambio_estado      = db.Column(db.Boolean, default=False, nullable=False)
    observaciones      = db.Column(db.Text)
    created_at    = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at    = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc),
                              onupdate=lambda: datetime.now(timezone.utc))

    proceso             = db.relationship("Proceso", back_populates="acciones")
    participante        = db.relationship("Participante", back_populates="acciones",
                                          foreign_keys=[participante_id])
    accionantes         = db.relationship("Participante", secondary="accion_participantes",
                                          backref="acciones_judiciales_list", lazy="dynamic")
    abogado_responsable  = db.relationship("Responsable", foreign_keys=[abogado_responsable_id])
    resp_equipo_tecnico  = db.relationship("Responsable", foreign_keys=[resp_equipo_tecnico_id])
    registrado_por       = db.relationship("Usuario",     foreign_keys=[registrado_por_id])
    accion_padre        = db.relationship("AccionJudicial", remote_side=[id],
                                          foreign_keys=[accion_padre_id])
    insumos             = db.relationship("InsumoTecnico", back_populates="accion", lazy="dynamic")
    respuestas          = db.relationship("Respuesta",     back_populates="accion", lazy="dynamic")
    seguimiento         = db.relationship("Seguimiento",   back_populates="accion",
                                          order_by="Seguimiento.fecha_evento", lazy="dynamic")
    archivos            = db.relationship("ArchivoAccion", back_populates="accion",
                                          order_by="ArchivoAccion.created_at", lazy="dynamic")

    def actualizar_semaforo(self):
        # Acción cerrada: semáforo neutro (términos finalizados)
        if self.etapa == EtapaAccion.CERRADO:
            self.semaforo = Semaforo.GRIS
            return
        if self.fecha_vencimiento:
            hoy = date.today()
            self.dias_restantes = _calcular_dias_habiles(hoy, self.fecha_vencimiento)
            self.semaforo = _calcular_semaforo(self.dias_restantes)

    def to_dict(self):
        return {
            "id":          self.id,
            "proceso_id":  self.proceso_id,
            "codigo":      self.codigo,
            "tipo_accion": self.tipo_accion.value,
            "radicado":    self.radicado,
            "juzgado":     self.juzgado,
            "tema":        self.tema,
            "etapa":       self.etapa.value,
            "fecha_recepcion":   str(self.fecha_recepcion)   if self.fecha_recepcion   else None,
            "fecha_vencimiento": str(self.fecha_vencimiento) if self.fecha_vencimiento else None,
            "dias_restantes":    self.dias_restantes,
            "semaforo":          self.semaforo.value if self.semaforo else None,
            "accion_padre_id":   self.accion_padre_id,
            "participante_id":   self.participante_id,
            "participante":      self.participante.to_dict() if self.participante else None,
            "accionantes":       [p.to_dict() for p in self.accionantes.all()],
            "abogado_responsable_id": self.abogado_responsable_id,
            "abogado_responsable":    (self.abogado_responsable.to_dict()
                                       if self.abogado_responsable else None),
            "resp_equipo_tecnico_id": self.resp_equipo_tecnico_id,
            "resp_equipo_tecnico":    (self.resp_equipo_tecnico.to_dict()
                                       if self.resp_equipo_tecnico else None),
            "registrado_por_id": self.registrado_por_id,
            "archivo_auto":   self.archivo_auto,
            "archivo_tutela": self.archivo_tutela,
            "archivo_anexos": self.archivo_anexos,
            "reclamacion_previa": self.reclamacion_previa,
            "cambio_estado":      self.cambio_estado,
            "observaciones":      self.observaciones,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
