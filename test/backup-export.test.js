import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BackupService } from '../src/application/services/BackupService.js';
import { HistoryExportService, HISTORY_CSV_HEADER } from '../src/application/services/HistoryExportService.js';
import { SettingsViewController } from '../src/ui/controllers/SettingsViewController.js';
import { makeApp, realWorkout } from './helpers/fakes.js';
import { LocalStorageFitnessAdapter } from '../src/infrastructure/storage/LocalStorageFitnessAdapter.js';

const fixture = name => fs.readFileSync(new URL('./fixtures/' + name, import.meta.url), 'utf8');
const empty = (over = {}) => ({ ...new LocalStorageFitnessAdapter()._createDefaultState(), sample: false, log: [], peso: 80, ...over });

test('Backup: SettingsViewController e BackupService usam a mesma regra de segurança', () => {
  assert.deepEqual(SettingsViewController.SECURITY_FIELDS, BackupService.SECURITY_FIELDS);
});

test('Backup: arquivo gerado é o envelope {app,tipo,dados} e nunca leva PIN, biometria nem palavras', () => {
  const { storage } = makeApp(empty({ pin: 'H', pinLen: 6, bio: 'b', seedWords: ['a'], seedHash: 'S', lockEnabled: true, log: [realWorkout()] }));
  const env = new BackupService(storage).buildEnvelope(new Date('2026-11-25T10:00:00Z'));
  assert.equal(env.app, 'fit-forca');
  assert.equal(env.tipo, 'backup');
  assert.equal(env.versao, 1);
  assert.equal(env.gerado, '2026-11-25T10:00:00.000Z');
  for (const k of BackupService.SECURITY_FIELDS) assert.equal(k in env.dados, false, k);
  assert.equal(env.dados.log.length, 1);
  assert.equal(JSON.stringify(env).includes('"H"'), false);
});

test('Restaurar o backup em arquivo do Fit Força v1.6 (envelope): dados voltam, bloqueio local fica', () => {
  const local = empty({ pin: 'LOCAL', pinLen: 4, lockEnabled: true, seedHash: 'LH', bio: 'lb', log: [] });
  const { storage, raw } = makeApp(local);
  const r = new BackupService(storage).restoreFromText(fixture('bkp-forca-backup-file.json'));
  assert.deepEqual(r, { ok: true });
  const st = raw();
  const file = JSON.parse(fixture('bkp-forca-backup-file.json')).dados;
  assert.equal(st.log.length, file.log.length);
  assert.deepEqual(st.fichas, file.fichas);
  assert.deepEqual(st.exC, file.exC);
  assert.equal(st.met, file.met);
  assert.equal(st.peso, file.peso);
  assert.equal(st.pin, 'LOCAL');
  assert.equal(st.pinLen, 4);
  assert.equal(st.lockEnabled, true);
  assert.equal(st.seedHash, 'LH');
  assert.equal(st.bio, 'lb');
  assert.ok(Array.isArray(st.hc['Rosca direta']), 'hc em formato canônico');
});

test('Restaurar: arquivo com PIN dentro NÃO troca o PIN local; sem PIN local não cria PIN', () => {
  const evil = JSON.stringify({ app: 'fit-forca', tipo: 'backup', dados: { log: [], plan: [], pin: 'DO-ARQUIVO', lockEnabled: false, seedHash: 'X' } });
  const a = makeApp(empty({ pin: 'LOCAL', lockEnabled: true }));
  new BackupService(a.storage).restoreFromText(evil);
  assert.equal(a.raw().pin, 'LOCAL');
  assert.equal(a.raw().lockEnabled, true);
  const b = makeApp(empty());
  new BackupService(b.storage).restoreFromText(evil);
  assert.equal('pin' in b.raw(), false);
  assert.equal(b.raw().seedHash, undefined);
});

test('Restaurar também lê o estado cru (formato atual e do app antigo com hc em objeto)', () => {
  const log = [realWorkout()];
  const cru = JSON.stringify({ ...empty(), log, hc: { 'Rosca direta': { kg: 20, reps: 10, e: 26, d: '2026-11-20', t: 1 } }, ult: {} });
  const { storage, raw } = makeApp(empty());
  assert.deepEqual(new BackupService(storage).restoreFromText(cru), { ok: true });
  assert.ok(Array.isArray(raw().hc['Rosca direta']));
  assert.equal(raw().ult['Rosca direta'][0].kg, 20);
});

test('Restaurar: lê o estado inteiro gerado pelo v1.6 (hc em lista por dia) sem perda', () => {
  const state = JSON.parse(fixture('bkp-forca-state.json'));
  const { storage, raw } = makeApp(empty());
  assert.deepEqual(new BackupService(storage).restoreFromText(JSON.stringify(state)), { ok: true });
  const st = raw();
  assert.equal(st.log.length, state.log.length);
  assert.equal(st.plan.length, state.plan.length);
  assert.deepEqual(st.fichas, state.fichas);
  assert.deepEqual(st.restEx, state.restEx);
  assert.deepEqual(st.recH, state.recH);
  assert.deepEqual(st.stO, state.stO);
  assert.deepEqual(st.exO, state.exO);
  // o app lê os dois formatos de hc e escreve o canônico (lista por dia), como o v1.6
  assert.deepEqual(Object.keys(st.hc).sort(), Object.keys(state.hc).sort());
  assert.ok(Array.isArray(st.hc['Rosca direta']));
});

test('Restaurar: arquivo de fichas, JSON quebrado e JSON sem treinos são recusados sem tocar nos dados', () => {
  const { storage, raw } = makeApp(empty({ log: [realWorkout()] }));
  const svc = new BackupService(storage);
  assert.deepEqual(svc.restoreFromText(JSON.stringify({ app: 'fit-forca', tipo: 'fichas', fichas: [] })), { kind: 'fichas' });
  assert.match(svc.restoreFromText('{nao é json').error, /inválido/);
  assert.match(svc.restoreFromText('[]').error, /inválido/);
  assert.match(svc.restoreFromText('{"foo":1}').error, /inválido/);
  assert.match(svc.restoreFromText('null').error, /inválido/);
  assert.equal(raw().log.length, 1);
});

test('Backup ida e volta: salvar e restaurar em outro aparelho mantém treinos, fichas e ajustes', () => {
  const src = makeApp(empty({ log: [realWorkout()], fichas: [{ id: 'f', nome: 'A', itens: [{ n: 'X', sets: 3 }] }], restEx: { 'Supino reto': 120 }, noteEx: { 'Supino reto': 'nota' } }));
  const file = JSON.stringify(new BackupService(src.storage).buildEnvelope());
  const dst = makeApp(empty({ pin: 'P' }));
  assert.deepEqual(new BackupService(dst.storage).restoreFromText(file), { ok: true });
  const st = dst.raw();
  assert.equal(st.log[0].id, 'real1');
  assert.deepEqual(st.restEx, { 'Supino reto': 120 });
  assert.equal(st.noteEx['Supino reto'], 'nota');
  assert.equal(st.fichas[0].nome, 'A');
  assert.equal(st.pin, 'P');
});

test('CSV do histórico: cabeçalho do v1.6 e uma linha por série com sets/reps/kcal', () => {
  const log = [
    { id: 'w1', t: new Date(2026, 10, 24, 18, 30).getTime(), min: 60, met: 3.5, kcal: 280,
      ex: [
        { n: 'Supino reto', m: 'peitoral-maior', sec: [], sets: [{ kg: 40, reps: 10, rir: 2 }, { kg: 42.5, reps: 8 }] },
        { n: 'Rosca direta', m: 'biceps-braquial', sec: [], sets: [{ kg: 20, reps: 12 }] }
      ] }
  ];
  const { storage, exercises, workout } = makeApp(empty({ log }));
  const rows = new HistoryExportService(storage, exercises, workout).buildRows();
  assert.deepEqual(rows[0], HISTORY_CSV_HEADER);
  assert.equal(rows.length, 1 + 3, 'uma linha por série');
  const r = rows[1];
  assert.equal(r[0], '24/11/2026');
  assert.equal(r[2], 'w1');
  assert.equal(r[3], 'Supino reto');
  assert.equal(r[4], 'Peito');
  assert.equal(r[5], 'Peitoral Maior');
  assert.equal(r[6], 1);
  assert.equal(r[7], '40');
  assert.equal(r[8], '10');
  assert.equal(r[9], 2);
  assert.equal(r[10], '400');
  assert.equal(r[11], '53,3');
  assert.equal(r[12], 60);
  assert.equal(r[13], '3,5');
  assert.equal(r[14], 280);
  assert.ok(Number(String(r[15]).replace(',', '.')) > 0, 'kcal estimada da série');
  const kcalSeries = rows.slice(1).reduce((a, x) => a + Number(String(x[15]).replace(',', '.')), 0);
  assert.ok(Math.abs(kcalSeries - 280) <= 1.5, 'soma das séries ≈ kcal do treino: ' + kcalSeries);
  assert.equal(rows[2][9], '', 'sem RIR fica vazio');
});

test('CSV: treino sem duração deixa duração/MET/kcal vazios; blob é UTF-8 com BOM e separador ;', async () => {
  const { storage, exercises, workout } = makeApp(empty({ log: [{ id: 'w2', t: 1700000000000, ex: [{ n: 'Exercício; com "aspas"', m: null, sets: [{ kg: 0, reps: 10 }] }] }] }));
  const svc = new HistoryExportService(storage, exercises, workout);
  const rows = svc.buildRows();
  assert.deepEqual([rows[1][12], rows[1][13], rows[1][14], rows[1][15]], ['', '', '', '']);
  const blob = svc.buildBlob();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [0xEF, 0xBB, 0xBF], 'BOM UTF-8 para o Excel');
  const text = await blob.text();
  assert.ok(text.includes('"Exercício; com ""aspas"""'));
  assert.equal(text.split('\r\n').length, 2);
});

test('CSV: histórico do v1.6 (fixture) exporta sem falhar e com todas as séries', () => {
  const state = JSON.parse(fixture('bkp-forca-state.json'));
  const { storage, exercises, workout } = makeApp(state);
  const rows = new HistoryExportService(storage, exercises, workout).buildRows();
  const nSets = state.log.reduce((a, w) => a + w.ex.reduce((b, x) => b + x.sets.length, 0), 0);
  assert.equal(rows.length - 1, nSets);
});
