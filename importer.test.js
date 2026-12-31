const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('./importer.js');
const XLSX = require('./vendor/xlsx.full.min.js');

test('detecta delimitador, BOM y comillas en CSV', () => {
  const csv = '\ufeffDia;Division;Asignatura;Desde;Hasta;Profesor;Aula\r\n' +
    'Lunes;"1° A";"Matemática, I";07:00;09:00;"Ruiz, J.";Aula 1\r\n';
  const { matrix, delimiter } = I.parseDelimited(csv);
  assert.equal(delimiter, ';');
  assert.deepEqual(matrix[1], ['Lunes', '1° A', 'Matemática, I', '07:00', '09:00', 'Ruiz, J.', 'Aula 1']);
});

test('interpreta horarios en formatos varios y seriales de Excel', () => {
  assert.deepEqual(I.parseTime('7:00 - 9:00', 60), { desde: '07:00', hasta: '09:00', start: 420, end: 540 });
  assert.equal(I.parseTime('7 a 9', 60).hasta, '09:00');
  assert.equal(I.parseTime('7hs a 9hs', 60).hasta, '09:00');
  assert.equal(I.parseTime('07:30', 60).hasta, '08:30');
  assert.equal(I.parseTime('3:00 p.m.', 60).desde, '15:00');
  assert.equal(I.parseTime(0.2916666667, 60).desde, '07:00');
  assert.equal(I.parseTime('0.2916666667', 60).desde, '07:00');
  assert.equal(I.parseTime(new Date(2026, 0, 1, 7, 30), 60).desde, '07:30');
  assert.equal(I.parseTime('sin hora', 60), null);
});

test('separa encabezados de grado/división y celdas compuestas', () => {
  assert.deepEqual(I.splitGroupHeader('1° A'), { grado: '1°', division: 'A', aula: '' });
  assert.deepEqual(I.splitGroupHeader('1B'), { grado: '1°', division: 'B', aula: '' });
  assert.deepEqual(I.splitGroupHeader('Primero Básica - Aula 3'), { grado: 'Primero', division: 'Básica', aula: 'Aula 3' });
  assert.deepEqual(I.parseCell('Matemática - Ruiz', {}), { profesor: 'Ruiz', asignatura: 'Matemática', aula: '' });
  assert.deepEqual(I.parseCell('Ruiz / Aula 3', {}), { profesor: 'Ruiz', asignatura: 'Clase', aula: 'Aula 3' });
  assert.equal(I.parseCell('Libre', {}), null);
});

test('importa grilla CSV con títulos, secciones por día y leyendas', () => {
  const csv = [
    'HORARIO ESCOLAR 2027',
    'Lunes - Turno mañana',
    'Hora;1° A;1° B',
    '7:00 - 9:00;Matemática - Ruiz;Libre',
    '9:00 - 10:00;Peña;Ruiz / Aula 2',
    'Martes',
    'Hora;1° A;1° B',
    '7:00 - 9:00;Soto;Ruiz'
  ].join('\n');
  const { matrix } = I.parseDelimited(csv);
  const f = I.analyseSheet(matrix, [], {}, 'Planilla');
  const s = I.buildState({ hojas: [f] });
  assert.equal(s.grados[0].nombre, '1°');
  assert.deepEqual(s.grados[0].divisiones.map(d => d.nombre), ['A', 'B']);
  assert.deepEqual(s.dias, ['lun', 'mar']);
  assert.equal(s.clases.length, 5);
  assert.equal(s.profesores.length, 3);
  const ruiz = s.profesores.find(p => p.nombre === 'Ruiz');
  assert.ok(s.clases.some(c => c.asignatura === 'Matemática' && c.profesorId === ruiz.id && c.desde === '07:00' && c.hasta === '09:00'));
  assert.ok(!s.clases.some(c => c.asignatura === 'Libre'));
  assert.ok(f.notas.some(n => n.includes('título')));
});

test('importa múltiples hojas .xlsx con merges horizontales, verticales y ruido', () => {
  const wb = XLSX.utils.book_new();

  // Hoja 1: título decorativo + merge horizontal de grado + merge vertical de profesor
  const ws1 = XLSX.utils.aoa_to_sheet([
    ['HORARIO 2027 - COLEGIO'],
    ['Franja', '1°', null, '2°'],
    ['07:00', 'A', 'B', 'A'],
    ['07:00-08:00', 'Ruiz', null, 'Peña'],
    ['08:00-09:00', null, null, 'Ruiz'],
    ['09:00-10:00', 'Libre', 'Soto', 'X']
  ]);
  ws1['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },  // título
    { s: { r: 1, c: 1 }, e: { r: 1, c: 2 } },  // "1°" sobre A y B
    { s: { r: 3, c: 1 }, e: { r: 4, c: 1 } }   // Ruiz dos filas en 1° A
  ];
  XLSX.utils.book_append_sheet(wb, ws1, 'Lunes');

  // Hoja 2: misma división con solape (debe quedar y marcarse como choque)
  const ws2 = XLSX.utils.aoa_to_sheet([
    ['Franja', '1° A'],
    ['07:30-08:30', 'Ruiz']
  ]);
  XLSX.utils.book_append_sheet(wb, ws2, 'Martes');

  const res = I.importWorkbook(wb, XLSX, { dias: ['lun', 'mar', 'mie', 'jue', 'vie'] });
  assert.equal(res.hojas.length, 2);
  const s = I.buildState(res);
  assert.equal(s.grados.length, 2);
  assert.deepEqual(s.grados.map(g => g.nombre), ['1°', '2°']);
  assert.deepEqual(s.profesores.map(p => p.nombre).sort(), ['Peña', 'Ruiz', 'Soto']);
  // 1° A lunes 07:00–08:00 y 08:00–09:00 (merge vertical), 2° A lunes 07–08 y 08–09,
  // 1° B lunes 09–10, 1° A martes 07:30–08:30
  assert.equal(s.clases.length, 6);
  assert.ok(!s.clases.some(c => c.asignatura === 'Libre'));
  assert.equal(s.jornada.desde, '07:00');
  assert.equal(s.jornada.hasta, '10:00');

  // Excluir una hoja desde overrides
  const soloLunes = I.buildState(res, { includedSheets: ['Lunes'] });
  assert.equal(soloLunes.clases.length, 5);
});

test('reconoce la planilla modelo en CSV (una fila por clase)', () => {
  const csv = [
    'Dia;Division;Asignatura;Desde;Hasta;Profesor;Aula',
    'Lunes;1° A;Matemática;07:00;09:00;Ruiz;Aula 1',
    'Lunes;1° A;Lengua;09:00;10:00;Peña;Aula 1'
  ].join('\n');
  const { matrix } = I.parseDelimited(csv);
  const f = I.analyseSheet(matrix, [], {}, 'Modelo');
  const s = I.buildState({ hojas: [f] });
  assert.equal(f.forma, 'tabla');
  assert.equal(s.clases.length, 2);
  assert.equal(s.clases[0].asignatura, 'Matemática');
  assert.equal(s.clases[0].aula, 'Aula 1');
  assert.equal(s.profesores.length, 2);
});
