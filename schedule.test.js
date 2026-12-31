const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./schedule.js');

function state() {
  return {
    dias: ['lun'],
    jornada: { desde: '07:00', hasta: '12:00', bloque: 60 },
    grados: [{ id: 'g1', nombre: '1°', divisiones: [
      { id: 'd1', nombre: 'A', aula: 'Aula 1' },
      { id: 'd2', nombre: 'B', aula: 'Aula 2' }
    ]}],
    profesores: [{ id: 'p1', nombre: 'Ruiz', indisponibilidades: [] }],
    clases: []
  };
}

function clase(over) {
  return Object.assign({ id: 'c' + Math.random(), dia: 'lun', divisionId: 'd1',
    asignatura: 'Matemática', desde: '07:00', hasta: '09:00',
    profesorId: 'p1', aula: 'Aula 1' }, over);
}

test('borde contiguo no choca', () => {
  const s = state();
  s.clases = [clase({ id: 'c1', hasta: '09:00' }), clase({ id: 'c2', desde: '09:00', hasta: '10:00' })];
  assert.equal(S.detectConflicts(s).items.length, 0);
});

test('solape parcial de profesor en dos divisiones', () => {
  const s = state();
  s.clases = [
    clase({ id: 'c1', divisionId: 'd1', aula: 'Aula 1' }),
    clase({ id: 'c2', divisionId: 'd2', asignatura: 'Física', desde: '08:30', hasta: '10:00', aula: 'Aula 2' })
  ];
  const { byClass, items } = S.detectConflicts(s);
  assert.equal(items.filter(i => i.tipo === 'profesor').length, 1);
  assert.match(items.find(i => i.tipo === 'profesor').texto, /Ruiz en 1° A .* y 1° B/);
  assert.ok(byClass.c1.some(t => t.includes('Ruiz')));
  assert.ok(byClass.c2.some(t => t.includes('Ruiz')));
});

test('detecta aula compartida, doble división e indisponibilidad', () => {
  const s = state();
  s.profesores.push({ id: 'p2', nombre: 'Peña', indisponibilidades: [{ dia: 'lun', desde: '08:00', hasta: '09:00' }] });
  s.clases = [
    clase({ id: 'c1', profesorId: 'p1' }),
    clase({ id: 'c2', divisionId: 'd2', profesorId: 'p2', aula: 'Aula 1' })
  ];
  const tipos = S.detectConflicts(s).items.map(i => i.tipo);
  assert.ok(tipos.includes('aula'));
  assert.ok(tipos.includes('indisponibilidad'));
  assert.ok(!tipos.includes('division'));
});

test('profesores libres respetan clases e indisponibilidades', () => {
  const s = state();
  s.profesores.push(
    { id: 'p2', nombre: 'Peña', indisponibilidades: [] },
    { id: 'p3', nombre: 'Soto', indisponibilidades: [{ dia: 'lun', desde: '09:00', hasta: '10:00' }] }
  );
  s.clases = [clase({ id: 'c1', desde: '07:00', hasta: '09:00' })];
  assert.deepEqual(S.freeTeachers(s, 'lun', '07:30', '08:30').map(p => p.nombre), ['Peña', 'Soto']);
  assert.deepEqual(S.freeTeachers(s, 'lun', '09:00', '10:00').map(p => p.nombre), ['Ruiz', 'Peña']);
});

test('bloques respetan la jornada y el tamaño configurable', () => {
  const s = state();
  s.jornada = { desde: '07:15', hasta: '09:00', bloque: 45 };
  assert.deepEqual(S.blocks(s), [
    { desde: '07:15', hasta: '08:00' },
    { desde: '08:00', hasta: '08:45' },
    { desde: '08:45', hasta: '09:00' }
  ]);
});

test('huecos sin nombre se clasifican por duración y no reetiquetan clases', () => {
  const s = state();
  s.jornada = { desde: '09:00', hasta: '09:26', bloque: 60 };
  s.recreoMinutos = 10;
  s.clases = [clase({ id: 'c1', desde: '09:10', hasta: '09:20', asignatura: 'Matemática' })];
  assert.deepEqual(S.gaps(s, 'lun', 'd1'), [
    { desde: '09:00', hasta: '09:10', duracion: 10, tipo: 'recreo', nombre: 'Recreo' },
    { desde: '09:20', hasta: '09:26', duracion: 6, tipo: 'recreo', nombre: 'Recreo' }
  ]);
  s.jornada.hasta = '09:32';
  assert.deepEqual(S.gaps(s, 'lun', 'd1').slice(-1), [
    { desde: '09:20', hasta: '09:32', duracion: 12, tipo: 'libre', nombre: 'Libre' }
  ]);
  assert.equal(s.clases[0].asignatura, 'Matemática');
  s.recreoMinutos = 0;
  assert.deepEqual(S.gaps(s, 'lun', 'd1'), []);
});

test('recreos fijos por grado reservan horario y respetan borde contiguo', () => {
  const s = state();
  s.grados.push({ id: 'g2', nombre: '5°', divisiones: [{ id: 'd3', nombre: 'A', aula: 'Aula 3' }] });
  s.recreos = [
    { id: 'r1', nombre: 'Recreo 1°–4°', dia: 'todos', desde: '09:00', hasta: '09:10', grados: ['g1'] },
    { id: 'r2', nombre: 'Recreo 5°–7°', dia: 'todos', desde: '09:10', hasta: '09:20', grados: ['g2'] }
  ];
  assert.equal(S.recreoAplica(s.recreos[0], 'd1', s), true);
  assert.equal(S.recreoAplica(s.recreos[0], 'd3', s), false);
  assert.equal(S.recreoAplica(s.recreos[1], 'd3', s), true);

  s.clases = [
    clase({ id: 'c1', desde: '09:00', hasta: '09:10' }),
    clase({ id: 'c2', desde: '09:10', hasta: '09:20' }),
    clase({ id: 'c3', divisionId: 'd3', desde: '09:05', hasta: '09:15' })
  ];
  const items = S.detectConflicts(s).items.filter(i => i.tipo === 'recreo');
  assert.equal(items.length, 2);
  assert.ok(items.some(i => i.texto.includes('Recreo 1°–4°') && i.classIds.includes('c1')));
  assert.ok(items.some(i => i.texto.includes('Recreo 5°–7°') && i.classIds.includes('c3')));
  assert.ok(!items.some(i => i.classIds.includes('c2')));

  // El recreo fijo se descuenta de los huecos de su división, no de la otra
  s.jornada = { desde: '09:00', hasta: '09:30', bloque: 60 };
  s.recreoMinutos = 10;
  s.clases = [];
  assert.deepEqual(S.gaps(s, 'lun', 'd1').map(g => g.desde + '-' + g.hasta + ':' + g.nombre), [
    '09:10-09:30:Libre'
  ]);
  assert.deepEqual(S.gaps(s, 'lun', 'd3').map(g => g.desde + '-' + g.hasta + ':' + g.nombre), [
    '09:00-09:10:Recreo', '09:20-09:30:Recreo'
  ]);
});
