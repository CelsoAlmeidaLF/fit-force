// @ts-nocheck
import { OneRepMaxModel } from '../../domain/models/OneRepMaxModel.js';
import { HistoricalRecordsModel } from '../../domain/models/HistoricalRecordsModel.js';
import { CsvExporterAdapter } from '../../infrastructure/export/CsvExporterAdapter.js';
import { MUSCLE_BY_ID } from '../../domain/catalogs/MuscleCatalog.js';
import { FormatUtils } from '../../domain/utils/FormatUtils.js';
export const HISTORY_CSV_HEADER = [
    'Data', 'Hora', 'Treino (id)', 'Exercício', 'Grupo', 'Músculo principal', 'Série',
    'Carga (kg)', 'Repetições', 'RIR', 'Volume (kg)', '1RM estimado (kg)',
    'Duração do treino (min)', 'MET do treino', 'Calorias do treino (kcal)', 'Calorias estimadas da série (kcal)'
];
/**
 * Exportação do histórico em CSV: uma linha por SÉRIE (data, exercício, carga, repetições, RIR,
 * volume, 1RM, duração, MET e calorias). Formato do Fit Força v1.6.
 */
export class HistoryExportService {
    constructor(storageAdapter, exerciseService, workoutService) {
        this._storage = storageAdapter;
        this._exerciseService = exerciseService;
        this._workoutService = workoutService;
    }
    buildRows() {
        const state = this._storage.loadState();
        const map = this._exerciseService.getExercisesMap();
        const n = CsvExporterAdapter.formatNumber;
        const rows = [HISTORY_CSV_HEADER];
        [...(state.log || [])].sort((a, b) => a.t - b.t).forEach(w => {
            const when = new Date(w.t);
            const dateBr = FormatUtils.formatDateBr(HistoricalRecordsModel.isoDay(w.t));
            const time = when.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            const perExercise = this._workoutService.kcalPerExercise(w, state);
            (w.ex || []).forEach((x, xi) => {
                const e = map[x.n];
                const sets = x.sets || [];
                sets.forEach((s, j) => {
                    const kg = Number(s.kg) || 0;
                    const reps = Number(s.reps) || 0;
                    rows.push([
                        dateBr,
                        time,
                        w.id,
                        x.n,
                        e ? e.group : '',
                        (MUSCLE_BY_ID[x.m] || {}).n || '',
                        j + 1,
                        n(kg, 2),
                        n(reps, 0),
                        s.rir ?? '',
                        n(kg * reps, 1),
                        n(OneRepMaxModel.estimate1RM(kg, reps), 1),
                        w.min || '',
                        w.min ? n(w.met || state.met || 3.5, 1) : '',
                        w.kcal || '',
                        perExercise[xi] ? n(perExercise[xi] / sets.length, 1) : ''
                    ]);
                });
            });
        });
        return rows;
    }
    buildBlob() {
        return CsvExporterAdapter.createCsvBlob(this.buildRows());
    }
}
