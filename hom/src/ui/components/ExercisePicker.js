// @ts-nocheck
import { Icons } from './Icons.js';
import { escapeHtml } from '../../domain/utils/HtmlSanitizer.js';
import { ExerciseSearchModel } from '../../domain/models/ExerciseSearchModel.js';
/**
 * Campo de busca e navegação de exercícios com lista suspensa totalmente navegável:
 * - Sem corte artificial de resultados (exibe todo o catálogo filtrado).
 * - Rolagem livre em touch e mouse/scrollbar (seleção ocorre no `click`, nunca em `pointerdown`).
 * - Fecha apenas ao clicar fora do componente ou pressionar Escape (nunca ao arrastar a barra de rolagem).
 * - Navegação por teclado: ArrowDown, ArrowUp, Enter e Escape.
 */
export class ExercisePicker {
    static mount(box, { exercises, getExercises = null, muscleNameOf, onPick, onCreateNew = null, inputId = '', label = '', placeholder = 'Buscar exercício ou músculo…' }) {
        const idAttr = inputId ? ` id="${escapeHtml(inputId)}"` : '';
        const listId = inputId ? `${escapeHtml(inputId)}l` : '';
        const listIdAttr = listId ? ` id="${listId}"` : '';
        box.innerHTML = `
      <div class="f">
        ${label ? `<label${inputId ? ` for="${escapeHtml(inputId)}"` : ''}>${escapeHtml(label)}</label>` : ''}
        <div class="pk">
          ${Icons.get('search', 20)}
          <input class="pkq"${idAttr} type="text" role="combobox" aria-expanded="false"${listId ? ` aria-controls="${listId}"` : ''} placeholder="${escapeHtml(placeholder)}" autocomplete="off" aria-label="${escapeHtml(label || placeholder)}">
          <button type="button" class="pk-clr" aria-label="Limpar busca" hidden>${Icons.close(16)}</button>
          <div class="pkl"${listIdAttr} role="listbox" hidden></div>
        </div>
      </div>`;
        const pkWrap = box.querySelector('.pk');
        const input = box.querySelector('.pkq');
        const clearBtn = box.querySelector('.pk-clr');
        const list = box.querySelector('.pkl');
        let activeIdx = -1;
        let currentItems = [];
        const resolveList = () => (typeof getExercises === 'function' ? getExercises() : exercises) || [];
        const setActive = idx => {
            const opts = [...list.querySelectorAll('.pko[data-pk]')];
            opts.forEach((el, i) => {
                const on = i === idx;
                el.classList.toggle('active', on);
                el.setAttribute('aria-selected', String(on));
            });
            activeIdx = idx;
            if (idx >= 0 && opts[idx] && typeof opts[idx].scrollIntoView === 'function') {
                opts[idx].scrollIntoView({ block: 'nearest' });
            }
        };
        const hide = () => {
            list.hidden = true;
            activeIdx = -1;
            input.setAttribute('aria-expanded', 'false');
        };
        const draw = () => {
            const query = input.value;
            if (clearBtn)
                clearBtn.hidden = !query;
            currentItems = ExerciseSearchModel.filter(resolveList(), query, muscleNameOf);
            const header = `<div class="pkg">${currentItems.length} exercício${currentItems.length === 1 ? '' : 's'} · role ou use ↑ ↓ para navegar</div>`;
            const rows = currentItems.length
                ? currentItems
                    .map(o => `<div class="pko" role="option" aria-selected="false" data-pk="${escapeHtml(o.name)}"><span>${escapeHtml(o.name)}</span><small>${escapeHtml(muscleNameOf(o.primaryMuscleId) || o.group || '')}</small></div>`)
                    .join('')
                : '<div class="pkg">Nenhum exercício encontrado.</div>';
            const createRow = onCreateNew
                ? `<div class="pko add" role="option" data-pk-new="1"><span>+ Cadastrar exercício${query.trim() ? `: "${escapeHtml(query.trim())}"` : ''}</span><small>Novo</small></div>`
                : '';
            list.innerHTML = header + rows + createRow;
            list.hidden = false;
            activeIdx = -1;
            input.setAttribute('aria-expanded', 'true');
        };
        const selectName = name => {
            onPick(name);
            input.value = '';
            if (clearBtn)
                clearBtn.hidden = true;
            hide();
        };
        input.addEventListener('focus', draw);
        input.addEventListener('click', () => {
            if (list.hidden)
                draw();
        });
        input.addEventListener('input', draw);
        input.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                hide();
                input.blur();
                return;
            }
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (list.hidden)
                    draw();
                if (currentItems.length)
                    setActive((activeIdx + 1) % currentItems.length);
                return;
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (list.hidden)
                    draw();
                if (currentItems.length)
                    setActive((activeIdx - 1 + currentItems.length) % currentItems.length);
                return;
            }
            if (e.key === 'Enter' && !list.hidden) {
                e.preventDefault();
                const target = activeIdx >= 0 ? currentItems[activeIdx] : currentItems[0];
                if (target)
                    selectName(target.name);
                else if (onCreateNew) {
                    const typed = input.value.trim();
                    hide();
                    onCreateNew(typed);
                }
            }
        });
        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                input.value = '';
                clearBtn.hidden = true;
                input.focus();
                draw();
            });
        }
        // Seleção no `click`: permite arrastar/rolar livremente no celular e usar a scrollbar no desktop
        list.addEventListener('click', e => {
            const addNew = e.target.closest('[data-pk-new]');
            if (addNew && onCreateNew) {
                const typed = input.value.trim();
                hide();
                onCreateNew(typed);
                return;
            }
            const o = e.target.closest('[data-pk]');
            if (!o)
                return;
            selectName(o.dataset.pk);
        });
        // Fecha apenas ao tocar/clicar fora do container do picker (mantém aberto ao rolar a lista)
        const onOutsidePointerDown = e => {
            if (!document.body.contains(box)) {
                document.removeEventListener('pointerdown', onOutsidePointerDown);
                return;
            }
            if (!list.hidden && !pkWrap.contains(e.target)) {
                hide();
            }
        };
        document.addEventListener('pointerdown', onOutsidePointerDown);
        return { refresh: () => { if (!list.hidden)
                draw(); }, hide };
    }
}
