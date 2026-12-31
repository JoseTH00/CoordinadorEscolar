const Importer = (function () {
  'use strict';

  const DIAS = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];
  const DIA_NOMBRE = {
    lun: 'Lunes', mar: 'Martes', mie: 'Miércoles', jue: 'Jueves',
    vie: 'Viernes', sab: 'Sábado', dom: 'Domingo'
  };
  const DIAS_MAP = {
    lun: ['lun', 'lunes', 'monday', 'mon'],
    mar: ['mar', 'martes', 'tuesday', 'tue'],
    mie: ['mie', 'mié', 'miercoles', 'miércoles', 'wednesday', 'wed'],
    jue: ['jue', 'jueves', 'thursday', 'thu'],
    vie: ['vie', 'viernes', 'friday', 'fri'],
    sab: ['sab', 'sáb', 'sabado', 'sábado', 'saturday', 'sat'],
    dom: ['dom', 'domingo', 'sunday', 'sun']
  };
  const IGNORE_DEFAULT = ['libre', 'recreo', 'descanso', 'sin clase', 'sin docente', '-', '—', 'x', 'xx', 'n/a', 'na'];
  const SUBJECTS = ['matemática', 'matematica', 'mat', 'lengua', 'español', 'espanol', 'literatura',
    'historia', 'ciencias', 'ciencia', 'naturales', 'sociales', 'geografía', 'geografia', 'física',
    'fisica', 'química', 'quimica', 'biología', 'biologia', 'inglés', 'ingles', 'english', 'arte',
    'música', 'musica', 'educación física', 'educacion fisica', 'ed. física', 'informática',
    'informatica', 'ética', 'etica', 'religión', 'religion', 'tecnología', 'tecnologia'];
  const COL_KEYWORDS = {
    dia: ['dia', 'día', 'day'],
    grado: ['grado', 'curso', 'grade', 'nivel'],
    division: ['division', 'división', 'seccion', 'sección', 'grupo', 'clase', 'section'],
    asignatura: ['asignatura', 'materia', 'subject', 'rubro'],
    desde: ['desde', 'inicio', 'start', 'horainicio'],
    hasta: ['hasta', 'fin', 'end', 'horafin'],
    hora: ['hora', 'horario', 'franja', 'time'],
    profesor: ['profesor', 'docente', 'maestro', 'teacher', 'prof'],
    aula: ['aula', 'sala', 'salon', 'salón', 'room']
  };

  const normalize = s => String(s == null ? '' : s).toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  const fmt = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const keyOf = s => normalize(s).replace(/\s+/g, '|');
  const aulaLabel = x => 'Aula ' + String(x).trim().replace(/[a-z]/gi, c => c.toUpperCase());

  function detectDelimiter(text) {
    const lines = String(text || '').replace(/^\ufeff/, '').split(/\r?\n/)
      .filter(l => l.trim()).slice(0, 10);
    let best = ',', max = -1;
    for (const d of [';', ',', '\t', '|']) {
      let count = 0;
      for (const line of lines) {
        let inQuotes = false;
        for (const ch of line) {
          if (ch === '"') inQuotes = !inQuotes;
          else if (ch === d && !inQuotes) count++;
        }
      }
      if (count > max) { max = count; best = d; }
    }
    return max > 0 ? best : ',';
  }

  function parseDelimited(text, delimiter) {
    const d = delimiter || detectDelimiter(text);
    const src = String(text || '').replace(/^\ufeff/, '');
    const rows = [];
    let row = [], cell = '', inQuotes = false;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (inQuotes) {
        if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else cell += ch;
      } else if (ch === '"') inQuotes = true;
      else if (ch === d) { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (ch !== '\r') cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return { matrix: rows, delimiter: d };
  }

  function expandMerges(matrix, merges) {
    const out = matrix.map(r => (r || []).slice());
    for (const m of merges || []) {
      if (!m || !m.s || !m.e) continue;
      const val = (matrix[m.s.r] || [])[m.s.c];
      if (val == null || String(val).trim() === '') continue;
      for (let r = m.s.r; r <= Math.min(m.e.r, out.length - 1); r++) {
        if (!out[r]) continue;
        for (let c = m.s.c; c <= Math.min(m.e.c, out[r].length - 1); c++) out[r][c] = val;
      }
    }
    return out;
  }

  function toMinutes(h, m, ampm) {
    h = Number(h); m = Number(m || 0);
    if (ampm) {
      const ap = ampm.toLowerCase();
      if (ap.startsWith('p') && h < 12) h += 12;
      if (ap.startsWith('a') && h === 12) h = 0;
    }
    return h * 60 + m;
  }

  function parseSingle(raw) {
    if (raw == null) return null;
    if (raw instanceof Date && !isNaN(raw)) return raw.getHours() * 60 + raw.getMinutes();
    if (typeof raw === 'number') {
      if (raw > 0 && raw < 1) return Math.round(raw * 1440);
      if (raw >= 1 && raw <= 24) return Math.round(raw * 60);
      if (raw >= 100 && raw <= 2400) return Math.floor(raw / 100) * 60 + raw % 100;
      return null;
    }
    const s = String(raw).trim().replace(/\s+/g, ' ');
    if (/^0\.\d{3,}$/.test(s)) return Math.round(Number(s) * 1440);
    let m = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?$/i);
    if (m) return toMinutes(m[1], m[2], m[3]);
    m = s.match(/(\d{1,2})\s*(?:hs?|horas?)\s*(?::(\d{2}))?/i);
    if (m) return toMinutes(m[1], m[2]);
    return null;
  }

  // Acepta "7:00–9:00", "7 a 9", "7hs a 9hs", "07:30 / 08:30", "7:00" o serial de Excel.
  function parseTime(raw, step) {
    if (raw == null || raw === '') return null;
    let desde = null, hasta = null;
    if (typeof raw === 'string' && !/^\d{1,2}:\d{2}\s*$/.test(raw.trim())) {
      const parts = raw.trim().split(/\s*(?:–|—|-|~|\ba\s+(?:las\s+)?|\/|to)\s*/i).filter(Boolean);
      if (parts.length >= 2) {
        const a = parseSingle(parts[0]), b = parseSingle(parts[parts.length - 1]);
        if (a != null && b != null && b > a) { desde = a; hasta = b; }
      }
    }
    if (desde == null) {
      desde = parseSingle(raw);
      if (desde == null) return null;
      hasta = desde + (Number(step) || 60);
    }
    return { desde: fmt(desde), hasta: fmt(hasta), start: desde, end: hasta };
  }

  function isTimeCell(raw) {
    if (raw == null || raw === '') return false;
    if (raw instanceof Date) return true;
    if (typeof raw === 'number') return raw > 0 && raw < 1;
    const s = String(raw).trim();
    if (!/[:\-–—/]|\bhs?\b|\ba\s|\d{3,4}|^0\.\d{3,}$/i.test(s)) return false;
    return parseTime(s, 60) != null;
  }

  function detectDay(raw) {
    const n = normalize(raw);
    if (!n) return null;
    for (const k of DIAS) {
      if (DIAS_MAP[k].some(d => n === d || n.startsWith(d + ' ') || n.startsWith(d + '-') || n.startsWith(d + ':'))) return k;
    }
    return null;
  }

  function rowDay(cells) {
    const parts = (cells || []).filter(c => String(c == null ? '' : c).trim() !== '');
    if (!parts.length) return null;
    return detectDay(parts[0]) && parts.every(p => detectDay(p)) ? detectDay(parts[0]) : null;
  }

  function cleanNoise(raw, expanded) {
    const count = r => (r || []).filter(c => String(c == null ? '' : c).trim() !== '').length;
    let firstData = raw.findIndex(r => (r || []).some(isTimeCell));
    if (firstData < 0) firstData = 0;
    const drop = new Set();
    for (let i = 0; i < firstData; i++) if (count(raw[i]) < 2) drop.add(i);
    for (let i = 0; i < raw.length; i++) if (count(raw[i]) === 0) drop.add(i);
    const keepRows = raw.map((_, i) => i).filter(i => !drop.has(i));
    const width = Math.max(0, ...expanded.map(r => (r || []).length));
    const keepCols = [];
    for (let c = 0; c < width; c++) {
      if (keepRows.some(r => String((expanded[r] || [])[c] == null ? '' : expanded[r][c]).trim() !== '')) keepCols.push(c);
    }
    return {
      matrix: keepRows.map(r => keepCols.map(c => String((expanded[r] || [])[c] == null ? '' : expanded[r][c]).trim())),
      removedRows: drop.size,
      removedCols: width - keepCols.length
    };
  }

  function splitGroupHeader(raw) {
    let s = String(raw == null ? '' : raw).trim().replace(/\s+/g, ' ');
    if (!s) return { grado: '', division: '', aula: '' };
    let aula = '';
    const am = s.match(/(?:aula|sala|sal[oó]n)\s*([a-z0-9.-]+)/i);
    if (am) { aula = aulaLabel(am[1]); s = s.replace(am[0], '').replace(/[\s\-|/–—,]+$/, '').trim(); }
    const compact = s.match(/^(\d{1,2})\s*°?\s*([A-Za-z])$/);
    if (compact) return { grado: compact[1] + '°', division: compact[2].toUpperCase(), aula };
    const parts = s.split(/\s+/);
    if (/^\d{1,2}\s*°?$/i.test(parts[0]) && parts.length >= 2) {
      return { grado: parts[0].replace(/\s/g, '') + '°', division: parts.slice(1).join(' '), aula };
    }
    if (parts.length >= 2) return { grado: parts.slice(0, -1).join(' '), division: parts[parts.length - 1], aula };
    return { grado: s, division: '', aula };
  }

  function isIgnored(s, ignore) {
    const tokens = (ignore || IGNORE_DEFAULT).map(normalize);
    return tokens.includes(normalize(s));
  }

  function parseCell(raw, cfg) {
    const s = String(raw == null ? '' : raw).trim().replace(/\s+/g, ' ');
    if (!s || isIgnored(s, cfg && cfg.ignore)) return null;
    let profesor = s, asignatura = '', aula = '';
    const parts = s.split(/\s*(?:–|—|-|\||\/|\(|\)|,)\s*/).map(x => x.trim()).filter(Boolean);
    if (parts.length > 1) {
      const aIdx = parts.findIndex(p => /^(?:aula|sala|sal[oó]n)\b/i.test(p));
      if (aIdx >= 0) {
        aula = aulaLabel(parts[aIdx].replace(/^(?:aula|sala|sal[oó]n)\s*/i, ''));
        parts.splice(aIdx, 1);
      }
      const subIdx = parts.findIndex(p => {
        const n = normalize(p);
        return SUBJECTS.some(sb => n === sb || n.startsWith(sb + ' ') || sb.startsWith(n + ' '));
      });
      if (subIdx >= 0) asignatura = parts.splice(subIdx, 1)[0];
      if (parts.length) profesor = parts.join(' ');
      else profesor = '';
    }
    if (!profesor) return null;
    return { profesor, asignatura: asignatura || (cfg && cfg.defaultSubject) || 'Clase', aula };
  }

  function detectColumns(m) {
    const heads = m.slice(0, Math.min(6, m.length));
    let bestRow = -1, bestScore = 0;
    heads.forEach((row, i) => {
      const score = Object.values(COL_KEYWORDS).filter(list =>
        row.some(c => list.includes(normalize(c)))).length;
      if (score > bestScore) { bestScore = score; bestRow = i; }
    });
    if (bestScore < 3) return null;
    const map = {};
    heads[bestRow].forEach((c, idx) => {
      const n = normalize(c);
      for (const [field, list] of Object.entries(COL_KEYWORDS)) {
        if (map[field] == null && list.includes(n)) map[field] = idx;
      }
    });
    return { row: bestRow, map, score: bestScore, headers: heads[bestRow] };
  }

  function inferStep(starts) {
    const diffs = {};
    for (let i = 1; i < starts.length; i++) {
      const d = starts[i] - starts[i - 1];
      if (d >= 5 && d <= 240) diffs[d] = (diffs[d] || 0) + 1;
    }
    const best = Object.keys(diffs).sort((a, b) => diffs[b] - diffs[a])[0];
    return best ? Number(best) : 60;
  }

  function parseSection(filas, cfg, forma, tabla, hoja) {
    const clases = [];
    const agrupaciones = new Map();
    const profesores = new Set();
    const dias = new Set();
    let omitidas = 0;
    const timeCol = cfg && cfg.timeCol != null ? cfg.timeCol : 0;
    const hojaDia = detectDay(hoja);
    const defaultDias = (cfg && cfg.dias && cfg.dias.length) ? cfg.dias : ['lun', 'mar', 'mie', 'jue', 'vie'];

    function addClase(dia, div, desde, hasta, parsed) {
      if (!dia || !div.grado && !div.division) { omitidas++; return; }
      const key = keyOf(div.grado) + '||' + keyOf(div.division);
      if (!agrupaciones.has(key)) agrupaciones.set(key, { key, grado: div.grado || '', division: div.division || '', aula: div.aula || '' });
      const g = agrupaciones.get(key);
      if (!g.aula && div.aula) g.aula = div.aula;
      profesores.add(parsed.profesor);
      dias.add(dia);
      clases.push({ dia, divisionKey: key, desde, hasta,
        asignatura: parsed.asignatura, profesor: parsed.profesor, aula: parsed.aula || g.aula || '' });
    }

    if (forma === 'tabla' && tabla) {
      const mp = tabla.map;
      for (const f of filas) {
        if (f.idx === tabla.row || rowDay(f.cells)) continue;
        const get = field => mp[field] != null ? String(f.cells[mp[field]] == null ? '' : f.cells[mp[field]]).trim() : '';
        const dia = mp.dia != null ? detectDay(get('dia')) : (f.dia || hojaDia || defaultDias[0]);
        if (!dia) { omitidas++; continue; }
        let desde, hasta;
        if (mp.desde != null && mp.hasta != null && get('desde') && get('hasta')) {
          const a = parseSingle(get('desde')), b = parseSingle(get('hasta'));
          if (a == null || b == null || b <= a) { omitidas++; continue; }
          desde = fmt(a); hasta = fmt(b);
        } else {
          const t = parseTime(get('hora') || get('desde'), (cfg && cfg.bloque) || inferStep(filas.map(x => parseSingle(x.cells[timeCol])).filter(v => v != null)));
          if (!t) { omitidas++; continue; }
          desde = t.desde; hasta = t.hasta;
        }
        const div = splitGroupHeader([get('grado'), get('division')].filter(Boolean).join(' '));
        const cell = mp.profesor != null ? parseCell(get('profesor'), cfg) : null;
        if (!cell) { omitidas++; continue; }
        const asignatura = get('asignatura') || cell.asignatura;
        const aula = get('aula') || cell.aula || div.aula;
        addClase(dia, { grado: div.grado, division: div.division, aula },
          desde, hasta, { profesor: cell.profesor, asignatura, aula });
      }
      return { clases, agrupaciones: Array.from(agrupaciones.values()), profesores: Array.from(profesores), dias: Array.from(dias), omitidas };
    }

    // Forma grilla: se elige la división cabecera/datos (1 o 2 filas de encabezado)
    // que produce más clases con nombres de profesor plausibles.
    const timeRows = filas.map((f, i) => isTimeCell(f.cells[timeCol]) ? i : -1).filter(i => i >= 0);
    function headerFor(k) {
      const hdr = [];
      for (let i = k - 1; i >= 0 && i >= k - 3; i--) {
        const row = filas[i];
        const n = row.cells.filter((c, ci) => ci !== timeCol && c && !isTimeCell(c) && !detectDay(c)).length;
        if (n < 1 || rowDay(row.cells)) break;
        hdr.unshift(i);
      }
      return hdr;
    }
    function colsFor(hdr) {
      if (!hdr.length) return [];
      const cells = filas[hdr[0]].cells.map((_, ci) =>
        hdr.map(i => filas[i].cells[ci] || '').filter(Boolean).join(' ').trim());
      const cols = [];
      cells.forEach((c, ci) => {
        if (ci === timeCol || !c || isTimeCell(c) || detectDay(c)) return;
        const g = splitGroupHeader(c);
        if (g.grado || g.division) cols.push({ idx: ci, ...g, dia: detectDay(c) });
      });
      return cols;
    }
    let split = { score: -Infinity, hdr: [], cols: [], k: timeRows[0] || 0 };
    if (cfg && cfg.headerRow != null) {
      const hi = filas.findIndex(f => f.idx === cfg.headerRow);
      if (hi >= 0) split = { score: 0, hdr: [hi], cols: colsFor([hi]), k: timeRows.find(i => i > hi) || 0 };
    } else {
      for (const k of timeRows) {
        const hdr = headerFor(k);
        const cols = colsFor(hdr);
        if (!hdr.length || !cols.length) continue;
        const teachers = new Set();
        let n = 0;
        for (let fi = k; fi < filas.length; fi++) {
          if (!isTimeCell(filas[fi].cells[timeCol])) continue;
          for (const col of cols) {
            const p = parseCell(filas[fi].cells[col.idx], cfg);
            if (p) { n++; teachers.add(p.profesor); }
          }
        }
        const malos = Array.from(teachers).filter(t => t.length < 2).length;
        const score = n - malos * 10 + cols.length;
        if (score > split.score) split = { score, hdr, cols, k };
      }
    }
    const headerRows = split.hdr;
    const headerIdx = headerRows.length ? headerRows[headerRows.length - 1] : -1;
    const cols = split.cols;
    const starts = filas.slice(split.k).filter(f => isTimeCell(f.cells[timeCol]))
      .map(f => parseSingle(f.cells[timeCol])).filter(v => v != null);
    const step = (cfg && cfg.bloque) || inferStep(starts);

    for (let fi = split.k; fi < filas.length; fi++) {
      const f = filas[fi];
      if (headerRows.includes(fi) || !isTimeCell(f.cells[timeCol])) continue;
      const t = parseTime(f.cells[timeCol], step);
      if (!t) { omitidas++; continue; }
      const diaFila = f.dia || (headerRows.length ? detectDay(filas[headerRows[headerRows.length - 1]].cells[timeCol]) : null);
      for (const col of cols) {
        const parsed = parseCell(f.cells[col.idx], cfg);
        if (!parsed) continue;
        addClase(diaFila || col.dia || hojaDia || defaultDias[0],
          { grado: col.grado, division: col.division, aula: col.aula },
          t.desde, t.hasta, parsed);
      }
    }
    return { clases, agrupaciones: Array.from(agrupaciones.values()), profesores: Array.from(profesores), dias: Array.from(dias), omitidas, headerIdx, cols };
  }

  function analyseSheet(matrix, merges, cfg, hoja) {
    const expanded = expandMerges(matrix || [], merges || []);
    const noise = cleanNoise(matrix || [], expanded);
    const m = noise.matrix;
    if (!m.length) {
      return { hoja, forma: 'vacía', confianza: 0, clases: [], agrupaciones: [],
        profesores: [], dias: [], jornada: null, omitidas: 0, notas: ['Hoja vacía'],
        filasDescartadas: noise.removedRows, columnasDescartadas: noise.removedCols, matrix: m };
    }
    const width = Math.max(0, ...m.map(r => r.length));
    const timeCol = cfg && cfg.timeCol != null ? cfg.timeCol :
      Array.from({ length: width }, (_, ci) => ({
        ci, n: m.filter(row => isTimeCell(row[ci])).length
      })).sort((a, b) => b.n - a.n)[0].ci;

    const tabla = detectColumns(m);
    const forma = tabla ? 'tabla' : 'grilla';

    // dividir en secciones por filas que solo contienen un nombre de día
    const secciones = [];
    let cur = { dia: null, filas: [] };
    m.forEach((cells, idx) => {
      const d = rowDay(cells);
      if (d) { if (cur.filas.length) secciones.push(cur); cur = { dia: d, filas: [] }; }
      else cur.filas.push({ idx, cells, dia: cur.dia });
    });
    if (cur.filas.length) secciones.push(cur);
    if (!secciones.length) secciones.push({ dia: null, filas: m.map((cells, idx) => ({ idx, cells, dia: null })) });

    const partes = secciones.map(s => parseSection(s.filas, cfg, forma, tabla, hoja));
    const clases = partes.flatMap(p => p.clases);
    const agrupMap = new Map(), profSet = new Set(), diaSet = new Set();
    partes.forEach(p => {
      p.agrupaciones.forEach(g => { if (!agrupMap.has(g.key)) agrupMap.set(g.key, g); });
      p.profesores.forEach(x => profSet.add(x));
      p.dias.forEach(d => diaSet.add(d));
    });
    const notas = [];
    if (noise.removedRows) notas.push(`${noise.removedRows} filas de título o vacías descartadas`);
    if (noise.removedCols) notas.push(`${noise.removedCols} columnas vacías descartadas`);
    const mergedTime = (merges || []).filter(x => x.s && x.e && x.s.c === x.e.c && x.s.c === timeCol && x.e.r > x.s.r).length;
    if (mergedTime) notas.push(`${mergedTime} franjas combinadas verticalmente en la columna de horas omitidas`);

    const starts = clases.map(c => parseSingle(c.desde)).filter(v => v != null);
    const ends = clases.map(c => parseSingle(c.hasta)).filter(v => v != null);
    const jornada = clases.length ? {
      desde: fmt(Math.min(...starts)), hasta: fmt(Math.max(...ends)), bloque: inferStep(starts)
    } : null;

    return {
      hoja, forma, confianza: clases.length,
      clases, agrupaciones: Array.from(agrupMap.values()),
      profesores: Array.from(profSet), dias: Array.from(diaSet), jornada,
      omitidas: partes.reduce((n, p) => n + p.omitidas, 0),
      notas, filasDescartadas: noise.removedRows, columnasDescartadas: noise.removedCols,
      headerIdx: partes.find(p => p.headerIdx != null) ? partes.find(p => p.headerIdx != null).headerIdx : (tabla ? tabla.row : null),
      cols: partes.flatMap(p => p.cols || []), matrix: m
    };
  }

  function importWorkbook(wb, XLSX, cfg) {
    const hojas = (wb.SheetNames || []).map(name => {
      const ws = wb.Sheets[name];
      const matrix = XLSX.utils.sheet_to_json(ws, {
        header: 1, raw: false, defval: '', blankrows: true, cellDates: true
      });
      return analyseSheet(matrix, ws['!merges'] || [], cfg || {}, name);
    });
    return { hojas };
  }

  function buildState(result, overrides) {
    const ov = overrides || {};
    const incluidas = new Set(ov.includedSheets || result.hojas.map(h => h.hoja));
    const fragmentos = result.hojas.filter(h => incluidas.has(h.hoja));
    const divMap = ov.divisiones || {};
    const profMap = ov.profesores || {};
    const renameProf = name => profMap[keyOf(name)] || name;

    const grupos = new Map();
    const profSet = new Set();
    const diaSet = new Set(ov.dias || []);
    const vistas = new Set();
    const clases = [];

    for (const h of fragmentos) {
      h.dias.forEach(d => diaSet.add(d));
      h.agrupaciones.forEach(g => {
        const o = divMap[g.key] || g;
        const grado = String(o.grado || '').trim(), division = String(o.division || '').trim();
        const key = keyOf(grado) + '||' + keyOf(division);
        if (!grupos.has(key)) grupos.set(key, { key, grado, division, aula: String(o.aula || '').trim() });
        else if (!grupos.get(key).aula && o.aula) grupos.get(key).aula = String(o.aula).trim();
      });
      for (const c of h.clases) {
        const g = divMap[c.divisionKey];
        const key = g ? keyOf(g.grado || '') + '||' + keyOf(g.division || '') : c.divisionKey;
        const prof = renameProf(c.profesor);
        if (prof) profSet.add(prof);
        const vista = [c.dia, key, c.desde, c.hasta, prof, c.asignatura, c.aula].join('|');
        if (vistas.has(vista)) continue;
        vistas.add(vista);
        clases.push({ dia: c.dia, divisionKey: key, desde: c.desde, hasta: c.hasta,
          asignatura: c.asignatura, profesor: prof, aula: c.aula });
      }
    }

    const dias = DIAS.filter(d => diaSet.has(d));
    const grados = [];
    const divIds = new Map();
    for (const g of grupos.values()) {
      const gKey = keyOf(g.grado);
      let grado = grados.find(x => keyOf(x.nombre) === gKey);
      if (!grado) { grado = { id: 'g_' + grados.length, nombre: g.grado, divisiones: [] }; grados.push(grado); }
      const div = { id: 'd_' + divIds.size, nombre: g.division, aula: g.aula };
      grado.divisiones.push(div);
      divIds.set(g.key, div.id);
    }
    const profesores = Array.from(profSet).map((nombre, i) => ({
      id: 'p_' + i, nombre, indisponibilidades: []
    }));
    const profIds = new Map(profesores.map(p => [p.nombre, p.id]));
    const starts = clases.map(c => parseSingle(c.desde)).filter(v => v != null);
    const jornada = clases.length ? {
      desde: fmt(Math.min(...starts)), hasta: fmt(Math.max(...clases.map(c => parseSingle(c.hasta)))),
      bloque: inferStep(starts)
    } : { desde: '07:00', hasta: '12:00', bloque: 60 };

    return {
      grados,
      dias: dias.length ? dias : ['lun', 'mar', 'mie', 'jue', 'vie'],
      jornada,
      recreoMinutos: 10,
      recreos: [],
      profesores,
      clases: clases.map((c, i) => ({
        id: 'c_' + i, dia: c.dia, divisionId: divIds.get(c.divisionKey) || '',
        asignatura: c.asignatura, desde: c.desde, hasta: c.hasta,
        profesorId: profIds.get(c.profesor) || '', aula: c.aula
      })).filter(c => c.divisionId)
    };
  }

  return {
    DIAS, DIA_NOMBRE, IGNORE_DEFAULT, normalize, keyOf,
    detectDelimiter, parseDelimited, expandMerges, parseSingle, parseTime,
    isTimeCell, detectDay, splitGroupHeader, parseCell, cleanNoise,
    analyseSheet, importWorkbook, buildState
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Importer;
if (typeof window !== 'undefined') window.Importer = Importer;
