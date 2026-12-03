import { Icons } from './Icons.js';
import { FormatUtils } from '../../domain/utils/FormatUtils.js';
import { ExerciseSearchModel } from '../../domain/models/ExerciseSearchModel.js';

/**
 * Campo de busca de exercício com lista suspensa (usa a busca do domínio: sem limite de resultados
 * escondidos por acento/caixa). Escolher um item chama onPick(nome).
 */
export class ExercisePicker {
  static mount(box, { exercises, muscleNameOf, onPick, placeholder = 'Adicionar exercício…' }) {
    box.innerHTML = `<div class="pk">${Icons.get('search', 20)}<input class="pkq" type="text" placeholder="${FormatUtils.escapeHtml(placeholder)}" autocomplete="off" aria-label="Buscar exercício" style="padding-left:40px"><div class="pkl" hidden></div></div>`;
    const input = box.querySelector('input');
    const list = box.querySelector('.pkl');
    const esc = FormatUtils.escapeHtml;

    const draw = () => {
      const found = ExerciseSearchModel.filter(exercises, input.value, muscleNameOf);
      list.innerHTML = found.length
        ? found.map(o => `<div class="pko" data-pk="${esc(o.name)}"><span>${esc(o.name)}</span><small>${esc(muscleNameOf(o.primaryMuscleId) || o.group || '')}</small></div>`).join('')
        : '<div class="pko">Nada encontrado</div>';
      list.hidden = false;
    };
    const pick = ev => {
      const o = ev.target.closest('[data-pk]');
      if (!o) return;
      ev.preventDefault();
      onPick(o.dataset.pk);
      input.value = '';
      list.hidden = true;
    };

    input.addEventListener('focus', draw);
    input.addEventListener('input', draw);
    input.addEventListener('blur', () => setTimeout(() => { list.hidden = true; }, 180));
    // pointerdown vence o blur do campo (toque/mouse); click cobre teclado e acionamento programático
    list.addEventListener('pointerdown', pick);
    list.addEventListener('click', ev => { if (ev.detail === 0) pick(ev); });
  }
}
