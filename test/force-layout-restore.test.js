import test from 'node:test';
import assert from 'node:assert/strict';
import { BODY_MAP, BODY_W, BODY_H } from '../src/domain/catalogs/BodyMap.js';
import { MUSCLE_CATALOG, MUSCLE_BY_ID } from '../src/domain/catalogs/MuscleCatalog.js';
import { MUSCLE_CATEGORIES, PUSH_GROUPS, PULL_GROUPS } from '../src/domain/catalogs/ExerciseCatalog.js';
import { BodyReadinessModel } from '../src/domain/models/BodyReadinessModel.js';
import { WorkoutSuggestionModel } from '../src/domain/models/WorkoutSuggestionModel.js';
import { WeeklySummaryModel } from '../src/domain/models/WeeklySummaryModel.js';
import { FichaService } from '../src/application/services/FichaService.js';
import { MuscleReadinessService } from '../src/application/services/MuscleReadinessService.js';
import { PlanService } from '../src/application/services/PlanService.js';
import { LocalStorageFitnessAdapter } from '../src/infrastructure/storage/LocalStorageFitnessAdapter.js';
import { makeApp } from './helpers/fakes.js';
import fs from 'node:fs';

const empty = () => ({ ...new LocalStorageFitnessAdapter()._createDefaultState(), sample: false, log: [] });

test('Corpo original: 2 vistas, imagens claro/escuro existentes e regiões completas', () => {
  assert.equal(BODY_W, 361.156);
  assert.equal(BODY_H, 541.867);
  for (const v of ['front', 'back']) {
    for (const t of ['light', 'dark']) assert.ok(fs.existsSync(new URL('../' + BODY_MAP[v].img[t], import.meta.url)), BODY_MAP[v].img[t]);
    assert.ok(BODY_MAP[v].m.length >= 9);
    BODY_MAP[v].m.forEach(r => { assert.ok(r.d && r.t.length === 2 && r.a.length === 2 && r.pt); });
  }
});

test('Região recebe o pior status entre os músculos que a usam', () => {
  const cat = MUSCLE_CATALOG.filter(m => m.reg.includes('deltoids'));
  assert.ok(cat.length >= 2);
  const map = { [cat[0].id]: { key: 'ok' }, [cat[1].id]: { key: 'bad' } };
  assert.equal(BodyReadinessModel.regionStatus(MUSCLE_CATALOG, map).deltoids, 'bad');
  const c = BodyReadinessModel.counts(MUSCLE_CATALOG, map);
  assert.equal(c.ok + c.warn + c.bad + c.new, 41);
  assert.equal(BodyReadinessModel.viewOfRegion('upper_back'), 'back');
});

test('Sugestão: só músculos prontos/sem registro, até 5; recuperando vai para a lista à parte', () => {
  const { exercises } = makeApp(empty());
  const ex = exercises.getAllExercises();
  const statusOf = id => (id === 'peitoral-maior' ? { key: 'bad', label: 'Recuperando' } : { key: 'new', label: 'Sem registro' });
  const r = WorkoutSuggestionModel.build('push', { musclesById: MUSCLE_BY_ID, exercises: ex, statusOf, lastLoads: {} });
  assert.ok(r.items.length > 0 && r.items.length <= 5);
  assert.ok(!r.items.some(x => x.muscle.id === 'peitoral-maior'));
  assert.ok(r.recovering.some(x => x.muscle.id === 'peitoral-maior'));
  assert.equal(new Set(r.items.map(x => x.exercise.name)).size, r.items.length);
});

test('Resumo da semana: totais, tempo, top exercícios, 6 categorias e equilíbrio', () => {
  const now = Date.now();
  const log = [{ id: 'a', t: now - 1000, min: 65, kcal: 300, ex: [
    { n: 'Supino reto', m: 'peitoral-maior', sets: [{}, {}, {}] }, { n: 'Rosca direta', m: 'biceps-braquial', sets: [{}] }] },
  { id: 'old', t: now - 9 * 86400000, min: 60, kcal: 999, ex: [] }];
  const t = WeeklySummaryModel.totals(log, now);
  assert.deepEqual([t.kcal, t.min, t.count, t.timeText], [300, 65, 1, '1h05']);
  const top = WeeklySummaryModel.topExercises(log, () => [200, 100], now);
  assert.deepEqual(top.map(x => x.name), ['Supino reto', 'Rosca direta']);
  const cats = MUSCLE_CATEGORIES.slice(1);
  assert.equal(cats.length, 6);
  const s = WeeklySummaryModel.setsByCategory(log, MUSCLE_BY_ID, cats, PUSH_GROUPS, PULL_GROUPS, now);
  assert.equal(Object.keys(s.sets).length, 6);
  assert.equal(s.push, 3);
  assert.equal(s.pull, 1);
  assert.match(WeeklySummaryModel.balanceHint(3, 1), /Mais empurrar/);
  assert.match(WeeklySummaryModel.balanceHint(2, 2), /Equilibrado/);
  const n = WeeklySummaryModel.neglectedByCategory(log, MUSCLE_CATALOG, cats, now);
  assert.ok(n.length > 0);
});

test('Fichas: salvar do plano, validar, usar hoje (com desfazer) e excluir', () => {
  const st = empty();
  const a = makeApp(st);
  const plan = new PlanService(a.storage, a.exercises);
  const f = new FichaService(a.storage);
  assert.match(f.saveFromPlan('A').error, /pelo menos um exercício/);
  plan.addExercise('Supino reto');
  assert.match(f.saveFromPlan('  ').error, /nome/);
  const r = f.saveFromPlan('Treino A');
  assert.equal(r.ficha.itens[0].n, 'Supino reto');
  assert.match(f.saveFromPlan('treino a').error, /Já existe/);
  plan.clear();
  const u = f.useToday(r.ficha.id);
  assert.equal(a.raw().plan.length, 1);
  f.restorePlan(u.previous);
  assert.equal(a.raw().plan.length, 0);
  const rm = f.remove(r.ficha.id);
  assert.equal(f.list().length, 0);
  assert.ok(f.restore(rm.ficha, rm.index));
});

test('Ajuste manual de status: Pronto não expira por tempo; Recuperando respeita a duração', () => {
  const a = makeApp(empty());
  const svc = new MuscleReadinessService(a.storage, a.exercises);
  svc.setManualOverride('peitoral-maior', 'bad', 24);
  const o = a.raw().stO['peitoral-maior'];
  assert.equal(o.k, 'bad');
  assert.ok(o.ate > Date.now());
  svc.setManualOverride('peitoral-maior', 'ok', 48);
  assert.ok(!a.raw().stO['peitoral-maior'].ate);
  svc.setManualOverride('peitoral-maior', 'bad', 0);
  assert.ok(!a.raw().stO['peitoral-maior'].ate);
});
