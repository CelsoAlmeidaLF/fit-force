import test from 'node:test';
import assert from 'node:assert/strict';
import { PlanService } from '../src/application/services/PlanService.js';
import { ExerciseSearchModel } from '../src/domain/models/ExerciseSearchModel.js';
import { MUSCLE_BY_ID } from '../src/domain/catalogs/MuscleCatalog.js';
import { makeApp } from './helpers/fakes.js';
import { LocalStorageFitnessAdapter } from '../src/infrastructure/storage/LocalStorageFitnessAdapter.js';

const empty = () => ({ ...new LocalStorageFitnessAdapter()._createDefaultState(), sample: false, log: [] });
const mk = () => { const a = makeApp(empty()); return { ...a, plan: new PlanService(a.storage, a.exercises) }; };

test('Busca: sem texto devolve os 117 do catálogo e alcança exercícios além dos 30 primeiros', () => {
  const { exercises } = mk();
  const all = exercises.getAllExercises();
  assert.equal(all.length, 117);
  const muscleName = id => (MUSCLE_BY_ID[id] || {}).n || '';
  assert.equal(ExerciseSearchModel.filter(all, '', muscleName).length, 117);
  const last = all[116].name;
  const hit = ExerciseSearchModel.filter(all, last, muscleName);
  assert.ok(hit.some(e => e.name === last), 'o último do catálogo é encontrado pelo nome');
  assert.ok(all.findIndex(e => e.name === last) > 30);
});

test('Busca: ignora acento e caixa; também acha pelo músculo e pelo grupo', () => {
  const { exercises } = mk();
  const all = exercises.getAllExercises();
  const muscleName = id => (MUSCLE_BY_ID[id] || {}).n || '';
  assert.ok(ExerciseSearchModel.filter(all, 'TRICEPS', muscleName).length > 0);
  assert.ok(ExerciseSearchModel.filter(all, 'elevacao lateral', muscleName).some(e => /Eleva/.test(e.name)));
  assert.equal(ExerciseSearchModel.filter(all, 'zzzz-nada', muscleName).length, 0);
  const byGroup = ExerciseSearchModel.filter(all, all[5].group, muscleName);
  assert.ok(byGroup.length > 1);
});

test('Plano: adicionar usa as séries do catálogo e recusa duplicado', () => {
  const { plan, raw } = mk();
  assert.deepEqual(plan.addExercise('Supino reto'), { added: true });
  assert.deepEqual(plan.addExercise('Supino reto'), { added: false, reason: 'duplicate' });
  assert.deepEqual(plan.addExercise('Inexistente'), { added: false, reason: 'not-found' });
  assert.equal(raw().plan.length, 1);
  assert.equal(typeof raw().plan[0].sets, 'number');
});

test('Plano: séries entre 1 e 10; remover com desfazer volta na mesma posição', () => {
  const { plan } = mk();
  plan.addExercise('Supino reto'); plan.addExercise('Rosca direta'); plan.addExercise('Puxada frontal');
  for (let i = 0; i < 20; i++) plan.changeSets(0, 1);
  assert.equal(plan.getPlan()[0].sets, 10);
  for (let i = 0; i < 20; i++) plan.changeSets(0, -1);
  assert.equal(plan.getPlan()[0].sets, 1);
  const r = plan.removeAt(1);
  assert.equal(r.item.n, 'Rosca direta');
  assert.deepEqual(plan.getPlan().map(p => p.n), ['Supino reto', 'Puxada frontal']);
  assert.equal(plan.restoreAt(r.item, r.index), true);
  assert.deepEqual(plan.getPlan().map(p => p.n), ['Supino reto', 'Rosca direta', 'Puxada frontal']);
  assert.equal(plan.removeAt(9), null);
});

test('Plano: descanso e orientação por exercício persistem; padrão/vazio removem o ajuste', () => {
  const { plan, raw } = mk();
  plan.addExercise('Supino reto');
  assert.ok(plan.updateItem(0, { sets: 5, rest: 120, note: '  cadência 3 s na descida  ' }));
  assert.equal(raw().restEx['Supino reto'], 120);
  assert.equal(raw().noteEx['Supino reto'], 'cadência 3 s na descida');
  assert.equal(raw().plan[0].sets, 5);
  assert.equal(plan.restOf('Supino reto'), 120);
  assert.equal(plan.restOf('Rosca direta'), 90, 'outro exercício segue o padrão');
  plan.updateItem(0, { rest: 90 });
  assert.equal('Supino reto' in raw().restEx, false);
  plan.updateItem(0, { rest: 9999 });
  assert.equal(raw().restEx['Supino reto'], 600, 'limite 600 s');
  plan.updateItem(0, { rest: null, note: '' });
  assert.equal('Supino reto' in raw().restEx, false);
  assert.equal('Supino reto' in raw().noteEx, false);
  assert.equal(plan.updateItem(7, { sets: 3 }), false);
});

test('Plano: nota é limitada a 240 caracteres', () => {
  const { plan, raw } = mk();
  plan.addExercise('Supino reto');
  plan.updateItem(0, { note: 'x'.repeat(500) });
  assert.equal(raw().noteEx['Supino reto'].length, 240);
});
