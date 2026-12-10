// @ts-nocheck
import { MuscleRecoveryModel } from '../../domain/models/MuscleRecoveryModel.js';
import { FormatUtils } from '../../domain/utils/FormatUtils.js';
/**
 * MuscleFigureRenderer - imagem do músculo (fotos da pasta data) e selo de status.
 * O corpo inteiro (mapa colorido por status) fica em BodyMapRenderer.
 */
export class MuscleFigureRenderer {
    /** Imagem do músculo (foto própria ou ícone regional) para cards e detalhe */
    static renderMuscleImage(muscle, { size = 'card' } = {}) {
        const src = MuscleRecoveryModel.getMuscleImage(muscle);
        if (!src)
            return '';
        const own = !!MuscleRecoveryModel.getMuscleIconPath(muscle.id);
        const alt = own ? muscle.n : `${muscle.n} (ícone da região: ${muscle.r})`;
        return `<img class="mfig mfig-${size}" src="${src}" alt="${FormatUtils.escapeHtml(alt)}" width="600" height="600" loading="lazy" decoding="async">`;
    }
    /** Bolinha colorida com o ícone do status (check, ampulheta, lua, traço) */
    static statusBadge(key) {
        return `<span class="sti k-${key}" aria-hidden="true">${MuscleRecoveryModel.getStatusIconSvg(key)}</span>`;
    }
    /** Texto curto do selo do cartão: "24 h", "Sem registro", "Pronto", "Descanso", "Quase" */
    static statusPillText(st) {
        if (st.key === 'new')
            return 'Sem registro';
        if (st.key === 'ok')
            return 'Pronto';
        if (st.remainingHours)
            return `${st.remainingHours} h`;
        return st.key === 'bad' ? 'Descanso' : 'Quase';
    }
}
