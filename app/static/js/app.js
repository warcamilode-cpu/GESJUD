/* ═══════════════════════════════════════════════════════════
   GES-JUD — Frontend SPA
   Stack: Vanilla JS + Fetch API
   ═══════════════════════════════════════════════════════════ */

'use strict';

/* ── STATE ──────────────────────────────────────────────── */
const State = {
  user:            null,
  token:           null,
  proceso_activo:  null,
  procesos:        [],
  usuarios:        [],
  responsables:    [],   // abogados y equipo técnico (sin cuenta)
  view_actual:     'dashboard',
  accion_detalle:  null,
};

/* ── TOAST ──────────────────────────────────────────────── */
const Toast = {
  show(msg, type = 'info', duration = 3500) {
    const icons = { success: '✓', error: '✕', info: 'ℹ', warn: '⚠' };
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span>${icons[type]}</span><span>${msg}</span>`;
    document.getElementById('toasts').prepend(el);
    setTimeout(() => el.remove(), duration);
  },
  ok:   (m) => Toast.show(m, 'success'),
  err:  (m) => Toast.show(m, 'error'),
  info: (m) => Toast.show(m, 'info'),
  warn: (m) => Toast.show(m, 'warn'),
};

/* ── API CLIENT ─────────────────────────────────────────── */
const API = {
  base: '/api',

  headers() {
    const h = { 'Content-Type': 'application/json' };
    if (State.token) h['Authorization'] = `Bearer ${State.token}`;
    return h;
  },

  async req(method, path, body) {
    try {
      const opts = { method, headers: this.headers() };
      if (body !== undefined) opts.body = JSON.stringify(body);
      const res = await fetch(this.base + path, opts);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      return data;
    } catch (e) {
      if (e.message !== 'Failed to fetch') console.error(e);
      throw e;
    }
  },

  get:    (p)    => API.req('GET',    p),
  post:   (p, b) => API.req('POST',   p, b),
  put:    (p, b) => API.req('PUT',    p, b),
  delete: (p)    => API.req('DELETE', p),

  // Auth
  login:          (u, p) => API.post('/auth/login', { username: u, password: p }),
  me:             ()     => API.get('/auth/me'),
  cambiarPass:    (b)    => API.put('/auth/cambiar-password', b),

  // Procesos
  procesos:       ()     => API.get('/procesos/'),
  proceso:        (id)   => API.get(`/procesos/${id}`),
  crearProceso:   (b)    => API.post('/procesos/', b),
  actualizarProceso:(id,b)=> API.put(`/procesos/${id}`, b),
  usuariosProceso:(id)   => API.get(`/procesos/${id}/usuarios`),
  asignarUsuario: (id,b) => API.post(`/procesos/${id}/usuarios`, b),
  statsProceso:   (id)   => API.get(`/procesos/${id}/estadisticas`),

  // Acciones
  acciones:       (pid, params='') => API.get(`/procesos/${pid}/acciones${params}`),
  accion:         (id)   => API.get(`/acciones/${id}`),
  crearAccion:    (pid,b)=> API.post(`/procesos/${pid}/acciones`, b),
  actualizarAccion:(id,b)=> API.put(`/acciones/${id}`, b),
  asignarResponsables:(id,b)=> API.put(`/acciones/${id}/asignar`, b),
  urgentes:       ()     => API.get('/acciones/urgentes'),
  cronologia:     (id)   => API.get(`/acciones/${id}/cronologia`),
  eliminarAccion: (id)   => API.delete(`/acciones/${id}`),

  // Exportar reporte
  async exportarAcciones(params) {
    const qs = new URLSearchParams(params).toString();
    const res = await fetch(`/api/acciones/exportar?${qs}`, {
      headers: { 'Authorization': `Bearer ${State.token}` }
    });
    if (!res.ok) throw new Error('Error generando reporte');
    const blob = await res.blob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = `reporte_acciones.xlsx`; a.click();
    URL.revokeObjectURL(url);
  },

  // Insumos
  solicitarInsumo:(aid,b)=> API.post(`/acciones/${aid}/insumos`, b),
  recibirInsumo:  (id)   => API.put(`/insumos/${id}/recibir`, {}),

  // Respuestas
  registrarRespuesta:(aid,b)=> API.post(`/acciones/${aid}/respuestas`, b),
  aprobarRespuesta:  (id,b) => API.put(`/respuestas/${id}/aprobar`, b),
  respuestasAccion:  (id)   => API.get(`/acciones/${id}/respuestas`),

  // Participantes
  listarParticipantes:   (params='') => API.get(`/participantes/${params}`),
  buscarParticipante:    (q, pid)   => API.get(`/participantes/buscar?q=${encodeURIComponent(q)}${pid ? `&proceso_id=${pid}` : ''}`),
  actualizarParticipante:(id,b)     => API.put(`/participantes/${id}`, b),
  eliminarParticipante:  (id)       => API.delete(`/participantes/${id}`),
  importarParticipantes: (b)        => API.post('/participantes/importar', b),
  historialParticipante: (id)       => API.get(`/participantes/${id}/historial`),
  filtrosParticipantes:  (params='')=> API.get(`/participantes/filtros${params}`),

  // Importar Excel (multipart — necesita fetch manual)
  async importarExcel(formData) {
    const res = await fetch('/api/participantes/importar-excel', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${State.token}` },
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  },

  // Usuarios
  usuarios:       ()     => API.get('/usuarios/'),
  crearUsuario:   (b)    => API.post('/usuarios/', b),
  actualizarUsuario:(id,b)=>API.put(`/usuarios/${id}`, b),
  cargaUsuario:   (id)   => API.get(`/usuarios/${id}/carga`),

  // Responsables (abogados y equipo técnico — sin cuenta de usuario)
  responsables:       (tipo='') => API.get(`/responsables/${tipo ? '?tipo='+tipo : ''}`),
  crearResponsable:   (b)       => API.post('/responsables/', b),
  actualizarResponsable:(id,b)  => API.put(`/responsables/${id}`, b),
};

/* ── UTILS ──────────────────────────────────────────────── */
const Utils = {
  fmt_fecha(iso) {
    if (!iso) return '—';
    const d = new Date(iso + (iso.length === 10 ? 'T00:00:00' : ''));
    return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
  },
  fmt_dt(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleDateString('es-CO', { day:'2-digit', month:'short', year:'numeric' })
      + ' ' + d.toLocaleTimeString('es-CO', { hour:'2-digit', minute:'2-digit' });
  },
  semaforo_html(s) {
    if (!s) return '<span class="text-muted">—</span>';
    const labels = { VERDE:'🟢 Verde', AZUL:'🔵 Azul', AMARILLO:'🟡 Amarillo', ROJO:'🔴 Rojo', GRIS:'⚪ Cerrado' };
    return `<span class="semaforo ${s}">${labels[s]||s}</span>`;
  },
  etapa_html(e) {
    if (!e) return '—';
    const labels = {
      REGISTRADO:            'Registrado',
      ESPERA_INSUMOS:        'Esp. Insumos',
      EN_RESPUESTA:          'En Respuesta',
      RESPUESTA_ENVIADA:     'Respuesta Enviada',
      ESPERA_FALLO_PRIMERA:  'Esp. Fallo 1ª',
      FALLO_PRIMERA:         'Fallo 1ª Instancia',
      IMPUGNACION_RECIBIDA:  'Impugnación Recibida',
      EN_RESPUESTA_SEGUNDA:  'Resp. 2ª Instancia',
      ESPERA_FALLO_SEGUNDA:  'Esp. Fallo 2ª',
      FALLO_SEGUNDA:         'Fallo 2ª Instancia',
      CERRADO:               'Cerrado',
      VENCIDO:               'Vencido',
    };
    return `<span class="etapa etapa-${e}">${labels[e]||e}</span>`;
  },
  tipo_accion(t) {
    const m = {
      TUTELA:'Tutela', DERECHO_PETICION:'Derecho de Petición',
      PQRS:'PQRS', OTROS:'Otros',
    };
    return m[t] || t;
  },
  iniciales(nombre) {
    return (nombre||'?').split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase();
  },
  dias_label(n) {
    if (n === null || n === undefined) return '—';
    if (n < 0)  return `<span style="color:var(--rojo-text)">Vencido ${Math.abs(n)}d</span>`;
    if (n === 0) return `<span style="color:var(--rojo-text)">Hoy</span>`;
    return `${n}d`;
  },
  qs:  (sel) => document.querySelector(sel),
  qsa: (sel) => [...document.querySelectorAll(sel)],
  el:  (id)  => document.getElementById(id),
};

/* ── MODALES ────────────────────────────────────────────── */
const Modal = {
  open(id) {
    const el = Utils.el(id);
    if (el) { el.classList.add('open'); }
  },
  close(id) {
    const el = Utils.el(id);
    if (el) { el.classList.remove('open'); }
  },
  closeAll() {
    Utils.qsa('.modal-overlay').forEach(m => m.classList.remove('open'));
  },
};

/* ── AUTH ───────────────────────────────────────────────── */
const Auth = {
  init() {
    const token = sessionStorage.getItem('ges_token');
    const user  = sessionStorage.getItem('ges_user');
    if (token && user) {
      State.token = token;
      State.user  = JSON.parse(user);
      return true;
    }
    return false;
  },

  async login(username, password) {
    const data = await API.login(username, password);
    State.token = data.token;
    State.user  = data.usuario;
    sessionStorage.setItem('ges_token', data.token);
    sessionStorage.setItem('ges_user',  JSON.stringify(data.usuario));
  },

  logout() {
    State.token = null; State.user = null;
    State.procesos = []; State.proceso_activo = null;
    sessionStorage.clear();
    App.showLogin();
  },
};

/* ── ROUTER ─────────────────────────────────────────────── */
const Router = {
  go(view, params = {}) {
    Utils.qsa('.view').forEach(v => v.classList.remove('active'));
    Utils.qsa('.nav-item').forEach(n => n.classList.remove('active'));

    const viewEl = Utils.el(`view-${view}`);
    if (viewEl) viewEl.classList.add('active');

    const navEl = Utils.qs(`[data-view="${view}"]`);
    if (navEl) navEl.classList.add('active');

    State.view_actual = view;
    Utils.el('header-title').textContent = Router.titles[view] || 'GES-JUD';

    Views.render(view, params);
  },

  titles: {
    dashboard:      'Dashboard',
    acciones:       'Acciones Judiciales',
    'detalle-accion': 'Detalle de Acción',
    participantes:  'Participantes',
    'admin-procesos': 'Administración — Procesos',
    'admin-usuarios': 'Administración — Usuarios',
  },
};

/* ═══════════════════════════════════════════════════════════
   VIEWS
   ═══════════════════════════════════════════════════════════ */
const Views = {
  render(view, params = {}) {
    const fn = {
      dashboard:        () => this.dashboard(),
      acciones:         () => this.acciones(),
      'detalle-accion': () => this.detalleAccion(params.id),
      participantes:    () => this.participantes(),
      'admin-procesos': () => this.adminProcesos(),
      'admin-usuarios': () => this.adminResponsables(),
    }[view];
    if (fn) fn();
  },

  /* ── DASHBOARD ─────────────────────────────────────── */
  async dashboard() {
    const el = Utils.el('view-dashboard');
    if (!State.proceso_activo) {
      el.innerHTML = `
        <div class="section-header"><h2>Dashboard</h2></div>
        <div class="card"><div class="card-body" style="text-align:center;padding:48px;color:var(--text-3)">
          <div style="font-size:36px;margin-bottom:12px">📂</div>
          <div>Selecciona un proceso en el panel izquierdo para comenzar.</div>
        </div></div>`;
      return;
    }
    el.innerHTML = `<div class="section-header"><h2>Dashboard</h2><span class="subtitle" id="dash-proceso-name">—</span></div>
      <!-- Leyenda semáforo -->
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;font-size:11px;color:var(--text-3)">
        <span style="font-weight:600;color:var(--text-2)">Convención semáforo:</span>
        <span class="semaforo VERDE"    style="padding:2px 10px">🟢 &gt; 5 días hábiles</span>
        <span class="semaforo AZUL"     style="padding:2px 10px">🔵 2–5 días hábiles</span>
        <span class="semaforo AMARILLO" style="padding:2px 10px">🟡 &lt; 2 días</span>
        <span class="semaforo ROJO"     style="padding:2px 10px">🔴 Vencido</span>
        <span class="semaforo GRIS"     style="padding:2px 10px">⚪ Cerrado</span>
      </div>
      <div class="stats-grid" id="dash-stats">
        <div class="stat-card gold"><div class="stat-icon">⚖</div><div class="stat-num" id="s-total">…</div><div class="stat-label">Total acciones</div></div>
        <div class="stat-card verde"><div class="stat-icon">🟢</div><div class="stat-num" id="s-verde">…</div><div class="stat-label">Verde &gt; 5 días</div></div>
        <div class="stat-card azul"><div class="stat-icon">🔵</div><div class="stat-num" id="s-azul">…</div><div class="stat-label">Azul 2–5 días</div></div>
        <div class="stat-card amarillo"><div class="stat-icon">🟡</div><div class="stat-num" id="s-amarillo">…</div><div class="stat-label">Amarillo &lt; 2 días</div></div>
        <div class="stat-card rojo"><div class="stat-icon">🔴</div><div class="stat-num" id="s-rojo">…</div><div class="stat-label">Rojo vencido</div></div>
        <div class="stat-card gris"><div class="stat-icon">⚪</div><div class="stat-num" id="s-gris">…</div><div class="stat-label">Cerradas</div></div>
      </div>
      <div class="card mt-16">
        <div class="card-header"><h3>Acciones urgentes</h3><span class="text-muted text-small">Ordenadas por proximidad al vencimiento</span></div>
        <div class="table-wrapper"><table>
          <thead><tr><th>Código</th><th>Tipo</th><th>Radicado</th><th>Accionante</th><th>Abogado</th><th>Días</th><th>Semáforo</th><th>Etapa</th></tr></thead>
          <tbody id="dash-table"><tr class="loading-row"><td colspan="8"><div class="spinner"></div></td></tr></tbody>
        </table></div>
      </div>`;

    try {
      const pid  = State.proceso_activo;
      const proc = State.procesos.find(p => p.id === pid);
      if (proc) Utils.el('dash-proceso-name').textContent = proc.nombre;

      const [stats, urgentes] = await Promise.all([
        API.statsProceso(pid),
        API.acciones(pid, '?semaforo=ROJO'),
      ]);

      Utils.el('s-total').textContent    = stats.total_acciones;
      Utils.el('s-verde').textContent    = stats.por_semaforo?.VERDE    || 0;
      Utils.el('s-azul').textContent     = stats.por_semaforo?.AZUL     || 0;
      Utils.el('s-amarillo').textContent = stats.por_semaforo?.AMARILLO || 0;
      Utils.el('s-rojo').textContent     = stats.por_semaforo?.ROJO     || 0;
      Utils.el('s-gris').textContent     = stats.por_semaforo?.GRIS     || 0;

      const tbody = Utils.el('dash-table');
      if (!urgentes.length) {
        tbody.innerHTML = `<tr class="empty-row"><td colspan="8">Sin acciones urgentes 🎉</td></tr>`;
        return;
      }
      tbody.innerHTML = urgentes.map(a => `
        <tr onclick="Router.go('detalle-accion',{id:${a.id}})">
          <td class="mono bold">${a.codigo}</td>
          <td>${Utils.tipo_accion(a.tipo_accion)}</td>
          <td class="mono">${a.radicado||'—'}</td>
          <td>${a.participante ? a.participante.nombre_completo : '—'}</td>
          <td>${a.abogado_responsable ? a.abogado_responsable.nombre_completo : '—'}</td>
          <td class="bold">${Utils.dias_label(a.dias_restantes)}</td>
          <td>${Utils.semaforo_html(a.semaforo)}</td>
          <td>${Utils.etapa_html(a.etapa)}</td>
        </tr>`).join('');
    } catch(e) { Toast.err('Error cargando dashboard: ' + e.message); }
  },

  /* ── ACCIONES ──────────────────────────────────────── */
  async acciones(filtros = {}) {
    if (!State.proceso_activo) {
      Utils.el('view-acciones').innerHTML = `
        <div class="section-header"><h2>Acciones Judiciales</h2></div>
        <div class="card"><div class="card-body" style="text-align:center;padding:48px;color:var(--text-3)">
          Selecciona un proceso primero.
        </div></div>`;
      return;
    }
    const el = Utils.el('view-acciones');
    el.innerHTML = `
      <div class="section-header">
        <h2>Acciones Judiciales</h2>
        <div class="gap-8">
          <button class="btn btn-secondary" onclick="Modals.exportarAcciones()">⬇ Reporte Excel</button>
          <button class="btn btn-primary" onclick="Modals.nuevaAccion()">+ Nueva acción</button>
        </div>
      </div>
      <!-- Leyenda semáforo -->
      <div style="display:flex;align-items:center;gap:14px;margin-bottom:10px;font-size:11px;flex-wrap:wrap">
        <span style="font-weight:600;color:var(--text-2)">Convención semáforo:</span>
        <span class="semaforo VERDE"    style="padding:2px 10px">🟢 &gt; 5 días hábiles</span>
        <span class="semaforo AZUL"     style="padding:2px 10px">🔵 2–5 días hábiles</span>
        <span class="semaforo AMARILLO" style="padding:2px 10px">🟡 &lt; 2 días</span>
        <span class="semaforo ROJO"     style="padding:2px 10px">🔴 Vencido</span>
      </div>
      <div class="filters-bar">
        <input id="f-buscar" class="filter-input wide" placeholder="Buscar por radicado, tema, accionante, inscripción…" oninput="Views._filtrarAcciones()">
        <select id="f-tipo-accion" class="filter-input" onchange="Views._filtrarAcciones()">
          <option value="">Todos los tipos</option>
          <option value="TUTELA">Tutela</option>
          <option value="DERECHO_PETICION">Derecho de Petición</option>
          <option value="PQRS">PQRS</option>
          <option value="OTROS">Otros</option>
        </select>
        <select id="f-etapa" class="filter-input" onchange="Views._filtrarAcciones()">
          <option value="">Todas las etapas</option>
          <option value="REGISTRADO">Registrado</option>
          <option value="ESPERA_INSUMOS">Esp. Insumos</option>
          <option value="EN_RESPUESTA">En Respuesta</option>
          <option value="RESPUESTA_ENVIADA">Resp. Enviada</option>
          <option value="ESPERA_FALLO_PRIMERA">Esp. Fallo 1ª</option>
          <option value="FALLO_PRIMERA">Fallo 1ª Instancia</option>
          <option value="IMPUGNACION_RECIBIDA">Impugnación</option>
          <option value="EN_RESPUESTA_SEGUNDA">Resp. 2ª</option>
          <option value="ESPERA_FALLO_SEGUNDA">Esp. Fallo 2ª</option>
          <option value="FALLO_SEGUNDA">Fallo 2ª Instancia</option>
          <option value="CERRADO">Cerrado</option>
          <option value="VENCIDO">Vencido</option>
        </select>
        <select id="f-semaforo" class="filter-input" onchange="Views._filtrarAcciones()">
          <option value="">Todos los semáforos</option>
          <option>VERDE</option><option>AZUL</option><option>AMARILLO</option><option>ROJO</option><option>GRIS</option>
        </select>
      </div>
      <div class="card">
        <div class="table-wrapper"><table>
          <thead><tr>
            <th>Código</th><th>Tipo</th><th>Radicado</th>
            <th>Accionante(s)</th><th>Inscripción</th><th>Cédula</th>
            <th>Abogado</th><th>Vence</th><th>Días</th><th>Semáforo</th><th>Etapa</th>
          </tr></thead>
          <tbody id="acciones-tbody"><tr class="loading-row"><td colspan="12"><div class="spinner"></div></td></tr></tbody>
        </table></div>
      </div>`;

    await this._cargarAcciones();
  },

  _accionesData: [],

  async _cargarAcciones() {
    try {
      const pid = State.proceso_activo;
      State._accionesCache = await API.acciones(pid);
      Views._filtrarAcciones();
    } catch(e) { Toast.err('Error cargando acciones: ' + e.message); }
  },

  _filtrarAcciones() {
    const buscar     = (Utils.el('f-buscar')?.value || '').toLowerCase();
    const tipoAcc    = Utils.el('f-tipo-accion')?.value || '';
    const etapa      = Utils.el('f-etapa')?.value || '';
    const semaforo   = Utils.el('f-semaforo')?.value || '';
    const data       = State._accionesCache || [];

    const filtradas = data.filter(a => {
      // Texto: busca en accionantes múltiples e inscripción
      const accs = a.accionantes || [];
      const accsNombre = accs.map(p => p.nombre_completo||'').join(' ').toLowerCase();
      const accsInsc   = accs.map(p => p.numero_inscripcion||'').join(' ').toLowerCase();
      const accsDoc    = accs.map(p => `${p.tipo_documento||''} ${p.numero_documento||''}`).join(' ').toLowerCase();
      const matchTxt = !buscar ||
        (a.radicado||'').toLowerCase().includes(buscar) ||
        (a.tema||'').toLowerCase().includes(buscar) ||
        (a.codigo||'').toLowerCase().includes(buscar) ||
        accsNombre.includes(buscar) || accsInsc.includes(buscar) || accsDoc.includes(buscar) ||
        (a.participante?.nombre_completo||'').toLowerCase().includes(buscar);
      const matchTipo     = !tipoAcc   || a.tipo_accion === tipoAcc;
      const matchEtapa    = !etapa     || a.etapa       === etapa;
      const matchSemaforo = !semaforo  || a.semaforo    === semaforo;
      return matchTxt && matchTipo && matchEtapa && matchSemaforo;
    });

    const tbody = Utils.el('acciones-tbody');
    if (!tbody) return;

    if (!filtradas.length) {
      tbody.innerHTML = `<tr class="empty-row"><td colspan="12">Sin resultados</td></tr>`;
      return;
    }
    const esAdmin = ['ADMIN'].includes(State.user?.rol_global);
    tbody.innerHTML = filtradas.map(a => {
      // Accionantes: mostrar lista o participante legacy
      const accs = a.accionantes && a.accionantes.length ? a.accionantes : (a.participante ? [a.participante] : []);
      const nombresAcc = accs.length ? accs.map(p => p.nombre_completo).join('<br>') : '—';
      const inscAcc    = accs.length ? accs.map(p => p.numero_inscripcion || '—').join('<br>') : '—';
      const docAcc     = accs.length ? accs.map(p => `${p.tipo_documento||''} ${p.numero_documento||''}`).join('<br>') : '—';
      return `
      <tr onclick="Router.go('detalle-accion',{id:${a.id}})">
        <td class="mono bold">${a.codigo}</td>
        <td>${Utils.tipo_accion(a.tipo_accion)}</td>
        <td class="mono">${a.radicado||'—'}</td>
        <td class="bold">${nombresAcc}</td>
        <td class="mono">${inscAcc}</td>
        <td class="mono">${docAcc}</td>
        <td>${a.abogado_responsable ? a.abogado_responsable.nombre : '—'}</td>
        <td>${Utils.fmt_fecha(a.fecha_vencimiento)}</td>
        <td>${Utils.dias_label(a.dias_restantes)}</td>
        <td>${Utils.semaforo_html(a.semaforo)}</td>
        <td>${Utils.etapa_html(a.etapa)}</td>
        <td onclick="event.stopPropagation()">
          ${esAdmin ? `<button class="btn btn-sm btn-danger" onclick="Actions.eliminarAccion(${a.id})">🗑</button>` : ''}
        </td>
      </tr>`;
    }).join('');
  },

  /* ── DETALLE ACCIÓN ────────────────────────────────── */
  _flujo_etapas: [
    { id:'REGISTRADO',           label:'Registrada',       icon:'📝', obligatorio:true  },
    { id:'ESPERA_INSUMOS',       label:'Insumos',          icon:'📎', obligatorio:true  },
    { id:'EN_RESPUESTA',         label:'En Respuesta',     icon:'✍',  obligatorio:true  },
    { id:'RESPUESTA_ENVIADA',    label:'Resp. Enviada',    icon:'📤', obligatorio:true  },
    { id:'ESPERA_FALLO_PRIMERA', label:'Esp. Fallo 1ª',   icon:'⏳', obligatorio:true  },
    { id:'FALLO_PRIMERA',        label:'Fallo 1ª Inst.',   icon:'⚖',  obligatorio:true  },
    { id:'IMPUGNACION_RECIBIDA', label:'Impugnación',      icon:'↩',  obligatorio:false },
    { id:'EN_RESPUESTA_SEGUNDA', label:'Resp. 2ª',         icon:'✍',  obligatorio:false },
    { id:'ESPERA_FALLO_SEGUNDA', label:'Esp. Fallo 2ª',   icon:'⏳', obligatorio:false },
    { id:'FALLO_SEGUNDA',        label:'Fallo 2ª Inst.',   icon:'⚖',  obligatorio:false },
    { id:'CERRADO',              label:'Cerrado',          icon:'✓',  obligatorio:false },
  ],

  _flujo_html(etapa_actual) {
    const idx_actual = this._flujo_etapas.findIndex(e => e.id === etapa_actual);
    return `<div class="flujo-stepper">` +
      this._flujo_etapas.map((e, i) => {
        const estado = i < idx_actual ? 'done' : i === idx_actual ? 'current' : 'pending';
        const cls_opt = !e.obligatorio ? ' opcional' : '';
        return `<div class="flujo-step ${estado}${cls_opt}" title="${e.label}">
          <div class="flujo-dot">${estado === 'done' ? '✓' : e.icon}</div>
          <div class="flujo-label">${e.label}${!e.obligatorio ? ' <span class="opt-tag">opt.</span>' : ''}</div>
        </div>`;
      }).join('<div class="flujo-conector"></div>') +
    `</div>`;
  },

  async detalleAccion(id) {
    const el = Utils.el('view-detalle-accion');
    el.innerHTML = `<div style="text-align:center;padding:48px"><div class="spinner"></div></div>`;

    try {
      const a = await API.accion(id);
      State.accion_detalle = a;

      const esAdmin = ['ADMIN','GESTOR'].includes(State.user?.rol_global);
      // archivos: ahora se muestran en la pestaña Insumos → _cargarArchivos()

      el.innerHTML = `
        <div class="section-header">
          <button class="btn btn-ghost btn-sm" onclick="Router.go('acciones')">← Volver</button>
          <h2 style="flex:1">${a.codigo}</h2>
          <div class="gap-8">
            <button class="btn btn-secondary btn-sm" onclick="Modals.editarAccion(${a.id})">✏ Editar</button>
            ${esAdmin ? `<button class="btn btn-secondary btn-sm" onclick="Modals.asignarResponsables(${a.id})">👤 Asignar</button>` : ''}
            <button class="btn btn-secondary btn-sm" onclick="Modals.cambiarEtapa(${a.id},'${a.etapa}')">↕ Etapa</button>
            <button class="btn btn-primary btn-sm"   onclick="Modals.solicitarInsumo(${a.id})">+ Insumo</button>
            <button class="btn btn-secondary btn-sm" onclick="Modals.registrarRespuesta(${a.id})">📄 Respuesta</button>
            ${esAdmin ? `<button class="btn btn-danger btn-sm" onclick="Actions.eliminarAccion(${a.id})">🗑 Eliminar</button>` : ''}
          </div>
        </div>

        ${this._flujo_html(a.etapa)}

        <div class="card mb-12">
          <div class="card-body">
            <div class="info-grid">
              <div class="info-item"><div class="info-label">Tipo</div><div class="info-value">${Utils.tipo_accion(a.tipo_accion)}</div></div>
              <div class="info-item"><div class="info-label">Radicado</div><div class="info-value mono">${a.radicado||'—'}</div></div>
              <div class="info-item"><div class="info-label">Juzgado</div><div class="info-value">${a.juzgado||'—'}</div></div>
              <div class="info-item"><div class="info-label">Tema</div><div class="info-value">${a.tema||'—'}</div></div>
              <div class="info-item span-2" style="grid-column:1/-1">
                <div class="info-label">Accionante(s)</div>
                <div class="info-value" id="accionantes-chips">
                  ${(a.accionantes&&a.accionantes.length) ? a.accionantes.map(p=>`
                    <span class="accionante-chip">
                      ${p.nombre_completo}
                      ${p.numero_inscripcion ? ` <span style="opacity:.6">· Insc. ${p.numero_inscripcion}</span>` : ''}
                      <span class="chip-del" onclick="Actions.quitarAcicionante(${a.id},${p.id})" title="Quitar">✕</span>
                    </span>`).join('') : '<span class="text-muted">Sin accionante</span>'}
                  <button class="btn btn-ghost btn-sm" style="margin-left:4px;font-size:10px"
                    onclick="Modals.agregarAcicionante(${a.id})">+ Accionante</button>
                </div>
              </div>
              <div class="info-item"><div class="info-label">Abogado responsable</div><div class="info-value">${a.abogado_responsable ? (a.abogado_responsable.nombre||a.abogado_responsable.nombre_completo||'—') : '—'}</div></div>
              <div class="info-item"><div class="info-label">Resp. Equipo Técnico</div><div class="info-value">${a.resp_equipo_tecnico ? (a.resp_equipo_tecnico.nombre||a.resp_equipo_tecnico.nombre_completo||'—') : '—'}</div></div>
              <div class="info-item"><div class="info-label">Recepción</div><div class="info-value">${Utils.fmt_fecha(a.fecha_recepcion)}</div></div>
              <div class="info-item"><div class="info-label">Vencimiento</div><div class="info-value">${Utils.fmt_fecha(a.fecha_vencimiento)}</div></div>
              <div class="info-item"><div class="info-label">Días restantes</div><div class="info-value">${Utils.dias_label(a.dias_restantes)}</div></div>
              <div class="info-item"><div class="info-label">Semáforo</div><div class="info-value">${Utils.semaforo_html(a.semaforo)}</div></div>
              <div class="info-item"><div class="info-label">Etapa actual</div><div class="info-value">${Utils.etapa_html(a.etapa)}</div></div>
            </div>
            <div class="divider"></div>
            <div style="display:flex;gap:20px;flex-wrap:wrap;align-items:center">
              <div class="info-item" style="margin:0">
                <span style="font-size:11px;color:var(--text-3)">Reclamación previa: </span>
                <span style="font-size:12px;font-weight:600;color:${a.reclamacion_previa ? 'var(--gold-light)' : 'var(--text-3)'}">
                  ${a.reclamacion_previa ? '✓ Sí' : '✗ No'}
                </span>
              </div>
              <div class="info-item" style="margin:0">
                <span style="font-size:11px;color:var(--text-3)">Cambio de estado: </span>
                <span style="font-size:12px;font-weight:600;color:${a.cambio_estado ? 'var(--gold-light)' : 'var(--text-3)'}">
                  ${a.cambio_estado ? '✓ Sí' : '✗ No'}
                </span>
              </div>
            </div>
            ${a.observaciones ? `<div class="divider"></div><div class="info-label" style="margin-bottom:4px">Observaciones</div><div style="color:var(--text-2);font-size:12px">${a.observaciones}</div>` : ''}
          </div>
        </div>

        <div class="tabs">
          <button class="tab-btn active" onclick="Views._tab(this,'tab-demanda')">📋 Demanda</button>
          <button class="tab-btn" onclick="Views._tab(this,'tab-insumos')">📎 Insumos</button>
          <button class="tab-btn" onclick="Views._tab(this,'tab-respuestas')">📄 Respuestas</button>
          <button class="tab-btn" onclick="Views._tab(this,'tab-cronologia')">🕒 Cronología</button>
        </div>

        <!-- TAB DEMANDA -->
        <div id="tab-demanda" class="tab-panel active">
          ${Views._renderSeccionHTML(a.id, 'DEMANDA', 'PRIMERA', '📌 Primera instancia')}
          ${Views._renderSeccionHTML(a.id, 'DEMANDA', 'SEGUNDA', '📌 Segunda instancia')}
          <div id="viewer-DEMANDA" class="archivo-viewer-panel" style="display:none">
            <div class="archivo-viewer-header">
              <span>Previsualizando: <strong id="vn-DEMANDA"></strong></span>
              <button class="btn btn-ghost btn-sm" onclick="Actions.cerrarVisor('DEMANDA')">✕ Cerrar</button>
            </div>
            <div id="vc-DEMANDA"></div>
          </div>
        </div>

        <!-- TAB INSUMOS -->
        <div id="tab-insumos" class="tab-panel">
          <!-- Tabla de insumos técnicos -->
          <div class="card mb-12" style="padding:0">
            <div class="card-header" style="padding:10px 14px">
              <span style="font-size:12px;font-weight:600;color:var(--text-2)">📎 Solicitudes de insumos técnicos</span>
              <button class="btn btn-primary btn-sm" onclick="Modals.solicitarInsumo(${a.id})">+ Nuevo insumo</button>
            </div>
            <div class="table-wrapper"><table>
              <thead><tr><th>Instancia</th><th>Tipo</th><th>Responsable</th><th>Límite</th><th>Estado</th><th></th></tr></thead>
              <tbody id="tabla-insumos"><tr class="loading-row"><td colspan="6"><div class="spinner"></div></td></tr></tbody>
            </table></div>
          </div>
          ${Views._renderSeccionHTML(a.id, 'INSUMOS', 'PRIMERA', '📌 Primera instancia')}
          ${Views._renderSeccionHTML(a.id, 'INSUMOS', 'SEGUNDA', '📌 Segunda instancia')}
          <div id="viewer-INSUMOS" class="archivo-viewer-panel" style="display:none">
            <div class="archivo-viewer-header">
              <span>Previsualizando: <strong id="vn-INSUMOS"></strong></span>
              <button class="btn btn-ghost btn-sm" onclick="Actions.cerrarVisor('INSUMOS')">✕ Cerrar</button>
            </div>
            <div id="vc-INSUMOS"></div>
          </div>
        </div>

        <!-- TAB RESPUESTAS -->
        <div id="tab-respuestas" class="tab-panel">
          <!-- Tabla de respuestas registradas -->
          <div class="card mb-12" style="padding:0">
            <div class="card-header" style="padding:10px 14px">
              <span style="font-size:12px;font-weight:600;color:var(--text-2)">📄 Respuestas registradas</span>
              <button class="btn btn-secondary btn-sm" onclick="Modals.registrarRespuesta(${a.id})">+ Registrar respuesta</button>
            </div>
            <div class="table-wrapper"><table>
              <thead><tr><th>Tipo</th><th>Postura</th><th>Elaborado por</th><th>Revisado por</th><th>Enviado</th><th></th></tr></thead>
              <tbody id="tabla-respuestas"><tr class="loading-row"><td colspan="6"><div class="spinner"></div></td></tr></tbody>
            </table></div>
          </div>
          ${Views._renderSeccionHTML(a.id, 'RESPUESTAS', 'PRIMERA', '📌 Primera instancia')}
          ${Views._renderSeccionHTML(a.id, 'RESPUESTAS', 'SEGUNDA', '📌 Segunda instancia')}
          <div id="viewer-RESPUESTAS" class="archivo-viewer-panel" style="display:none">
            <div class="archivo-viewer-header">
              <span>Previsualizando: <strong id="vn-RESPUESTAS"></strong></span>
              <button class="btn btn-ghost btn-sm" onclick="Actions.cerrarVisor('RESPUESTAS')">✕ Cerrar</button>
            </div>
            <div id="vc-RESPUESTAS"></div>
          </div>
        </div>

        <!-- TAB CRONOLOGÍA -->
        <div id="tab-cronologia" class="tab-panel">
          <div class="timeline" id="timeline-items"></div>
        </div>`;

      // Cargar todas las secciones en paralelo
      this._cargarInsumos(a.id);
      this._cargarRespuestas(a.id);
      this._cargarCronologia(a.id);
      // Archivos y notas de cada sección × instancia
      ['DEMANDA','INSUMOS','RESPUESTAS'].forEach(sec =>
        ['PRIMERA','SEGUNDA'].forEach(inst => {
          this._cargarArchivosSec(a.id, sec, inst);
          this._cargarNota(a.id, sec, inst);
        })
      );

    } catch(e) { Toast.err('Error cargando acción: ' + e.message); }
  },

  _tab(btn, panelId) {
    Utils.qsa('.tab-btn').forEach(b => b.classList.remove('active'));
    Utils.qsa('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    const panel = Utils.el(panelId);
    if (panel) panel.classList.add('active');
  },

  async _cargarInsumos(accion_id) {
    try {
      const tbody = Utils.el('tabla-insumos');
      if (!tbody) return;
      const data = await API.get(`/acciones/${accion_id}/insumos`);
      if (!data || !data.length) {
        tbody.innerHTML = `<tr class="empty-row"><td colspan="6">Sin insumos. Usa "+ Insumo".</td></tr>`;
        return;
      }
      tbody.innerHTML = data.map(i => `
        <tr>
          <td><span class="etapa etapa-${i.instancia === 'SEGUNDA' ? 'ESPERA_FALLO_SEGUNDA' : 'ESPERA_FALLO_PRIMERA'}">${i.instancia||'PRIMERA'}</span></td>
          <td>${i.tipos_label||i.tipos_insumo?.join(', ')||'—'}${i.otro_tipo ? ` — ${i.otro_tipo}` : ''}</td>
          <td>${i.responsable_nombre || i.equipo_responsable || '—'}</td>
          <td>${Utils.fmt_fecha(i.fecha_limite)}</td>
          <td><span class="etapa etapa-${i.estado === 'RECIBIDO_COMPLETO' ? 'ENVIADO' : i.estado === 'SOLICITADO' ? 'ESPERA_INSUMOS' : 'REGISTRADO'}">${i.estado}</span></td>
          <td class="gap-8">
            ${i.estado === 'SOLICITADO' ? `<button class="btn btn-sm btn-success" onclick="Actions.recibirInsumo(${i.id},this)">✓ Entregar</button>` : ''}
            ${i.archivo ? `<button class="btn btn-sm btn-secondary" onclick="Actions.descargarInsumo(${i.id})">⬇ Archivo</button>` : ''}
          </td>
        </tr>`).join('');
    } catch(e) {
      const tbody = Utils.el('tabla-insumos');
      if (tbody) tbody.innerHTML = `<tr class="empty-row"><td colspan="6">Sin insumos. Usa "+ Insumo".</td></tr>`;
    }
  },

  async _cargarArchivos(accion_id) {
    try {
      const data    = await API.get(`/acciones/${accion_id}/archivos`);
      const cont    = Utils.el('archivos-lista');
      if (!cont) return;

      if (!data.length) {
        cont.innerHTML = `<div style="color:var(--text-3);font-size:12px;padding:8px 0">Sin documentos adjuntos aún.</div>`;
        return;
      }

      const instGrupos = { PRIMERA: [], SEGUNDA: [] };
      data.forEach(f => {
        const g = f.instancia === 'SEGUNDA' ? 'SEGUNDA' : 'PRIMERA';
        instGrupos[g].push(f);
      });

      const renderGrupo = (titulo, archivos) => archivos.length === 0 ? '' : `
        <div style="margin-bottom:8px">
          <div style="font-size:11px;color:var(--text-3);margin-bottom:4px;text-transform:uppercase;letter-spacing:.5px">${titulo}</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${archivos.map(f => `
              <span class="archivo-chip">
                <span style="font-size:13px">${f.es_pdf?'📄':f.es_imagen?'🖼':'📝'}</span>
                <span style="max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${f.nombre_original}">${f.nombre_original}</span>
                <span style="font-size:10px;color:var(--text-3)">${f.tipo_label}</span>
                <button class="btn btn-ghost" style="padding:1px 5px;font-size:10px" title="Ver"
                  onclick="Actions.verArchivo(${f.id},'${f.nombre_original.replace(/'/g,"\\'")}',${f.es_pdf},${f.es_imagen},${accion_id})">👁</button>
                <button class="btn btn-ghost" style="padding:1px 5px;font-size:10px" title="Descargar"
                  onclick="Actions.descargarArchivo(${f.id},${accion_id})">⬇</button>
                <span class="chip-del" title="Eliminar" onclick="Actions.eliminarArchivo(${f.id},${accion_id})">🗑</span>
              </span>`).join('')}
          </div>
        </div>`;

      cont.innerHTML =
        renderGrupo('Primera instancia', instGrupos.PRIMERA) +
        renderGrupo('Segunda instancia', instGrupos.SEGUNDA);
    } catch(e) {
      const cont = Utils.el('archivos-lista');
      if (cont) cont.innerHTML = '';
    }
  },

  /* ── RENDER HELPER: bloque instancia con archivos + nota ─ */
  _renderSeccionHTML(accion_id, seccion, instancia, titulo) {
    const key = `${seccion}_${instancia}`;
    return `
      <div class="instancia-block">
        <div class="instancia-block-title">${titulo}</div>

        <!-- Archivos -->
        <div class="instancia-archivos-row">
          <span style="font-size:11px;color:var(--text-3)">📎 Documentos</span>
          <button class="btn btn-ghost btn-sm"
            onclick="Modals.subirArchivo(${accion_id},'${seccion}','${instancia}')">
            + Subir documento
          </button>
        </div>
        <div id="arc-${key}" style="min-height:24px;margin-bottom:10px">
          <div class="spinner" style="height:20px;width:20px"></div>
        </div>

        <!-- Texto / Notas -->
        <div style="font-size:11px;color:var(--text-3);margin-bottom:4px">📝 Texto / Notas</div>
        <div style="display:flex;gap:8px;align-items:flex-start">
          <textarea id="nota-${key}" class="nota-area"
            placeholder="Escribe aquí observaciones, resumen del auto, argumentos o cualquier texto relacionado…"></textarea>
          <button class="btn btn-primary btn-sm" style="white-space:nowrap"
            onclick="Actions.guardarNota(${accion_id},'${seccion}','${instancia}')">
            💾 Guardar
          </button>
        </div>
        <div id="nota-meta-${key}" style="font-size:10px;color:var(--text-3);margin-top:3px"></div>
      </div>`;
  },

  /* ── CARGAR ARCHIVOS de una sección × instancia ─────── */
  async _cargarArchivosSec(accion_id, seccion, instancia) {
    const key  = `${seccion}_${instancia}`;
    const cont = Utils.el(`arc-${key}`);
    if (!cont) return;
    try {
      const data = await API.get(
        `/acciones/${accion_id}/archivos?seccion=${seccion}&instancia=${instancia}`
      );
      if (!data.length) {
        cont.innerHTML = '<span style="color:var(--text-3);font-size:11px">Sin documentos en esta instancia.</span>';
        return;
      }
      cont.innerHTML = data.map(f => `
        <span class="archivo-chip">
          <span style="font-size:13px">${f.es_pdf ? '📄' : f.es_imagen ? '🖼' : '📝'}</span>
          <span style="max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
            title="${f.nombre_original}">${f.nombre_original}</span>
          <span style="font-size:10px;color:var(--text-3)">${f.tipo_label}</span>
          <button class="btn btn-ghost" style="padding:1px 5px;font-size:10px" title="Ver"
            onclick="Actions.verArchivo(${f.id},'${f.nombre_original.replace(/'/g,"\\'")}',${f.es_pdf},${f.es_imagen},${accion_id},'${seccion}')">👁</button>
          <button class="btn btn-ghost" style="padding:1px 5px;font-size:10px" title="Descargar"
            onclick="Actions.descargarArchivo(${f.id},${accion_id})">⬇</button>
          <span class="chip-del" title="Eliminar"
            onclick="Actions.eliminarArchivo(${f.id},${accion_id},'${seccion}','${instancia}')">🗑</span>
        </span>`).join('');
    } catch(e) {
      if (cont) cont.innerHTML = '<span style="color:var(--rojo-text);font-size:11px">Error cargando archivos.</span>';
    }
  },

  /* ── CARGAR NOTA de una sección × instancia ──────────── */
  async _cargarNota(accion_id, seccion, instancia) {
    const key  = `${seccion}_${instancia}`;
    const el   = Utils.el(`nota-${key}`);
    const meta = Utils.el(`nota-meta-${key}`);
    if (!el) return;
    try {
      const data = await API.get(
        `/acciones/${accion_id}/notas?seccion=${seccion}&instancia=${instancia}`
      );
      el.value = data.contenido || '';
      if (meta && data.updated_by) {
        meta.textContent = `Guardado por ${data.updated_by} — ${Utils.fmt_dt(data.updated_at)}`;
      }
    } catch(e) { /* sin nota aún */ }
  },

  async _cargarRespuestas(accion_id) {
    try {
      const data  = await API.respuestasAccion(accion_id);
      const tbody = Utils.el('tabla-respuestas');
      if (!tbody) return;

      if (!data.length) {
        tbody.innerHTML = `<tr class="empty-row"><td colspan="6">Sin respuestas registradas.</td></tr>`;
        return;
      }
      tbody.innerHTML = data.map(r => `
        <tr>
          <td>${r.tipo_respuesta}</td>
          <td>${r.postura||'—'}</td>
          <td>${r.elaborado_por ? r.elaborado_por.nombre_completo : '—'}</td>
          <td>${r.revisado_por ? r.revisado_por.nombre_completo : '—'}</td>
          <td>${Utils.fmt_fecha(r.fecha_envio)}</td>
          <td>${!r.revisado_por_id ? `<button class="btn btn-sm btn-success" onclick="Actions.aprobarRespuesta(${r.id})">✓ Aprobar</button>` : '<span class="text-muted">Aprobada</span>'}</td>
        </tr>`).join('');
    } catch(e) {}
  },

  async _cargarCronologia(accion_id) {
    try {
      const data = await API.cronologia(accion_id);
      const cont = Utils.el('timeline-items');
      if (!cont) return;

      if (!data.length) {
        cont.innerHTML = `<div style="color:var(--text-3);padding:20px">Sin eventos registrados.</div>`;
        return;
      }
      const iconos = {
        REGISTRO:'📝', CAMBIO_ETAPA:'↕', ASIGNACION:'👤',
        INSUMO_SOLICITADO:'📎', INSUMO_RECIBIDO:'✅',
        RESPUESTA_REGISTRADA:'📄', RESPUESTA_APROBADA:'✓',
      };
      cont.innerHTML = data.map(e => `
        <div class="timeline-item">
          <div class="timeline-dot">${iconos[e.tipo_evento]||'●'}</div>
          <div class="timeline-body">
            <div class="timeline-event">${e.tipo_evento.replace(/_/g,' ')}</div>
            <div class="timeline-desc">${e.descripcion}</div>
            <div class="timeline-date">${Utils.fmt_dt(e.fecha_evento)} — ${e.usuario||'Sistema'}</div>
          </div>
        </div>`).join('');
    } catch(e) {}
  },

  /* ── PARTICIPANTES ─────────────────────────────────── */
  _pState: { page:1, proceso_id:null, q:'', nivel:'', modalidad:'', estado:'', genero:'' },

  async participantes() {
    Views._pState = { page:1, proceso_id: State.proceso_activo, q:'', nivel:'', modalidad:'', estado:'', genero:'' };
    const el = Utils.el('view-participantes');

    // Armar opciones del selector de proceso
    const opcionesProceso = State.procesos.map(p =>
      `<option value="${p.id}" ${p.id === State.proceso_activo ? 'selected' : ''}>${p.codigo} — ${p.nombre}</option>`
    ).join('');

    el.innerHTML = `
      <div class="section-header">
        <h2>Aspirantes / Empleados</h2>
        <div class="gap-8">
          <button class="btn btn-secondary" onclick="Views._descargarPlantilla()">⬇ Plantilla Excel</button>
          <button class="btn btn-primary"   onclick="Modals.importarParticipantes()">📂 Cargar base masiva</button>
        </div>
      </div>

      <!-- Selector de proceso obligatorio -->
      <div class="card mb-12" id="p-selector-card">
        <div class="card-body" style="padding:14px 18px">
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
            <div style="font-size:12px;color:var(--text-2);white-space:nowrap">
              <strong style="color:var(--gold-light)">Proceso de selección:</strong>
            </div>
            <select id="p-proceso-sel" class="filter-input" style="flex:1;min-width:200px"
              onchange="Views._pCambiarProceso()">
              <option value="">— Seleccionar proceso —</option>
              ${opcionesProceso}
            </select>
            <span id="p-proceso-badge" class="text-muted text-small"></span>
          </div>
        </div>
      </div>

      <!-- Filtros (ocultos hasta seleccionar proceso) -->
      <div id="p-filtros-section" style="${State.proceso_activo ? '' : 'display:none'}">
        <div class="card mb-12">
          <div class="card-body" style="padding:12px 16px">
            <div class="filters-bar" style="margin-bottom:0;gap:8px">
              <input id="p-buscar" class="filter-input wide"
                placeholder="Buscar por inscripción, cédula, nombre, empleo…"
                oninput="Views._pFiltrar()">
              <select id="p-nivel"     class="filter-input" onchange="Views._pFiltrar()"><option value="">Nivel</option></select>
              <select id="p-modalidad" class="filter-input" onchange="Views._pFiltrar()"><option value="">Modalidad</option></select>
              <select id="p-estado"    class="filter-input" onchange="Views._pFiltrar()"><option value="">Estado proceso</option></select>
              <select id="p-genero"    class="filter-input" onchange="Views._pFiltrar()">
                <option value="">Género</option>
                <option>Masculino</option><option>Femenino</option><option>Otro</option>
              </select>
              <button class="btn btn-ghost btn-sm" onclick="Views._pLimpiar()">✕ Limpiar</button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3>Listado de aspirantes</h3>
            <span class="text-muted text-small" id="p-total-label"></span>
            <div class="gap-8" style="margin-left:auto">
              <button class="btn btn-ghost btn-sm" id="p-prev" onclick="Views._pPagina(-1)" disabled>‹ Anterior</button>
              <span id="p-pag-info" class="text-muted text-small" style="align-self:center"></span>
              <button class="btn btn-ghost btn-sm" id="p-next" onclick="Views._pPagina(1)">Siguiente ›</button>
            </div>
          </div>
          <div class="table-wrapper"><table>
            <thead><tr>
              <th>Inscripción</th><th>Documento</th><th>Nombre completo</th>
              <th>Empleo</th><th>Nivel</th><th>Modalidad</th><th>Género</th><th>Estado proceso</th><th></th>
            </tr></thead>
            <tbody id="participantes-tbody">
              <tr class="loading-row"><td colspan="9"><div class="spinner"></div></td></tr>
            </tbody>
          </table></div>
        </div>
      </div>

      <!-- Mensaje cuando no hay proceso seleccionado -->
      <div id="p-sin-proceso" style="${State.proceso_activo ? 'display:none' : ''}">
        <div class="card">
          <div class="card-body" style="text-align:center;padding:52px;color:var(--text-3)">
            <div style="font-size:36px;margin-bottom:14px">📂</div>
            <div style="font-size:14px;margin-bottom:6px">Selecciona un proceso de selección arriba</div>
            <div style="font-size:12px">La base de aspirantes está organizada por proceso</div>
          </div>
        </div>
      </div>`;

    if (State.proceso_activo) {
      await Views._pIniciarConProceso(State.proceso_activo);
    }
  },

  async _pCambiarProceso() {
    const sel = Utils.el('p-proceso-sel');
    const pid = parseInt(sel?.value) || null;
    Views._pState.proceso_id = pid;
    Views._pState.page = 1;

    const filtros = Utils.el('p-filtros-section');
    const sinProc = Utils.el('p-sin-proceso');

    if (!pid) {
      if (filtros) filtros.style.display = 'none';
      if (sinProc) sinProc.style.display = '';
      return;
    }

    if (filtros) filtros.style.display = '';
    if (sinProc) sinProc.style.display = 'none';
    await Views._pIniciarConProceso(pid);
  },

  async _pIniciarConProceso(pid) {
    Views._pState.proceso_id = pid;
    const tbody = Utils.el('participantes-tbody');
    if (tbody) tbody.innerHTML = `<tr class="loading-row"><td colspan="9"><div class="spinner"></div></td></tr>`;

    try {
      const filtros = await API.filtrosParticipantes(`?proceso_id=${pid}`);
      ['niveles','modalidades','estados'].forEach((key, i) => {
        const sel = Utils.el(['p-nivel','p-modalidad','p-estado'][i]);
        if (!sel) return;
        // Limpiar opciones anteriores (mantener "Todos")
        while (sel.options.length > 1) sel.remove(1);
        filtros[key].forEach(v => {
          const opt = document.createElement('option'); opt.value = v; opt.textContent = v;
          sel.appendChild(opt);
        });
      });
    } catch(e) {}

    await Views._pCargar();
  },

  _pTimer: null,
  _pFiltrar() {
    clearTimeout(Views._pTimer);
    Views._pTimer = setTimeout(() => {
      Views._pState.page = 1;
      Views._pCargar();
    }, 350);
  },

  _pLimpiar() {
    ['p-buscar','p-nivel','p-modalidad','p-estado','p-genero'].forEach(id => {
      const el = Utils.el(id); if (el) el.value = '';
    });
    Views._pState.page = 1;
    Views._pCargar();
  },

  _pPagina(delta) {
    Views._pState.page = Math.max(1, Views._pState.page + delta);
    Views._pCargar();
  },

  async _pCargar() {
    const s = Views._pState;
    if (!s.proceso_id) return;

    const q         = Utils.el('p-buscar')?.value.trim() || '';
    const nivel     = Utils.el('p-nivel')?.value         || '';
    const modalidad = Utils.el('p-modalidad')?.value     || '';
    const estado    = Utils.el('p-estado')?.value        || '';
    const genero    = Utils.el('p-genero')?.value        || '';

    const params = new URLSearchParams({
      proceso_id: s.proceso_id, page: s.page, per_page: 50,
      ...(q         && { q }),
      ...(nivel     && { nivel }),
      ...(modalidad && { modalidad }),
      ...(estado    && { estado }),
      ...(genero    && { genero }),
    });

    const tbody = Utils.el('participantes-tbody');
    if (tbody) tbody.innerHTML = `<tr class="loading-row"><td colspan="9"><div class="spinner"></div></td></tr>`;

    try {
      const data = await API.listarParticipantes(`?${params}`);

      const lbl = Utils.el('p-total-label');
      if (lbl) lbl.textContent = `${data.total.toLocaleString('es-CO')} aspirantes`;
      const pag = Utils.el('p-pag-info');
      if (pag) pag.textContent = `Pág. ${data.page} / ${data.pages || 1}`;
      const prev = Utils.el('p-prev'); if (prev) prev.disabled = data.page <= 1;
      const next = Utils.el('p-next'); if (next) next.disabled = data.page >= data.pages;

      if (!tbody) return;
      if (!data.items.length) {
        tbody.innerHTML = `<tr class="empty-row"><td colspan="9">Sin aspirantes en este proceso. Importa la base masiva.</td></tr>`;
        return;
      }

      const GENERO = { Masculino:'♂', Femenino:'♀', Otro:'⚧', M:'♂', F:'♀' };
      tbody.innerHTML = data.items.map(p => `
        <tr>
          <td class="mono">${p.numero_inscripcion || '—'}</td>
          <td class="mono">${p.tipo_documento} ${p.numero_documento}</td>
          <td class="bold">${p.nombre_completo}</td>
          <td>${p.empleo || '—'}</td>
          <td>${p.nivel  || '—'}</td>
          <td>${p.modalidad || '—'}</td>
          <td style="text-align:center">${GENERO[p.genero] || p.genero || '—'}</td>
          <td>${p.estado_proceso ? `<span class="participante-tag">${p.estado_proceso}</span>` : '—'}</td>
          <td>
            <div class="row-actions">
              <button class="btn btn-sm btn-ghost" title="Historial" onclick="Views._historialParticipante(${p.id},'${p.nombre_completo.replace(/'/g,"\\'")}')">📋</button>
              <button class="btn btn-sm btn-ghost" title="Editar" onclick="Modals.editarParticipante(${p.id})">✏</button>
              ${State.user?.rol_global === 'ADMIN' ? `<button class="btn btn-sm btn-danger" title="Eliminar" onclick="Actions.eliminarParticipante(${p.id})">🗑</button>` : ''}
            </div>
          </td>
        </tr>`).join('');
    } catch(e) {
      if (tbody) tbody.innerHTML = `<tr class="empty-row"><td colspan="9">Error: ${e.message}</td></tr>`;
    }
  },

  async _descargarPlantilla() {
    const a = document.createElement('a');
    a.href  = `/api/participantes/plantilla?token=${State.token}`;
    // La plantilla requiere auth → usar fetch + blob
    try {
      const res = await fetch('/api/participantes/plantilla', {
        headers: { 'Authorization': `Bearer ${State.token}` }
      });
      if (!res.ok) { Toast.err('Error generando plantilla'); return; }
      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const el   = document.createElement('a');
      el.href = url; el.download = 'plantilla_empleados.xlsx';
      el.click(); URL.revokeObjectURL(url);
      Toast.ok('Plantilla descargada');
    } catch(e) { Toast.err(e.message); }
  },

  async _historialParticipante(id, nombre) {
    try {
      const data = await API.historialParticipante(id);
      const el   = Utils.el('modal-historial-body');
      Utils.el('modal-historial-nombre').textContent = nombre;
      Utils.el('modal-historial-count').textContent  = `${data.total_acciones} acción(es) en total`;

      if (!data.historial.length) {
        el.innerHTML = `<div style="color:var(--text-3);padding:20px;text-align:center">Sin acciones judiciales registradas aún.</div>`;
      } else {
        el.innerHTML = `<div class="table-wrapper"><table>
          <thead><tr><th>Código</th><th>Proceso</th><th>Tipo</th><th>Etapa</th><th>Semáforo</th></tr></thead>
          <tbody>${data.historial.map(a=>`
            <tr onclick="Modal.close('modal-historial');Router.go('detalle-accion',{id:${a.id}})">
              <td class="mono bold">${a.codigo}</td>
              <td>${a.proceso?.nombre||'—'}</td>
              <td>${Utils.tipo_accion(a.tipo_accion)}</td>
              <td>${Utils.etapa_html(a.etapa)}</td>
              <td>${Utils.semaforo_html(a.semaforo)}</td>
            </tr>`).join('')}</tbody>
        </table></div>`;
      }
      Modal.open('modal-historial');
    } catch(e) { Toast.err(e.message); }
  },

  /* ── ADMIN RESPONSABLES ────────────────────────────── */
  async adminResponsables() {
    const el = Utils.el('view-admin-usuarios');
    if (!el) return;

    // Carga responsables y usuarios en tabs
    const [responsables, usuarios] = await Promise.all([
      API.responsables(), API.usuarios()
    ]).catch(() => [[], []]);
    State.responsables = responsables;
    State.usuarios = usuarios;

    el.innerHTML = `
      <div class="section-header"><h2>Usuarios y Responsables</h2></div>

      <div class="tabs" style="margin-bottom:16px">
        <button class="tab-btn active" onclick="Views._tab(this,'tab-responsables')">👤 Responsables (abogados / técnicos)</button>
        <button class="tab-btn" onclick="Views._tab(this,'tab-usuarios-sys')">🔐 Usuarios del sistema</button>
      </div>

      <!-- TAB RESPONSABLES -->
      <div id="tab-responsables" class="tab-panel active">
        <div class="flex-end mb-12">
          <button class="btn btn-primary" onclick="Modals.nuevoResponsable()">+ Nuevo responsable</button>
        </div>
        <div class="card">
          <div class="table-wrapper"><table>
            <thead><tr><th>Nombre</th><th>Cargo</th><th>Tipo</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              ${responsables.length ? responsables.map(r => {
                const tipoLabel = { ABOGADO:'⚖ Abogado', EQUIPO_TECNICO:'🔧 Técnico', AMBOS:'Ambos' };
                const tipoClass = r.tipo === 'ABOGADO' ? 'VENCIDO' : r.tipo === 'EQUIPO_TECNICO' ? 'EN_RESPUESTA' : 'REGISTRADO';
                return `
                <tr>
                  <td class="bold">${r.nombre}</td>
                  <td>${r.cargo||'—'}</td>
                  <td><span class="etapa etapa-${tipoClass}">${tipoLabel[r.tipo]||r.tipo||'—'}</span></td>
                  <td>${r.activo ? '<span class="semaforo VERDE">Activo</span>' : '<span class="semaforo ROJO">Inactivo</span>'}</td>
                  <td>
                    <div class="row-actions">
                      <button class="btn btn-sm btn-ghost" title="Editar" onclick="Modals.editarResponsable(${r.id})">✏</button>
                      <button class="btn btn-sm btn-ghost" onclick="Actions.toggleResponsable(${r.id},${r.activo})">
                        ${r.activo ? 'Desactivar' : 'Activar'}
                      </button>
                    </div>
                  </td>
                </tr>`}).join('') : '<tr class="empty-row"><td colspan="5">Sin responsables. Agrega abogados y técnicos.</td></tr>'}
            </tbody>
          </table></div>
        </div>
      </div>

      <!-- TAB USUARIOS SISTEMA -->
      <div id="tab-usuarios-sys" class="tab-panel">
        <div class="flex-end mb-12">
          <button class="btn btn-primary" onclick="Modals.nuevoUsuario()">+ Nuevo usuario</button>
        </div>
        <div class="card">
          <div class="table-wrapper"><table>
            <thead><tr><th>Usuario</th><th>Nombre</th><th>Rol</th><th>Cargo</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              ${usuarios.map(u => `
                <tr>
                  <td class="mono bold">${u.username}</td>
                  <td>${u.nombre_completo}</td>
                  <td><span class="etapa etapa-${u.rol_global === 'ADMIN' ? 'VENCIDO' : 'EN_RESPUESTA'}">${u.rol_global}</span></td>
                  <td>${u.cargo||'—'}</td>
                  <td>${u.activo ? '<span class="semaforo VERDE">Activo</span>' : '<span class="semaforo ROJO">Inactivo</span>'}</td>
                  <td><button class="btn btn-sm btn-ghost" onclick="Modals.editarUsuario(${u.id})">✏</button></td>
                </tr>`).join('')}
            </tbody>
          </table></div>
        </div>
      </div>`;
  },

  /* ── ADMIN PROCESOS ────────────────────────────────── */
  async adminProcesos() {
    const el = Utils.el('view-admin-procesos');
    el.innerHTML = `
      <div class="section-header">
        <h2>Procesos</h2>
        ${State.user?.rol_global === 'ADMIN' ? `<button class="btn btn-primary" onclick="Modals.nuevoProceso()">+ Nuevo proceso</button>` : ''}
      </div>
      <div class="card">
        <div class="table-wrapper"><table>
          <thead><tr><th>Código</th><th>Nombre</th><th>Entidad</th><th>Tipo</th><th>Estado</th><th>Inicio</th><th>Cierre</th><th>Usuarios</th></tr></thead>
          <tbody id="procesos-tbody"><tr class="loading-row"><td colspan="8"><div class="spinner"></div></td></tr></tbody>
        </table></div>
      </div>`;

    try {
      const data = await API.procesos();
      const tbody = Utils.el('procesos-tbody');
      if (!data.length) {
        tbody.innerHTML = `<tr class="empty-row"><td colspan="8">Sin procesos registrados.</td></tr>`;
        return;
      }
      tbody.innerHTML = data.map(p => `
        <tr>
          <td class="mono bold text-gold">${p.codigo}</td>
          <td class="bold">${p.nombre}</td>
          <td>${p.entidad}</td>
          <td>${p.tipo_proceso}</td>
          <td><span class="etapa etapa-${p.estado === 'ACTIVO' ? 'EN_RESPUESTA' : 'CERRADO'}">${p.estado}</span></td>
          <td>${Utils.fmt_fecha(p.fecha_inicio)}</td>
          <td>${Utils.fmt_fecha(p.fecha_cierre)}</td>
          <td class="gap-8">
            <button class="btn btn-sm btn-ghost" onclick="Modals.editarProceso(${p.id})">✏ Editar</button>
            <button class="btn btn-sm btn-ghost" onclick="Modals.asignarUsuarioProceso(${p.id},'${p.nombre}')">👥 Usuarios</button>
          </td>
        </tr>`).join('');
    } catch(e) { Toast.err(e.message); }
  },

  /* ── ADMIN USUARIOS ────────────────────────────────── */
  async adminUsuarios() {
    const el = Utils.el('view-admin-usuarios');
    el.innerHTML = `
      <div class="section-header">
        <h2>Usuarios</h2>
        ${State.user?.rol_global === 'ADMIN' ? `<button class="btn btn-primary" onclick="Modals.nuevoUsuario()">+ Nuevo usuario</button>` : ''}
      </div>
      <div class="card">
        <div class="table-wrapper"><table>
          <thead><tr><th>Usuario</th><th>Nombre</th><th>Rol global</th><th>Cargo</th><th>Especialidad</th><th>Estado</th><th>Carga</th></tr></thead>
          <tbody id="usuarios-tbody"><tr class="loading-row"><td colspan="7"><div class="spinner"></div></td></tr></tbody>
        </table></div>
      </div>`;

    try {
      const data = await API.usuarios();
      State.usuarios = data;
      const tbody = Utils.el('usuarios-tbody');
      if (!data.length) {
        tbody.innerHTML = `<tr class="empty-row"><td colspan="7">Sin usuarios.</td></tr>`;
        return;
      }
      tbody.innerHTML = data.map(u => `
        <tr>
          <td class="mono bold">${u.username}</td>
          <td>${u.nombre_completo}</td>
          <td><span class="etapa etapa-${u.rol_global === 'ADMIN' ? 'VENCIDO' : u.rol_global === 'GESTOR' ? 'EN_RESPUESTA' : 'REGISTRADO'}">${u.rol_global}</span></td>
          <td>${u.cargo||'—'}</td>
          <td>${u.especialidad||'—'}</td>
          <td>${u.activo ? '<span class="semaforo VERDE">Activo</span>' : '<span class="semaforo ROJO">Inactivo</span>'}</td>
          <td><button class="btn btn-sm btn-ghost" onclick="Modals.editarUsuario(${u.id})">✏ Editar</button></td>
          <td><button class="btn btn-sm btn-ghost" onclick="Views._verCarga(${u.id},'${u.nombre_completo}')">Ver carga</button></td>
        </tr>`).join('');
    } catch(e) { Toast.err(e.message); }
  },

  async _verCarga(id, nombre) {
    try {
      const data = await API.cargaUsuario(id);
      Toast.info(`${nombre}: ${data.acciones_activas} acciones activas, ${data.insumos_pendientes} insumos pendientes`);
    } catch(e) { Toast.err(e.message); }
  },
};

/* ═══════════════════════════════════════════════════════════
   MODALS
   ═══════════════════════════════════════════════════════════ */
const Modals = {
  /* ── NUEVA ACCIÓN ──────────────────────────────────── */
  // Lista temporal de accionantes seleccionados en el modal nueva-accion
  _accionantesSeleccionados: [],

  nuevaAccion() {
    if (!State.proceso_activo) { Toast.warn('Selecciona un proceso primero'); return; }
    Modals._accionantesSeleccionados = [];
    Utils.el('form-nueva-accion').reset();
    Modals._renderChipsAccionantes();
    const _optsResp = (tiposAceptados) => `<option value="">— Sin asignar —</option>` +
      State.responsables
        .filter(r => r.activo !== false && (!r.tipo || tiposAceptados.includes(r.tipo)))
        .map(r => `<option value="${r.id}">${r.nombre}${r.cargo ? ' — '+r.cargo : ''}</option>`).join('');
    Utils.el('na-abogado').innerHTML    = _optsResp(['ABOGADO','AMBOS']);
    Utils.el('na-supervisor').innerHTML = _optsResp(['EQUIPO_TECNICO','AMBOS']);
    Modal.open('modal-nueva-accion');
  },

  async submitNuevaAccion() {
    const pid = State.proceso_activo;
    const f   = Utils.el('form-nueva-accion');
    const body = {
      tipo_accion:          Utils.el('na-tipo').value,
      radicado:             Utils.el('na-radicado').value.trim(),
      juzgado:              Utils.el('na-juzgado').value.trim(),
      tema:                 Utils.el('na-tema').value.trim(),
      fecha_recepcion:      Utils.el('na-f-recepcion').value || null,
      fecha_vencimiento:    Utils.el('na-f-vencimiento').value || null,
      observaciones:        Utils.el('na-obs').value.trim() || null,
      accionantes_ids:      Modals._accionantesSeleccionados.map(a => a.id),
      abogado_responsable_id: Utils.el('na-abogado').value || null,
      resp_equipo_tecnico_id: Utils.el('na-supervisor').value || null,
      reclamacion_previa:   Utils.el('na-reclamacion-previa')?.checked || false,
      cambio_estado:        Utils.el('na-cambio-estado')?.checked || false,
    };
    if (!body.tipo_accion) { Toast.warn('El tipo de acción es requerido'); return; }
    try {
      await API.crearAccion(pid, body);
      Toast.ok('Acción registrada correctamente');
      Modal.closeAll();
      Views.acciones();
    } catch(e) { Toast.err(e.message); }
  },

  /* ── BUSCAR PARTICIPANTE en modal ──────────────────── */
  _pTimer: null,
  buscarParticipanteModal() {
    clearTimeout(Modals._pTimer);
    Modals._pTimer = setTimeout(async () => {
      const q  = Utils.el('na-buscar-p').value.trim();
      const el = Utils.el('na-resultados-p');
      if (q.length < 2) { el.innerHTML = ''; return; }
      try {
        const data = await API.buscarParticipante(q, State.proceso_activo);
        if (!data.length) {
          el.innerHTML = `<div class="search-result-item text-muted">Sin resultados en este proceso.</div>`;
          return;
        }
        el.innerHTML = data.map(p => {
          const inscRef = p.numero_inscripcion
            ? `Inscripción ${p.numero_inscripcion}`
            : `${p.tipo_documento} ${p.numero_documento}`;
          const safeNombre = (p.nombre_completo||'').replace(/'/g,"\\'");
          const safeRef    = inscRef.replace(/'/g,"\\'");
          return `
          <div class="search-result-item" onclick="Modals._selParticipante(${p.id},'${safeNombre}','${safeRef}')">
            <div class="sri-name">${p.nombre_completo}</div>
            <div class="sri-doc">${inscRef}</div>
          </div>`;
        }).join('');
      } catch(e) {}
    }, 300);
  },

  _selParticipante(id, nombre, doc) {
    // Agregar a lista (no reemplazar)
    const existe = Modals._accionantesSeleccionados.find(a => a.id === id);
    if (!existe) {
      Modals._accionantesSeleccionados.push({ id, nombre, doc });
      Modals._renderChipsAccionantes();
    }
    Utils.el('na-resultados-p').innerHTML = '';
    Utils.el('na-buscar-p').value = '';
  },

  _renderChipsAccionantes() {
    const cont = Utils.el('na-accionantes-chips');
    if (!cont) return;
    if (!Modals._accionantesSeleccionados.length) {
      cont.innerHTML = '<span style="color:var(--text-3);font-size:11px">Sin accionantes seleccionados</span>';
      return;
    }
    cont.innerHTML = Modals._accionantesSeleccionados.map(a => `
      <span class="accionante-chip">
        ${a.nombre} <span style="opacity:.6">(${a.doc})</span>
        <span class="chip-del" onclick="Modals._quitarAcicionanteModal(${a.id})">✕</span>
      </span>`).join('');
  },

  _quitarAcicionanteModal(id) {
    Modals._accionantesSeleccionados = Modals._accionantesSeleccionados.filter(a => a.id !== id);
    Modals._renderChipsAccionantes();
  },

  /* ── AGREGAR ACCIONANTE (desde detalle) ─────────────── */
  agregarAcicionante(accion_id) {
    // Reutiliza el buscador del modal de nueva-accion en un mini-modal inline
    // Simple: mostramos el buscador de participantes y al seleccionar llamamos a la API
    const q = prompt('Buscar accionante (cédula o nombre):');
    if (!q || q.trim().length < 2) return;
    API.buscarParticipante(q.trim(), State.proceso_activo).then(data => {
      if (!data.length) { Toast.warn('Sin resultados para "' + q + '"'); return; }
      // Si hay uno solo, agregar directo; si hay varios mostrar lista
      if (data.length === 1) {
        Actions._agregarAcicionanteAPI(accion_id, data[0].id, data[0].nombre_completo);
      } else {
        // Mostrar lista simple con confirm
        const opciones = data.map((p, i) => `${i+1}. ${p.nombre_completo} (${p.tipo_documento} ${p.numero_documento}${p.numero_inscripcion ? ' — Insc. '+p.numero_inscripcion : ''})`).join('\n');
        const idx = parseInt(prompt(`Selecciona el número:\n${opciones}`, '1')) - 1;
        if (idx >= 0 && idx < data.length) {
          Actions._agregarAcicionanteAPI(accion_id, data[idx].id, data[idx].nombre_completo);
        }
      }
    }).catch(e => Toast.err(e.message));
  },

  nuevoParticipanteInline() {
    Modal.close('modal-nueva-accion');
    Modals.nuevoParticipante();
  },

  /* ── NUEVO PARTICIPANTE ────────────────────────────── */
  nuevoParticipante() {
    Utils.el('form-nuevo-participante')?.reset();
    Modal.open('modal-nuevo-participante');
  },

  async submitNuevoParticipante() {
    const body = {
      numero_inscripcion: Utils.el('np-inscripcion')?.value.trim()       || null,
      tipo_documento:     Utils.el('np-tipo-doc').value,
      numero_documento:   Utils.el('np-num-doc').value.trim(),
      nombre_completo:    Utils.el('np-nombre-completo').value.trim(),
      empleo:             Utils.el('np-empleo')?.value.trim()             || null,
      nivel:              Utils.el('np-nivel')?.value.trim()              || null,
      modalidad:          Utils.el('np-modalidad')?.value.trim()          || null,
      genero:             Utils.el('np-genero')?.value                    || null,
      estado_proceso:     Utils.el('np-estado')?.value.trim()             || null,
      email:              Utils.el('np-email').value.trim()               || null,
      telefono:           Utils.el('np-telefono').value.trim()            || null,
      direccion:          Utils.el('np-direccion').value.trim()           || null,
    };
    if (!body.nombre_completo || !body.numero_documento) {
      Toast.warn('El nombre completo y el número de documento son obligatorios'); return;
    }
    try {
      const p = await API.crearParticipante(body);
      Toast.ok(`Empleado creado: ${p.nombre_completo}`);
      Modal.closeAll();
      Views._pCargar();
    } catch(e) { Toast.err(e.message); }
  },

  /* ── SOLICITAR INSUMO ──────────────────────────────── */
  solicitarInsumo(accion_id) {
    Utils.el('form-insumo').reset();
    Utils.el('insumo-accion-id').value = accion_id;
    // Limpiar checkboxes
    Utils.qsa('.insumo-tipo-chk').forEach(c => c.checked = false);
    // Poblar dropdown de responsables
    const selResp = Utils.el('insumo-responsable-id');
    if (selResp) {
      selResp.innerHTML = `<option value="">— Sin asignar / Externo —</option>` +
        State.responsables
          .filter(r => r.activo !== false)
          .map(r => `<option value="${r.id}">${r.nombre}${r.cargo ? ' ('+r.cargo+')' : ''}</option>`)
          .join('');
    }
    Modal.open('modal-insumo');
  },

  async submitInsumo() {
    const aid     = Utils.el('insumo-accion-id').value;
    const tipos   = [...Utils.qsa('.insumo-tipo-chk:checked')].map(c => c.value);
    if (!tipos.length) { Toast.warn('Selecciona al menos un tipo de insumo'); return; }
    // El responsable puede ser del dropdown (ID) o nombre libre
    const respId   = Utils.el('insumo-responsable-id')?.value  || null;
    const respNombre = Utils.el('insumo-responsable-nombre')?.value.trim() || null;
    // Si hay ID seleccionado, obtener nombre del State para mostrarlo como responsable_nombre también
    let respNombreResuelto = respNombre;
    if (respId && !respNombre) {
      const r = State.responsables.find(r => r.id == respId);
      if (r) respNombreResuelto = r.nombre;
    }
    const body = {
      tipos_insumo:       tipos,
      instancia:          Utils.el('insumo-instancia').value || 'PRIMERA',
      otro_tipo:          Utils.el('insumo-otro').value.trim() || null,
      equipo_responsable: Utils.el('insumo-equipo').value.trim() || null,
      responsable_nombre: respNombreResuelto,
      fecha_solicitud:    new Date().toISOString().slice(0,10),
      fecha_limite:       Utils.el('insumo-limite').value || null,
      observaciones:      Utils.el('insumo-obs').value.trim() || null,
    };
    try {
      await API.solicitarInsumo(aid, body);
      Toast.ok('Insumo solicitado correctamente');
      Modal.closeAll();
      Router.go('detalle-accion', { id: parseInt(aid) });
    } catch(e) { Toast.err(e.message); }
  },

  /* ── REGISTRAR RESPUESTA ───────────────────────────── */
  registrarRespuesta(accion_id) {
    Utils.el('form-respuesta').reset();
    Utils.el('resp-accion-id').value = accion_id;
    Modal.open('modal-respuesta');
  },

  async submitRespuesta() {
    const aid  = Utils.el('resp-accion-id').value;
    const tipo = Utils.el('resp-tipo').value;
    if (!tipo) { Toast.warn('Selecciona el tipo de respuesta'); return; }
    const body = {
      tipo_respuesta: tipo,
      postura:        Utils.el('resp-postura').value || null,
      fecha_envio:    Utils.el('resp-fecha').value || null,
      observaciones:  Utils.el('resp-obs').value.trim() || null,
    };
    try {
      await API.registrarRespuesta(aid, body);
      Toast.ok('Respuesta registrada');
      Modal.closeAll();
      Router.go('detalle-accion', { id: parseInt(aid) });
    } catch(e) { Toast.err(e.message); }
  },

  /* ── CAMBIAR ETAPA ─────────────────────────────────── */
  cambiarEtapa(accion_id, etapa_actual) {
    Utils.el('etapa-accion-id').value  = accion_id;
    Utils.el('etapa-select').value     = etapa_actual;
    Modal.open('modal-etapa');
  },

  async submitCambiarEtapa() {
    const id    = Utils.el('etapa-accion-id').value;
    const etapa = Utils.el('etapa-select').value;
    try {
      await API.actualizarAccion(id, { etapa });
      Toast.ok('Etapa actualizada');
      Modal.closeAll();
      Router.go('detalle-accion', { id: parseInt(id) });
    } catch(e) { Toast.err(e.message); }
  },

  /* ── ASIGNAR RESPONSABLES ──────────────────────────── */
  asignarResponsables(accion_id) {
    Utils.el('asig-accion-id').value = accion_id;
    const _oR = (tipos) => `<option value="">— Sin asignar —</option>` +
      State.responsables
        .filter(r => r.activo !== false && (!r.tipo || tipos.includes(r.tipo)))
        .map(r => `<option value="${r.id}">${r.nombre}${r.cargo ? ' — '+r.cargo : ''}</option>`).join('');
    Utils.el('asig-abogado').innerHTML    = _oR(['ABOGADO','AMBOS']);
    Utils.el('asig-supervisor').innerHTML = _oR(['EQUIPO_TECNICO','AMBOS']);
    Modal.open('modal-asignacion');
  },

  async submitAsignacion() {
    const id   = Utils.el('asig-accion-id').value;
    const body = {
      abogado_responsable_id: Utils.el('asig-abogado').value    || null,
      resp_equipo_tecnico_id: Utils.el('asig-supervisor').value || null,
    };
    try {
      await API.asignarResponsables(id, body);
      Toast.ok('Responsables asignados');
      Modal.closeAll();
      Router.go('detalle-accion', { id: parseInt(id) });
    } catch(e) { Toast.err(e.message); }
  },

  /* ── IMPORTAR PARTICIPANTES ────────────────────────── */
  importarParticipantes() {
    const pid = Views._pState.proceso_id || State.proceso_activo;
    if (!pid) { Toast.warn('Selecciona un proceso primero'); return; }

    // Poblar selector de proceso en el modal
    const opts = State.procesos.map(p =>
      `<option value="${p.id}" ${p.id === pid ? 'selected' : ''}>${p.codigo} — ${p.nombre}</option>`
    ).join('');
    const sel = Utils.el('imp-proceso');
    if (sel) sel.innerHTML = opts;

    Utils.el('imp-resultado').innerHTML = '';
    Utils.el('imp-archivo').value = '';
    const ta = Utils.el('imp-json-area');
    if (ta) ta.value = '';
    Utils.el('imp-actualizar').checked = false;
    Modal.open('modal-importar');
  },

  _impGetProceso() {
    const pid = parseInt(Utils.el('imp-proceso')?.value);
    if (!pid) { Toast.warn('Selecciona el proceso de selección'); return null; }
    return pid;
  },

  async submitImportarExcel() {
    const pid   = Modals._impGetProceso(); if (!pid) return;
    const input = Utils.el('imp-archivo');
    if (!input.files.length) { Toast.warn('Selecciona un archivo Excel (.xlsx)'); return; }

    const fd = new FormData();
    fd.append('archivo',              input.files[0]);
    fd.append('proceso_id',           pid);
    fd.append('actualizar_existentes',Utils.el('imp-actualizar').checked);

    const btn = Utils.el('imp-btn-excel');
    btn.disabled = true; btn.textContent = 'Importando…';
    try {
      const res = await API.importarExcel(fd);
      Modals._mostrarResultadoImport(res);
      if (!res.errores?.length) Views._pCargar();
    } catch(e) { Toast.err(e.message); }
    finally { btn.disabled = false; btn.textContent = 'Importar Excel'; }
  },

  async submitImportarJSON() {
    const pid = Modals._impGetProceso(); if (!pid) return;
    const raw = Utils.el('imp-json-area')?.value.trim();
    if (!raw) { Toast.warn('Pega el contenido JSON'); return; }
    let registros;
    try { registros = JSON.parse(raw); }
    catch(e) { Toast.err('JSON inválido: ' + e.message); return; }
    if (!Array.isArray(registros)) { Toast.err('Debe ser un array [ {...}, {...} ]'); return; }

    const btn = Utils.el('imp-btn-json');
    btn.disabled = true; btn.textContent = 'Importando…';
    try {
      const res = await API.importarParticipantes({
        proceso_id: pid,
        registros,
        actualizar_existentes: Utils.el('imp-actualizar').checked,
      });
      Modals._mostrarResultadoImport(res);
      if (!res.errores?.length) Views._pCargar();
    } catch(e) { Toast.err(e.message); }
    finally { btn.disabled = false; btn.textContent = 'Importar JSON'; }
  },

  _mostrarResultadoImport(res) {
    const el = Utils.el('imp-resultado');
    const tipo = res.errores?.length ? 'warn' : 'success';
    el.innerHTML = `
      <div class="toast ${tipo}" style="position:static;margin-top:12px;max-width:100%">
        <div>
          <div style="font-weight:600;margin-bottom:4px">${res.mensaje}</div>
          ${res.errores?.length ? `
            <details style="margin-top:6px">
              <summary style="cursor:pointer;font-size:11px">${res.errores.length} errores (ver detalle)</summary>
              <div style="margin-top:6px;font-size:11px;max-height:120px;overflow-y:auto">
                ${res.errores.map(e=>`<div>Fila ${e.fila}: ${e.error}</div>`).join('')}
              </div>
            </details>` : ''}
        </div>
      </div>`;
    if (!res.errores?.length) {
      setTimeout(() => Modal.close('modal-importar'), 2000);
    }
  },

  /* ── EDITAR PARTICIPANTE ────────────────────────────── */
  async editarParticipante(id) {
    try {
      const data = await API.get(`/participantes/${id}`);
      const campos = ['numero_inscripcion','tipo_documento','numero_documento',
        'nombre_completo','empleo','nivel','modalidad','genero','estado_proceso',
        'email','telefono','direccion'];
      campos.forEach(c => {
        const el = Utils.el(`ep-${c}`);
        if (el) el.value = data[c] || '';
      });
      Utils.el('ep-id').value = id;
      Modal.open('modal-editar-participante');
    } catch(e) { Toast.err('Error cargando participante: ' + e.message); }
  },

  async submitEditarParticipante() {
    const id = Utils.el('ep-id').value;
    const body = {};
    ['numero_inscripcion','tipo_documento','numero_documento','nombre_completo',
     'empleo','nivel','modalidad','genero','estado_proceso','email','telefono','direccion']
    .forEach(c => { body[c] = Utils.el(`ep-${c}`)?.value.trim() || null; });
    if (!body.nombre_completo) { Toast.warn('El nombre completo es obligatorio'); return; }
    try {
      await API.actualizarParticipante(id, body);
      Toast.ok('Participante actualizado');
      Modal.close('modal-editar-participante');
      Views._pCargar();
    } catch(e) { Toast.err(e.message); }
  },

  /* ── EXPORTAR ACCIONES ─────────────────────────────── */
  exportarAcciones() {
    const pid = State.proceso_activo;
    const params = {};
    if (pid) params.proceso_id = pid;
    const tipo = Utils.el('f-tipo')?.value || Utils.el('f-etapa')?.value;
    // Abre modal de filtros para el reporte
    const ptipo  = Utils.el('exp-tipo-accion');
    const petapa = Utils.el('exp-etapa');
    if (ptipo && State.proceso_activo) {
      Utils.el('exp-proceso-id').value = State.proceso_activo;
      const procNombre = State.procesos.find(p => p.id === State.proceso_activo)?.nombre || '';
      Utils.el('exp-proceso-label').textContent = procNombre;
    }
    Modal.open('modal-exportar');
  },

  async submitExportar() {
    const params = {};
    const pid = Utils.el('exp-proceso-id')?.value;
    if (pid) params.proceso_id = pid;
    const tipo  = Utils.el('exp-tipo-accion')?.value;
    if (tipo)  params.tipo_accion = tipo;
    const etapa = Utils.el('exp-etapa')?.value;
    if (etapa) params.etapa = etapa;
    try {
      Toast.info('Generando reporte…');
      await API.exportarAcciones(params);
      Modal.closeAll();
    } catch(e) { Toast.err(e.message); }
  },

  /* ── NUEVO RESPONSABLE ──────────────────────────────── */
  nuevoResponsable() {
    Utils.el('form-responsable')?.reset();
    // Resetear display de tipo
    const disp = Utils.el('resp-tipo-display');
    if (disp) disp.textContent = 'Se determina automáticamente por el cargo seleccionado';
    const tip = Utils.el('resp-tipo');
    if (tip) tip.value = 'AMBOS';
    Modal.open('modal-responsable');
  },

  // Llamado cuando se cambia el select de cargo
  _cargoChanged(sel) {
    const val = sel.value; // e.g. "Abogado Especialista|ABOGADO" o ""
    const cargoInput = Utils.el('resp-cargo');
    const tipoHidden = Utils.el('resp-tipo');
    const tipoDisp   = Utils.el('resp-tipo-display');

    if (!val) {
      if (tipoHidden) tipoHidden.value = 'AMBOS';
      if (tipoDisp)   tipoDisp.textContent = 'Se determina automáticamente por el cargo seleccionado';
      return;
    }

    const [cargo, tipo] = val.split('|');
    if (tipoHidden) tipoHidden.value = tipo || 'AMBOS';

    const esOtro = cargo.startsWith('OTRO_');
    if (cargoInput) {
      cargoInput.value = esOtro ? '' : cargo;
      if (esOtro) { cargoInput.focus(); }
    }

    const labels = { ABOGADO: '⚖ Abogado', EQUIPO_TECNICO: '🔧 Equipo Técnico', AMBOS: 'Ambos' };
    if (tipoDisp) tipoDisp.textContent = labels[tipo] || tipo || 'Ambos';
  },

  // Llamado cuando el usuario escribe el cargo manualmente
  _cargoTextoChanged(input) {
    // Si escribe a mano, limpiar el select y poner tipo AMBOS
    const sel = Utils.el('resp-cargo-sel');
    if (sel) sel.value = '';
    const tipoHidden = Utils.el('resp-tipo');
    if (tipoHidden) tipoHidden.value = 'AMBOS';
    const tipoDisp = Utils.el('resp-tipo-display');
    if (tipoDisp) tipoDisp.textContent = input.value.trim()
      ? 'Tipo no determinado — se guardará como "Ambos"'
      : 'Se determina automáticamente por el cargo seleccionado';
  },

  /* ── EDITAR RESPONSABLE ────────────────────────────── */
  async editarResponsable(id) {
    try {
      // Buscar en State o hacer GET
      const r = State.responsables.find(r => r.id === id)
             || await API.get(`/responsables/${id}`);

      Utils.el('er-id').value    = id;
      Utils.el('er-nombre').value = r.nombre || '';
      Utils.el('er-activo').checked = r.activo !== false;

      // Tipo
      const selTipo = Utils.el('er-tipo');
      if (selTipo) selTipo.value = r.tipo || 'AMBOS';

      // Cargo: intentar matchear con el select, si no → texto libre
      const cargo = r.cargo || '';
      const selCargo = Utils.el('er-cargo-sel');
      Utils.el('er-cargo').value = '';
      if (selCargo) {
        // Buscar opción cuyo value empiece con el cargo
        let matched = false;
        for (const opt of selCargo.options) {
          if (opt.value && opt.value.split('|')[0] === cargo) {
            selCargo.value = opt.value;
            matched = true; break;
          }
        }
        if (!matched) {
          selCargo.value = '';
          Utils.el('er-cargo').value = cargo;
        }
      }

      Modal.open('modal-editar-responsable');
    } catch(e) { Toast.err('Error cargando responsable: ' + e.message); }
  },

  // Helpers para el modal editar-responsable
  _erCargoChanged(sel) {
    const val = sel.value;
    const cargoInput = Utils.el('er-cargo');
    const selTipo    = Utils.el('er-tipo');
    if (!val) return;
    const [cargo, tipo] = val.split('|');
    const esOtro = cargo.startsWith('OTRO_');
    if (cargoInput) cargoInput.value = esOtro ? '' : cargo;
    if (esOtro && cargoInput) cargoInput.focus();
    if (selTipo && tipo) selTipo.value = tipo;
  },

  _erCargoTextoChanged(input) {
    const sel = Utils.el('er-cargo-sel');
    if (sel && input.value) sel.value = '';
  },

  async submitEditarResponsable() {
    const id = Utils.el('er-id').value;
    const selVal   = Utils.el('er-cargo-sel')?.value || '';
    const cargoTxt = Utils.el('er-cargo')?.value.trim() || '';
    let cargo = cargoTxt;
    if (!cargo && selVal) {
      const p = selVal.split('|');
      if (p[0] && !p[0].startsWith('OTRO_')) cargo = p[0];
    }
    const body = {
      nombre: Utils.el('er-nombre').value.trim(),
      cargo:  cargo || null,
      tipo:   Utils.el('er-tipo').value || 'AMBOS',
      activo: Utils.el('er-activo').checked,
    };
    if (!body.nombre) { Toast.warn('El nombre es obligatorio'); return; }
    if (!body.cargo)  { Toast.warn('Indica el cargo del responsable'); return; }
    try {
      await API.actualizarResponsable(id, body);
      Toast.ok('Responsable actualizado');
      Modal.close('modal-editar-responsable');
      await App.cargarResponsables();
      Views.adminResponsables();
    } catch(e) { Toast.err(e.message); }
  },

  async submitResponsable() {
    const selVal   = Utils.el('resp-cargo-sel')?.value || '';
    const cargoTxt = Utils.el('resp-cargo')?.value.trim() || '';
    // El cargo final: si el texto está vacío o viene del select, usar el del select (sin el tipo)
    let cargo = cargoTxt;
    if (!cargo && selVal) {
      const partes = selVal.split('|');
      if (partes[0] && !partes[0].startsWith('OTRO_')) cargo = partes[0];
    }
    const tipo = Utils.el('resp-tipo')?.value || 'AMBOS';
    const body = {
      nombre: Utils.el('resp-nombre').value.trim(),
      cargo:  cargo || null,
      tipo,
    };
    if (!body.nombre) { Toast.warn('El nombre es obligatorio'); return; }
    if (!cargo) { Toast.warn('Indica el cargo del responsable'); return; }
    try {
      await API.crearResponsable(body);
      Toast.ok('Responsable creado');
      Modal.closeAll();
      await App.cargarResponsables();
      Views.adminResponsables();
    } catch(e) { Toast.err(e.message); }
  },

  /* ── EDITAR ACCIÓN ─────────────────────────────────── */
  async editarAccion(id) {
    try {
      const a = await API.accion(id);
      Utils.el('ea-id').value             = id;
      Utils.el('ea-radicado').value        = a.radicado || '';
      Utils.el('ea-juzgado').value         = a.juzgado  || '';
      Utils.el('ea-tema').value            = a.tema      || '';
      Utils.el('ea-f-recepcion').value     = a.fecha_recepcion   || '';
      Utils.el('ea-f-vencimiento').value   = a.fecha_vencimiento || '';
      Utils.el('ea-obs').value             = a.observaciones || '';
      if (Utils.el('ea-reclamacion-previa')) Utils.el('ea-reclamacion-previa').checked = !!a.reclamacion_previa;
      if (Utils.el('ea-cambio-estado'))      Utils.el('ea-cambio-estado').checked      = !!a.cambio_estado;
      Modal.open('modal-editar-accion');
    } catch(e) { Toast.err('Error cargando acción: ' + e.message); }
  },

  async submitEditarAccion() {
    const id = Utils.el('ea-id').value;
    const body = {
      radicado:          Utils.el('ea-radicado').value.trim()      || null,
      juzgado:           Utils.el('ea-juzgado').value.trim()       || null,
      tema:              Utils.el('ea-tema').value.trim()          || null,
      fecha_recepcion:   Utils.el('ea-f-recepcion').value          || null,
      fecha_vencimiento: Utils.el('ea-f-vencimiento').value        || null,
      observaciones:     Utils.el('ea-obs').value.trim()           || null,
      reclamacion_previa: Utils.el('ea-reclamacion-previa')?.checked || false,
      cambio_estado:      Utils.el('ea-cambio-estado')?.checked      || false,
    };
    try {
      await API.actualizarAccion(id, body);
      Toast.ok('Acción actualizada');
      Modal.closeAll();
      Router.go('detalle-accion', { id: parseInt(id) });
    } catch(e) { Toast.err(e.message); }
  },

  /* ── EDITAR PROCESO ────────────────────────────────── */
  async editarProceso(id) {
    try {
      const p = await API.proceso(id);
      Utils.el('ep2-id').value       = id;
      Utils.el('ep2-codigo').value   = p.codigo   || '';
      Utils.el('ep2-nombre').value   = p.nombre   || '';
      Utils.el('ep2-entidad').value  = p.entidad  || '';
      Utils.el('ep2-tipo').value     = p.tipo_proceso || '';
      Utils.el('ep2-estado').value   = p.estado   || '';
      Utils.el('ep2-inicio').value   = p.fecha_inicio || '';
      Utils.el('ep2-cierre').value   = p.fecha_cierre || '';
      Utils.el('ep2-desc').value     = p.descripcion  || '';
      Modal.open('modal-editar-proceso');
    } catch(e) { Toast.err('Error cargando proceso: ' + e.message); }
  },

  async submitEditarProceso() {
    const id   = Utils.el('ep2-id').value;
    const body = {
      codigo:       Utils.el('ep2-codigo').value.trim() || null,
      nombre:       Utils.el('ep2-nombre').value.trim(),
      entidad:      Utils.el('ep2-entidad').value.trim(),
      tipo_proceso: Utils.el('ep2-tipo').value,
      estado:       Utils.el('ep2-estado').value,
      fecha_inicio: Utils.el('ep2-inicio').value || null,
      fecha_cierre: Utils.el('ep2-cierre').value || null,
      descripcion:  Utils.el('ep2-desc').value.trim() || null,
    };
    if (!body.nombre) { Toast.warn('El nombre es obligatorio'); return; }
    try {
      await API.actualizarProceso(id, body);
      Toast.ok('Proceso actualizado');
      Modal.closeAll();
      await App.cargarProcesos();
      Views.adminProcesos();
    } catch(e) { Toast.err(e.message); }
  },

  /* ── EDITAR USUARIO ────────────────────────────────── */
  async editarUsuario(id) {
    try {
      const u = await API.get(`/usuarios/${id}`);
      Utils.el('eu-id').value          = id;
      Utils.el('eu-nombres').value     = u.nombres     || '';
      Utils.el('eu-apellidos').value   = u.apellidos   || '';
      Utils.el('eu-email').value       = u.email       || '';
      Utils.el('eu-cargo').value       = u.cargo       || '';
      Utils.el('eu-especialidad').value= u.especialidad|| '';
      Utils.el('eu-rol').value         = u.rol_global  || 'GESTOR';
      Utils.el('eu-activo').checked    = u.activo;
      Modal.open('modal-editar-usuario');
    } catch(e) { Toast.err('Error cargando usuario: ' + e.message); }
  },

  async submitEditarUsuario() {
    const id   = Utils.el('eu-id').value;
    const body = {
      nombres:      Utils.el('eu-nombres').value.trim(),
      apellidos:    Utils.el('eu-apellidos').value.trim(),
      email:        Utils.el('eu-email').value.trim(),
      cargo:        Utils.el('eu-cargo').value.trim()        || null,
      especialidad: Utils.el('eu-especialidad').value.trim() || null,
      rol_global:   Utils.el('eu-rol').value,
      activo:       Utils.el('eu-activo').checked,
    };
    if (!body.nombres || !body.apellidos) { Toast.warn('Nombres y apellidos son obligatorios'); return; }
    try {
      await API.actualizarUsuario(id, body);
      Toast.ok('Usuario actualizado');
      Modal.closeAll();
      const data = await API.usuarios(); State.usuarios = data;
      Views.adminUsuarios();
    } catch(e) { Toast.err(e.message); }
  },

  /* ── SUBIR ARCHIVO ─────────────────────────────────── */
  subirArchivo(accion_id, seccion = 'INSUMOS', instancia = 'PRIMERA') {
    Utils.el('form-archivo').reset();
    Utils.el('arch-accion-id').value  = accion_id;
    Utils.el('arch-seccion').value    = seccion;
    Utils.el('arch-instancia').value  = instancia;

    // Titular del modal según sección
    const titulos = { DEMANDA:'Demanda', INSUMOS:'Insumos', RESPUESTAS:'Respuestas' };
    const tit = Utils.el('arch-modal-title');
    if (tit) tit.textContent = `Subir documento — ${titulos[seccion]||seccion}`;

    // Tipos según sección
    const tiposSec = {
      DEMANDA:    [
        {v:'auto',     t:'Auto admisorio'},
        {v:'tutela',   t:'Acción judicial / Escrito'},
        {v:'fallo',    t:'Fallo de primera instancia'},
        {v:'fallo',    t:'Fallo de segunda instancia'},
        {v:'anexo',    t:'Anexo'},
      ],
      INSUMOS:    [
        {v:'insumo',   t:'Insumo técnico'},
        {v:'anexo',    t:'Certificado / Informe'},
        {v:'auto',     t:'Auto'},
      ],
      RESPUESTAS: [
        {v:'respuesta',t:'Memorando / Contestación'},
        {v:'respuesta',t:'Recurso'},
        {v:'respuesta',t:'Impugnación'},
        {v:'fallo',    t:'Fallo judicial'},
        {v:'anexo',    t:'Anexo'},
      ],
    };
    const selTipo = Utils.el('arch-tipo');
    if (selTipo) {
      const opts = tiposSec[seccion] || tiposSec.INSUMOS;
      selTipo.innerHTML = `<option value="">— Seleccionar tipo —</option>` +
        opts.map(o => `<option value="${o.v}">${o.t}</option>`).join('');
    }

    Modal.open('modal-archivo');
  },

  async submitArchivo() {
    const id      = Utils.el('arch-accion-id').value;
    const tipo    = Utils.el('arch-tipo').value;
    const inst    = Utils.el('arch-instancia').value;
    const seccion = Utils.el('arch-seccion').value || 'INSUMOS';
    const file    = Utils.el('arch-file').files[0];
    if (!file)  { Toast.warn('Selecciona un archivo'); return; }
    if (!tipo)  { Toast.warn('Selecciona el tipo de archivo'); return; }

    const fd = new FormData();
    fd.append('archivo',   file);
    fd.append('tipo',      tipo);
    fd.append('instancia', inst);
    fd.append('seccion',   seccion);

    const btn = Utils.el('arch-btn');
    btn.disabled = true; btn.textContent = 'Subiendo…';
    try {
      const res = await fetch(`/api/acciones/${id}/archivos`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${State.token}` },
        body: fd,
      });
      const data = await res.json().catch(()=>({}));
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      Toast.ok(`Archivo '${file.name}' guardado`);
      Modal.closeAll();
      Views._cargarArchivosSec(parseInt(id), seccion, inst);
    } catch(e) { Toast.err(e.message); }
    finally { btn.disabled = false; btn.textContent = 'Subir'; }

    // Si además hay texto, guardarlo como nota
    const texto = Utils.el('arch-texto')?.value.trim();
    if (texto) {
      try {
        await API.put(`/acciones/${id}/notas`, { seccion, instancia: inst, contenido: texto });
        // Actualizar el textarea de la nota en pantalla
        const key = `${seccion}_${inst}`;
        const notaEl = Utils.el(`nota-${key}`);
        if (notaEl) notaEl.value = texto;
        Toast.ok('Texto guardado como nota');
      } catch(e) { /* silencioso */ }
    }
  },

  /* ── NUEVO PROCESO ─────────────────────────────────── */
  nuevoProceso() {
    Utils.el('form-proceso').reset();
    Modal.open('modal-proceso');
  },

  async submitProceso() {
    const body = {
      codigo:       Utils.el('proc-codigo').value.trim(),
      nombre:       Utils.el('proc-nombre').value.trim(),
      tipo_proceso: Utils.el('proc-tipo').value,
      entidad:      Utils.el('proc-entidad').value.trim(),
      descripcion:  Utils.el('proc-desc').value.trim() || null,
      fecha_inicio: Utils.el('proc-inicio').value || null,
      fecha_cierre: Utils.el('proc-cierre').value || null,
    };
    if (!body.codigo || !body.nombre || !body.entidad || !body.tipo_proceso) {
      Toast.warn('Completa los campos requeridos'); return;
    }
    try {
      await API.crearProceso(body);
      Toast.ok('Proceso creado');
      Modal.closeAll();
      await App.cargarProcesos();
      Views.adminProcesos();
    } catch(e) { Toast.err(e.message); }
  },

  /* ── ASIGNAR USUARIO A PROCESO ─────────────────────── */
  asignarUsuarioProceso(proceso_id, nombre) {
    Utils.el('aup-proceso-id').value    = proceso_id;
    Utils.el('aup-proceso-nombre').textContent = nombre;
    const opts = `<option value="">— Seleccionar —</option>` +
      State.usuarios.map(u => `<option value="${u.id}">${u.nombre_completo} (${u.especialidad||u.rol_global})</option>`).join('');
    Utils.el('aup-usuario').innerHTML = opts;
    Utils.el('form-aup').reset();
    Utils.el('aup-proceso-id').value = proceso_id;
    Modal.open('modal-aup');
  },

  async submitAUP() {
    const pid = Utils.el('aup-proceso-id').value;
    const body = {
      usuario_id: Utils.el('aup-usuario').value,
      rol_proceso: Utils.el('aup-rol').value,
    };
    if (!body.usuario_id || !body.rol_proceso) {
      Toast.warn('Selecciona usuario y rol'); return;
    }
    try {
      await API.asignarUsuario(pid, body);
      Toast.ok('Usuario asignado al proceso');
      Modal.closeAll();
    } catch(e) { Toast.err(e.message); }
  },

  /* ── NUEVO USUARIO ─────────────────────────────────── */
  nuevoUsuario() {
    Utils.el('form-usuario').reset();
    Modal.open('modal-usuario');
  },

  async submitUsuario() {
    const body = {
      nombres:      Utils.el('usu-nombres').value.trim(),
      apellidos:    Utils.el('usu-apellidos').value.trim(),
      email:        Utils.el('usu-email').value.trim(),
      username:     Utils.el('usu-username').value.trim(),
      password:     Utils.el('usu-password').value,
      rol_global:   Utils.el('usu-rol').value,
      cargo:        Utils.el('usu-cargo').value.trim() || null,
      especialidad: Utils.el('usu-especialidad').value.trim() || null,
    };
    if (!body.nombres || !body.apellidos || !body.email || !body.username || !body.password) {
      Toast.warn('Completa los campos requeridos'); return;
    }
    try {
      await API.crearUsuario(body);
      Toast.ok('Usuario creado correctamente');
      Modal.closeAll();
      const data = await API.usuarios();
      State.usuarios = data;
      Views.adminUsuarios();
    } catch(e) { Toast.err(e.message); }
  },
};

/* ─ ACTIONS helpers ─────────────────────────────────────── */
const Actions = {
  async recibirInsumo(id, btn) {
    try {
      btn.disabled = true; btn.textContent = '…';
      await API.recibirInsumo(id);
      Toast.ok('Insumo registrado como entregado');
      // Recargar la vista actual
      const aid = State.accion_detalle?.id;
      if (aid) Router.go('detalle-accion', { id: aid });
      else Views.render(State.view_actual);
    } catch(e) { Toast.err(e.message); btn.disabled = false; btn.textContent = '✓ Entregar'; }
  },

  async aprobarRespuesta(id) {
    try {
      await API.aprobarRespuesta(id, {});
      Toast.ok('Respuesta aprobada');
      const aid = State.accion_detalle?.id;
      if (aid) Views._cargarRespuestas(aid);
    } catch(e) { Toast.err(e.message); }
  },

  async eliminarAccion(id) {
    if (!confirm('¿Eliminar esta acción judicial? Esta acción no se puede deshacer.')) return;
    try {
      await API.eliminarAccion(id);
      Toast.ok('Acción eliminada');
      Views.acciones();
    } catch(e) { Toast.err(e.message); }
  },

  async eliminarParticipante(id) {
    if (!confirm('¿Eliminar este aspirante?')) return;
    try {
      await API.eliminarParticipante(id);
      Toast.ok('Aspirante eliminado');
      Views._pCargar();
    } catch(e) { Toast.err(e.message); }
  },

  async toggleResponsable(id, activo) {
    try {
      await API.actualizarResponsable(id, { activo: !activo });
      Toast.ok(`Responsable ${activo ? 'desactivado' : 'activado'}`);
      App.cargarResponsables().then(() => Views.adminResponsables());
    } catch(e) { Toast.err(e.message); }
  },

  async descargarInsumo(id) {
    try {
      const res = await fetch(`/api/insumos/${id}/descargar`, {
        headers: { 'Authorization': `Bearer ${State.token}` }
      });
      if (!res.ok) { Toast.err('Sin archivo adjunto'); return; }
      const blob = await res.blob();
      const cd   = res.headers.get('Content-Disposition') || '';
      const fn   = cd.match(/filename=(.+)/)?.[1] || `insumo_${id}.pdf`;
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href = url; a.download = fn; a.click();
      URL.revokeObjectURL(url);
    } catch(e) { Toast.err(e.message); }
  },

  /* ── ACCIONANTES (desde detalle) ─────────────────────── */
  async _agregarAcicionanteAPI(accion_id, participante_id, nombre) {
    try {
      await API.post(`/acciones/${accion_id}/accionantes`, { participante_id });
      Toast.ok(`${nombre} agregado como accionante`);
      Router.go('detalle-accion', { id: accion_id });
    } catch(e) { Toast.err(e.message); }
  },

  async quitarAcicionante(accion_id, participante_id) {
    if (!confirm('¿Quitar este accionante de la acción?')) return;
    try {
      await API.delete(`/acciones/${accion_id}/accionantes/${participante_id}`);
      Toast.ok('Accionante eliminado');
      Router.go('detalle-accion', { id: accion_id });
    } catch(e) { Toast.err(e.message); }
  },

  /* ── ARCHIVOS ADJUNTOS ────────────────────────────────── */
  async verArchivo(archivo_id, nombre, esPdf, esImagen, accion_id, seccion = 'INSUMOS') {
    const panel  = Utils.el(`viewer-${seccion}`);
    const cont   = Utils.el(`vc-${seccion}`);
    const nomEl  = Utils.el(`vn-${seccion}`);
    if (!panel || !cont) return;

    if (nomEl) nomEl.textContent = nombre;
    cont.innerHTML = `<div class="spinner" style="margin:40px auto"></div>`;
    panel.style.display = '';
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    try {
      const url = `/api/acciones/${accion_id}/archivos/${archivo_id}/ver?token=${State.token}`;
      const res = await fetch(url, { headers: { 'Authorization': `Bearer ${State.token}` } });
      if (!res.ok) { cont.innerHTML = '<div style="padding:20px;color:var(--text-3)">No se pudo cargar el archivo.</div>'; return; }
      const blob = await res.blob();
      const burl = URL.createObjectURL(blob);

      if (esPdf) {
        cont.innerHTML = `<iframe class="archivo-viewer-iframe" src="${burl}"></iframe>`;
      } else if (esImagen) {
        cont.innerHTML = `<img class="archivo-viewer-img" src="${burl}" alt="${nombre}">`;
      } else {
        cont.innerHTML = `<div style="padding:24px;text-align:center;color:var(--text-2)">
          <div style="font-size:36px;margin-bottom:12px">📝</div>
          <div>Vista previa no disponible para este tipo de archivo.</div>
          <button class="btn btn-primary" style="margin-top:12px"
            onclick="Actions.descargarArchivo(${archivo_id},${accion_id})">⬇ Descargar</button>
        </div>`;
      }
    } catch(e) {
      cont.innerHTML = `<div style="padding:20px;color:var(--rojo-text)">Error: ${e.message}</div>`;
    }
  },

  cerrarVisor(seccion = 'INSUMOS') {
    const panel = Utils.el(`viewer-${seccion}`);
    if (panel) panel.style.display = 'none';
    const cont = Utils.el(`vc-${seccion}`);
    if (cont) cont.innerHTML = '';
  },

  async descargarArchivo(archivo_id, accion_id) {
    try {
      Toast.info('Descargando…');
      const res = await fetch(`/api/acciones/${accion_id}/archivos/${archivo_id}/descargar`, {
        headers: { 'Authorization': `Bearer ${State.token}` }
      });
      if (!res.ok) { Toast.err('Archivo no encontrado'); return; }
      const blob = await res.blob();
      const cd   = res.headers.get('Content-Disposition') || '';
      const fn   = cd.match(/filename="?([^"]+)"?/)?.[1] || `archivo_${archivo_id}`;
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a'); a.href = url; a.download = fn; a.click();
      URL.revokeObjectURL(url);
    } catch(e) { Toast.err(e.message); }
  },

  async eliminarArchivo(archivo_id, accion_id, seccion = 'INSUMOS', instancia = 'PRIMERA') {
    if (!confirm('¿Eliminar este archivo? Esta acción no se puede deshacer.')) return;
    try {
      await API.delete(`/acciones/${accion_id}/archivos/${archivo_id}`);
      Toast.ok('Archivo eliminado');
      Views._cargarArchivosSec(accion_id, seccion, instancia);
    } catch(e) { Toast.err(e.message); }
  },

  /* ── GUARDAR NOTA ─────────────────────────────────────── */
  async guardarNota(accion_id, seccion, instancia) {
    const key  = `${seccion}_${instancia}`;
    const el   = Utils.el(`nota-${key}`);
    const meta = Utils.el(`nota-meta-${key}`);
    if (!el) return;
    const contenido = el.value;
    try {
      const data = await API.put(`/acciones/${accion_id}/notas`, { seccion, instancia, contenido });
      Toast.ok('Nota guardada');
      el.classList.add('nota-saved');
      setTimeout(() => el.classList.remove('nota-saved'), 700);
      if (meta && data.updated_by) {
        meta.textContent = `Guardado por ${data.updated_by} — ${Utils.fmt_dt(data.updated_at)}`;
      }
    } catch(e) { Toast.err('Error guardando nota: ' + e.message); }
  },

  /* ── DESCARGAR ARCHIVO DE ACCIÓN (legacy) ─────────────── */
  async descargarArchivoAccion(accion_id, tipo) {
    try {
      Toast.info('Descargando archivo…');
      const res = await fetch(`/api/acciones/${accion_id}/archivos/${tipo}`, {
        headers: { 'Authorization': `Bearer ${State.token}` }
      });
      if (!res.ok) { Toast.err('No se encontró el archivo'); return; }
      const blob = await res.blob();
      const cd   = res.headers.get('Content-Disposition') || '';
      const fn   = cd.match(/filename="?([^"]+)"?/)?.[1] || `accion_${accion_id}_${tipo}`;
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href = url; a.download = fn; a.click();
      URL.revokeObjectURL(url);
    } catch(e) { Toast.err(e.message); }
  },
};

/* ═══════════════════════════════════════════════════════════
   APP INIT
   ═══════════════════════════════════════════════════════════ */
const App = {
  async init() {
    // Cerrar modales al hacer clic fuera
    Utils.qsa('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', e => {
        if (e.target === overlay) Modal.closeAll();
      });
    });

    // Login form
    Utils.el('login-form').addEventListener('submit', async e => {
      e.preventDefault();
      const u  = Utils.el('login-user').value.trim();
      const p  = Utils.el('login-pass').value;
      const eb = Utils.el('login-error');
      const btn = Utils.el('login-btn');
      eb.style.display = 'none';
      btn.textContent = 'Ingresando…'; btn.disabled = true;
      try {
        await Auth.login(u, p);
        await App.start();
      } catch(e) {
        eb.style.display = 'block';
        eb.textContent   = e.message || 'Credenciales incorrectas';
        btn.textContent  = 'Ingresar'; btn.disabled = false;
      }
    });

    // Selector de proceso
    Utils.el('select-proceso').addEventListener('change', e => {
      State.proceso_activo = parseInt(e.target.value) || null;
      Views.render(State.view_actual);
    });

    // Nav items
    Utils.qsa('.nav-item[data-view]').forEach(item => {
      item.addEventListener('click', () => {
        Router.go(item.dataset.view);
      });
    });

    // Logout
    Utils.el('btn-logout').addEventListener('click', () => Auth.logout());

    // Si hay sesión previa, arrancar directamente
    if (Auth.init()) {
      await App.start();
    } else {
      App.showLogin();
    }
  },

  showLogin() {
    Utils.el('view-login').style.display = 'flex';
    Utils.el('app').style.display        = 'none';
    Utils.el('login-btn').textContent    = 'Ingresar';
    Utils.el('login-btn').disabled       = false;
    Utils.el('login-error').style.display = 'none';
  },

  async start() {
    Utils.el('view-login').style.display = 'none';
    Utils.el('app').style.display        = 'grid';

    // Render user info
    const u = State.user;
    Utils.el('user-name-display').textContent   = u.nombre_completo || u.username;
    Utils.el('user-role-display').textContent   = u.rol_global;
    Utils.el('user-avatar-text').textContent    = Utils.iniciales(u.nombre_completo || u.username);

    // Ocultar admin si no es admin/gestor
    const esAdmin = ['ADMIN', 'GESTOR'].includes(u.rol_global);
    Utils.qsa('.nav-admin').forEach(el => {
      el.style.display = esAdmin ? '' : 'none';
    });

    await App.cargarDatos();
    Router.go('dashboard');
  },

  async cargarDatos() {
    await Promise.all([
      App.cargarProcesos(),
      App.cargarUsuarios(),
      App.cargarResponsables(),
    ]);
  },

  async cargarProcesos() {
    try {
      const procesos = await API.procesos();
      State.procesos = procesos;
      const sel = Utils.el('select-proceso');
      sel.innerHTML = `<option value="">— Seleccionar proceso —</option>` +
        procesos.map(p => `<option value="${p.id}">${p.codigo} — ${p.nombre}</option>`).join('');

      // Si hay solo uno activo, seleccionarlo automáticamente
      const activos = procesos.filter(p => p.estado === 'ACTIVO');
      if (activos.length === 1) {
        State.proceso_activo = activos[0].id;
        sel.value = activos[0].id;
      }
    } catch(e) { Toast.err('Error cargando procesos'); }
  },

  async cargarUsuarios() {
    try {
      State.usuarios = await API.usuarios();
    } catch(e) {}
  },

  async cargarResponsables() {
    try {
      State.responsables = await API.responsables();
    } catch(e) {}
  },
};

document.addEventListener('DOMContentLoaded', () => App.init());
