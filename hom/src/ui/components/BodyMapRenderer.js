import { BODY_MAP, BODY_W, BODY_H } from '../../domain/catalogs/BodyMap.js';
import { Icons } from './Icons.js';
import { FormatUtils } from '../../domain/utils/FormatUtils.js';

const BADGE_COLOR = { ok: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--bad)' };
const ICON_NAME = { ok: 'check', warn: 'hourglass', bad: 'moon' };

/**
 * Corpo inteiro do Fit Força original: imagem claro/escuro, regiões clicáveis coloridas pelo status
 * (verde/âmbar/vermelho) e selo com ícone em cada região marcada.
 */
export class BodyMapRenderer {
  static _images(B) {
    return `<image class="lt" href="${B.img.light}" width="${BODY_W}" height="${BODY_H}"/><image class="dk" href="${B.img.dark}" width="${BODY_W}" height="${BODY_H}"/>`;
  }

  /** @param {'front'|'back'} view  @param {object} regionStatus regiao -> ok|warn|bad|new */
  static render(view, regionStatus = {}) {
    const B = BODY_MAP[view] || BODY_MAP.front;
    const label = view === 'back' ? 'posterior' : 'frontal';
    const paths = B.m.map(r => {
      const k = regionStatus[r.id];
      return `<path data-reg="${r.id}" d="${r.d}" transform="translate(${r.t[0]} ${r.t[1]})" class="${k && k !== 'new' ? 's-' + k : ''}" tabindex="0" role="button" aria-label="${FormatUtils.escapeHtml(r.pt)}: ver músculos"><title>${FormatUtils.escapeHtml(r.pt)}</title></path>`;
    }).join('');
    const badges = B.m.filter(r => regionStatus[r.id] && regionStatus[r.id] !== 'new').map(r => {
      const k = regionStatus[r.id];
      return `<g class="bdg" aria-hidden="true"><circle cx="${r.a[0]}" cy="${r.a[1]}" r="11" fill="${BADGE_COLOR[k]}"/><svg x="${r.a[0] - 8}" y="${r.a[1] - 8}" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${Icons.path(ICON_NAME[k])}</svg></g>`;
    }).join('');
    return `<svg viewBox="0 0 ${BODY_W} ${BODY_H}" role="img" aria-label="Prontidão muscular, vista ${label}">${this._images(B)}${paths}${badges}</svg>`;
  }

  /** Miniatura de uma região destacada (sem interação) */
  static mini(view, regionIds) {
    const B = BODY_MAP[view] || BODY_MAP.front;
    return `<div class="body"><svg viewBox="0 0 ${BODY_W} ${BODY_H}" aria-hidden="true">${this._images(B)}${B.m.filter(r => regionIds.includes(r.id)).map(r => `<path d="${r.d}" transform="translate(${r.t[0]} ${r.t[1]})" class="hl"/>`).join('')}</svg></div>`;
  }

}
