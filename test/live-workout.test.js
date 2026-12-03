import test from 'node:test';
import assert from 'node:assert/strict';
import { ProgressionModel } from '../src/domain/models/ProgressionModel.js';
import { LiveWorkout } from '../src/domain/entities/LiveWorkout.js';
import { HistoricalRecordsModel } from '../src/domain/models/HistoricalRecordsModel.js';
import { makeApp, realWorkout } from './helpers/fakes.js';
import { LocalStorageFitnessAdapter } from '../src/infrastructure/storage/LocalStorageFitnessAdapter.js';

const baseState = (over = {}) => ({ ...new LocalStorageFitnessAdapter()._createDefaultState(), sample: false, log: [], ult: {}, hc: {}, ...over });
const day = (n) => Date.now() - n * 86400e3;

test('Progressão: todas as séries nas reps-alvo e carga registrada sugerem +inc', () => {
  const last = [{ kg: 40, reps: 12 }, { kg: 40, reps: 12 }, { kg: 40, reps: 12 }];
  assert.equal(ProgressionModel.suggestIncrement(last, { reps: 12 }, { on: true, inc: 2.5 }), 2.5);
});

test('Progressão: série abaixo da meta, desligada, sem carga ou exercício por tempo = 0', () => {
  const prog = { on: true, inc: 2.5 };
  assert.equal(ProgressionModel.suggestIncrement([{ kg: 40, reps: 12 }, { kg: 40, reps: 10 }], { reps: 12 }, prog), 0);
  assert.equal(ProgressionModel.suggestIncrement([{ kg: 40, reps: 12 }], { reps: 12 }, { on: false, inc: 2.5 }), 0);
  assert.equal(ProgressionModel.suggestIncrement([{ kg: 0, reps: 12 }], { reps: 12 }, prog), 0);
  assert.equal(ProgressionModel.suggestIncrement([{ kg: 40, reps: 30 }], { reps: 30, isBodyweight: true }, prog), 0);
  assert.equal(ProgressionModel.suggestIncrement([], { reps: 12 }, prog), 0);
});

test('startSession: plano guarda sets como NÚMERO e vira séries editáveis pré-preenchidas', () => {
  const st = baseState({ plan: [{ n: 'Supino reto', sets: 4 }, { n: 'Rosca direta', sets: 2 }], ult: { 'Supino reto': [{ kg: 40, reps: 12 }] } });
  const { workout } = makeApp(st);
  const live = workout.startSession();
  assert.equal(live.exercises.length, 2);
  assert.equal(live.exercises[0].sets.length, 4);
  assert.equal(live.exercises[1].sets.length, 2);
  // sem erro e com a carga da última vez (40 + progressão 2,5 porque 12 reps = meta)
  assert.equal(live.exercises[0].sets[0].kg, 42.5);
  assert.equal(live.exercises[0].up, 2.5);
  assert.equal(live.exercises[0].sets[3].kg, 42.5, 'séries além das anteriores repetem a última carga');
  assert.ok(live.exercises[0].sets.every(s => s.done === false));
});

test('Treino ao vivo: editar kg/reps/RIR, marcar feito, + série, descanso por exercício', () => {
  const st = baseState({ plan: [{ n: 'Rosca direta', sets: 2 }] });
  const { workout, raw } = makeApp(st);
  const live = workout.startSession();
  live.setValue(0, 0, 'kg', '20,5');
  live.setValue(0, 0, 'reps', '10');
  live.setValue(0, 0, 'rir', '2');
  assert.equal(live.toggleDone(0, 0), true);
  assert.equal(live.toggleDone(0, 0), false);
  live.toggleDone(0, 0);
  live.addSet(0);
  assert.equal(live.exercises[0].sets.length, 3);
  assert.equal(live.exercises[0].sets[2].kg, live.exercises[0].sets[1].kg);
  // descanso: 90 padrão -> 105 grava só neste exercício; voltar a 90 remove o ajuste
  assert.equal(workout.adjustActiveRest(0, 15), 105);
  assert.equal(raw().restEx['Rosca direta'], 105);
  assert.equal(workout.adjustActiveRest(0, -15), 90);
  assert.equal('Rosca direta' in raw().restEx, false);
  // limites 15..600 s
  for (let i = 0; i < 60; i++) workout.adjustActiveRest(0, 15);
  assert.equal(live.exercises[0].rest, 600);
  for (let i = 0; i < 60; i++) workout.adjustActiveRest(0, -15);
  assert.equal(live.exercises[0].rest, 15);
});

test('Trocar exercício: só neste treino, mantém séries feitas e usa a última carga do novo', () => {
  const st = baseState({ plan: [{ n: 'Supino reto', sets: 3 }], ult: { 'Supino inclinado': [{ kg: 30, reps: 8 }] } });
  const { workout, raw } = makeApp(st);
  const live = workout.startSession();
  live.toggleDone(0, 0);
  const alts = workout.alternativesFor(0);
  assert.ok(alts.length > 0 && alts.length <= 12);
  assert.ok(alts.every(a => a.name !== 'Supino reto'));
  assert.ok(workout.swapActiveExercise(0, 'Supino inclinado'));
  const e = live.exercises[0];
  assert.equal(e.name, 'Supino inclinado');
  assert.equal(e.origName, 'Supino reto');
  assert.equal(e.sets.length, 3);
  assert.equal(e.sets[0].done, true, 'série já feita continua feita');
  assert.equal(e.sets[0].kg, 30);
  assert.equal(raw().plan[0].n, 'Supino reto', 'o plano salvo não muda');
});

test('Concluir: só séries marcadas viram histórico, com duração, kcal, recordes e kcal por exercício', () => {
  const st = baseState({
    plan: [{ n: 'Supino reto', sets: 3 }, { n: 'Rosca direta', sets: 2 }],
    peso: 80,
    log: [realWorkout({ id: 'old', t: day(10), ex: [{ n: 'Supino reto', m: 'peitoral-maior', sec: [], sets: [{ kg: 40, reps: 8 }] }] })]
  });
  const { workout, raw } = makeApp(st);
  const live = workout.startSession();
  live.startedAt = Date.now() - 45 * 60000;
  live.setValue(0, 0, 'kg', '50'); live.setValue(0, 0, 'reps', '8'); live.setValue(0, 0, 'rir', '1');
  live.toggleDone(0, 0);
  live.setValue(0, 1, 'kg', '50'); live.setValue(0, 1, 'reps', '8');   // não marcada: não entra
  live.setValue(1, 0, 'kg', '20'); live.setValue(1, 0, 'reps', '10');
  live.toggleDone(1, 0);

  const r = workout.finishSession();
  assert.ok(!r.error);
  assert.equal(r.raw.min, 45);
  assert.equal(r.raw.kcal, Math.round(3.5 * 80 * 45 / 60));
  assert.deepEqual(r.raw.ex.map(x => x.sets.length), [1, 1]);
  assert.equal(r.raw.ex[0].sets[0].rir, 1);
  assert.deepEqual(r.prs, [['Supino reto', 50, 10]]);
  assert.equal(r.perExerciseKcal.length, 2);
  assert.ok(Math.abs(r.perExerciseKcal.reduce((a, b) => a + b, 0) - r.raw.kcal) <= 2, 'soma ≈ total');
  assert.equal(r.volume, 50 * 8 + 20 * 10);
  const st2 = raw();
  assert.equal(st2.log.length, 2);
  assert.deepEqual(st2.plan, [], 'plano some ao concluir');
  assert.equal(st2.hc['Supino reto'].length, 2);
  assert.equal(st2.ult['Supino reto'][0].kg, 50);
  assert.equal(workout.getActiveSession(), null);
});

test('Concluir sem nenhuma série feita: erro e nada é gravado', () => {
  const st = baseState({ plan: [{ n: 'Rosca direta', sets: 2 }] });
  const { workout, raw } = makeApp(st);
  workout.startSession();
  const r = workout.finishSession();
  assert.match(r.error, /série concluída/);
  assert.equal(raw().log.length, 0);
  assert.ok(workout.getActiveSession(), 'treino segue em andamento');
});

test('Concluir: soma o treino no diário do Fit Systekna só se sync estiver ligado', () => {
  const fs = JSON.stringify({ pesos: [{ d: '2026-11-01', kg: 70 }], treinos: [] });
  const on = makeApp(baseState({ plan: [{ n: 'Rosca direta', sets: 1 }] }), { 'fit-systekna-v1': fs });
  on.workout.startSession().toggleDone(0, 0);
  on.workout.finishSession();
  assert.equal(JSON.parse(on.mem.get('fit-systekna-v1')).treinos.length, 1);

  const off = makeApp(baseState({ plan: [{ n: 'Rosca direta', sets: 1 }], sync: false }), { 'fit-systekna-v1': fs });
  off.workout.startSession().toggleDone(0, 0);
  off.workout.finishSession();
  assert.equal(JSON.parse(off.mem.get('fit-systekna-v1')).treinos.length, 0);
});

test('hc: formato canônico é lista por dia; formato antigo (objeto) é lido e reconstruído do histórico', () => {
  const log = [
    realWorkout({ id: 'a', t: day(5), ex: [{ n: 'Rosca direta', m: 'biceps-braquial', sets: [{ kg: 20, reps: 10 }] }] }),
    realWorkout({ id: 'b', t: day(1), ex: [{ n: 'Rosca direta', m: 'biceps-braquial', sets: [{ kg: 22.5, reps: 10 }, { kg: 22.5, reps: 8 }] }] })
  ];
  const { hc } = HistoricalRecordsModel.compute(log);
  assert.equal(hc['Rosca direta'].length, 2);
  assert.equal(hc['Rosca direta'][1].pr, 1);
  assert.equal(hc['Rosca direta'][0].pr, 0);
  assert.equal(hc['Rosca direta'][1].vol, 22.5 * 10 + 22.5 * 8);

  const legacy = { 'Rosca direta': { kg: 22.5, reps: 10, e: 30, d: '2026-11-24', t: 1 } };
  assert.equal(HistoricalRecordsModel.isCanonical(legacy), false);
  assert.deepEqual(HistoricalRecordsModel.normalize(legacy, log), hc);
  assert.equal(HistoricalRecordsModel.normalize(hc, []), hc, 'canônico passa direto');

  // o adapter também converte ao carregar
  const { storage } = makeApp({ ...baseState(), log, hc: legacy });
  const loaded = storage.loadState();
  assert.ok(Array.isArray(loaded.hc['Rosca direta']));
});

test('LiveWorkout.fromPlan aceita plano antigo com sets em lista', () => {
  const live = LiveWorkout.fromPlan([{ n: 'X', sets: [{}, {}] }], { lookup: () => undefined, ult: {}, prog: { on: false }, restOf: () => 60 });
  assert.equal(live.exercises[0].sets.length, 2);
  assert.equal(live.exercises[0].rest, 60);
});
