// @ts-nocheck
/**
 * Política do treino de exemplo (3 treinos fictícios do primeiro acesso).
 *
 * Regra: o exemplo some quando o primeiro treino real é gravado (ou por "Limpar exemplo"),
 * mas NUNCA leva treino real junto. Estados antigos podem ter `sample: true` misturando
 * exemplo e treinos reais; por isso o exemplo é identificado pelo que ele tem de único:
 * id fixo (s1, s2, s3), nenhuma duração/caloria registrada e o primeiro exercício conhecido.
 * Na dúvida, o treino é preservado.
 */
export class SampleDataPolicy {
    /** id do treino de exemplo -> primeiro exercício que ele traz */
    static SAMPLE_SIGNATURE = {
        s1: 'Supino reto',
        s2: 'Puxada frontal',
        s3: 'Leg press 45°'
    };
    static isSampleWorkout(w) {
        if (!w || typeof w !== 'object')
            return false;
        const first = SampleDataPolicy.SAMPLE_SIGNATURE[w.id];
        if (!first)
            return false;
        // Treino real gravado pelo app sempre tem duração; o exemplo nunca teve.
        if (Number(w.min) > 0 || Number(w.kcal) > 0)
            return false;
        const ex = Array.isArray(w.ex) ? w.ex : [];
        return ex.length > 0 && ex[0] && ex[0].n === first;
    }
    /** Remove só o exemplo do estado e desliga o aviso. Devolve quantos treinos de exemplo saíram. */
    static clear(state) {
        const log = Array.isArray(state.log) ? state.log : [];
        const kept = log.filter(w => !SampleDataPolicy.isSampleWorkout(w));
        const removed = log.length - kept.length;
        state.log = kept;
        state.sample = false;
        return removed;
    }
    /** Chamada ao gravar um treino real: só age se o estado ainda está marcado como exemplo. */
    static clearIfSample(state) {
        if (!state.sample)
            return 0;
        return SampleDataPolicy.clear(state);
    }
}
