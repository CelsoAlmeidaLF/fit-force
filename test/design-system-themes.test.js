import test from 'node:test';
import assert from 'node:assert/strict';
import { ThemeManager } from '../src/ui/components/ThemeManager.js';
import { DesignSystemThemeCatalog } from '../src/domain/models/DesignSystemThemeCatalog.js';
import { TrainingSettingsSection } from '../src/ui/controllers/settings/TrainingSettingsSection.js';

test('ThemeManager (Fit Força) persiste e aplica os 11 Design Systems em modo claro e escuro', () => {
  const state = { mode: 'dark' };
  const fakeStorage = {
    loadState: () => state,
    saveState: next => Object.assign(state, next)
  };

  const prevDoc = globalThis.document;
  const meta = { content: '' };
  const stops = [
    { c: '', setAttribute(k, v) { if (k === 'stop-color') this.c = v; } },
    { c: '', setAttribute(k, v) { if (k === 'stop-color') this.c = v; } }
  ];
  globalThis.document = {
    documentElement: { dataset: {} },
    querySelector: sel => (sel === 'meta[name=theme-color]' ? meta : null),
    querySelectorAll: sel => (sel === '#gRing stop' ? stops : [])
  };

  try {
    const tm = new ThemeManager(fakeStorage);
    assert.equal(tm.dsTheme, '00-original');

    const chosen = tm.setDesignTheme('03-iron-hypertrophy');
    assert.equal(chosen.id, '03-iron-hypertrophy');
    assert.equal(state.dsTheme, '03-iron-hypertrophy');
    assert.equal(globalThis.document.documentElement.dataset.dsTheme, '03-iron-hypertrophy');
    assert.equal(globalThis.document.documentElement.dataset.mode, 'dark');
    assert.equal(meta.content, '#0B1018');
    assert.equal(stops[1].c, '#5CA3FF');

    tm.set('light');
    assert.equal(globalThis.document.documentElement.dataset.mode, 'light');
    assert.equal(meta.content, '#F3F6FB');
    assert.equal(stops[1].c, '#185ADB');
  } finally {
    globalThis.document = prevDoc;
  }
});

test('TrainingSettingsSection renderiza seletor com todos os 11 temas na seção Aparência', () => {
  const html = TrainingSettingsSection.renderMarkup({
    state: { peso: 82, rest: 90, met: 5.0, prog: { on: true, inc: 2.5 } },
    crossWeight: null,
    themeMode: 'dark',
    dsTheme: '10-spectrum-aero-stk',
    resolvedMode: 'dark'
  });

  for (const t of DesignSystemThemeCatalog.THEMES) {
    assert.ok(html.includes(`data-ds-pick="${t.id}"`), `Tema ausente na UI: ${t.id}`);
  }
  assert.ok(html.includes('10 · Spectrum Emerald'));
});
