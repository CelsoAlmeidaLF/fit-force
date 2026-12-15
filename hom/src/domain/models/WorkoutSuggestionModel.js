// @ts-nocheck
import { SPLIT_SUGGESTIONS } from '../catalogs/ExerciseCatalog.js';
export const MAX_SUGGESTIONS = 5;
/**
 * "Treino sugerido para hoje": por grupo (push/pull/legs/core) sugere um exercício para cada músculo
 * pronto ou sem registro (até 5) e lista à parte os que ainda recuperam. Regra portada do app original.
 */
export class WorkoutSuggestionModel {
    /**
     * @param {string} group push|pull|legs|core
     * @param {{musclesById:object, exercises:object[], statusOf:(id:string)=>{key:string,label:string}, lastLoads:object}} ctx
     * @returns {{items:{muscle:object, exercise:object, status:object}[], recovering:{muscle:object, status:object}[]}}
     */
    static build(group, { musclesById, exercises, statusOf, lastLoads = {} }) {
        const ids = SPLIT_SUGGESTIONS[group] || [];
        const muscles = ids.map(id => musclesById[id]).filter(Boolean);
        const used = new Set();
        const items = [];
        muscles.forEach(m => {
            const st = statusOf(m.id);
            if (items.length >= MAX_SUGGESTIONS || !(st.key === 'ok' || st.key === 'new'))
                return;
            const cand = exercises.filter(e => e.primaryMuscleId === m.id && !used.has(e.name));
            const ex = cand.find(x => lastLoads[x.name])
                || cand.find(x => /^x\d+$/.test(x.id) && Number(x.id.slice(1)) < 46)
                || cand[0];
            if (ex) {
                used.add(ex.name);
                items.push({ muscle: m, exercise: ex, status: st });
            }
        });
        const recovering = muscles
            .filter(m => !items.some(x => x.muscle === m))
            .map(m => ({ muscle: m, status: statusOf(m.id) }))
            .filter(x => x.status.key === 'bad' || x.status.key === 'warn');
        return { items, recovering };
    }
}
