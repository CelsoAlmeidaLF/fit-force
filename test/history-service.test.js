import test from 'node:test';
import assert from 'node:assert/strict';
import { WorkoutLogModel } from '../src/domain/models/WorkoutLogModel.js';
import { makeApp, realWorkout } from './helpers/fakes.js';
import { LocalStorageFitnessAdapter } from '../src/infrastructure/storage/LocalStorageFitnessAdapter.js';

const empty = (over = {}) => ({ ...new LocalStorageFitnessAdapter()._createDefaultState(), sample: false, log: [], peso: 80, ...over });
const NOW = Date.UTC(2026, 10, 25, 15);
const form = (over = {}) => ({
  t: NOW - 3600e3, minutes: '60', met: 3.5,
  ex: [{ n: 'Supino reto', m: 'peitoral-maior', sec: [], sets: [{ kg: '40,5', reps: '10', rir: '2' }, { kg: '', reps: '' }] }],
  ...over
});

test('WorkoutLogModel: valida data, futuro, exercícios vazios e duração', () => {
  const ctx = { now: NOW, kcalOf: (m, met) => Math.round(met * 80 * m / 60) };
  assert.match(WorkoutLogModel.normalize({ ...form(), t: NaN }, ctx).error, /data e a hora/);
  assert.match(WorkoutLogModel.normalize(form({ t: NOW + 3600e3 }), ctx).error, /futuro/);
  assert.match(WorkoutLogModel.normalize(form({ ex: [] }), ctx).error, /pelo menos um exercício/);
  assert.match(WorkoutLogModel.normalize(form({ ex: [{ n: 'X', sets: [{ kg: '', reps: '' }] }] }), ctx).error, /pelo menos um exercício/);
  assert.match(WorkoutLogModel.normalize(form({ minutes: '0' }), ctx).error, /Duração inválida/);
  assert.match(WorkoutLogModel.normalize(form({ minutes: '601' }), ctx).error, /Duração inválida/);
  assert.match(WorkoutLogModel.normalize(form({ minutes: 'abc' }), ctx).error, /Duração inválida/);
});

test('WorkoutLogModel: normaliza números com vírgula, RIR 0..10, descarta série vazia; sem duração = sem kcal', () => {
  const ctx = { now: NOW, kcalOf: () => 999 };
  const r = WorkoutLogModel.normalize(form({ minutes: '', ex: [{ n: 'A', sets: [{ kg: '40,5', reps: '10', rir: '15' }, { kg: '', reps: '' }, { kg: '', reps: '8' }] }] }), ctx);
  assert.deepEqual(r.entry.ex[0].sets, [{ kg: 40.5, reps: 10, rir: 10 }, { kg: 0, reps: 8 }]);
  assert.deepEqual([r.entry.min, r.entry.met, r.entry.kcal], [0, 0, 0]);
});

test('registerWorkout: grava, calcula kcal pelo peso, recalcula recordes e entra no diário Systekna', () => {
  const fs = JSON.stringify({ pesos: [], perfil: {}, treinos: [] });
  const { workout, raw, mem } = makeApp(empty(), { 'fit-systekna-v1': fs });
  const r = workout.registerWorkout(form(), NOW);
  assert.ok(r.workout.id);
  const st = raw();
  assert.equal(st.log.length, 1);
  assert.equal(st.log[0].kcal, Math.round(3.5 * 80 * 60 / 60));
  assert.equal(st.log[0].ex[0].sets.length, 1, 'série vazia descartada');
  assert.equal(st.log[0].ex[0].sets[0].rir, 2);
  assert.equal(st.hc['Supino reto'][0].kg, 40.5);
  assert.equal(JSON.parse(mem.get('fit-systekna-v1')).treinos.length, 1);
});

test('registerWorkout inválido não grava nada', () => {
  const { workout, raw } = makeApp(empty());
  const r = workout.registerWorkout(form({ minutes: '999' }), NOW);
  assert.ok(r.error);
  assert.equal(raw().log.length, 0);
});

test('updateWorkout (corrigir): mantém o id, troca dados e recalcula ult/hc', () => {
  const { workout, raw } = makeApp(empty());
  const { workout: w } = workout.registerWorkout(form(), NOW);
  const r = workout.updateWorkout(w.id, form({ minutes: '30', met: 5, ex: [{ n: 'Supino reto', m: 'peitoral-maior', sets: [{ kg: '60', reps: '5' }] }] }), NOW);
  assert.equal(r.workout.id, w.id);
  const st = raw();
  assert.equal(st.log.length, 1);
  assert.equal(st.log[0].min, 30);
  assert.equal(st.log[0].met, 5);
  assert.equal(st.log[0].kcal, Math.round(5 * 80 * 30 / 60));
  assert.equal(st.hc['Supino reto'][0].kg, 60);
  assert.equal(st.ult['Supino reto'][0].kg, 60);
  assert.match(workout.updateWorkout('nao-existe', form(), NOW).error, /não encontrado/);
  assert.match(workout.updateWorkout(w.id, form({ ex: [] }), NOW).error, /pelo menos/);
  assert.equal(raw().log[0].min, 30, 'correção inválida não altera o treino');
});

test('deleteWorkout + restoreWorkout (desfazer): volta na mesma posição e refaz recordes e diário', () => {
  const fs = JSON.stringify({ treinos: [] });
  const { workout, raw, mem } = makeApp(empty({ log: [realWorkout({ id: 'a', t: NOW - 3 * 86400e3 })] }), { 'fit-systekna-v1': fs });
  const { workout: b } = workout.registerWorkout(form(), NOW);
  assert.equal(JSON.parse(mem.get('fit-systekna-v1')).treinos.length, 1);
  const removed = workout.deleteWorkout(b.id);
  assert.equal(removed.index, 1);
  assert.deepEqual(raw().log.map(w => w.id), ['a']);
  assert.equal('Supino reto' in raw().hc, false, 'recordes recalculados sem o treino apagado');
  assert.equal(JSON.parse(mem.get('fit-systekna-v1')).treinos.length, 0);
  assert.equal(workout.restoreWorkout(removed.workout, removed.index), true);
  assert.deepEqual(raw().log.map(w => w.id), ['a', b.id]);
  assert.ok(raw().hc['Supino reto']);
  assert.equal(JSON.parse(mem.get('fit-systekna-v1')).treinos.length, 1);
  assert.equal(workout.restoreWorkout(removed.workout, 0), false, 'não duplica');
  assert.equal(workout.deleteWorkout('x'), null);
});

test('listHistory: mais recente primeiro, sem alterar a ordem armazenada', () => {
  const { workout, raw } = makeApp(empty({ log: [realWorkout({ id: 'a', t: 1000 }), realWorkout({ id: 'c', t: 3000 }), realWorkout({ id: 'b', t: 2000 })] }));
  assert.deepEqual(workout.listHistory().map(w => w.id), ['c', 'b', 'a']);
  assert.deepEqual(raw().log.map(w => w.id), ['a', 'c', 'b']);
});
