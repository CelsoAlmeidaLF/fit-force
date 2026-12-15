// @ts-nocheck
import { FormatUtils } from '../utils/FormatUtils.js';
/**
 * Busca de exercícios: sem acento e sem diferenciar maiúsculas, por nome, músculo e grupo.
 * Sem limite artificial de resultados (o catálogo inteiro precisa ser alcançável).
 */
export class ExerciseSearchModel {
    /**
     * @param {Array<{name:string, group?:string, primaryMuscleId?:string}>} exercises
     * @param {string} query
     * @param {(muscleId:string)=>string} muscleNameOf
     */
    static filter(exercises, query, muscleNameOf = () => '') {
        const q = FormatUtils.normalizeText(String(query || '').trim());
        if (!q)
            return exercises;
        return exercises.filter(e => FormatUtils.normalizeText(`${e.name} ${muscleNameOf(e.primaryMuscleId) || ''} ${e.group || ''}`).includes(q));
    }
}
