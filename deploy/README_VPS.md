# Despliegue GES-JUD en VPS Ubuntu 22.04

## Requisitos previos del VPS
- Ubuntu 22.04 LTS
- Python 3.11+
- Nginx
- Git

## 1. Preparar el servidor

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y python3.11 python3.11-venv python3-pip nginx git
```

## 2. Clonar el proyecto

```bash
cd /opt
sudo git clone https://github.com/TU_USUARIO/GESJUD.git gesjud
sudo chown -R $USER:$USER /opt/gesjud
cd /opt/gesjud
```

## 3. Entorno virtual e instalar dependencias

```bash
python3.11 -m venv venv
source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
pip install waitress
```

## 4. Configurar variables de entorno

```bash
cp deploy/.env.example .env
nano .env   # edita SECRET_KEY, DATABASE_URL, etc.
```

## 5. Inicializar la base de datos

```bash
source venv/bin/activate
mkdir -p data
flask --app run init-db
flask --app run seed-admin
# Cambiar contraseña del admin inmediatamente después
```

## 6. Crear carpeta de repositorio de archivos

```bash
mkdir -p repositorio
chmod 755 repositorio
```

## 7. Instalar el servicio systemd

```bash
sudo cp deploy/gesjud.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable gesjud
sudo systemctl start gesjud
sudo systemctl status gesjud
```

## 8. Configurar Nginx

```bash
sudo cp deploy/nginx.conf /etc/nginx/sites-available/gesjud
sudo ln -s /etc/nginx/sites-available/gesjud /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

## 9. SSL con Certbot (opcional)

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d tu-dominio.com
```

## 10. Actualizar el sistema

```bash
cd /opt/gesjud
git pull origin main
source venv/bin/activate
pip install -r requirements.txt
sudo systemctl restart gesjud
```

## Comandos útiles

```bash
# Ver logs en tiempo real
sudo journalctl -u gesjud -f

# Reiniciar servicio
sudo systemctl restart gesjud

# Ver estado
sudo systemctl status gesjud

# Backup de la DB
cp data/gesjud.db data/backup_$(date +%Y%m%d_%H%M).db
```
