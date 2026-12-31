const Schedule = (function () {
  'use strict';

  const DIAS = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];
  const DIA_NOMBRE = {
    lun: 'Lunes', mar: 'Martes', mie: 'Miércoles', jue: 'Jueves',
    vie: 'Viernes', sab: 'Sábado', dom: 'Domingo'
  };

  function min(hhmm) {
    if (typeof hhmm !== 'string') return 0;
    const p = hhmm.split(':');
    return Number(p[0]) * 60 + Number(p[1] || 0);
  }

  function hhmm(m) {
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }

  // Intervalos semiabiertos: [7:00, 9:00) y [9:00, 10:00) no solapan.
  function overlap(a, b) {
    return min(a.desde) < min(b.hasta) && min(b.desde) < min(a.hasta);
  }

  function norm(s) {
    return String(s || '').trim().toLowerCase();
  }

  function diaNombre(d) {
    return DIA_NOMBRE[d] || d;
  }

  function divisionLabel(state, divisionId) {
    for (const g of state.grados || []) {
      const d = (g.divisiones || []).find(x => x.id === divisionId);
      if (d) return [g.nombre, d.nombre].filter(x => String(x || '').trim()).join(' ').trim();
    }
    return 'División';
  }

  function profesorNombre(state, id) {
    const p = (state.profesores || []).find(x => x.id === id);
    return p ? p.nombre : 'Sin profesor';
  }

  function blocks(state) {
    const j = state.jornada;
    const step = Math.max(5, Number(j.bloque) || 60);
    const from = min(j.desde), to = min(j.hasta);
    const out = [];
    for (let t = from; t < to; t += step) {
      out.push({ desde: hhmm(t), hasta: hhmm(Math.min(t + step, to)) });
    }
    return out;
  }

  function recreoAplica(recreo, divisionId, state) {
    const grados = recreo.grados || [];
    if (!grados.length) return true;
    for (const g of state.grados || []) {
      if ((g.divisiones || []).some(d => d.id === divisionId)) return grados.includes(g.id);
    }
    return false;
  }

  function recreosDelDia(state, dia, divisionId) {
    return (state.recreos || []).filter(r =>
      (r.dia === 'todos' || r.dia === dia) &&
      (divisionId == null || recreoAplica(r, divisionId, state)));
  }

  function gaps(state, dia, divisionId) {
    const umbral = Math.max(0, Number(state.recreoMinutos == null ? 10 : state.recreoMinutos));
    if (!umbral) return [];
    const j = state.jornada;
    const inicio = min(j.desde), fin = min(j.hasta);
    const ocupados = [];
    for (const c of state.clases || []) {
      if (c.dia === dia && c.divisionId === divisionId) ocupados.push({ desde: c.desde, hasta: c.hasta });
    }
    for (const r of recreosDelDia(state, dia, divisionId)) ocupados.push({ desde: r.desde, hasta: r.hasta });
    const sorted = ocupados.map(o => ({
      a: Math.max(inicio, min(o.desde)), b: Math.min(fin, min(o.hasta))
    })).filter(o => o.b > o.a).sort((x, y) => x.a - y.a);
    const merged = [];
    for (const o of sorted) {
      const last = merged[merged.length - 1];
      if (last && o.a <= last.b) last.b = Math.max(last.b, o.b);
      else merged.push({ a: o.a, b: o.b });
    }
    const make = (a, b) => {
      const recreo = b - a <= umbral;
      return { desde: hhmm(a), hasta: hhmm(b), duracion: b - a,
        tipo: recreo ? 'recreo' : 'libre', nombre: recreo ? 'Recreo' : 'Libre' };
    };
    const out = [];
    let cursor = inicio;
    for (const o of merged) {
      if (o.a > cursor) out.push(make(cursor, o.a));
      cursor = Math.max(cursor, o.b);
    }
    if (cursor < fin) out.push(make(cursor, fin));
    return out;
  }

  function detectConflicts(state) {
    const byClass = {};
    const items = [];
    const add = (ids, tipo, texto) => {
      items.push({ tipo, texto, classIds: ids });
      ids.forEach(id => { (byClass[id] = byClass[id] || []).push(texto); });
    };
    const clases = state.clases || [];

    for (const dia of state.dias || []) {
      const day = clases.filter(c => c.dia === dia);
      for (let i = 0; i < day.length; i++) {
        const a = day[i];
        const la = divisionLabel(state, a.divisionId);

        if (a.profesorId) {
          const prof = (state.profesores || []).find(p => p.id === a.profesorId);
          if (prof) {
            for (const ind of prof.indisponibilidades || []) {
              if (ind.dia === dia && overlap(a, ind)) {
                add([a.id], 'indisponibilidad',
                  `${diaNombre(dia)} · ${prof.nombre} no está disponible ${ind.desde}–${ind.hasta}, asignado en ${la} (${a.asignatura} ${a.desde}–${a.hasta})`);
              }
            }
          }
        }

        for (const r of recreosDelDia(state, dia, a.divisionId)) {
          if (overlap(a, r)) {
            add([a.id], 'recreo',
              `${diaNombre(dia)} · ${r.nombre || 'Recreo'} ${r.desde}–${r.hasta} reservado, asignado en ${la} (${a.asignatura} ${a.desde}–${a.hasta})`);
          }
        }

        for (let k = i + 1; k < day.length; k++) {
          const b = day[k];
          if (!overlap(a, b)) continue;
          const lb = divisionLabel(state, b.divisionId);

          if (a.divisionId === b.divisionId) {
            add([a.id, b.id], 'division',
              `${diaNombre(dia)} · ${la} tiene dos asignaturas al mismo tiempo (${a.asignatura} ${a.desde}–${a.hasta} / ${b.asignatura} ${b.desde}–${b.hasta})`);
          }
          if (a.profesorId && a.profesorId === b.profesorId) {
            add([a.id, b.id], 'profesor',
              `${diaNombre(dia)} · ${profesorNombre(state, a.profesorId)} en ${la} (${a.asignatura} ${a.desde}–${a.hasta}) y ${lb} (${b.asignatura} ${b.desde}–${b.hasta})`);
          }
          const aa = norm(a.aula), ab = norm(b.aula);
          if (aa && aa === ab) {
            add([a.id, b.id], 'aula',
              `${diaNombre(dia)} · ${aa} se usa en ${la} y ${lb} al mismo tiempo`);
          }
        }
      }
    }
    return { byClass, items };
  }

  function freeTeachers(state, dia, desde, hasta) {
    const ocupados = new Set();
    const franja = { desde, hasta };
    for (const c of state.clases || []) {
      if (c.dia === dia && c.profesorId && overlap(c, franja)) ocupados.add(c.profesorId);
    }
    for (const p of state.profesores || []) {
      for (const ind of p.indisponibilidades || []) {
        if (ind.dia === dia && overlap(ind, franja)) ocupados.add(p.id);
      }
    }
    return (state.profesores || []).filter(p => !ocupados.has(p.id));
  }

  return {
    DIAS, DIA_NOMBRE, min, hhmm, overlap, diaNombre,
    divisionLabel, profesorNombre, blocks, recreoAplica, recreosDelDia, gaps,
    detectConflicts, freeTeachers
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Schedule;
if (typeof window !== 'undefined') window.Schedule = Schedule;
