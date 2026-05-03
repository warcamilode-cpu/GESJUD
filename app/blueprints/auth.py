from datetime import datetime, timezone

import jwt
from flask import Blueprint, current_app, jsonify, request
from flask_login import current_user, login_user, logout_user

from app import db
from app.models.usuario import Usuario

auth_bp = Blueprint("auth", __name__)


def _generar_token(usuario: Usuario) -> str:
    payload = {
        "sub": usuario.id,
        "username": usuario.username,
        "rol": usuario.rol_global.value,
        "exp": datetime.now(timezone.utc) + current_app.config["JWT_EXPIRATION"],
    }
    return jwt.encode(payload, current_app.config["SECRET_KEY"], algorithm="HS256")


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    username = data.get("username", "").strip()
    password = data.get("password", "")

    if not username or not password:
        return jsonify({"error": "Credenciales requeridas"}), 400

    usuario = Usuario.query.filter_by(username=username, activo=True).first()
    if not usuario or not usuario.check_password(password):
        return jsonify({"error": "Usuario o contraseña incorrectos"}), 401

    login_user(usuario)
    token = _generar_token(usuario)
    return jsonify({"token": token, "usuario": usuario.to_dict()}), 200


@auth_bp.route("/logout", methods=["POST"])
def logout():
    logout_user()
    return jsonify({"mensaje": "Sesión cerrada"}), 200


@auth_bp.route("/me", methods=["GET"])
def me():
    if not current_user.is_authenticated:
        return jsonify({"error": "No autenticado"}), 401

    procesos = [pu.to_dict() for pu in current_user.procesos_asignados.filter_by(activo=True)]
    datos = current_user.to_dict()
    datos["procesos"] = procesos
    return jsonify(datos), 200


@auth_bp.route("/cambiar-password", methods=["PUT"])
def cambiar_password():
    if not current_user.is_authenticated:
        return jsonify({"error": "No autenticado"}), 401

    data = request.get_json(silent=True) or {}
    actual = data.get("password_actual", "")
    nueva = data.get("password_nueva", "")

    if not current_user.check_password(actual):
        return jsonify({"error": "Contraseña actual incorrecta"}), 400

    if len(nueva) < 8:
        return jsonify({"error": "La nueva contraseña debe tener al menos 8 caracteres"}), 400

    current_user.set_password(nueva)
    db.session.commit()
    return jsonify({"mensaje": "Contraseña actualizada"}), 200
