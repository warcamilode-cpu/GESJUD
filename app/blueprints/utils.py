from datetime import date


def parse_fecha(valor) -> date | None:
    """Convierte un string 'YYYY-MM-DD' a date. Retorna None si está vacío o inválido."""
    if not valor:
        return None
    if isinstance(valor, date):
        return valor
    try:
        return date.fromisoformat(str(valor))
    except (ValueError, TypeError):
        return None
