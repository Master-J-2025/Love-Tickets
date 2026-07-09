/* =========================================================
   LOVE TICKETS — Lógica de la aplicación
   Código modular en ES6. Sin frameworks.
   Estructura:
     1. Datos de los cupones
     2. Capa de persistencia (Storage Service)
     3. Gestor de estado (State Manager)
     4. Utilidades (sonido, confeti, corazones)
     5. Renderizado de vistas
     6. Interacciones (pestañas, modal, botón secreto)
     7. Inicialización
   ========================================================= */

/* =========================================================
   1. DATOS DE LOS CUPONES
   Cada cupón es una promesa. El id es fijo y estable:
   nunca cambia, para que el historial siempre sea coherente.
   ========================================================= */
const COUPONS = [
  { id: 1,  icon: '🫂', name: 'Abrazo de 5 minutos',   desc: 'Un abrazo largo, sin prisas y sin soltarte.' },
  { id: 2,  icon: '💋', name: '100 besos',              desc: 'Contados uno por uno, o todos de golpe.' },
  { id: 3,  icon: '🎬', name: 'Noche de películas',     desc: 'Tú eliges. Yo hago las palomitas.' },
  { id: 4,  icon: '🌹', name: 'Una cita sorpresa',      desc: 'Solo necesitas estar lista. Lo demás lo pienso yo.' },
  { id: 5,  icon: '🌙', name: 'Caminata nocturna',      desc: 'De la mano, sin rumbo fijo, hablando de todo.' },
  { id: 6,  icon: '📸', name: 'Sesión de fotos',        desc: 'Para guardar este momento tal como es.' },
  { id: 7,  icon: '🍦', name: 'Un helado',               desc: 'Del sabor que tú quieras, cuando tú quieras.' },
  { id: 8,  icon: '🎵', name: 'Serenata privada',        desc: 'Puede que desafine, pero la intención es real.' },
  { id: 9,  icon: '💆', name: 'Masaje relajante',        desc: 'Para que sueltes todo lo que cargaste hoy.' },
  { id: 10, icon: '🚶', name: 'Salida improvisada',      desc: 'Sin plan, sin horario, solo nosotros.' },
  { id: 11, icon: '📞', name: 'Videollamada sin límite',  desc: 'El tiempo que haga falta, sin mirar el reloj.' },
  { id: 12, icon: '🍫', name: 'Antojo cumplido',         desc: 'Lo que se te antoje, cuando se te antoje.' },
  { id: 13, icon: '🎮', name: 'Tú decides el plan',       desc: 'Hoy mando yo la obediencia, no la decisión.' },
  { id: 14, icon: '🤍', name: 'Un día sin discutir',      desc: 'Solo paz, paciencia y ganas de escucharte.' },
  { id: 15, icon: '💌', name: 'Una carta nueva',          desc: 'Palabras escritas solo para ti.' },
  { id: 16, icon: '🌅', name: 'Ver un atardecer juntos',  desc: 'Sin celular, solo el cielo y nosotros.' },
  { id: 17, icon: '🤗', name: 'Mimos ilimitados',         desc: 'Cuantos quieras, cuando quieras.' },
  { id: 18, icon: '🎁', name: 'Regalo sorpresa',          desc: 'Pequeño, pensado, sin ocasión especial.' },
  { id: 19, icon: '🛌', name: 'Dormir abrazados',         desc: 'Toda la noche, sin darte la espalda.' },
  { id: 20, icon: '❤️', name: 'Un "Te amo" extra',        desc: 'Uno más, de los que no se cuentan.' },
];

/* El cupón #21 vive fuera del arreglo principal: solo se
   desbloquea cuando los 20 anteriores han sido usados. */
const LEGENDARY_COUPON = {
  id: 21,
  icon: '🎟️',
  name: 'Una nueva colección',
  desc: '∞',
  fullText: 'Si llegaste hasta aquí, significa que vivimos cada una de estas promesas. Pero nuestro amor nunca estuvo pensado para quedarse con solo 20 recuerdos. Así que este último cupón vale por una nueva temporada llena de más aventuras, más risas y muchas más promesas por cumplir. 💙',
};

/* =========================================================
   2. CAPA DE PERSISTENCIA (Storage Service)
   -----------------------------------------------------------
   Toda la app habla con "storageService", nunca directamente
   con localStorage. Así, el día de mañana basta con escribir
   un FirebaseAdapter o SupabaseAdapter con los mismos métodos
   (todos async) y reemplazar la instancia de abajo, sin tocar
   el resto del código.
   ========================================================= */
class LocalStorageAdapter {
  constructor(key) {
    this.key = key;
  }

  // Lee el estado completo. Devuelve la forma por defecto si no existe.
  async load() {
    try {
      const raw = localStorage.getItem(this.key);
      if (!raw) return this._defaultState();
      const parsed = JSON.parse(raw);
      return { ...this._defaultState(), ...parsed };
    } catch (err) {
      console.error('No se pudo leer el estado guardado:', err);
      return this._defaultState();
    }
  }

  // Guarda el estado completo.
  async save(state) {
    try {
      localStorage.setItem(this.key, JSON.stringify(state));
      return true;
    } catch (err) {
      console.error('No se pudo guardar el estado:', err);
      return false;
    }
  }

  _defaultState() {
    return {
      startedAt: null,     // fecha de la primera vez que se abrió la app
      redeemed: {},        // { [id]: { usedAtISO: string } }
      history: [],         // [{ id, name, icon, usedAtISO }]
      profile: { name: 'Ella', photo: null },
    };
  }
}

// Instancia activa. Para migrar a Firebase/Supabase, cambiar
// esta línea por: const storageService = new FirebaseAdapter(...);
const storageService = new LocalStorageAdapter('love-tickets-state-v1');

/* =========================================================
   3. GESTOR DE ESTADO
   ========================================================= */
const AppState = {
  data: null, // se llena en init()

  async load() {
    this.data = await storageService.load();
    if (!this.data.startedAt) {
      this.data.startedAt = new Date().toISOString();
      await this.persist();
    }
  },

  async persist() {
    await storageService.save(this.data);
  },

  isUsed(id) {
    return Boolean(this.data.redeemed[id]);
  },

  getAvailableCoupons() {
    return COUPONS.filter((c) => !this.isUsed(c.id));
  },

  getUsedCoupons() {
    return COUPONS
      .filter((c) => this.isUsed(c.id))
      .map((c) => ({ ...c, usedAtISO: this.data.redeemed[c.id].usedAtISO }))
      .sort((a, b) => new Date(b.usedAtISO) - new Date(a.usedAtISO));
  },

  getHistory() {
    return [...this.data.history].sort((a, b) => new Date(b.usedAtISO) - new Date(a.usedAtISO));
  },

  allCouponsUsed() {
    return COUPONS.every((c) => this.isUsed(c.id));
  },

  isLegendaryUnlocked() {
    return Boolean(this.data.redeemed[LEGENDARY_COUPON.id]);
  },

  // Marca un cupón como utilizado, para siempre. No puede deshacerse.
  async redeem(id) {
    if (this.isUsed(id)) return false; // ya usado: nunca se reutiliza
    const coupon = id === LEGENDARY_COUPON.id
      ? LEGENDARY_COUPON
      : COUPONS.find((c) => c.id === id);
    if (!coupon) return false;

    const usedAtISO = new Date().toISOString();
    this.data.redeemed[id] = { usedAtISO };
    this.data.history.push({ id, name: coupon.name, icon: coupon.icon, usedAtISO });
    await this.persist();
    return true;
  },

  getProfileMeta() {
    const usedCount = COUPONS.filter((c) => this.isUsed(c.id)).length;
    return {
      name: this.data.profile.name,
      photo: this.data.profile.photo,
      startedAt: this.data.startedAt,
      usedCount,
      leftCount: COUPONS.length - usedCount,
    };
  },
};

/* =========================================================
   4. UTILIDADES: sonido, confeti discreto, lluvia de corazones
   ========================================================= */

// --- Sonido suave generado con WebAudio (sin archivos externos) ---
const SoundFX = {
  ctx: null,
  _getCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  },
  // Un tono breve y cálido, como una campanita discreta.
  playChime() {
    try {
      const ctx = this._getCtx();
      const now = ctx.currentTime;
      [880, 1108].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, now + i * 0.09);
        gain.gain.linearRampToValueAtTime(0.06, now + i * 0.09 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.5);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + i * 0.09);
        osc.stop(now + i * 0.09 + 0.55);
      });
    } catch (err) {
      // Si el navegador bloquea audio sin interacción previa, se ignora.
    }
  },
  // Un click muy suave para el botón secreto.
  playSoftClick() {
    try {
      const ctx = this._getCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 660;
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    } catch (err) { /* silencioso */ }
  },
};

// --- Confeti discreto sobre canvas (nativo, sin librerías) ---
const Confetti = {
  canvas: null,
  ctx: null,
  particles: [],
  rafId: null,

  init() {
    this.canvas = document.getElementById('confettiCanvas');
    this.ctx = this.canvas.getContext('2d');
    this._resize();
    window.addEventListener('resize', () => this._resize());
  },

  _resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  },

  // Lanza una ráfaga discreta desde el centro superior del ticket dado.
  burst(originX, originY) {
    const colors = ['#C9A94E', '#C3D7EE', '#FAF6EF', '#16233F'];
    const count = 26; // discreto, no una fiesta entera
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const speed = 2 + Math.random() * 3;
      this.particles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        size: 4 + Math.random() * 3,
        color: colors[i % colors.length],
        rotation: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        life: 1,
      });
    }
    if (!this.rafId) this._loop();
  },

  _loop() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.particles.forEach((p) => {
      p.vy += 0.06; // gravedad ligera
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.vr;
      p.life -= 0.012;
    });
    this.particles = this.particles.filter((p) => p.life > 0);

    this.ctx.save();
    this.particles.forEach((p) => {
      this.ctx.save();
      this.ctx.globalAlpha = Math.max(p.life, 0);
      this.ctx.translate(p.x, p.y);
      this.ctx.rotate(p.rotation);
      this.ctx.fillStyle = p.color;
      this.ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      this.ctx.restore();
    });
    this.ctx.restore();

    if (this.particles.length > 0) {
      this.rafId = requestAnimationFrame(() => this._loop());
    } else {
      this.rafId = null;
    }
  },
};

// --- Lluvia de corazones, para cuando se complete la colección ---
const HeartRain = {
  el: null,
  init() {
    this.el = document.getElementById('heartRain');
  },
  start(durationMs = 5200) {
    this.el.classList.add('is-active');
    this.el.innerHTML = '';
    const hearts = ['💙', '🤍', '💫'];
    const total = 40;
    for (let i = 0; i < total; i++) {
      const span = document.createElement('span');
      span.className = 'heart-particle';
      span.textContent = hearts[Math.floor(Math.random() * hearts.length)];
      span.style.left = `${Math.random() * 100}%`;
      const duration = 3.2 + Math.random() * 2.4;
      const delay = Math.random() * 1.6;
      span.style.animationDuration = `${duration}s`;
      span.style.animationDelay = `${delay}s`;
      span.style.fontSize = `${16 + Math.random() * 14}px`;
      this.el.appendChild(span);
    }
    setTimeout(() => {
      this.el.classList.remove('is-active');
      this.el.innerHTML = '';
    }, durationMs);
  },
};

/* =========================================================
   5. RENDERIZADO DE VISTAS
   ========================================================= */

// Formatea una fecha ISO a algo cálido y legible en español.
function formatDateTime(iso) {
  const d = new Date(iso);
  const dateStr = d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const timeStr = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return `${dateStr} · ${timeStr}`;
}

// Construye el nodo DOM de un ticket disponible.
function buildAvailableTicketNode(coupon) {
  const el = document.createElement('article');
  el.className = 'ticket';
  el.dataset.id = coupon.id;
  el.innerHTML = `
    <div class="ticket-perf-line"></div>
    <div class="ticket-body">
      <div>
        <span class="ticket-icon">${coupon.icon}</span>
        <h3 class="ticket-name">${coupon.name}</h3>
        <p class="ticket-desc">"${coupon.desc}"</p>
      </div>
      <button class="ticket-btn" data-action="redeem" data-id="${coupon.id}">Canjear</button>
    </div>
    <div class="ticket-stub">
      <span class="ticket-stub-number">PASS #${String(coupon.id).padStart(2, '0')}</span>
    </div>
  `;
  return el;
}

// Construye el nodo DOM de un ticket ya utilizado.
function buildUsedTicketNode(coupon) {
  const el = document.createElement('article');
  el.className = 'ticket is-used';
  el.dataset.id = coupon.id;
  el.innerHTML = `
    <div class="ticket-perf-line"></div>
    <div class="ticket-body">
      <div>
        <span class="ticket-icon">${coupon.icon}</span>
        <h3 class="ticket-name">${coupon.name}</h3>
        <p class="ticket-desc">"${coupon.desc}"</p>
      </div>
      <div>
        <span class="ticket-used-badge">✅ Utilizado</span>
        <p class="ticket-used-meta">${formatDateTime(coupon.usedAtISO)}</p>
      </div>
    </div>
    <div class="ticket-stub">
      <span class="ticket-stub-number">PASS #${String(coupon.id).padStart(2, '0')}</span>
    </div>
  `;
  return el;
}

// El cupón #21: aparece bloqueado y, tras completarse la colección,
// se revela con su texto completo.
function buildLegendaryNode(unlocked) {
  const el = document.createElement('article');
  el.className = 'ticket is-legendary';
  el.dataset.id = LEGENDARY_COUPON.id;

  if (!unlocked) {
    el.innerHTML = `
      <div class="ticket-perf-line"></div>
      <div class="ticket-body">
        <div>
          <span class="ticket-icon">🔒</span>
          <h3 class="ticket-name">Cupón oculto</h3>
          <p class="ticket-desc">Se revela cuando termines los 20 anteriores…</p>
        </div>
      </div>
      <div class="ticket-stub"><span class="ticket-stub-number">PASS #21</span></div>
    `;
  } else {
    el.innerHTML = `
      <div class="ticket-perf-line"></div>
      <div class="ticket-body">
        <div>
          <span class="ticket-icon">${LEGENDARY_COUPON.icon}</span>
          <h3 class="ticket-name">LOVE PASS #21 · ${LEGENDARY_COUPON.name}</h3>
          <p class="ticket-desc">${LEGENDARY_COUPON.fullText}</p>
        </div>
      </div>
      <div class="ticket-stub"><span class="ticket-stub-number">∞</span></div>
    `;
  }
  return el;
}

function renderStats() {
  const total = COUPONS.length;
  const used = COUPONS.filter((c) => AppState.isUsed(c.id)).length;
  const available = total - used;
  const percent = Math.round((used / total) * 100);

  document.getElementById('statAvailable').textContent = available;
  document.getElementById('statUsed').textContent = used;
  document.getElementById('statPercent').textContent = `${percent}%`;
  document.getElementById('progressFill').style.width = `${percent}%`;
  document.getElementById('progressCaption').textContent = `${used} de ${total} promesas cumplidas`;
}

function renderAvailable() {
  const grid = document.getElementById('availableGrid');
  const emptyMsg = document.getElementById('availableEmpty');
  grid.innerHTML = '';

  const available = AppState.getAvailableCoupons();
  available.forEach((coupon) => grid.appendChild(buildAvailableTicketNode(coupon)));

  // Si ya se completaron los 20, mostramos el cupón legendario aquí también.
  if (AppState.allCouponsUsed()) {
    grid.appendChild(buildLegendaryNode(AppState.isLegendaryUnlocked()));
  }

  emptyMsg.hidden = available.length > 0;
}

function renderUsed() {
  const grid = document.getElementById('usedGrid');
  const emptyMsg = document.getElementById('usedEmpty');
  grid.innerHTML = '';

  const used = AppState.getUsedCoupons();
  used.forEach((coupon) => grid.appendChild(buildUsedTicketNode(coupon)));

  if (AppState.isLegendaryUnlocked()) {
    grid.appendChild(buildLegendaryNode(true));
  }

  emptyMsg.hidden = used.length > 0 || AppState.isLegendaryUnlocked();
}

function renderHistory() {
  const list = document.getElementById('historyList');
  const emptyMsg = document.getElementById('historyEmpty');
  list.innerHTML = '';

  const history = AppState.getHistory();
  history.forEach((entry) => {
    const item = document.createElement('div');
    item.className = 'history-item';
    item.innerHTML = `
      <span class="history-icon">${entry.icon}</span>
      <div class="history-info">
        <p class="history-name">${entry.name}</p>
        <p class="history-datetime">${formatDateTime(entry.usedAtISO)}</p>
      </div>
    `;
    list.appendChild(item);
  });

  emptyMsg.hidden = history.length > 0;
}

function renderProfile() {
  const meta = AppState.getProfileMeta();
  document.getElementById('profileName').textContent = meta.name;
  document.getElementById('profileUsedCount').textContent = meta.usedCount;
  document.getElementById('profileLeftCount').textContent = meta.leftCount;

  const since = new Date(meta.startedAt).toLocaleDateString('es-ES', {
    day: 'numeric', month: 'long', year: 'numeric',
  });
  document.getElementById('profileSince').textContent = `Comenzó esta colección el ${since}`;

  const photoEl = document.getElementById('profilePhoto');
  if (meta.photo) {
    photoEl.innerHTML = `<img src="${meta.photo}" alt="Foto de ${meta.name}">`;
  }
}

// Vuelve a pintar toda la interfaz a partir del estado actual.
function renderAll() {
  renderStats();
  renderAvailable();
  renderUsed();
  renderHistory();
  renderProfile();
}

/* =========================================================
   6. INTERACCIONES
   ========================================================= */

// --- Pestañas ---
function setupTabs() {
  const buttons = document.querySelectorAll('.tab-btn');
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      buttons.forEach((b) => {
        b.classList.remove('is-active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('is-active');
      btn.setAttribute('aria-selected', 'true');

      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('is-active'));
      document.getElementById(`panel-${btn.dataset.tab}`).classList.add('is-active');
    });
  });
}

// --- Modal de confirmación ---
const Modal = {
  overlay: null,
  pendingId: null,
  pendingCardEl: null,

  init() {
    this.overlay = document.getElementById('modalOverlay');
    document.getElementById('modalCancel').addEventListener('click', () => this.close());
    document.getElementById('modalConfirm').addEventListener('click', () => this._confirm());
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
  },

  open(id, cardEl) {
    this.pendingId = id;
    this.pendingCardEl = cardEl;
    this.overlay.classList.add('is-open');
  },

  close() {
    this.overlay.classList.remove('is-open');
    this.pendingId = null;
    this.pendingCardEl = null;
  },

  async _confirm() {
    const id = this.pendingId;
    const cardEl = this.pendingCardEl;
    if (!id) return;

    const success = await AppState.redeem(id);
    this.close();
    if (!success) return;

    // Confeti discreto desde la posición del ticket.
    if (cardEl) {
      const rect = cardEl.getBoundingClientRect();
      Confetti.burst(rect.left + rect.width / 2, rect.top + rect.height / 2);
      cardEl.classList.add('is-redeeming');
    }
    SoundFX.playChime();
    showToast('Cupón canjeado. Este recuerdo ya es tuyo 💙');

    renderAll();

    // Si con esto se completó toda la colección, celebrar y desbloquear #21.
    if (AppState.allCouponsUsed() && !AppState.isLegendaryUnlocked()) {
      setTimeout(async () => {
        HeartRain.start();
        showToast('Has completado la colección… algo más te espera 💙', 4200);
        await AppState.redeem(LEGENDARY_COUPON.id);
        renderAll();
      }, 500);
    }
  },
};

// Delegación de eventos: escucha clics en "Canjear" dentro de ambos grids.
function setupRedeemDelegation() {
  document.getElementById('availableGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="redeem"]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const cardEl = btn.closest('.ticket');
    Modal.open(id, cardEl);
  });
}

// --- Toast ---
let toastTimer = null;
function showToast(message, duration = 2600) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-visible'), duration);
}

// --- Botón secreto: un pequeño gesto extra, independiente del progreso ---
function setupSecretButton() {
  const btn = document.getElementById('secretBtn');
  let taps = 0;
  btn.addEventListener('click', () => {
    taps++;
    SoundFX.playSoftClick();
    const rect = btn.getBoundingClientRect();
    Confetti.burst(rect.left + rect.width / 2, rect.top);
    if (taps === 1) {
      showToast('Cada cupón que uses se guarda para siempre 🤍');
    } else {
      showToast('Sigo aquí, esperando que canjees el siguiente 💙');
    }
  });
}

// --- Parallax muy ligero sobre las formas de fondo ---
function setupParallax() {
  const blobs = document.querySelectorAll('.bg-blob');
  window.addEventListener('mousemove', (e) => {
    const x = (e.clientX / window.innerWidth - 0.5) * 18;
    const y = (e.clientY / window.innerHeight - 0.5) * 18;
    blobs.forEach((blob, i) => {
      const factor = i === 0 ? 1 : -1;
      blob.style.transform = `translate(${x * factor}px, ${y * factor}px)`;
    });
  });
}

/* =========================================================
   7. INICIALIZACIÓN
   ========================================================= */
async function init() {
  await AppState.load();

  Confetti.init();
  HeartRain.init();
  Modal.init();

  setupTabs();
  setupRedeemDelegation();
  setupSecretButton();
  setupParallax();

  renderAll();

  // Si al abrir la app ya estaba todo completo (por ejemplo, se recargó
  // la página justo después de terminar), aseguramos que el cupón #21
  // esté desbloqueado, sin repetir la animación cada vez.
  if (AppState.allCouponsUsed() && !AppState.isLegendaryUnlocked()) {
    await AppState.redeem(LEGENDARY_COUPON.id);
    renderAll();
  }
}

document.addEventListener('DOMContentLoaded', init);
