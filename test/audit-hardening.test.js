import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SecurityRecoveryService } from '../src/infrastructure/security/SecurityRecoveryService.js';
import { MUSCLE_CATALOG } from '../src/domain/catalogs/MuscleCatalog.js';
import { MUSCLE_CATEGORIES } from '../src/domain/catalogs/ExerciseCatalog.js';
import { CsvExporterAdapter } from '../src/infrastructure/export/CsvExporterAdapter.js';
import { HistoricalRecordsModel } from '../src/domain/models/HistoricalRecordsModel.js';
import { PlateCalculatorModel } from '../src/domain/models/PlateCalculatorModel.js';
import { WeeklySummaryModel } from '../src/domain/models/WeeklySummaryModel.js';
import { LocalStorageFitnessAdapter } from '../src/infrastructure/storage/LocalStorageFitnessAdapter.js';
import { IndexedDbVaultStore } from '../src/infrastructure/storage/IndexedDbVaultStore.js';
import '../src/infrastructure/security/stk-pkt-pii-sanitizer.js';
const PiiSanitizer = globalThis.SystekPiiSanitizer;

test('Auditoria Segurança: SecurityRecoveryService rejeita 12 palavras arbitrárias sem seedWords/seedHash', async () => {
  const wordlist = await SecurityRecoveryService.getWordlist();
  const fake12 = Array.from({ length: 12 }, () => wordlist[0]).join(' ');
  const res = await SecurityRecoveryService.verifyRecoveryInput(fake12, undefined, undefined);
  assert.equal(res.ok, false);
});

test('Auditoria Segurança: CsvExporterAdapter neutraliza Formula Injection e PiiSanitizer oculta segredos', () => {
  assert.equal(CsvExporterAdapter.escapeCell('=CMD()'), "'=CMD()");
  assert.equal(CsvExporterAdapter.escapeCell('+1+1'), "'+1+1");
  assert.equal(CsvExporterAdapter.escapeCell('Supino reto'), 'Supino reto');

  const out = PiiSanitizer.sanitizeString('secret=abc999');
  assert.equal(out.includes('abc999'), false);
  assert.ok(out.includes('secret=[REDACTED]'));
});

test('Auditoria Bug Crítico: Todas as 6 categorias de MUSCLE_CATEGORIES casam com m.c em MUSCLE_CATALOG', () => {
  const cats = MUSCLE_CATEGORIES.slice(1);
  assert.equal(cats.length, 6);
  for (const [catKey] of cats) {
    const items = MUSCLE_CATALOG.filter(m => m.c === catKey);
    assert.ok(items.length > 0, `Categoria ${catKey} deve conter músculos via m.c`);
  }
});

test('Auditoria Segurança/Negócio: HistoricalRecordsModel imune a nomes de protótipo e valores negativos', () => {
  const log = [{
    id: 'w1',
    t: Date.now(),
    ex: [
      { n: 'constructor', m: 'peitoral-maior', sets: [{ kg: 50, reps: 10 }] },
      { n: 'Supino reto', m: 'peitoral-maior', sets: [{ kg: -10, reps: 10 }, { kg: 40, reps: 8 }] }
    ]
  }];
  const { hc, ult } = HistoricalRecordsModel.compute(log);
  assert.equal(hc['Supino reto'][0].kg, 40);
  assert.equal(ult['Supino reto'][0].kg, 0);
});

test('Auditoria Negócio: PlateCalculatorModel aceita barra 0 kg e WeeklySummaryModel considera músculos secundários', () => {
  const res = PlateCalculatorModel.calculatePlates(20, 0);
  assert.equal(res.perSideTotalKg, 10);
  assert.equal(res.achievedTotalKg, 20);

  const now = Date.now();
  const log = [{ id: 'w1', t: now - 1000, ex: [{ n: 'Supino', m: 'peitoral-maior', sec: ['triceps-braquial-geral'], sets: [{ kg: 50, reps: 10 }] }] }];
  const neglected = WeeklySummaryModel.neglectedByCategory(log, MUSCLE_CATALOG, MUSCLE_CATEGORIES.slice(1), now);
  const allNegIds = neglected.flatMap(g => g.list.map(m => m.id));
  assert.equal(allNegIds.includes('triceps-braquial-geral'), false, 'Músculo secundário treinado recentemente não deve constar como esquecido');
});

test('Auditoria Bug Crítico: wipeAllData limpa IndexedDB do Fit Força', async () => {
  const vault = new IndexedDbVaultStore();
  const adapter = new LocalStorageFitnessAdapter('test-force-wipe', 'test-smart-wipe', vault);
  const st = adapter.loadState();
  st.peso = 85;
  adapter.saveState(st);
  await adapter.flushVault();
  assert.equal((await vault.loadRecord('test-force-wipe')).found, true);

  await adapter.wipeAllData();
  assert.equal((await vault.loadRecord('test-force-wipe')).found, false);
});
