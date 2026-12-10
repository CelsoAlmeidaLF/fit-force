// @ts-nocheck
/**
 * Ícones de interface: Lucide (ISC), servidos pela fachada global FinancIcons
 * (src/apoio/stk-pkt-financ-icons.js, carregada no index.html antes dos módulos).
 * Sempre SVG inline com stroke currentColor, nunca emoji nem fonte de ícones.
 * Nomes = nomes do Lucide (check, timer, search, plus, minus, x, dumbbell, zap, lightbulb, map-pin, ...).
 */
const F = () => globalThis.FinancIcons;
export const Icons = {
    /** <svg> Lucide pelo nome. `cls` opcional para posicionar/estilizar via CSS. */
    get: (name, size = 20, cls) => F()?.svg(name, { size, cls }) ?? '',
    plus: (size = 16) => Icons.get('plus', size),
    minus: (size = 16) => Icons.get('minus', size),
    close: (size = 20) => Icons.get('x', size),
    /** Selo "pronto" do status muscular (check, 18 px) */
    check: () => Icons.get('check', 18),
    /** Só os elementos internos (para aninhar dentro de um <svg viewBox="0 0 24 24" fill="none" stroke=...>, como o selo do mapa do corpo) */
    path: name => F()?.inner(name) ?? ''
};
