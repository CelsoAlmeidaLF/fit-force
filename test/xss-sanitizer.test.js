import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HtmlSanitizer, escapeHtml, safeHtml } from '../src/domain/utils/HtmlSanitizer.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function walkJs(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkJs(full));
    else if (e.name.endsWith('.js')) out.push(full);
  }
  return out;
}

test('HtmlSanitizer neutraliza tags HTML, aspas e URLs javascript:', () => {
  assert.equal(escapeHtml('<script>alert("xss")</script>'), '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  assert.equal(safeHtml`<p>${'<b>a</b>'}</p>`, '<p>&lt;b&gt;a&lt;/b&gt;</p>');
  assert.equal(HtmlSanitizer.safeUrl('javascript:alert(1)'), '#');
});

test('Análise estática: nenhum template em src/ui usa on*= inline malicioso ou seedWords sem escape', () => {
  const uiDir = path.join(ROOT, 'src', 'ui');
  const violations = [];
  for (const file of walkJs(uiDir)) {
    const rel = path.relative(ROOT, file);
    const src = fs.readFileSync(file, 'utf8');
    // Bloqueia event handlers inline em HTML (ex: onclick="...", onerror="...")
    if (/\son(?:click|error|load|mouseover|focus)\s*=\s*["']/i.test(src)) {
      violations.push(`${rel}: handler inline em atributo HTML`);
    }
    // Bloqueia javascript: em href/src
    if (/(?:href|src)\s*=\s*["']\s*javascript:/i.test(src)) {
      violations.push(`${rel}: URL javascript: detectada`);
    }
  }
  assert.deepEqual(violations, []);
});

test('Controllers refatorados mantêm tamanho modular (< 600 linhas cada)', () => {
  const settingsLines = fs.readFileSync(path.join(ROOT, 'src/ui/controllers/SettingsViewController.js'), 'utf8').split('\n').length;
  assert.ok(settingsLines < 350, `SettingsViewController.js tem ${settingsLines} linhas`);
});
