import jwt as pyjwt
from flask import Flask, jsonify, render_template, request
from flask_login import LoginManager, current_user, login_user
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy

from config import config

db = SQLAlchemy()
login_manager = LoginManager()
migrate = Migrate()


def create_app(env="default"):
    app = Flask(__name__)
    app.config.from_object(config[env])

    db.init_app(app)
    migrate.init_app(app, db)
    login_manager.init_app(app)

    from app.models import usuario          # noqa: F401
    from app.models import responsable     # noqa: F401
    from app.models import archivo_accion  # noqa: F401
    from app.models import nota_accion     # noqa: F401

    # ── Autenticar desde JWT en cada request a /api/ ─────────
    @app.before_request
    def _auth_desde_jwt():
        if not request.path.startswith("/api/"):
            return
        if current_user.is_authenticated:
            return
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return
        token = auth_header[7:]
        try:
            payload = pyjwt.decode(
                token, app.config["SECRET_KEY"], algorithms=["HS256"]
            )
            from app.models.usuario import Usuario
            user = db.session.get(Usuario, payload["sub"])
            if user and user.activo:
                login_user(user, remember=False)
        except Exception:
            pass

    # ── Responder 401 JSON en lugar de redirigir ──────────────
    @login_manager.unauthorized_handler
    def _unauthorized():
        return jsonify({"error": "No autenticado"}), 401

    from app.blueprints.auth import auth_bp
    from app.blueprints.procesos import procesos_bp
    from app.blueprints.usuarios import usuarios_bp
    from app.blueprints.acciones import acciones_bp
    from app.blueprints.insumos import insumos_bp
    from app.blueprints.respuestas import respuestas_bp
    from app.blueprints.participantes import participantes_bp
    from app.blueprints.responsables import responsables_bp

    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(procesos_bp, url_prefix="/api/procesos")
    app.register_blueprint(usuarios_bp, url_prefix="/api/usuarios")
    app.register_blueprint(acciones_bp, url_prefix="/api/acciones")
    app.register_blueprint(insumos_bp, url_prefix="/api/insumos")
    app.register_blueprint(respuestas_bp, url_prefix="/api/respuestas")
    app.register_blueprint(participantes_bp, url_prefix="/api/participantes")
    app.register_blueprint(responsables_bp, url_prefix="/api/responsables")

    @app.route("/")
    @app.route("/<path:path>")
    def index(path=""):
        return render_template("index.html")

    @app.cli.command("init-db")
    def init_db():
        """Crea todas las tablas en la base de datos."""
        db.create_all()
        print("Base de datos inicializada correctamente.")

    @app.cli.command("seed-admin")
    def seed_admin():
        """Crea el usuario administrador inicial."""
        from app.models.usuario import RolGlobal, Usuario

        if Usuario.query.filter_by(username="admin").first():
            print("El usuario admin ya existe.")
            return

        admin = Usuario(
            nombres="Administrador",
            apellidos="Sistema",
            email="admin@gesjud.local",
            username="admin",
            rol_global=RolGlobal.ADMIN,
            cargo="Administrador del sistema",
        )
        admin.set_password("Admin1234!")
        db.session.add(admin)
        db.session.commit()
        print("Usuario admin creado. Username: admin | Password: Admin1234!")
        print("IMPORTANTE: Cambie la contraseña después del primer inicio de sesión.")

    @app.cli.command("seed-responsables")
    def seed_responsables():
        """Carga responsables de ejemplo (abogados y equipo técnico)."""
        from app.models.responsable import Responsable
        ejemplos = [
            ("Dr. Nombre Abogado 1",   "Abogado Especialista",   "ABOGADO"),
            ("Dr. Nombre Abogado 2",   "Abogado de Apoyo",       "ABOGADO"),
            ("Analista Técnico 1",     "Técnico VRM",            "EQUIPO_TECNICO"),
            ("Analista Técnico 2",     "Gestión Humana",         "EQUIPO_TECNICO"),
        ]
        for nombre, cargo, tipo in ejemplos:
            if not Responsable.query.filter_by(nombre=nombre).first():
                db.session.add(Responsable(nombre=nombre, cargo=cargo, tipo=tipo))
        db.session.commit()
        print(f"Responsables de ejemplo cargados ({len(ejemplos)} registros).")

    return app
