import test from 'node:test';
import assert from 'node:assert/strict';
import { SampleDataPolicy } from '../src/domain/models/SampleDataPolicy.js';
import { makeApp, realWorkout } from './helpers/fakes.js';
import { LocalStorageFitnessAdapter } from '../src/infrastructure/storage/LocalStorageFitnessAdapter.js';

const sampleState = () => {
  const s = new LocalStorageFitnessAdapter()._createDefaultState();
  return s;
};

test('Exemplo: os 3 treinos gerados pelo app são reconhecidos como exemplo', () => {
  const s = sampleState();
  assert.equal(s.log.length, 3);
  assert.ok(s.log.every(w => SampleDataPolicy.isSampleWorkout(w)));
});

test('Exemplo: treino real nunca é confundido com exemplo (mesmo com id parecido)', () => {
  assert.equal(SampleDataPolicy.isSampleWorkout(realWorkout()), false);
  // id de exemplo, mas com duração gravada = foi real
  const fake = { ...sampleState().log[0], min: 45 };
  assert.equal(SampleDataPolicy.isSampleWorkout(fake), false);
  // id de exemplo mas outro primeiro exercício = na dúvida, preserva
  const other = { ...sampleState().log[0], ex: [{ n: 'Outro', sets: [] }] };
  assert.equal(SampleDataPolicy.isSampleWorkout(other), false);
  assert.equal(SampleDataPolicy.isSampleWorkout(null), false);
});

test('Limpar exemplo: remove só o exemplo e preserva treino real (estado misturado)', () => {
  const s = sampleState();
  s.log.push(realWorkout());
  const removed = SampleDataPolicy.clear(s);
  assert.equal(removed, 3);
  assert.equal(s.sample, false);
  assert.deepEqual(s.log.map(w => w.id), ['real1']);
});

test('Limpar exemplo: sem nenhum exemplo reconhecível, não apaga nada', () => {
  const s = { sample: true, log: [realWorkout(), realWorkout({ id: 'real2' })] };
  assert.equal(SampleDataPolicy.clear(s), 0);
  assert.equal(s.log.length, 2);
  assert.equal(s.sample, false);
});

test('Primeiro treino real: finishSession remove o exemplo e liga sample=false', () => {
  const { workout, storage, raw } = makeApp(sampleState());
  workout.startSession([{ n: 'Rosca direta', sets: 2 }]);
  workout.getActiveSession().toggleDone(0, 0);
  const r = workout.finishSession();
  assert.ok(!r.error);
  const st = raw();
  assert.equal(st.sample, false);
  assert.equal(st.log.length, 1);
  assert.equal(st.log[0].id, r.raw.id);
  assert.equal(storage.loadState().sample, false);
});

test('Estado antigo com sample=true MISTURANDO real: concluir treino preserva o real', () => {
  const s = sampleState();
  s.log.push(realWorkout());
  const { workout, raw } = makeApp(s);
  workout.startSession([{ n: 'Supino reto', sets: 1 }]);
  workout.getActiveSession().toggleDone(0, 0);
  workout.finishSession();
  const ids = raw().log.map(w => w.id);
  assert.ok(ids.includes('real1'), 'treino real anterior continua');
  assert.equal(ids.filter(i => ['s1', 's2', 's3'].includes(i)).length, 0, 'exemplo saiu');
  assert.equal(ids.length, 2);
});

test('Registrar treino no histórico também remove só o exemplo', () => {
  const s = sampleState();
  s.log.push(realWorkout());
  const { workout, raw } = makeApp(s);
  const form = { t: Date.now() - 3600e3, minutes: '40', met: 3.5, ex: [{ n: 'Supino reto', m: 'peitoral-maior', sets: [{ kg: '40', reps: '10' }] }] };
  assert.ok(workout.registerWorkout(form).workout);
  const st = raw();
  assert.equal(st.sample, false);
  assert.equal(st.log.length, 2);
  assert.ok(st.log.some(w => w.id === 'real1'));
});
