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

  // Insumos
  solicitarInsumo:(aid,b)=> API.post(`/acciones/${aid}/insumos`, b),
  recibirInsumo:  (id)   => API.put(`/insumos/${id}/recibir`, {}),

  // Respuestas
  registrarRespuesta:(aid,b)=> API.post(`/acciones/${aid}/respuestas`, b),
  aprobarRespuesta:  (id,b) => API.put(`/respuestas/${id}/aprobar`, b),
  respuestasAccion:  (id)   => API.get(`/acciones/${id}/respuestas`),

  // Participantes
  listarParticipantes: (params='') => API.get(`/participantes/${params}`),
  buscarParticipante:  (q)   => API.get(`/participantes/buscar?q=${encodeURIComponent(q)}`),
  crearParticipante:   (b)   => API.post('/participantes/', b),
  actualizarParticipante:(id,b)=> API.put(`/participantes/${id}`, b),
  importarParticipantes:(b)  => API.post('/participantes/importar', b),
  historialParticipante:(id) => API.get(`/participantes/${id}/historial`),
  filtrosParticipantes: ()   => API.get('/participantes/filtros'),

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
  misBandeja:     ()     => API.get('/usuarios/mi-bandeja'),
  cargaUsuario:   (id)   => API.get(`/usuarios/${id}/carga`),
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
    const labels = { VERDE:'Verde', AMARILLO:'Amarillo', ROJO:'Rojo' };
    return `<span class="semaforo ${s}">${labels[s]||s}</span>`;
  },
  etapa_html(e) {
    if (!e) return '—';
    const labels = {
      REGISTRADO:'Registrado', ESPERA_INSUMOS:'Esp. Insumos',
      EN_RESPUESTA:'En Respuesta', ENVIADO:'Enviado',
      CERRADO:'Cerrado', VENCIDO:'Vencido', EN_ESPERA_FALLO:'Esp. Fallo'
    };
    return `<span class="etapa etapa-${e}">${labels[e]||e}</span>`;
  },
  tipo_accion(t) {
    const m = { TUTELA_PRIMERA:'Tutela 1ª', TUTELA_SEGUNDA:'Tutela 2ª',
                IMPUGNACION:'Impugnación', DESACATO:'Desacato', OTROS:'Otros' };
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
    bandeja:        'Mi Bandeja',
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
      bandeja:          () => this.bandeja(),
      acciones:         () => this.acciones(),
      'detalle-accion': () => this.detalleAccion(params.id),
      participantes:    () => this.participantes(),
      'admin-procesos': () => this.adminProcesos(),
      'admin-usuarios': () => this.adminUsuarios(),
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
      <div class="stats-grid" id="dash-stats">
        <div class="stat-card gold"><div class="stat-icon">⚖</div><div class="stat-num" id="s-total">…</div><div class="stat-label">Total acciones</div></div>
        <div class="stat-card verde"><div class="stat-icon">●</div><div class="stat-num" id="s-verde">…</div><div class="stat-label">Semáforo verde</div></div>
        <div class="stat-card amarillo"><div class="stat-icon">●</div><div class="stat-num" id="s-amarillo">…</div><div class="stat-label">Semáforo amarillo</div></div>
        <div class="stat-card rojo"><div class="stat-icon">●</div><div class="stat-num" id="s-rojo">…</div><div class="stat-label">Semáforo rojo</div></div>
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

      Utils.el('s-total').textContent   = stats.total_acciones;
      Utils.el('s-verde').textContent   = stats.por_semaforo?.VERDE    || 0;
      Utils.el('s-amarillo').textContent= stats.por_semaforo?.AMARILLO || 0;
      Utils.el('s-rojo').textContent    = stats.por_semaforo?.ROJO     || 0;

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

  /* ── BANDEJA ───────────────────────────────────────── */
  async bandeja() {
    const el = Utils.el('view-bandeja');
    el.innerHTML = `
      <div class="section-header"><h2>Mi Bandeja</h2></div>
      <div class="card mb-12">
        <div class="card-header"><h3>⚖ Acciones asignadas</h3></div>
        <div class="table-wrapper"><table>
          <thead><tr><th>Código</th><th>Tipo</th><th>Radicado</th><th>Proceso</th><th>Días</th><th>Semáforo</th><th>Etapa</th></tr></thead>
          <tbody id="bandeja-acciones"><tr class="loading-row"><td colspan="7"><div class="spinner"></div></td></tr></tbody>
        </table></div>
      </div>
      <div class="card mt-16">
        <div class="card-header"><h3>📎 Insumos pendientes de entrega</h3></div>
        <div class="table-wrapper"><table>
          <thead><tr><th>Acción</th><th>Tipo insumo</th><th>Fecha límite</th><th>Solicitado por</th><th>Acción</th></tr></thead>
          <tbody id="bandeja-insumos"><tr class="loading-row"><td colspan="5"><div class="spinner"></div></td></tr></tbody>
        </table></div>
      </div>`;

    try {
      const data = await API.misBandeja();

      const ta = Utils.el('bandeja-acciones');
      if (!data.acciones.length) {
        ta.innerHTML = `<tr class="empty-row"><td colspan="7">Sin acciones asignadas</td></tr>`;
      } else {
        ta.innerHTML = data.acciones.map(a => `
          <tr onclick="Router.go('detalle-accion',{id:${a.id}})">
            <td class="mono bold">${a.codigo}</td>
            <td>${Utils.tipo_accion(a.tipo_accion)}</td>
            <td class="mono">${a.radicado||'—'}</td>
            <td>${a.proceso_id||'—'}</td>
            <td>${Utils.dias_label(a.dias_restantes)}</td>
            <td>${Utils.semaforo_html(a.semaforo)}</td>
            <td>${Utils.etapa_html(a.etapa)}</td>
          </tr>`).join('');
      }

      const ti = Utils.el('bandeja-insumos');
      if (!data.insumos_pendientes.length) {
        ti.innerHTML = `<tr class="empty-row"><td colspan="5">Sin insumos pendientes</td></tr>`;
      } else {
        ti.innerHTML = data.insumos_pendientes.map(i => `
          <tr>
            <td class="mono bold">${i.accion_id}</td>
            <td>${i.tipo_insumo}</td>
            <td>${Utils.fmt_fecha(i.fecha_limite)}</td>
            <td>${i.solicitado_por_id||'—'}</td>
            <td><button class="btn btn-sm btn-success" onclick="Actions.recibirInsumo(${i.id},this)">✓ Entregar</button></td>
          </tr>`).join('');
      }

      // actualizar badge del nav
      const total = data.acciones.length + data.insumos_pendientes.length;
      const badge = Utils.qs('[data-view="bandeja"] .nav-badge');
      if (badge) {
        badge.textContent = total;
        badge.classList.toggle('visible', total > 0);
      }
    } catch(e) { Toast.err('Error cargando bandeja: ' + e.message); }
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
        <button class="btn btn-primary" onclick="Modals.nuevaAccion()">+ Nueva acción</button>
      </div>
      <div class="filters-bar">
        <input id="f-buscar" class="filter-input wide" placeholder="Buscar por radicado, tema, accionante…" oninput="Views._filtrarAcciones()">
        <select id="f-etapa" class="filter-input" onchange="Views._filtrarAcciones()">
          <option value="">Todas las etapas</option>
          <option>REGISTRADO</option><option>ESPERA_INSUMOS</option>
          <option>EN_RESPUESTA</option><option>ENVIADO</option>
          <option>CERRADO</option><option>VENCIDO</option><option>EN_ESPERA_FALLO</option>
        </select>
        <select id="f-semaforo" class="filter-input" onchange="Views._filtrarAcciones()">
          <option value="">Todos los semáforos</option>
          <option>VERDE</option><option>AMARILLO</option><option>ROJO</option>
        </select>
      </div>
      <div class="card">
        <div class="table-wrapper"><table>
          <thead><tr>
            <th>Código</th><th>Tipo</th><th>Radicado</th><th>Accionante</th>
            <th>Abogado</th><th>Vence</th><th>Días</th><th>Semáforo</th><th>Etapa</th>
          </tr></thead>
          <tbody id="acciones-tbody"><tr class="loading-row"><td colspan="9"><div class="spinner"></div></td></tr></tbody>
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
    const buscar   = (Utils.el('f-buscar')?.value || '').toLowerCase();
    const etapa    = Utils.el('f-etapa')?.value || '';
    const semaforo = Utils.el('f-semaforo')?.value || '';
    const data     = State._accionesCache || [];

    const filtradas = data.filter(a => {
      const matchTxt = !buscar ||
        (a.radicado||'').toLowerCase().includes(buscar) ||
        (a.tema||'').toLowerCase().includes(buscar) ||
        (a.codigo||'').toLowerCase().includes(buscar) ||
        (a.participante?.nombre_completo||'').toLowerCase().includes(buscar);
      const matchEtapa    = !etapa    || a.etapa    === etapa;
      const matchSemaforo = !semaforo || a.semaforo === semaforo;
      return matchTxt && matchEtapa && matchSemaforo;
    });

    const tbody = Utils.el('acciones-tbody');
    if (!tbody) return;

    if (!filtradas.length) {
      tbody.innerHTML = `<tr class="empty-row"><td colspan="9">Sin resultados</td></tr>`;
      return;
    }
    tbody.innerHTML = filtradas.map(a => `
      <tr onclick="Router.go('detalle-accion',{id:${a.id}})">
        <td class="mono bold">${a.codigo}</td>
        <td>${Utils.tipo_accion(a.tipo_accion)}</td>
        <td class="mono">${a.radicado||'—'}</td>
        <td>${a.participante ? a.participante.nombre_completo : '—'}</td>
        <td>${a.abogado_responsable ? a.abogado_responsable.nombre_completo : '—'}</td>
        <td>${Utils.fmt_fecha(a.fecha_vencimiento)}</td>
        <td>${Utils.dias_label(a.dias_restantes)}</td>
        <td>${Utils.semaforo_html(a.semaforo)}</td>
        <td>${Utils.etapa_html(a.etapa)}</td>
      </tr>`).join('');
  },

  /* ── DETALLE ACCIÓN ────────────────────────────────── */
  async detalleAccion(id) {
    const el = Utils.el('view-detalle-accion');
    el.innerHTML = `<div style="text-align:center;padding:48px"><div class="spinner"></div></div>`;

    try {
      const a = await API.accion(id);
      State.accion_detalle = a;

      const esAdmin = ['ADMIN','GESTOR'].includes(State.user?.rol_global);

      el.innerHTML = `
        <div class="section-header">
          <button class="btn btn-ghost btn-sm" onclick="Router.go('acciones')">← Volver</button>
          <h2 style="flex:1">${a.codigo}</h2>
          <div class="gap-8">
            ${esAdmin ? `<button class="btn btn-secondary btn-sm" onclick="Modals.asignarResponsables(${a.id})">👤 Asignar</button>` : ''}
            <button class="btn btn-secondary btn-sm" onclick="Modals.cambiarEtapa(${a.id},'${a.etapa}')">↕ Etapa</button>
            <button class="btn btn-primary btn-sm"   onclick="Modals.solicitarInsumo(${a.id})">+ Insumo</button>
            <button class="btn btn-secondary btn-sm" onclick="Modals.registrarRespuesta(${a.id})">📄 Respuesta</button>
          </div>
        </div>

        <div class="card mb-12">
          <div class="card-body">
            <div class="info-grid">
              <div class="info-item"><div class="info-label">Tipo</div><div class="info-value">${Utils.tipo_accion(a.tipo_accion)}</div></div>
              <div class="info-item"><div class="info-label">Radicado</div><div class="info-value mono">${a.radicado||'—'}</div></div>
              <div class="info-item"><div class="info-label">Juzgado</div><div class="info-value">${a.juzgado||'—'}</div></div>
              <div class="info-item"><div class="info-label">Tema</div><div class="info-value">${a.tema||'—'}</div></div>
              <div class="info-item"><div class="info-label">Accionante</div><div class="info-value">${a.participante ? a.participante.nombre_completo : '—'}</div></div>
              <div class="info-item"><div class="info-label">Abogado responsable</div><div class="info-value">${a.abogado_responsable ? a.abogado_responsable.nombre_completo : '—'}</div></div>
              <div class="info-item"><div class="info-label">Supervisor</div><div class="info-value">${a.supervisor ? a.supervisor.nombre_completo : '—'}</div></div>
              <div class="info-item"><div class="info-label">Recepción</div><div class="info-value">${Utils.fmt_fecha(a.fecha_recepcion)}</div></div>
              <div class="info-item"><div class="info-label">Vencimiento</div><div class="info-value">${Utils.fmt_fecha(a.fecha_vencimiento)}</div></div>
              <div class="info-item"><div class="info-label">Días restantes</div><div class="info-value">${Utils.dias_label(a.dias_restantes)}</div></div>
              <div class="info-item"><div class="info-label">Semáforo</div><div class="info-value">${Utils.semaforo_html(a.semaforo)}</div></div>
              <div class="info-item"><div class="info-label">Etapa</div><div class="info-value">${Utils.etapa_html(a.etapa)}</div></div>
            </div>
            ${a.observaciones ? `<div class="divider"></div><div class="info-label" style="margin-bottom:4px">Observaciones</div><div style="color:var(--text-2);font-size:12px">${a.observaciones}</div>` : ''}
          </div>
        </div>

        <div class="tabs">
          <button class="tab-btn active" onclick="Views._tab(this,'tab-insumos')">📎 Insumos</button>
          <button class="tab-btn" onclick="Views._tab(this,'tab-respuestas')">📄 Respuestas</button>
          <button class="tab-btn" onclick="Views._tab(this,'tab-cronologia')">📋 Cronología</button>
        </div>

        <div id="tab-insumos" class="tab-panel active">
          <div class="table-wrapper"><table>
            <thead><tr><th>Tipo</th><th>Equipo / Responsable</th><th>Solicitado</th><th>Límite</th><th>Estado</th><th>Acc</th></tr></thead>
            <tbody id="tabla-insumos"><tr class="loading-row"><td colspan="6"><div class="spinner"></div></td></tr></tbody>
          </table></div>
        </div>

        <div id="tab-respuestas" class="tab-panel">
          <div class="table-wrapper"><table>
            <thead><tr><th>Tipo</th><th>Postura</th><th>Elaborado por</th><th>Revisado por</th><th>Enviado</th><th>Acc</th></tr></thead>
            <tbody id="tabla-respuestas"><tr class="loading-row"><td colspan="6"><div class="spinner"></div></td></tr></tbody>
          </table></div>
        </div>

        <div id="tab-cronologia" class="tab-panel">
          <div class="timeline" id="timeline-items"></div>
        </div>`;

      // Cargar tabs en paralelo
      this._cargarInsumos(a.id);
      this._cargarRespuestas(a.id);
      this._cargarCronologia(a.id);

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
      const acciones_data = State._accionesCache || [];
      // Los insumos vienen embebidos en la acción — re-fetch completo
      // (el API no tiene endpoint GET /insumos directo, están en el detalle)
      // Hacemos una llamada a solicitarInsumo con GET no disponible,
      // así que reutilizamos el detalle
      const tbody = Utils.el('tabla-insumos');
      if (!tbody) return;

      // Llamamos al endpoint de acciones que tiene insumos embebidos
      const a = await API.accion(accion_id);
      // Los insumos no vienen en to_dict básico, necesitamos un endpoint propio
      // Por ahora mostramos mensaje y habilitamos la creación
      tbody.innerHTML = `<tr class="empty-row"><td colspan="6">No hay insumos registrados aún. Usa el botón "+ Insumo".</td></tr>`;
    } catch(e) {}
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
  _pState: { page: 1, q: '', nivel: '', modalidad: '', estado: '', genero: '', total: 0 },

  async participantes() {
    Views._pState = { page: 1, q: '', nivel: '', modalidad: '', estado: '', genero: '', total: 0 };
    const el = Utils.el('view-participantes');
    el.innerHTML = `
      <div class="section-header">
        <h2>Base de Empleados</h2>
        <div class="gap-8">
          <button class="btn btn-secondary" onclick="Views._descargarPlantilla()">⬇ Plantilla Excel</button>
          <button class="btn btn-secondary" onclick="Modals.importarParticipantes()">📂 Importar</button>
          <button class="btn btn-primary"   onclick="Modals.nuevoParticipante()">+ Nuevo</button>
        </div>
      </div>

      <div class="card mb-12">
        <div class="card-body" style="padding:12px 16px">
          <div class="filters-bar" style="margin-bottom:0;gap:8px">
            <input id="p-buscar" class="filter-input wide" placeholder="Buscar por inscripción, cédula, nombre, empleo…"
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
          <h3>Empleados</h3>
          <span class="text-muted text-small" id="p-total-label">Cargando…</span>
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
      </div>`;

    // Poblar filtros dinámicos y cargar datos en paralelo
    try {
      const [_, filtros] = await Promise.all([
        Views._pCargar(),
        API.filtrosParticipantes(),
      ]);
      ['niveles','modalidades','estados'].forEach((key, i) => {
        const sel = Utils.el(['p-nivel','p-modalidad','p-estado'][i]);
        if (!sel) return;
        filtros[key].forEach(v => {
          const opt = document.createElement('option'); opt.value = v; opt.textContent = v;
          sel.appendChild(opt);
        });
      });
    } catch(e) {}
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
    const q          = Utils.el('p-buscar')?.value.trim()    || '';
    const nivel      = Utils.el('p-nivel')?.value            || '';
    const modalidad  = Utils.el('p-modalidad')?.value        || '';
    const estado     = Utils.el('p-estado')?.value           || '';
    const genero     = Utils.el('p-genero')?.value           || '';
    const params     = new URLSearchParams({
      page: s.page, per_page: 50,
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
      s.total = data.total;

      Utils.el('p-total-label').textContent = `${data.total.toLocaleString('es-CO')} empleados`;
      Utils.el('p-pag-info').textContent    = `Pág. ${data.page} / ${data.pages || 1}`;
      Utils.el('p-prev').disabled = data.page <= 1;
      Utils.el('p-next').disabled = data.page >= data.pages;

      if (!data.items.length) {
        tbody.innerHTML = `<tr class="empty-row"><td colspan="9">Sin registros. ¿Ya importaste la base de empleados?</td></tr>`;
        return;
      }

      const GENERO = { Masculino: '♂', Femenino: '♀', Otro: '⚧', M:'♂', F:'♀', O:'⚧' };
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
              <button class="btn btn-sm btn-ghost" title="Historial de acciones"
                onclick="Views._historialParticipante(${p.id},'${p.nombre_completo.replace(/'/g,"\\'")}')">📋</button>
              <button class="btn btn-sm btn-ghost" title="Editar"
                onclick="Modals.editarParticipante(${p.id})">✏</button>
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
          <td><button class="btn btn-sm btn-ghost" onclick="Modals.asignarUsuarioProceso(${p.id},'${p.nombre}')">👥 Gestionar</button></td>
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
  nuevaAccion() {
    if (!State.proceso_activo) { Toast.warn('Selecciona un proceso primero'); return; }
    const usuarios = State.usuarios.length ? State.usuarios : [];
    Utils.el('form-nueva-accion').reset();
    // Poblar selects de usuarios
    const opts = `<option value="">— Sin asignar —</option>` +
      State.usuarios.map(u => `<option value="${u.id}">${u.nombre_completo}</option>`).join('');
    Utils.el('na-abogado').innerHTML = opts;
    Utils.el('na-supervisor').innerHTML = opts;
    State._participante_sel = null;
    Utils.el('na-participante-display').textContent = 'Sin accionante seleccionado';
    Utils.el('na-participante-id').value = '';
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
      participante_id:      Utils.el('na-participante-id').value || null,
      abogado_responsable_id: Utils.el('na-abogado').value || null,
      supervisor_id:        Utils.el('na-supervisor').value || null,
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
        const data = await API.buscarParticipante(q);
        if (!data.length) {
          el.innerHTML = `<div class="search-result-item text-muted">Sin resultados. <a href="#" onclick="Modals.nuevoParticipanteInline()">Crear nuevo</a></div>`;
          return;
        }
        el.innerHTML = data.map(p => `
          <div class="search-result-item" onclick="Modals._selParticipante(${p.id},'${p.nombre_completo}','${p.tipo_documento} ${p.numero_documento}')">
            <div class="sri-name">${p.nombre_completo}</div>
            <div class="sri-doc">${p.tipo_documento} ${p.numero_documento}</div>
          </div>`).join('');
      } catch(e) {}
    }, 300);
  },

  _selParticipante(id, nombre, doc) {
    Utils.el('na-participante-id').value = id;
    Utils.el('na-participante-display').textContent = `${nombre} (${doc})`;
    Utils.el('na-resultados-p').innerHTML = '';
    Utils.el('na-buscar-p').value = '';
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
      numero_inscripcion: Utils.el('np-inscripcion')?.value.trim()  || null,
      tipo_documento:     Utils.el('np-tipo-doc').value,
      numero_documento:   Utils.el('np-num-doc').value.trim(),
      nombres:            Utils.el('np-nombres').value.trim(),
      apellidos:          Utils.el('np-apellidos').value.trim(),
      empleo:             Utils.el('np-empleo')?.value.trim()        || null,
      nivel:              Utils.el('np-nivel')?.value.trim()         || null,
      modalidad:          Utils.el('np-modalidad')?.value.trim()     || null,
      genero:             Utils.el('np-genero')?.value               || null,
      estado_proceso:     Utils.el('np-estado')?.value.trim()        || null,
      email:              Utils.el('np-email').value.trim()          || null,
      telefono:           Utils.el('np-telefono').value.trim()       || null,
      direccion:          Utils.el('np-direccion').value.trim()      || null,
    };
    if (!body.nombres || !body.apellidos || !body.numero_documento) {
      Toast.warn('Completa los campos requeridos'); return;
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
    const opts = `<option value="">— Sin asignar —</option>` +
      State.usuarios.map(u => `<option value="${u.id}">${u.nombre_completo}</option>`).join('');
    Utils.el('insumo-responsable').innerHTML = opts;
    Modal.open('modal-insumo');
  },

  async submitInsumo() {
    const aid  = Utils.el('insumo-accion-id').value;
    const tipo = Utils.el('insumo-tipo').value;
    if (!tipo) { Toast.warn('Selecciona el tipo de insumo'); return; }
    const body = {
      tipo_insumo:      tipo,
      otro_tipo:        Utils.el('insumo-otro').value.trim() || null,
      equipo_responsable: Utils.el('insumo-equipo').value.trim() || null,
      responsable_id:   Utils.el('insumo-responsable').value || null,
      fecha_solicitud:  new Date().toISOString().slice(0,10),
      fecha_limite:     Utils.el('insumo-limite').value || null,
      observaciones:    Utils.el('insumo-obs').value.trim() || null,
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
    const opts = `<option value="">— Sin asignar —</option>` +
      State.usuarios.map(u => `<option value="${u.id}">${u.nombre_completo}</option>`).join('');
    Utils.el('asig-abogado').innerHTML    = opts;
    Utils.el('asig-supervisor').innerHTML = opts;
    Modal.open('modal-asignacion');
  },

  async submitAsignacion() {
    const id   = Utils.el('asig-accion-id').value;
    const body = {
      abogado_responsable_id: Utils.el('asig-abogado').value    || null,
      supervisor_id:          Utils.el('asig-supervisor').value || null,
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
    Utils.el('imp-resultado').innerHTML = '';
    Utils.el('imp-json-area').value = '';
    Utils.el('imp-archivo').value  = '';
    Utils.el('imp-actualizar').checked = false;
    Modal.open('modal-importar');
  },

  async submitImportarJSON() {
    const raw = Utils.el('imp-json-area').value.trim();
    if (!raw) { Toast.warn('Pega el JSON de empleados'); return; }
    let registros;
    try { registros = JSON.parse(raw); }
    catch(e) { Toast.err('JSON inválido: ' + e.message); return; }
    if (!Array.isArray(registros)) { Toast.err('Debe ser un array JSON [...]'); return; }

    const btn = Utils.el('imp-btn-json');
    btn.disabled = true; btn.textContent = 'Importando…';
    try {
      const res = await API.importarParticipantes({
        registros,
        actualizar_existentes: Utils.el('imp-actualizar').checked,
      });
      Modals._mostrarResultadoImport(res);
      Views._pCargar();
    } catch(e) { Toast.err(e.message); }
    finally { btn.disabled = false; btn.textContent = 'Importar JSON'; }
  },

  async submitImportarExcel() {
    const input = Utils.el('imp-archivo');
    if (!input.files.length) { Toast.warn('Selecciona un archivo Excel'); return; }
    const fd = new FormData();
    fd.append('archivo', input.files[0]);
    fd.append('actualizar_existentes', Utils.el('imp-actualizar').checked);

    const btn = Utils.el('imp-btn-excel');
    btn.disabled = true; btn.textContent = 'Importando…';
    try {
      const res = await API.importarExcel(fd);
      Modals._mostrarResultadoImport(res);
      Views._pCargar();
    } catch(e) { Toast.err(e.message); }
    finally { btn.disabled = false; btn.textContent = 'Importar Excel'; }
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
      const p = await API.listarParticipantes().then ? null : null;
      // Cargamos directo vía detalle
      const res = await fetch(`/api/participantes/${id}`, {
        headers: { 'Authorization': `Bearer ${State.token}` }
      });
      const data = await res.json();

      const campos = ['numero_inscripcion','tipo_documento','numero_documento',
        'nombres','apellidos','empleo','nivel','modalidad','genero','estado_proceso',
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
    ['numero_inscripcion','tipo_documento','numero_documento','nombres','apellidos',
     'empleo','nivel','modalidad','genero','estado_proceso','email','telefono','direccion']
    .forEach(c => { body[c] = Utils.el(`ep-${c}`)?.value.trim() || null; });

    try {
      await API.actualizarParticipante(id, body);
      Toast.ok('Participante actualizado');
      Modal.close('modal-editar-participante');
      Views._pCargar();
    } catch(e) { Toast.err(e.message); }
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
      Views.bandeja();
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
};

document.addEventListener('DOMContentLoaded', () => App.init());
