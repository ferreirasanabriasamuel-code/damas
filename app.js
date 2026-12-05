/* Damas — interfaz ligera (vanilla JS) sobre el mismo motor de reglas
 * que usa la app React. Sin dependencias: todo corre en el navegador. */
(function () {
  'use strict';

  const E = window.DamasEngine;
  const $ = (id) => document.getElementById(id);

  const CLOCK_MS = { none: 0, '3+2': 180000, '5+3': 300000, '10+0': 600000 };
  const CLOCK_INC = { none: 0, '3+2': 2000, '5+3': 3000, '10+0': 0 };

  const RAZONES = {
    'no-pieces': 'El rival se quedó sin fichas.',
    'blocked': 'Se quedó sin jugadas posibles.',
    'resign': 'Hubo abandono.',
    'time': 'Se acabó el tiempo.',
    'agree': 'Tablas por acuerdo mutuo.',
    'equal-forces': 'Fuerzas iguales.',
  };

  const P = {
    st: null,
    cfg: null,
    sel: null,          // { from, moves, step }
    clocks: { white: 0, black: 0 },
    lastMove: null,
    timer: null,
    botTimer: null,
    pensando: false,
    historial: [],
  };

  /* ——— audio (WebAudio, sin archivos) ——— */
  let actx = null;
  function tono(freq, dur, type, gain, delay) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const t0 = actx.currentTime + (delay || 0);
      const osc = actx.createOscillator();
      const g = actx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(gain || 0.12, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g).connect(actx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (e) { /* sin audio */ }
  }
  function sonar(nombre) {
    if (nombre === 'mov') tono(220, 0.07, 'triangle', 0.16);
    else if (nombre === 'captura') { tono(330, 0.06, 'square', 0.10); tono(180, 0.10, 'triangle', 0.14, 0.04); }
    else if (nombre === 'corona') { tono(523, 0.12, 'sine', 0.10); tono(659, 0.12, 'sine', 0.10, 0.09); tono(784, 0.16, 'sine', 0.10, 0.18); }
    else if (nombre === 'soplo') tono(140, 0.25, 'sawtooth', 0.10);
    else if (nombre === 'fin') { tono(392, 0.14, 'sine', 0.10); tono(494, 0.14, 'sine', 0.10, 0.12); tono(587, 0.22, 'sine', 0.12, 0.24); }
  }

  /* ——— configuración ——— */
  function leerConfig() {
    return {
      mode: $('cfg-modo').value,                     // 'ia' | 'local'
      size: parseInt($('cfg-tablero').value, 10),    // 8 | 10
      ley: $('cfg-ley').checked,
      level: parseInt($('cfg-nivel').value, 10),     // 0..10
      clock: $('cfg-reloj').value,                   // 'none' | '3+2' | ...
      colorHumano: $('cfg-color').value,             // 'white' | 'black' | 'random'
    };
  }

  function colorBot() {
    if (P.cfg.mode !== 'ia') return null;
    return P.cfg.colorHumano === 'white' ? 'black' : 'white';
  }
  function esHumano(player) {
    if (P.cfg.mode === 'local') return true;
    return player !== colorBot();
  }

  /* ——— ciclo de partida ——— */
  function nuevaPartida() {
    const cfg = leerConfig();
    P.cfg = cfg;
    if (cfg.colorHumano === 'random') cfg.colorHumano = Math.random() < 0.5 ? 'white' : 'black';
    P.st = E.initialState(cfg.size, { leyMayoria: cfg.ley });
    P.sel = null;
    P.lastMove = null;
    P.historial = [];
    P.pensando = false;
    clearTimeout(P.botTimer);
    P.clocks = { white: CLOCK_MS[cfg.clock], black: CLOCK_MS[cfg.clock] };
    arrancarReloj();
    ocultarOverlay();
    render();
    programarBot();
  }

  function arrancarReloj() {
    clearInterval(P.timer);
    if (P.cfg.clock === 'none') { renderRelojes(); return; }
    P.timer = setInterval(() => {
      if (!P.st || P.st.result) return;
      const lado = P.st.turn;
      P.clocks[lado] = Math.max(0, P.clocks[lado] - 200);
      if (P.clocks[lado] === 0) {
        P.st = E.timeoutLoss(P.st, lado);
        sonar('fin');
        render();
        mostrarResultado();
      }
      renderRelojes();
    }, 200);
  }

  function programarBot() {
    const st = P.st;
    if (P.cfg.mode !== 'ia' || st.result) return;
    if (st.turn !== colorBot()) return;
    P.pensando = true;
    renderEstado();
    clearTimeout(P.botTimer);
    P.botTimer = setTimeout(() => {
      const nivel = E.BOT_LEVELS[P.cfg.level];
      const accion = E.pickBotMove(P.st, nivel);
      P.pensando = false;
      if (accion) ejecutar(accion);
      else render();
    }, 380);
  }

  function ejecutar(accion) {
    const antes = P.st;
    P.st = accion.type === 'huff'
      ? E.applyHuff(antes, accion)
      : E.applyMove(antes, accion);
    P.sel = null;

    const nota = accion.type === 'huff'
      ? E.soploNotation(accion.target, antes.size)
      : E.moveNotation(accion.from, accion.path, accion.captures, antes.size);
    P.historial.push(nota);

    if (accion.type === 'move') {
      P.lastMove = { from: accion.from, to: accion.path[accion.path.length - 1] };
      if (P.cfg.clock !== 'none') P.clocks[antes.turn] += CLOCK_INC[P.cfg.clock];
    } else {
      P.lastMove = null;
    }

    if (accion.type === 'move') {
      if (accion.captures.length > 0) sonar('captura');
      else if (accion.promotes) sonar('corona');
      else sonar('mov');
    } else {
      sonar('soplo');
    }

    if (P.st.result) { render(); sonar('fin'); mostrarResultado(); return; }
    render();
    programarBot();
  }

  function mostrarResultado() {
    const r = P.st.result;
    if (!r) return;
    let titulo;
    if (r.winner === null) titulo = 'Tablas';
    else if (P.cfg.mode === 'ia') titulo = r.winner === P.cfg.colorHumano ? '¡Ganaste!' : 'La máquina ganó';
    else titulo = r.winner === 'white' ? 'Ganan las blancas' : 'Ganan las negras';
    $('fin-titulo').textContent = titulo;
    $('fin-detalle').textContent = RAZONES[r.reason] || '';
    $('overlay').hidden = false;
  }
  function ocultarOverlay() { $('overlay').hidden = true; }

  /* ——— interacción con el tablero ——— */
  function onCasilla(i) {
    const st = P.st;
    if (st.result) return;

    // Soplo: la ficha infractora está resaltada en rojo.
    if (st.soplo && esHumano(st.soplo.player) && st.soplo.pieces.includes(i)) {
      ejecutar({ type: 'huff', target: i });
      return;
    }

    if (P.sel) {
      // path NO incluye el origen: el aterrizaje final es path[path.length - 1].
      const coinciden = P.sel.moves.filter((m) => m.path[m.path.length - 1] === i);
      if (coinciden.length > 0) {
        const elegida = coinciden.reduce((a, b) =>
          b.captures.length > a.captures.length ? b : a
        );
        ejecutar(elegida);
        return;
      }
    }

    const pieza = st.board[i];
    if (pieza && pieza.player === st.turn && esHumano(st.turn)) {
      const jugadas = E.generateMoves(st).filter((m) => m.from === i);
      if (jugadas.length > 0) {
        P.sel = { from: i, moves: jugadas };
        render();
        return;
      }
    }
    if (P.sel) { P.sel = null; render(); }
  }

  /* ——— controles ——— */
  function proponerTablas() {
    const st = P.st;
    if (st.result) return;
    if (P.cfg.mode === 'local') {
      P.st = E.agreeDraw(st);
      render(); mostrarResultado();
    } else {
      const ev = E.evaluate(st); // perspectiva de quien mueve (el humano)
      if (ev < 150) {
        P.st = E.agreeDraw(st);
        sonar('fin');
        render(); mostrarResultado();
      } else {
        $('estado').textContent = 'La máquina rechazó las tablas: cree que va ganando.';
      }
    }
  }

  function rendirse() {
    const st = P.st;
    if (st.result) return;
    const lado = P.cfg.mode === 'local' ? st.turn : P.cfg.colorHumano;
    P.st = E.resign(st, lado);
    render(); mostrarResultado();
  }

  /* ——— render ——— */
  function coronaSVG() {
    return '<svg viewBox="0 0 24 24" class="corona" aria-hidden="true"><path d="M3 8.5 L6.5 12 L12 5.5 L17.5 12 L21 8.5 L19.2 17 Q12 19.4 4.8 17 Z"/></svg>';
  }

  function renderTablero() {
    const st = P.st;
    const n = st.size;
    const tablero = $('tablero');
    tablero.style.gridTemplateColumns = 'repeat(' + n + ', 1fr)';
    tablero.innerHTML = '';

    const destinos = new Map();
    if (P.sel) {
      // path NO incluye el origen: el destino final es el último elemento.
      for (const m of P.sel.moves) destinos.set(m.path[m.path.length - 1], true);
    }
    const soploVisible = st.soplo && esHumano(st.soplo.player) ? st.soplo.pieces : [];

    for (let i = 0; i < n * n; i++) {
      const r = Math.floor(i / n);
      const c = i % n;
      const oscura = (r + c) % 2 === 1;
      const sq = document.createElement('button');
      sq.type = 'button';
      sq.className = 'sq ' + (oscura ? 'oscura' : 'clara');

      const pieza = st.board[i];
      const partes = [];
      if (pieza) partes.push('ficha ' + (pieza.player === 'white' ? 'blanca' : 'negra') + (pieza.king ? ', dama' : ''));
      else partes.push('vacía');
      sq.setAttribute('aria-label', E.idxToCoord(i, n) + ', ' + partes.join(', '));

      if (P.lastMove && (P.lastMove.from === i || P.lastMove.to === i)) sq.classList.add('ultima');
      if (P.sel && P.sel.from === i && destinos.size > 0) sq.classList.add('seleccionada');
      if (destinos.has(i)) sq.classList.add('destino');
      if (soploVisible.indexOf(i) !== -1) sq.classList.add('huff');

      if (pieza) {
        sq.innerHTML = '<div class="ficha ' + (pieza.player === 'white' ? 'blanca' : 'negra') + '">' +
          (pieza.king ? coronaSVG() : '') + '</div>';
      }

      sq.addEventListener('click', () => onCasilla(i));
      tablero.appendChild(sq);
    }
  }

  function renderEstado() {
    const st = P.st;
    const el = $('estado');
    if (st.result) {
      el.textContent = st.result.winner === null
        ? 'Tablas'
        : 'Ganan las ' + (st.result.winner === 'white' ? 'blancas' : 'negras');
      return;
    }
    let quien = st.turn === 'white' ? 'blancas' : 'negras';
    if (P.cfg.mode === 'ia') quien = st.turn === P.cfg.colorHumano ? 'tus fichas' : 'la máquina';
    el.textContent = P.pensando
      ? 'La máquina está pensando…'
      : 'Turno de ' + quien + (st.soplo && st.soplo.player === st.turn ? ' — ¡soplo disponible!' : '');
  }

  function renderBanner() {
    const st = P.st;
    const banner = $('banner');
    if (st.result || !st.soplo) { banner.hidden = true; return; }
    banner.hidden = false;
    if (esHumano(st.soplo.player)) {
      banner.innerHTML = '<span><b>¡Podés soplar!</b> Tocá la ficha roja del rival o mové normalmente.</span>' +
        '<button id="btn-no-soplar" class="btn" type="button">No soplar</button>';
      $('btn-no-soplar').addEventListener('click', () => { banner.hidden = true; });
    } else {
      banner.innerHTML = '<span>Atención: el rival puede soplar una de tus fichas.</span>';
    }
  }

  function renderRelojes() {
    const st = P.st;
    const conReloj = P.cfg.clock !== 'none';
    const fichas = (lado) => st.board.filter((c) => c && c.player === lado).length;
    const config = [
      { el: $('reloj-rival'), lado: 'black' },
      { el: $('reloj-propio'), lado: 'white' },
    ];
    for (const cfgEl of config) {
      const { el, lado } = cfgEl;
      el.hidden = !conReloj;
      if (!conReloj) continue;
      const nombre = P.cfg.mode === 'ia'
        ? (lado === P.cfg.colorHumano ? 'Vos' : 'La máquina')
        : (lado === 'white' ? 'Blancas' : 'Negras');
      const activo = st.turn === lado && !st.result;
      el.querySelector('.nombre-jugador').textContent = nombre + ' (' + fichas(lado) + ' fichas)';
      const ms = Math.max(0, P.clocks[lado]);
      const total = Math.floor(ms / 1000);
      const mm = Math.floor(total / 60);
      const ss = total % 60;
      const t = el.querySelector('.tiempo');
      t.textContent = mm + ':' + String(ss).padStart(2, '0');
      t.classList.toggle('apurado', ms > 0 && ms < 30000);
      el.querySelector('.punto').className = 'punto ' + lado;
      el.classList.toggle('activo', activo);
    }
  }

  function renderHistorial() {
    const ol = $('historial');
    const filas = [];
    for (let i = 0; i < P.historial.length; i += 2) {
      filas.push('<li><span class="num">' + (i / 2 + 1) + '.</span>' +
        '<span class="jug">' + P.historial[i] + '</span>' +
        '<span class="jug negra">' + (P.historial[i + 1] || '') + '</span></li>');
    }
    ol.innerHTML = filas.join('');
    ol.scrollTop = ol.scrollHeight;
  }

  function render() {
    renderTablero();
    renderEstado();
    renderBanner();
    renderRelojes();
    renderHistorial();
  }

  /* ——— init ——— */
  function llenarNiveles() {
    const sel = $('cfg-nivel');
    sel.innerHTML = '';
    for (const l of E.BOT_LEVELS) {
      const op = document.createElement('option');
      op.value = String(l.id);
      op.textContent = l.name;
      sel.appendChild(op);
    }
    sel.value = '3'; // Fácil por defecto
  }

  function refrescarCampos() {
    const ia = $('cfg-modo').value === 'ia';
    $('fila-nivel').hidden = !ia;
    $('fila-color').hidden = !ia;
  }

  document.addEventListener('DOMContentLoaded', () => {
    llenarNiveles();
    refrescarCampos();
    $('cfg-modo').addEventListener('change', refrescarCampos);
    $('btn-nueva').addEventListener('click', nuevaPartida);
    $('btn-revancha').addEventListener('click', nuevaPartida);
    $('btn-cerrar').addEventListener('click', ocultarOverlay);
    $('btn-tablas').addEventListener('click', proponerTablas);
    $('btn-rendirse').addEventListener('click', rendirse);
    nuevaPartida();
  });

  /* Gancho de depuración/pruebas automatizadas */
  window.__damas = {
    getState: () => P.st,
    getSel: () => P.sel,
    getConfig: () => P.cfg,
    onCasilla,
    render,
    nuevaPartida,
    engine: E,
  };
})();
