import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ExerciseService } from '../src/application/services/ExerciseService.js';
import { FichaService } from '../src/application/services/FichaService.js';
import { PlanService } from '../src/application/services/PlanService.js';
import { LocalStorageFitnessAdapter } from '../src/infrastructure/storage/LocalStorageFitnessAdapter.js';
import { makeApp } from './helpers/fakes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const emptyState = () => ({ ...new LocalStorageFitnessAdapter()._createDefaultState(), sample: false, log: [] });

test('ExerciseService CRUD: cadastrar, editar (propagando renomeação), excluir e desfazer', () => {
  const app = makeApp(emptyState());
  const svc = new ExerciseService(app.storage);
  const plan = new PlanService(app.storage, svc);
  const fichas = new FichaService(app.storage);

  // Validações
  assert.match(svc.saveExercise(null, { nome: '   ' }).error, /nome/i);
  assert.match(svc.saveExercise(null, { nome: 'Supino reto' }).error, /Já existe/i);

  // Cadastrar exercício customizado
  const created = svc.saveExercise(null, {
    nome: 'Supino declinado articulado',
    m: 'peitoral-maior',
    sec: ['triceps-braquial-geral'],
    sr: '4 × 10',
    dica: 'Escápulas firmes no banco'
  });
  assert.equal(created.created, true);
  assert.equal(created.exercise.name, 'Supino declinado articulado');
  assert.equal(created.exercise.isCustom, true);

  // Adiciona no plano e cria ficha para testar propagação de renomeação
  plan.addExercise(created.exercise.name);
  const f = fichas.create({ nome: 'Peito Custom', itens: [{ n: created.exercise.name, sets: 4 }] });
  assert.ok(f.ficha);

  // Editar exercício (renomear e ajustar séries)
  const edited = svc.saveExercise(created.exercise.id, {
    nome: 'Supino declinado máquina',
    m: 'peitoral-maior',
    sr: '4 × 12',
    dica: 'Pausa de 1s embaixo'
  });
  assert.equal(edited.created, false);
  assert.equal(edited.exercise.name, 'Supino declinado máquina');
  assert.equal(app.raw().plan[0].n, 'Supino declinado máquina');
  assert.equal(fichas.getById(f.ficha.id).itens[0].n, 'Supino declinado máquina');

  // Excluir com snapshot e desfazer
  const snap = svc.removeWithSnapshot(created.exercise.id);
  assert.equal(snap.kind, 'custom');
  assert.equal(svc.getExerciseById(created.exercise.id), undefined);
  assert.equal(svc.restoreSnapshot(snap), true);
  assert.ok(svc.getExerciseById(created.exercise.id));

  // Excluir e desfazer exercício do catálogo base
  const baseEx = svc.getExerciseByName('Supino reto');
  const snapBase = svc.removeWithSnapshot(baseEx.id);
  assert.equal(snapBase.kind, 'base');
  assert.equal(svc.getExerciseById(baseEx.id), undefined);
  assert.equal(svc.restoreSnapshot(snapBase), true);
  assert.ok(svc.getExerciseById(baseEx.id));
});

test('FichaService CRUD: criar diretamente, editar nome/itens/séries, validar duplicata e excluir', () => {
  const app = makeApp(emptyState());
  const fichas = new FichaService(app.storage);

  assert.match(fichas.create({ nome: '', itens: [{ n: 'Supino reto', sets: 3 }] }).error, /nome/i);
  assert.match(fichas.create({ nome: 'Treino A', itens: [] }).error, /exercício/i);

  const c1 = fichas.create({
    nome: 'Treino A · Empurrar',
    itens: [
      { n: 'Supino reto', sets: 4 },
      { n: 'Tríceps na polia', sets: 99 } // deve clamp em 12
    ]
  });
  assert.ok(c1.ficha);
  assert.equal(c1.ficha.itens[1].sets, 12);

  // Duplicata ignorando acento/caixa
  assert.match(fichas.create({ nome: 'treino a · empurrar', itens: [{ n: 'Supino reto', sets: 3 }] }).error, /Já existe/i);

  const c2 = fichas.create({ nome: 'Treino B · Puxar', itens: [{ n: 'Puxada frontal', sets: 4 }] });
  assert.ok(c2.ficha);

  // Editar ficha existente
  const upd = fichas.update(c1.ficha.id, {
    nome: 'Treino A · Peito e Ombro',
    itens: [
      { n: 'Supino reto', sets: 5 },
      { n: 'Elevação lateral', sets: 3 }
    ]
  });
  assert.equal(upd.ficha.nome, 'Treino A · Peito e Ombro');
  assert.equal(upd.ficha.itens.length, 2);
  assert.equal(upd.ficha.itens[0].sets, 5);

  // Não permite renomear para o nome de outra ficha
  assert.match(fichas.update(c1.ficha.id, { nome: 'Treino B · Puxar', itens: [{ n: 'Supino reto', sets: 3 }] }).error, /outra ficha/i);

  // Excluir e restaurar
  const rm = fichas.remove(c1.ficha.id);
  assert.equal(fichas.getById(c1.ficha.id), null);
  assert.equal(fichas.restore(rm.ficha, rm.index), true);
  assert.ok(fichas.getById(c1.ficha.id));
});

test('ExercisePicker não bloqueia scroll com pointerdown na lista e não trunca resultados em 40', () => {
  const pickerSrc = fs.readFileSync(path.join(ROOT, 'src/ui/components/ExercisePicker.js'), 'utf8');
  const trainSrc = fs.readFileSync(path.join(ROOT, 'src/ui/controllers/TrainingViewController.js'), 'utf8');
  assert.ok(!/list\.addEventListener\(\s*['"]pointerdown['"]/.test(pickerSrc), 'ExercisePicker não deve selecionar no pointerdown (bloqueia scroll touch)');
  assert.ok(!/\.slice\(\s*0\s*,\s*40\s*\)/.test(trainSrc), 'TrainingViewController não deve truncar a busca de exercícios em 40 itens');
  assert.ok(pickerSrc.includes('ArrowDown') && pickerSrc.includes('ArrowUp'), 'ExercisePicker deve suportar navegação por teclado');
});

test('Tela Hoje e Treino › Hoje expõem uso direto de fichas de exercício', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const todaySrc = fs.readFileSync(path.join(ROOT, 'src/ui/controllers/TodayViewController.js'), 'utf8');
  const trainSrc = fs.readFileSync(path.join(ROOT, 'src/ui/controllers/TrainingViewController.js'), 'utf8');
  assert.ok(html.includes('id="hojeFichas"'), 'Tela Hoje deve conter #hojeFichas');
  assert.ok(html.includes('id="hojeFichaBar"'), 'Treino › Hoje deve conter #hojeFichaBar');
  assert.ok(todaySrc.includes('data-huse-ficha'), 'TodayViewController deve permitir usar ficha direto de Hoje');
  assert.ok(trainSrc.includes('data-quick-ficha'), 'TrainingViewController deve permitir usar ficha direto de Treino › Hoje');
});

test('PlanService.toggleExercise e LiveWorkout permitem desmarcar exercício e série marcada por engano', async () => {
  const { LiveWorkout } = await import('../src/domain/entities/LiveWorkout.js');
  const app = makeApp(emptyState());
  const svc = new ExerciseService(app.storage);
  const plan = new PlanService(app.storage, svc);

  // Marca e desmarca no plano (Hoje / Músculos / Exercícios)
  const r1 = plan.toggleExercise('Supino reto');
  assert.equal(r1.added, true);
  assert.equal(plan.getPlan().length, 1);

  const r2 = plan.toggleExercise('Supino reto');
  assert.equal(r2.removed, true);
  assert.equal(plan.getPlan().length, 0);

  // Marca, desmarca série individual, desmarca exercício inteiro e remove série extra no LiveWorkout
  const live = LiveWorkout.fromPlan([{ n: 'Supino reto', sets: 2 }], { lookup: n => svc.getExerciseByName(n) });
  assert.equal(live.toggleDone(0, 0), true);
  assert.equal(live.doneSets, 1);
  assert.equal(live.toggleDone(0, 0), false);
  assert.equal(live.doneSets, 0);

  live.toggleDone(0, 0);
  live.toggleDone(0, 1);
  assert.equal(live.doneSets, 2);
  assert.equal(live.uncheckExercise(0), true);
  assert.equal(live.doneSets, 0);
  assert.equal(live.completedExercises().length, 0);

  live.addSet(0);
  assert.equal(live.exercises[0].sets.length, 3);
  assert.equal(live.removeSet(0, 2), true);
  assert.equal(live.exercises[0].sets.length, 2);
});
