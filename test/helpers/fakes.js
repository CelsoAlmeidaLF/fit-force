import { LocalStorageFitnessAdapter } from '../../src/infrastructure/storage/LocalStorageFitnessAdapter.js';
import { ExerciseService } from '../../src/application/services/ExerciseService.js';
import { WorkoutService } from '../../src/application/services/WorkoutService.js';

/** localStorage em memória para testes de serviços (sem navegador). */
export function installFakeLocalStorage(initial = {}) {
  const mem = new Map(Object.entries(initial));
  globalThis.localStorage = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: k => { mem.delete(k); }
  };
  return mem;
}

/** Monta adapter + serviços reais sobre o localStorage em memória, com o estado dado já gravado. */
export function makeApp(state = null, extraLs = {}) {
  const mem = installFakeLocalStorage(extraLs);
  const storage = new LocalStorageFitnessAdapter();
  if (state) storage.saveState(state);
  const exercises = new ExerciseService(storage);
  const workout = new WorkoutService(storage, exercises);
  return { mem, storage, exercises, workout, raw: () => JSON.parse(mem.get('fit-forca-v1')) };
}

export const realWorkout = (over = {}) => ({
  id: 'real1', t: Date.UTC(2026, 10, 20, 12), min: 50, met: 3.5, kcal: 233,
  ex: [{ n: 'Rosca direta', m: 'biceps-braquial', sec: [], sets: [{ kg: 20, reps: 10 }] }], ...over
});
