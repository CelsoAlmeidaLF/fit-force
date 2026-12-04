import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LocalStorageFitnessAdapter } from '../src/infrastructure/storage/LocalStorageFitnessAdapter.js';
import { IndexedDbVaultStore } from '../src/infrastructure/storage/IndexedDbVaultStore.js';
import { CrossAppSyncEnvelope } from '../src/infrastructure/storage/CrossAppSyncEnvelope.js';

test('Fit Força Storage: cofre AES-256-GCM em repouso e hidratação IndexedDB', async () => {
  const vault = new IndexedDbVaultStore();
  const adapter = new LocalStorageFitnessAdapter('test-forca-vault', 'test-smart', vault);
  const st = adapter.loadState();
  st.peso = 84.5;
  adapter.saveState(st);

  await adapter.enableVaultEncryption('senha-forte-2026');
  assert.equal(adapter.isVaultEncrypted(), true);

  // Nova instância simulando reload da página: encontra cofre trancado
  const adapter2 = new LocalStorageFitnessAdapter('test-forca-vault', 'test-smart', vault);
  const resLocked = await adapter2.hydrateFromIndexedDb();
  assert.equal(resLocked.locked, true);
  assert.equal(adapter2.isVaultLocked(), true);

  // Desbloqueio com senha correta recupera peso salvo
  const unlocked = await adapter2.unlockVault('senha-forte-2026');
  assert.equal(unlocked.peso, 84.5);
  assert.equal(adapter2.isVaultLocked(), false);

  await adapter2.disableVaultEncryption();
  assert.equal(adapter2.isVaultEncrypted(), false);
});

test('Fit Força CrossAppSyncEnvelope: exporta treinos e importa peso do Fit Smart', async () => {
  const vault = new IndexedDbVaultStore();
  const adapter = new LocalStorageFitnessAdapter('test-forca-sync', 'test-smart-sync', vault);
  const st = adapter.loadState();
  st.peso = 79;
  st.log = [{ id: 'w99', t: Date.now(), min: 45, kcal: 280, ex: [{ n: 'Supino reto', m: 'peitoral-maior', sets: [{ kg: 60, reps: 10 }] }] }];
  adapter.saveState(st);

  const env = await adapter.exportCrossAppEnvelope('sync-pass-123');
  assert.equal(env.encrypted, true);
  assert.equal(env.source, 'fit-force');

  // Simula envelope vindo do Fit Smart com peso atualizado (com checksum SHA-256 obrigatório)
  const fromSmart = await CrossAppSyncEnvelope.create({
    source: 'fit-smart',
    weightKg: 76.2,
    workouts: []
  });
  const imported = await adapter.importCrossAppEnvelope(fromSmart);
  assert.equal(imported.updatedWeight, true);
  assert.equal(adapter.loadState().peso, 76.2);

  // Envelope sem checksum deve ser rejeitado (blindagem contra adulteração)
  await assert.rejects(
    () => adapter.importCrossAppEnvelope({
      schema: 'stk-fitness-sync-v1',
      source: 'fit-smart',
      exportedAt: new Date().toISOString(),
      encrypted: false,
      payload: { weightKg: 70, workouts: [] }
    }),
    /checksum/i
  );
});
