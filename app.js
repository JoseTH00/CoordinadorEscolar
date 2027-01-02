(function () {
  'use strict';

  const KEY = 'coordinador-escolar-v1';
  const $ = id => document.getElementById(id);
  const S = window.Schedule;
  let seq = 0;
  const uid = p => p + '_' + Date.now().toString(36) + '_' + (++seq);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function defaultState() {
    return {
      grados: [{ id: uid('g'), nombre: '1°', divisiones: [
        { id: uid('d'), nombre: 'A', aula: 'Aula 1' },
        { id: uid('d'), nombre: 'B', aula: 'Aula 2' }
      ]}],
      dias: ['lun', 'mar', 'mie', 'jue', 'vie'],
      jornada: { desde: '07:00', hasta: '12:00', bloque: 60 },
      recreoMinutos: 10,
      recreos: [],
      profesores: [],
      clases: []
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  let state = load() || defaultState();
  if (state.recreoMinutos == null) state.recreoMinutos = 10;
  if (!Array.isArray(state.recreos)) state.recreos = [];
  let activeDia = state.dias[0] || 'lun';
  let printTarget = '';
  let editorCtx = null;

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { console.warn('No se pudo guardar en el navegador', e); }
  }

  function divisions() {
    const out = [];
    for (const g of state.grados) {
      for (const d of g.divisiones || []) {
        out.push({ id: d.id, label: S.divisionLabel(state, d.id), aula: d.aula || '' });
      }
    }
    return out;
  }

  function findDivision(id) {
    for (const g of state.grados) {
      const d = (g.divisiones || []).find(x => x.id === id);
      if (d) return { g, d };
    }
    return null;
  }

  function renderGrados() {
    $('grados-list').innerHTML = state.grados.map(g => `
      <div class="grado" data-grado="${g.id}">
        <div class="grado-head">
          <label>Nombre del grado <input type="text" class="g-nombre" value="${esc(g.nombre)}" placeholder="Ej. 1°, Primero, Básica"></label>
          <button type="button" class="btn sm" data-act="add-div" data-grado="${g.id}">+ División</button>
          <button type="button" class="btn sm danger" data-act="del-grado" data-grado="${g.id}">− Grado</button>
        </div>
        <div class="divs">${(g.divisiones || []).map(d => `
          <div class="div-row" data-div="${d.id}">
            <label>División <input type="text" class="d-nombre" value="${esc(d.nombre)}" placeholder="Ej. A"></label>
            <label>Aula por defecto <input type="text" class="d-aula" value="${esc(d.aula)}" placeholder="Ej. Aula 1"></label>
            <button type="button" class="btn sm danger" data-act="del-div" data-div="${d.id}" aria-label="Eliminar división">−</button>
          </div>`).join('') || '<p class="help">Sin divisiones. Agregá una para poder cargar clases en este grado.</p>'}
        </div>
      </div>`).join('');
  }

  function renderProfes() {
    $('profes-list').innerHTML = state.profesores.map(p => `
      <div class="profe" data-profe="${p.id}">
        <div class="profe-head">
          <label>Nombre <input type="text" class="p-nombre" value="${esc(p.nombre)}" placeholder="Ej. Ruiz"></label>
          <button type="button" class="btn sm" data-act="add-ind" data-profe="${p.id}">+ Indisponibilidad</button>
          <button type="button" class="btn sm danger" data-act="del-profe" data-profe="${p.id}">− Profesor</button>
        </div>
        <div class="ind-list">${(p.indisponibilidades || []).map(ind => `
          <div class="ind-row" data-ind="${ind.id}">
            <label>Día <select class="ind-dia">${S.DIAS.map(d => `<option value="${d}" ${ind.dia === d ? 'selected' : ''}>${S.diaNombre(d)}</option>`).join('')}</select></label>
            <label>Desde <input type="time" class="ind-desde" value="${esc(ind.desde)}" step="300"></label>
            <label>Hasta <input type="time" class="ind-hasta" value="${esc(ind.hasta)}" step="300"></label>
            <button type="button" class="btn sm danger" data-act="del-ind" data-ind="${ind.id}" aria-label="Eliminar indisponibilidad">×</button>
          </div>`).join('')}
        </div>
      </div>`).join('') || '<p class="empty">Todavía no cargaste profesores.</p>';
  }

  function renderJornada() {
    $('jornada-desde').value = state.jornada.desde;
    $('jornada-hasta').value = state.jornada.hasta;
    $('jornada-bloque').value = state.jornada.bloque;
    $('recreo-minutos').value = state.recreoMinutos;
  }

  function renderRecreos() {
    $('recreos-list').innerHTML = (state.recreos || []).map(r => `
      <div class="recreo-row" data-recreo="${r.id}">
        <div class="grid-form">
          <label>Nombre <input type="text" class="r-nombre" value="${esc(r.nombre)}" placeholder="Ej. Recreo"></label>
          <label>Día <select class="r-dia"><option value="todos" ${r.dia === 'todos' ? 'selected' : ''}>Todos</option>${S.DIAS.map(d =>
            `<option value="${d}" ${r.dia === d ? 'selected' : ''}>${S.diaNombre(d)}</option>`).join('')}</select></label>
          <label>Desde <input type="time" class="r-desde" value="${esc(r.desde)}" step="60"></label>
          <label>Hasta <input type="time" class="r-hasta" value="${esc(r.hasta)}" step="60"></label>
          <button type="button" class="btn sm danger" data-act="del-recreo" data-recreo="${r.id}">− Recreo</button>
        </div>
        <fieldset class="days recreo-grados">
          <legend>Grados (sin tildar = todas las divisiones)</legend>
          <div class="chips">${state.grados.map(g =>
            `<label class="chip"><input type="checkbox" class="r-grado" value="${g.id}" ${(r.grados || []).includes(g.id) ? 'checked' : ''}>${esc(g.nombre || 'Sin nombre')}</label>`).join('') ||
            '<span class="help">Agregá un grado primero.</span>'}</div>
        </fieldset>
      </div>`).join('') || '<p class="empty">Sin recreos fijos. Agregá uno si la escuela tiene un horario de recreo reservado.</p>';
  }

  function renderDias() {
    $('dias-list').innerHTML = S.DIAS.map(d =>
      `<label class="chip"><input type="checkbox" value="${d}" ${state.dias.includes(d) ? 'checked' : ''}>${S.diaNombre(d)}</label>`
    ).join('');
  }

  function renderHorario() {
    $('horario-dia').innerHTML = state.dias.map(d =>
      `<option value="${d}" ${d === activeDia ? 'selected' : ''}>${S.diaNombre(d)}</option>`).join('');

    const conf = S.detectConflicts(state);
    const sum = $('conflict-summary');
    if (!conf.items.length) {
      sum.className = 'summary ok';
      sum.textContent = '✓ Sin choques. Listo para imprimir.';
    } else {
      sum.className = 'summary bad';
      sum.innerHTML = `<div>⚠ ${conf.items.length} ${conf.items.length === 1 ? 'choque detectado' : 'choques detectados'}</div>` +
        `<ul>${conf.items.map(i => `<li>${esc(i.texto)}</li>`).join('')}</ul>`;
    }

    const divs = divisions();
    const tl = $('timeline');
    if (!divs.length) {
      tl.innerHTML = '<p class="empty">Agregá al menos un grado con una división en Configuración.</p>';
      return;
    }

    const j = state.jornada;
    const total = S.min(j.hasta) - S.min(j.desde) || 1;
    const bw = (Number(j.bloque) / total) * 100;
    const pct = t => ((S.min(t) - S.min(j.desde)) / total) * 100;
    const bar = (desde, hasta) => {
      const left = Math.max(0, pct(desde)), right = Math.min(100, pct(hasta));
      return { left, width: Math.max(0, right - left) };
    };
    const ticks = S.blocks(state).map((b, i) =>
      `<span class="tl-tick${i === 0 ? ' first' : ''}" style="left:${pct(b.desde)}%">${b.desde}</span>`);
    ticks.push(`<span class="tl-tick last" style="left:100%">${j.hasta}</span>`);
    const dayClases = state.clases.filter(c => c.dia === activeDia);

    tl.innerHTML = `
      <div class="tl-head"><div class="tl-label">División</div><div class="tl-axis">${ticks.join('')}</div></div>
      ${divs.map(d => {
        const cs = dayClases.filter(c => c.divisionId === d.id);
        const rcs = S.recreosDelDia(state, activeDia, d.id).map(r => {
          const b = bar(r.desde, r.hasta);
          if (!b.width) return '';
          return `<div class="tl-recreo${b.width < 2 ? ' narrow' : ''}" style="left:${b.left}%;width:${b.width}%" title="${esc((r.nombre || 'Recreo') + ' ' + r.desde + '–' + r.hasta)}">${esc(r.nombre || 'Recreo')}</div>`;
        }).join('');
        const huecos = S.gaps(state, activeDia, d.id).map(g => {
          const b = bar(g.desde, g.hasta);
          if (!b.width) return '';
          return `<div class="tl-hueco ${g.tipo === 'recreo' ? 'auto-recreo' : 'auto-libre'}${b.width < 2 ? ' narrow' : ''}" style="left:${b.left}%;width:${b.width}%" title="${esc(g.nombre + ' ' + g.desde + '–' + g.hasta)}">${esc(g.nombre)}</div>`;
        }).join('');
        return `<div class="tl-row">
          <div class="tl-label">${esc(d.label)}${d.aula ? `<br><small>${esc(d.aula)}</small>` : ''}</div>
          <div class="tl-track" data-div="${d.id}" style="--bw:${bw}%" title="Click para agregar clase">
            ${rcs}${huecos}
            ${cs.map(c => {
              const bad = conf.byClass[c.id];
              const left = Math.max(0, pct(c.desde)), right = Math.min(100, pct(c.hasta));
              return `<div class="tl-clase${bad ? ' bad' : ''}" data-clase="${c.id}" style="left:${left}%;width:${Math.max(2, right - left)}%" title="${esc((bad || []).join(' · '))}">
                <strong>${esc(c.asignatura)}</strong>
                <span>${esc(c.desde)}–${esc(c.hasta)} · ${esc(S.profesorNombre(state, c.profesorId))}${c.aula ? ' · ' + esc(c.aula) : ''}</span>
              </div>`;
            }).join('')}
          </div>
        </div>`;
      }).join('')}`;
  }

  function renderLibres() {
    const bs = S.blocks(state), dias = state.dias;
    if (!state.profesores.length) {
      $('libres-table').innerHTML = '<p class="empty">Agregá profesores en Configuración.</p>';
      return;
    }
    $('libres-table').innerHTML = `<table class="libres">
      <thead><tr><th>Franja</th>${dias.map(d => `<th>${S.diaNombre(d)}</th>`).join('')}</tr></thead>
      <tbody>${bs.map(b => `<tr><th>${b.desde}–${b.hasta}</th>${dias.map(d => {
        const libres = S.freeTeachers(state, d, b.desde, b.hasta);
        return `<td>${libres.length ? libres.map(p => esc(p.nombre)).join(', ') : '<em>Ninguno</em>'}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table>`;
  }

  function renderPrint() {
    const mode = $('print-mode').value;
    $('print-target-label').firstChild.textContent = mode === 'division' ? 'División ' : 'Profesor ';
    const sel = $('print-target');
    const opts = mode === 'division'
      ? divisions().map(d => ({ id: d.id, label: d.label }))
      : state.profesores.map(p => ({ id: p.id, label: p.nombre }));
    if (!opts.some(o => o.id === printTarget)) printTarget = opts.length ? opts[0].id : '';
    sel.innerHTML = opts.map(o =>
      `<option value="${o.id}" ${o.id === printTarget ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
    if (!printTarget) {
      $('print-content').innerHTML = '<p class="empty">No hay divisiones ni profesores para imprimir todavía.</p>';
      return;
    }
    const nombre = mode === 'division'
      ? (divisions().find(x => x.id === printTarget) || {}).label
      : S.profesorNombre(state, printTarget);
    const bloques = [];
    for (const d of state.dias) {
      const cs = state.clases.filter(c => c.dia === d &&
        (mode === 'division' ? c.divisionId === printTarget : c.profesorId === printTarget));
      const rcs = mode === 'division' ? S.recreosDelDia(state, d, printTarget) : [];
      if (!cs.length && !rcs.length) continue;
      const filas = [
        ...cs.map(c => ({ desde: c.desde, hasta: c.hasta, recreo: false,
          col1: mode === 'division' ? c.asignatura : S.divisionLabel(state, c.divisionId),
          col2: mode === 'division' ? S.profesorNombre(state, c.profesorId) : c.asignatura,
          aula: c.aula || '' })),
        ...rcs.map(r => ({ desde: r.desde, hasta: r.hasta, recreo: true,
          col1: r.nombre || 'Recreo', col2: '—', aula: '' }))
      ].sort((a, b) => S.min(a.desde) - S.min(b.desde));
      bloques.push(`<div class="print-block"><h3>${S.diaNombre(d)} · ${esc(nombre)}</h3>
        <table><thead><tr><th>Hora</th><th>${mode === 'division' ? 'Asignatura' : 'División'}</th>
        <th>${mode === 'division' ? 'Profesor' : 'Asignatura'}</th><th>Aula</th></tr></thead><tbody>
        ${filas.map(f => `<tr${f.recreo ? ' class="print-recreo"' : ''}><td>${esc(f.desde)}–${esc(f.hasta)}</td>
          <td>${esc(f.col1)}</td><td>${esc(f.col2)}</td><td>${esc(f.aula)}</td></tr>`).join('')}
        </tbody></table></div>`);
    }
    $('print-content').innerHTML = bloques.join('') ||
      '<p class="empty">Todavía no hay clases cargadas para este destinatario.</p>';
  }

  function renderAllViews() {
    renderHorario();
    renderLibres();
    renderPrint();
  }

  function renderAll() {
    renderGrados();
    renderProfes();
    renderJornada();
    renderDias();
    renderRecreos();
    renderAllViews();
  }

  function showTab(name) {
    document.querySelectorAll('.tab').forEach(b => {
      const on = b.dataset.tab === name;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    document.querySelectorAll('.panel').forEach(p => { p.hidden = p.id !== 'tab-' + name; });
    if (name === 'horario') renderHorario();
    if (name === 'libres') renderLibres();
    if (name === 'imprimir') renderPrint();
  }

  const tabs = Array.from(document.querySelectorAll('.tab'));
  document.getElementById('main-tabs').addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const current = tabs.indexOf(event.target.closest('[role="tab"]'));
    if (current < 0) return;
    event.preventDefault();
    let next = current;
    if (event.key === 'ArrowLeft') next = (current - 1 + tabs.length) % tabs.length;
    if (event.key === 'ArrowRight') next = (current + 1) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    tabs[next].focus();
    showTab(tabs[next].dataset.tab);
  });

  // --- Editor de clase ---
  function openEditor(ctx) {
    editorCtx = ctx;
    const existing = ctx.claseId ? state.clases.find(c => c.id === ctx.claseId) : null;
    $('editor-title').textContent = existing ? 'Editar clase' : 'Nueva clase';
    $('editor-context').textContent = `${S.diaNombre(ctx.dia)} · ${S.divisionLabel(state, ctx.divisionId)}`;
    $('f-asignatura').value = existing ? existing.asignatura : '';
    $('f-desde').value = existing ? existing.desde : ctx.desde;
    $('f-hasta').value = existing ? existing.hasta : ctx.hasta;
    $('f-profesor').innerHTML = '<option value="">— Sin asignar —</option>' +
      state.profesores.map(p =>
        `<option value="${p.id}" ${existing && existing.profesorId === p.id ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('');
    $('f-aula').value = existing ? (existing.aula || '') : (ctx.aula || '');
    $('f-eliminar').hidden = !existing;
    $('editor-error').textContent = '';
    $('editor').showModal();
    $('f-asignatura').focus();
  }

  $('timeline').addEventListener('click', e => {
    const claseEl = e.target.closest('[data-clase]');
    if (claseEl) {
      const c = state.clases.find(x => x.id === claseEl.dataset.clase);
      if (c) openEditor({ claseId: c.id, divisionId: c.divisionId, dia: c.dia, desde: c.desde, hasta: c.hasta });
      return;
    }
    const track = e.target.closest('[data-div]');
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const j = state.jornada;
    const total = S.min(j.hasta) - S.min(j.desde);
    let start = S.min(j.desde) + Math.round(((e.clientX - rect.left) / rect.width) * total / 5) * 5;
    start = Math.max(S.min(j.desde), Math.min(S.min(j.hasta) - 30, start));
    const end = Math.min(S.min(j.hasta), start + (Number(j.bloque) || 60));
    const div = findDivision(track.dataset.div);
    openEditor({
      divisionId: track.dataset.div, dia: activeDia,
      desde: S.hhmm(start), hasta: S.hhmm(end), aula: div ? (div.d.aula || '') : ''
    });
  });

  $('editor-form').addEventListener('submit', e => {
    e.preventDefault();
    const c = editorCtx || {};
    const j = state.jornada;
    const asignatura = $('f-asignatura').value.trim();
    const desde = $('f-desde').value;
    const hasta = $('f-hasta').value;
    const profesorId = $('f-profesor').value;
    const aula = $('f-aula').value.trim();
    const err = msg => { $('editor-error').textContent = msg; };

    if (!asignatura) return err('Ingresá el nombre de la asignatura.');
    if (S.min(desde) >= S.min(hasta)) return err('La hora de fin debe ser posterior al inicio.');
    if (S.min(desde) < S.min(j.desde) || S.min(hasta) > S.min(j.hasta)) {
      return err(`El rango debe estar dentro de la jornada (${j.desde}–${j.hasta}).`);
    }
    if (c.claseId) {
      const cl = state.clases.find(x => x.id === c.claseId);
      Object.assign(cl, { asignatura, desde, hasta, profesorId, aula });
    } else {
      state.clases.push({ id: uid('c'), dia: c.dia, divisionId: c.divisionId,
        asignatura, desde, hasta, profesorId, aula });
    }
    save();
    $('editor').close();
    renderAllViews();
  });

  $('f-eliminar').addEventListener('click', async () => {
    if (!(await Notifications.confirm({
      title: 'Eliminar clase',
      text: '¿Estás seguro de que querés eliminar esta clase?',
      okLabel: 'Eliminar',
      cancelLabel: 'Cancelar',
      destructive: true
    }))) return;
    state.clases = state.clases.filter(c => c.id !== editorCtx.claseId);
    save();
    $('editor').close();
    renderAllViews();
  });
  $('f-cancelar').addEventListener('click', () => $('editor').close());

  // --- Configuración ---
  $('grados-list').addEventListener('input', e => {
    const t = e.target;
    const card = t.closest('[data-grado]');
    if (!card) return;
    const g = state.grados.find(x => x.id === card.dataset.grado);
    if (!g) return;
    if (t.classList.contains('g-nombre')) { g.nombre = t.value; save(); return renderRecreos(); }
    const row = t.closest('[data-div]');
    const d = row && (g.divisiones || []).find(x => x.id === row.dataset.div);
    if (!d) return;
    if (t.classList.contains('d-nombre')) d.nombre = t.value;
    else if (t.classList.contains('d-aula')) {
      const anterior = d.aula;
      d.aula = t.value;
      state.clases.forEach(c => { if (c.divisionId === d.id && c.aula === anterior) c.aula = t.value; });
    }
    save();
  });

  $('profes-list').addEventListener('input', e => {
    if (!e.target.classList.contains('p-nombre')) return;
    const card = e.target.closest('[data-profe]');
    const p = state.profesores.find(x => x.id === card.dataset.profe);
    if (p) { p.nombre = e.target.value; save(); }
  });

  $('profes-list').addEventListener('change', async e => {
    const row = e.target.closest('[data-ind]'), card = e.target.closest('[data-profe]');
    if (!row || !card) return;
    const p = state.profesores.find(x => x.id === card.dataset.profe);
    const ind = p && (p.indisponibilidades || []).find(x => x.id === row.dataset.ind);
    if (!ind) return;
    let field = null;
    if (e.target.classList.contains('ind-dia')) field = 'dia';
    else if (e.target.classList.contains('ind-desde')) field = 'desde';
    else if (e.target.classList.contains('ind-hasta')) field = 'hasta';
    if (!field) return;
    const candidato = Object.assign({}, ind, { [field]: e.target.value });
    if (S.min(candidato.desde) >= S.min(candidato.hasta)) {
      await Notifications.error('Horario inválido', 'La hora de fin debe ser posterior al inicio.');
      return renderProfes();
    }
    ind[field] = e.target.value;
    save();
    renderAllViews();
  });

  ['jornada-desde', 'jornada-hasta', 'jornada-bloque'].forEach(id => {
    $(id).addEventListener('change', async () => {
      const desde = $('jornada-desde').value;
      const hasta = $('jornada-hasta').value;
      const bloque = Number($('jornada-bloque').value);
      if (S.min(desde) >= S.min(hasta)) {
        await Notifications.error('Jornada inválida', 'La jornada hasta debe ser posterior al desde.');
        return renderJornada();
      }
      if (!Number.isFinite(bloque) || bloque < 5 || bloque > 240) {
        await Notifications.error('Bloque inválido', 'El bloque debe estar entre 5 y 240 minutos.');
        return renderJornada();
      }
      const fuera = state.clases.some(c =>
        S.min(c.desde) < S.min(desde) || S.min(c.hasta) > S.min(hasta));
      if (fuera) {
        await Notifications.error('Clases fuera de jornada', 'Hay clases fuera de la nueva jornada. Ajustalas primero.');
        return renderJornada();
      }
      state.jornada = { desde, hasta, bloque };
      save();
      renderAllViews();
    });
  });

  $('recreo-minutos').addEventListener('change', async () => {
    const n = Number($('recreo-minutos').value);
    if (!Number.isInteger(n) || n < 0 || n > 60) {
      await Notifications.error('Recreo inválido', 'La duración máxima del recreo debe estar entre 0 y 60 minutos.');
      return renderJornada();
    }
    state.recreoMinutos = n;
    save();
    renderAllViews();
  });

  $('recreos-list').addEventListener('input', e => {
    if (!e.target.classList.contains('r-nombre')) return;
    const r = state.recreos.find(x => x.id === e.target.closest('[data-recreo]').dataset.recreo);
    if (r) { r.nombre = e.target.value; save(); renderAllViews(); }
  });

  $('recreos-list').addEventListener('change', async e => {
    const row = e.target.closest('[data-recreo]');
    if (!row) return;
    const r = state.recreos.find(x => x.id === row.dataset.recreo);
    if (!r) return;
    if (e.target.classList.contains('r-grado')) {
      const elegidos = Array.from(row.querySelectorAll('.r-grado:checked'), i => i.value);
      r.grados = elegidos;
    } else if (e.target.classList.contains('r-dia')) {
      r.dia = e.target.value;
    } else if (e.target.classList.contains('r-desde') || e.target.classList.contains('r-hasta')) {
      const candidato = { desde: row.querySelector('.r-desde').value, hasta: row.querySelector('.r-hasta').value };
      if (S.min(candidato.desde) >= S.min(candidato.hasta)) {
        await Notifications.error('Horario inválido', 'La hora de fin debe ser posterior al inicio.');
        return renderRecreos();
      }
      r.desde = candidato.desde;
      r.hasta = candidato.hasta;
    } else return;
    save();
    renderAllViews();
  });

  $('dias-list').addEventListener('change', async () => {
    const elegidos = new Set(Array.from($('dias-list').querySelectorAll('input:checked'), i => i.value));
    if (!elegidos.size) {
      await Notifications.error('Días activos', 'Elegí al menos un día activo.');
      return renderDias();
    }
    state.dias = S.DIAS.filter(d => elegidos.has(d));
    if (!state.dias.includes(activeDia)) activeDia = state.dias[0];
    save();
    renderAllViews();
  });

  document.addEventListener('click', async e => {
    const tab = e.target.closest('[data-tab]');
    if (tab) return showTab(tab.dataset.tab);
    const act = e.target.closest('[data-act]');
    if (!act) return;
    const tipo = act.dataset.act;

    if (tipo === 'add-grado') {
      state.grados.push({ id: uid('g'), nombre: '', divisiones: [{ id: uid('d'), nombre: '', aula: '' }] });
      save(); renderGrados(); renderRecreos();
    } else if (tipo === 'del-grado') {
      const g = state.grados.find(x => x.id === act.dataset.grado);
      const ids = new Set((g.divisiones || []).map(d => d.id));
      const n = state.clases.filter(c => ids.has(c.divisionId)).length;
      if (n && !(await Notifications.confirm({
        title: 'Eliminar grado',
        text: `Este grado tiene ${n} clases. ¿Eliminarlo junto con sus clases?`,
        okLabel: 'Eliminar grado',
        cancelLabel: 'Cancelar',
        destructive: true
      }))) return;
      state.grados = state.grados.filter(x => x.id !== g.id);
      state.clases = state.clases.filter(c => !ids.has(c.divisionId));
      state.recreos.forEach(r => { r.grados = (r.grados || []).filter(id => id !== g.id); });
      save(); renderGrados(); renderRecreos(); renderAllViews();
    } else if (tipo === 'add-div') {
      const g = state.grados.find(x => x.id === act.dataset.grado);
      g.divisiones.push({ id: uid('d'), nombre: '', aula: '' });
      save(); renderGrados();
    } else if (tipo === 'del-div') {
      const found = findDivision(act.dataset.div);
      const n = state.clases.filter(c => c.divisionId === act.dataset.div).length;
      if (n && !(await Notifications.confirm({
        title: 'Eliminar división',
        text: `Esta división tiene ${n} clases. ¿Eliminarla junto con sus clases?`,
        okLabel: 'Eliminar división',
        cancelLabel: 'Cancelar',
        destructive: true
      }))) return;
      found.g.divisiones = found.g.divisiones.filter(d => d.id !== act.dataset.div);
      state.clases = state.clases.filter(c => c.divisionId !== act.dataset.div);
      save(); renderGrados(); renderAllViews();
    } else if (tipo === 'add-profe') {
      state.profesores.push({ id: uid('p'), nombre: '', indisponibilidades: [] });
      save(); renderProfes();
    } else if (tipo === 'del-profe') {
      const p = state.profesores.find(x => x.id === act.dataset.profe);
      const n = state.clases.filter(c => c.profesorId === p.id).length;
      if (n && !(await Notifications.confirm({
        title: 'Eliminar profesor',
        text: `Este profesor tiene ${n} clases asignadas. ¿Eliminarlo y dejar esas clases sin profesor?`,
        okLabel: 'Eliminar profesor',
        cancelLabel: 'Cancelar',
        destructive: true
      }))) return;
      state.profesores = state.profesores.filter(x => x.id !== p.id);
      state.clases.forEach(c => { if (c.profesorId === p.id) c.profesorId = ''; });
      save(); renderProfes(); renderAllViews();
    } else if (tipo === 'add-ind') {
      const p = state.profesores.find(x => x.id === act.dataset.profe);
      p.indisponibilidades.push({ id: uid('i'), dia: activeDia,
        desde: state.jornada.desde, hasta: state.jornada.hasta });
      save(); renderProfes(); renderAllViews();
    } else if (tipo === 'del-ind') {
      for (const p of state.profesores) {
        p.indisponibilidades = (p.indisponibilidades || []).filter(i => i.id !== act.dataset.ind);
      }
      save(); renderProfes(); renderAllViews();
    } else if (tipo === 'add-recreo') {
      state.recreos.push({ id: uid('r'), nombre: 'Recreo', dia: 'todos',
        desde: '09:00', hasta: '09:10', grados: [] });
      save(); renderRecreos(); renderAllViews();
    } else if (tipo === 'del-recreo') {
      const r = state.recreos.find(x => x.id === act.dataset.recreo);
      if (!r) return;
      if (!(await Notifications.confirm({
        title: 'Eliminar recreo',
        text: `¿Eliminar el recreo «${r.nombre}»?`,
        okLabel: 'Eliminar recreo',
        cancelLabel: 'Cancelar',
        destructive: true
      }))) return;
      state.recreos = state.recreos.filter(x => x.id !== r.id);
      save(); renderRecreos(); renderAllViews();
    }
  });

  $('horario-dia').addEventListener('change', e => { activeDia = e.target.value; renderHorario(); });
  $('print-mode').addEventListener('change', () => { printTarget = ''; renderPrint(); });
  $('print-target').addEventListener('change', e => { printTarget = e.target.value; renderPrint(); });
  $('btn-print').addEventListener('click', () => window.print());

  // --- Datos ---
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  $('btn-json').addEventListener('click', () =>
    download('horario-escolar.json', JSON.stringify(state, null, 2), 'application/json'));

  $('btn-csv').addEventListener('click', () => {
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const rows = [['Dia', 'Division', 'Asignatura', 'Desde', 'Hasta', 'Profesor', 'Aula'].join(';')];
    for (const c of state.clases) {
      rows.push([S.diaNombre(c.dia), S.divisionLabel(state, c.divisionId), c.asignatura,
        c.desde, c.hasta, S.profesorNombre(state, c.profesorId), c.aula || ''].map(q).join(';'));
    }
    download('horario-escolar.csv', '\ufeff' + rows.join('\r\n'), 'text/csv;charset=utf-8');
  });

  $('file-json').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const o = JSON.parse(await file.text());
      if (!o || !Array.isArray(o.grados) || !Array.isArray(o.dias) ||
          !Array.isArray(o.profesores) || !Array.isArray(o.clases) ||
          !o.jornada || typeof o.jornada.desde !== 'string' || typeof o.jornada.hasta !== 'string') {
        throw new Error('formato no reconocido');
      }
      if (!(await Notifications.confirm({
        title: 'Importar JSON',
        text: 'Esto reemplaza el horario actual. ¿Continuar?',
        okLabel: 'Importar',
        cancelLabel: 'Cancelar'
      }))) return;
      state = o;
      state.jornada.bloque = Number(state.jornada.bloque) || 60;
      if (state.recreoMinutos == null) state.recreoMinutos = 10;
      if (!Array.isArray(state.recreos)) state.recreos = [];
      activeDia = state.dias[0] || 'lun';
      printTarget = '';
      save();
      renderAll();
    } catch (err) {
      Notifications.error('Error al importar', 'No se pudo importar el archivo: ' + err.message);
    }
    e.target.value = '';
  });

  // --- Importación adaptativa de Excel / CSV ---
  const I = window.Importer;
  let impCtx = null;

  function impConfig() {
    const hr = Number($('imp-header-row').value);
    const tc = Number($('imp-time-col').value);
    return {
      defaultSubject: $('imp-default-subject').value.trim() || 'Clase',
      ignore: $('imp-ignore').value.split(',').map(s => s.trim()).filter(Boolean),
      headerRow: hr > 0 ? hr - 1 : null,
      timeCol: tc > 0 ? tc : null,
      dias: Array.from($('imp-dias').querySelectorAll('input:checked'), i => i.value)
    };
  }

  function impOverrides() {
    const divisiones = {};
    $('imp-div-table').querySelectorAll('[data-key]').forEach(tr => {
      divisiones[tr.dataset.key] = {
        grado: tr.querySelector('.i-div-grado').value.trim(),
        division: tr.querySelector('.i-div-nom').value.trim(),
        aula: tr.querySelector('.i-div-aula').value.trim()
      };
    });
    const profesores = {};
    $('imp-prof-table').querySelectorAll('[data-key]').forEach(tr => {
      profesores[tr.dataset.key] = tr.querySelector('.i-prof-nom').value.trim();
    });
    return {
      includedSheets: Array.from($('imp-sheets').querySelectorAll('input:checked'), i => i.dataset.hoja),
      divisiones, profesores,
      dias: Array.from($('imp-dias').querySelectorAll('input:checked'), i => i.value)
    };
  }

  function renderImport() {
    const ov = impOverrides();
    const res = impCtx.result;
    const inicial = !$('imp-sheets').querySelector('input.imp-sheet');
    const activas = inicial
      ? new Set(res.hojas.filter(h => h.clases.length).map(h => h.hoja))
      : new Set(ov.includedSheets);
    ov.includedSheets = Array.from(activas);
    const frag = res.hojas.filter(h => activas.has(h.hoja));
    const nuevo = I.buildState(res, ov);

    $('imp-sheets').innerHTML = res.hojas.map(h => {
      const motivos = [];
      if (!h.clases.length) motivos.push(h.forma === 'vacía' ? 'vacía o sin horarios' : 'sin clases reconocibles');
      if (h.omitidas) motivos.push(`${h.omitidas} filas/celdas omitidas`);
      return `<label class="chip"><input type="checkbox" class="imp-sheet" data-hoja="${esc(h.hoja)}" ${activas.has(h.hoja) ? 'checked' : ''}>
        ${esc(h.hoja)} <small>(${h.forma}, ${h.clases.length} clases${motivos.length ? ' · ' + esc(motivos.join(', ')) : ''})</small></label>`;
    }).join('');

    const notas = frag.flatMap(h => h.notas.map(n => `${h.hoja}: ${n}`));
    const conf = S.detectConflicts(nuevo);
    $('imp-summary').className = 'summary ' + (conf.items.length ? 'bad' : 'ok');
    $('imp-summary').innerHTML =
      `<div><strong>${nuevo.clases.length} clases</strong> · ${nuevo.grados.length} grados · ` +
      `${nuevo.grados.reduce((n, g) => n + g.divisiones.length, 0)} divisiones · ` +
      `${nuevo.profesores.length} profesores · ${nuevo.dias.length} días · ` +
      `jornada ${esc(nuevo.jornada.desde)}–${esc(nuevo.jornada.hasta)}</div>` +
      (conf.items.length ? `<div>⚠ ${conf.items.length} choques en el resultado importado (se marcarán en rojo).</div>` : '') +
      (notas.length ? `<ul>${notas.slice(0, 8).map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : '');

    const divMap = new Map();
    frag.forEach(h => h.agrupaciones.forEach(g => { if (!divMap.has(g.key)) divMap.set(g.key, g); }));
    $('imp-div-table').innerHTML = divMap.size
      ? `<thead><tr><th>Grado</th><th>División</th><th>Aula por defecto</th></tr></thead><tbody>` +
        Array.from(divMap.values()).map(g => `<tr data-key="${esc(g.key)}">
          <td><input type="text" class="i-div-grado" value="${esc(ov.divisiones[g.key] ? ov.divisiones[g.key].grado : g.grado)}"></td>
          <td><input type="text" class="i-div-nom" value="${esc(ov.divisiones[g.key] ? ov.divisiones[g.key].division : g.division)}"></td>
          <td><input type="text" class="i-div-aula" value="${esc(ov.divisiones[g.key] ? ov.divisiones[g.key].aula : g.aula)}"></td>
        </tr>`).join('') + '</tbody>'
      : '<tbody><tr><td>Sin grados ni divisiones detectados</td></tr></tbody>';

    const profSet = new Map();
    frag.forEach(h => h.profesores.forEach(p => profSet.set(I.keyOf(p), p)));
    $('imp-prof-table').innerHTML = profSet.size
      ? '<thead><tr><th>Nombre detectado</th><th>Nombre final</th></tr></thead><tbody>' +
        Array.from(profSet.entries()).map(([k, p]) => `<tr data-key="${esc(k)}">
          <td>${esc(p)}</td><td><input type="text" class="i-prof-nom" value="${esc(ov.profesores[k] != null ? ov.profesores[k] : p)}"></td>
        </tr>`).join('') + '</tbody>'
      : '<tbody><tr><td>Sin profesores detectados</td></tr></tbody>';

    $('imp-preview').innerHTML = '<thead><tr><th>Día</th><th>División</th><th>Asignatura</th><th>Desde–Hasta</th><th>Profesor</th><th>Aula</th></tr></thead><tbody>' +
      (nuevo.clases.length
        ? nuevo.clases.slice(0, 12).map(c => `<tr><td>${S.diaNombre(c.dia)}</td>
            <td>${esc(S.divisionLabel(nuevo, c.divisionId))}</td><td>${esc(c.asignatura)}</td>
            <td>${esc(c.desde)}–${esc(c.hasta)}</td><td>${esc(S.profesorNombre(nuevo, c.profesorId))}</td>
            <td>${esc(c.aula)}</td></tr>`).join('')
        : '<tr><td colspan="6">No se reconocieron clases con los ajustes actuales.</td></tr>') + '</tbody>';
  }

  function reparse() {
    if (!impCtx) return;
    const cfg = impConfig();
    impCtx.result = {
      hojas: impCtx.raw.map(s => I.analyseSheet(s.matrix, s.merges, cfg, s.hoja))
    };
    renderImport();
  }

  $('btn-import').addEventListener('click', () => {
    impCtx = null;
    $('imp-body').hidden = true;
    $('imp-error').textContent = '';
    $('imp-file').value = '';
    $('import').showModal();
  });
  $('imp-cerrar').addEventListener('click', () => $('import').close());

  $('imp-file').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const ext = file.name.split('.').pop().toLowerCase();
      let raw;
      if (['xlsx', 'xls', 'ods'].includes(ext)) {
        if (!window.XLSX) throw new Error('no se pudo cargar vendor/xlsx.full.min.js');
        const wb = window.XLSX.read(buf, { type: 'array', cellDates: true });
        raw = wb.SheetNames.map(hoja => ({
          hoja, merges: wb.Sheets[hoja]['!merges'] || [],
          matrix: window.XLSX.utils.sheet_to_json(wb.Sheets[hoja], {
            header: 1, raw: false, defval: '', blankrows: true, cellDates: true
          })
        }));
      } else {
        let text;
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
        catch (_) { text = new TextDecoder('windows-1252').decode(buf); }
        const { matrix } = I.parseDelimited(text);
        raw = [{ hoja: file.name, matrix, merges: [] }];
      }
      impCtx = { raw, nombre: file.name };
      $('imp-sheets').innerHTML = '';
      $('imp-div-table').innerHTML = '';
      $('imp-prof-table').innerHTML = '';
      $('imp-dias').innerHTML = S.DIAS.map(d =>
        `<label class="chip"><input type="checkbox" value="${d}" ${state.dias.includes(d) ? 'checked' : ''}>${S.diaNombre(d)}</label>`).join('');
      $('imp-body').hidden = false;
      $('imp-error').textContent = '';
      reparse();
    } catch (err) {
      impCtx = null;
      $('imp-body').hidden = true;
      $('imp-error').textContent = 'No se pudo leer el archivo: ' + err.message;
    }
  });

  ['imp-default-subject', 'imp-ignore', 'imp-header-row', 'imp-time-col'].forEach(id =>
    $(id).addEventListener('change', reparse));

  ['imp-sheets', 'imp-div-table', 'imp-prof-table', 'imp-dias'].forEach(id =>
    $(id).addEventListener('change', renderImport));

  $('imp-backup').addEventListener('click', () =>
    download('respaldo-antes-de-importar.json', JSON.stringify(state, null, 2), 'application/json'));

  $('imp-apply').addEventListener('click', async () => {
    if (!impCtx) return;
    const nuevo = I.buildState(impCtx.result, impOverrides());
    if (!nuevo.clases.length || !nuevo.grados.length) {
      $('imp-error').textContent = 'No se reconocieron clases. Ajustá las opciones o marcá otra hoja.';
      return;
    }
    download('respaldo-antes-de-importar.json', JSON.stringify(state, null, 2), 'application/json');
    if (!(await Notifications.confirm({
      title: 'Importar Excel / CSV',
      text: `Esto reemplaza todo el horario actual por ${nuevo.clases.length} clases importadas de ${impCtx.nombre}. ¿Continuar?`,
      okLabel: 'Importar',
      cancelLabel: 'Cancelar',
      destructive: true
    }))) return;
    state = nuevo;
    activeDia = state.dias[0] || 'lun';
    printTarget = '';
    save();
    renderAll();
    showTab('horario');
    $('import').close();
  });

  $('btn-xlsx').addEventListener('click', async () => {
    if (!window.XLSX) { await Notifications.error('Error al cargar', 'No se pudo cargar vendor/xlsx.full.min.js'); return; }
    const wb = window.XLSX.utils.book_new();
    const ws = window.XLSX.utils.aoa_to_sheet([
      ['Dia', 'Division', 'Asignatura', 'Desde', 'Hasta', 'Profesor', 'Aula'],
      ['Lunes', '1° A', 'Matemática', '07:00', '09:00', 'Ruiz', 'Aula 1'],
      ['Lunes', '1° A', 'Lengua', '09:00', '10:00', 'Peña', 'Aula 1'],
      ['Lunes', '1° B', 'Matemática', '07:00', '09:00', 'Peña', 'Aula 2']
    ]);
    ws['!cols'] = [{ wch: 12 }, { wch: 12 }, { wch: 20 }, { wch: 8 }, { wch: 8 }, { wch: 18 }, { wch: 10 }];
    window.XLSX.utils.book_append_sheet(wb, ws, 'Modelo');
    window.XLSX.writeFile(wb, 'planilla-modelo.xlsx');
  });

  renderAll();
})();
