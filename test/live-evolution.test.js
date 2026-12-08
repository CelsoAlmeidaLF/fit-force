import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveWorkout, SET_TYPES } from '../src/domain/entities/LiveWorkout.js';
import { WeeklySummaryModel } from '../src/domain/models/WeeklySummaryModel.js';
import { BodyMapRenderer } from '../src/ui/components/BodyMapRenderer.js';
import { RestTimerService } from '../src/application/services/RestTimerService.js';
import { MUSCLE_CATALOG } from '../src/domain/catalogs/MuscleCatalog.js';

test('LiveWorkout: cicla tipos de série S -> W -> D -> F -> S e persiste apenas tipos != S no histórico', () => {
  assert.deepEqual(SET_TYPES, ['S', 'W', 'D', 'F']);
  const live = LiveWorkout.fromPlan([{ n: 'Supino reto', sets: 3 }], {
    lookup: () => ({
      primaryMuscleId: 'peito_med',
      secondaryMuscleIds: ['triceps_lat'],
      defaultSeriesRaw: '3x10',
      parseDefaultSeries: () => ({ setsCount: 3, reps: 10, unit: 'reps', isBodyweight: false })
    })
  });

  assert.equal(live.exercises[0].sets[0].type, 'S');
  assert.equal(live.cycleSetType(0, 0), 'W');
  assert.equal(live.cycleSetType(0, 0), 'D');
  assert.equal(live.cycleSetType(0, 0), 'F');
  assert.equal(live.cycleSetType(0, 0), 'S');

  live.setType(0, 0, 'W');
  live.setType(0, 1, 'D');
  live.setType(0, 2, 'F');
  live.setValue(0, 0, 'kg', '40');
  live.setValue(0, 1, 'kg', '80');
  live.setValue(0, 2, 'kg', '80');
  live.toggleDone(0, 0);
  live.toggleDone(0, 1);
  live.toggleDone(0, 2);

  const completed = live.completedExercises();
  assert.equal(completed.length, 1);
  assert.equal(completed[0].sets[0].type, 'W');
  assert.equal(completed[0].sets[1].type, 'D');
  assert.equal(completed[0].sets[2].type, 'F');
});

test('WeeklySummaryModel: exclui aquecimento W, conta 1.0 principal e 0.5 secundário e classifica faixa 10–20', () => {
  const now = Date.now();
  const log = [
    {
      t: now - 3600 * 1000,
      ex: [
        {
          n: 'Supino reto',
          m: 'peitoral-maior',
          sec: ['triceps-braquial-geral'],
          sets: [
            { kg: 40, reps: 12, type: 'W' },
            { kg: 80, reps: 10 },
            { kg: 80, reps: 10, type: 'S' },
            { kg: 70, reps: 12, type: 'D' },
            { kg: 80, reps: 8, type: 'F' }
          ]
        }
      ]
    },
    {
      t: now - 2 * 86400000,
      ex: [
        {
          n: 'Supino inclinado',
          m: 'peitoral-maior',
          sec: ['triceps-braquial-geral'],
          sets: Array.from({ length: 8 }, () => ({ kg: 70, reps: 10 }))
        }
      ]
    }
  ];

  const byMuscle = WeeklySummaryModel.setsByMuscle(log, MUSCLE_CATALOG, now);
  // 4 válidas (excluiu 1 W) + 8 válidas = 12 séries -> faixa ideal (10-20)
  assert.equal(byMuscle['peitoral-maior'].sets, 12);
  assert.equal(byMuscle['peitoral-maior'].band, 'ideal');
  // Secundário: 12 * 0.5 = 6 séries -> abaixo (<10)
  assert.equal(byMuscle['triceps-braquial-geral'].sets, 6);
  assert.equal(byMuscle['triceps-braquial-geral'].band, 'low');

  const byRegion = WeeklySummaryModel.setsByRegion(MUSCLE_CATALOG, byMuscle);
  assert.equal(byRegion.pectoralis.sets, 12);
  assert.equal(byRegion.pectoralis.band, 'ideal');

  const counts = WeeklySummaryModel.volumeCounts(MUSCLE_CATALOG, byMuscle);
  assert.ok(counts.ideal >= 1);
  assert.ok(counts.low >= 1);
  assert.equal(counts.ideal + counts.low + counts.high + counts.none, MUSCLE_CATALOG.length);
});

test('BodyMapRenderer.renderVolume: renderiza classes de faixa e selo numérico de séries válidas', () => {
  const svg = BodyMapRenderer.renderVolume('front', {
    pectoralis: { sets: 14, band: 'ideal' },
    biceps: { sets: 6, band: 'low' },
    quadriceps: { sets: 24, band: 'high' }
  });
  assert.ok(svg.includes('class="s-ok"'));
  assert.ok(svg.includes('class="s-warn"'));
  assert.ok(svg.includes('class="s-bad"'));
  assert.ok(svg.includes('>14</text>'));
  assert.ok(svg.includes('>6</text>'));
  assert.ok(svg.includes('>24</text>'));
});

test('RestTimerService: suporta -15s, +15s e skip() imediato', () => {
  let fakeNow = 1_000_000;
  const timer = new RestTimerService(90, {
    now: () => fakeNow,
    wakeLock: { acquire() {}, release() {} }
  });
  timer.start(60);
  assert.equal(timer.isRunning, true);
  assert.equal(timer.secondsLeft, 60);

  timer.addTime(15);
  assert.equal(timer.secondsLeft, 75);

  timer.addTime(-15);
  assert.equal(timer.secondsLeft, 60);

  timer.skip();
  assert.equal(timer.isRunning, false);
  assert.equal(timer.secondsLeft, 0);
});
