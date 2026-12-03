import test from 'node:test';
import assert from 'node:assert/strict';
import { PinLockPolicy, PIN_FREE_ATTEMPTS } from '../src/domain/models/PinLockPolicy.js';
import { BiometricsAdapter } from '../src/infrastructure/security/BiometricsAdapter.js';
import { LocalStorageFitnessAdapter } from '../src/infrastructure/storage/LocalStorageFitnessAdapter.js';
import { SettingsViewController } from '../src/ui/controllers/SettingsViewController.js';
import { AppController } from '../src/ui/controllers/AppController.js';

// ---------- PinLockPolicy (limite e atraso) ----------

test('PinLockPolicy - 5 erros livres, depois atraso crescente com teto', () => {
  const st = {};
  for (let i = 1; i < PIN_FREE_ATTEMPTS; i++) {
    const r = PinLockPolicy.registerFailure(st, 1000);
    assert.equal(r.delayMs, 0, `erro ${i} ainda sem atraso`);
  }
  assert.equal(PinLockPolicy.attemptsLeft(st), 1);
  assert.equal(PinLockPolicy.remainingMs(st, 1000), 0);

  assert.equal(PinLockPolicy.registerFailure(st, 1000).delayMs, 30000);
  assert.equal(PinLockPolicy.remainingMs(st, 1000), 30000);
  assert.equal(PinLockPolicy.remainingMs(st, 1000 + 30000), 0, 'atraso expira');

  assert.equal(PinLockPolicy.registerFailure(st, 0).delayMs, 60000);
  assert.equal(PinLockPolicy.registerFailure(st, 0).delayMs, 300000);
  assert.equal(PinLockPolicy.registerFailure(st, 0).delayMs, 900000);
  assert.equal(PinLockPolicy.registerFailure(st, 0).delayMs, 900000, 'teto de 15 min');
});

test('PinLockPolicy - sucesso zera contador e atraso; valor adulterado é limitado ao teto', () => {
  const st = { pinFails: 7, pinLockUntil: Date.now() + 10_000_000_000 };
  assert.equal(PinLockPolicy.remainingMs(st), 900000, 'adulteração não trava para sempre');
  PinLockPolicy.registerSuccess(st);
  assert.equal(st.pinFails, 0);
  assert.equal(st.pinLockUntil, undefined);
  assert.equal(PinLockPolicy.remainingMs(st), 0);
  assert.equal(PinLockPolicy.remainingMs({}), 0);
  assert.equal(PinLockPolicy.remainingMs({ pinLockUntil: 'lixo' }), 0);
});

// ---------- PIN armazenado (PBKDF2 + legado do bkp) ----------

test('BiometricsAdapter - registro novo é PBKDF2 com sal e nunca contém o PIN', async () => {
  const a = await BiometricsAdapter.createPinRecord('483920', 1000);
  const b = await BiometricsAdapter.createPinRecord('483920', 1000);
  assert.match(a, /^pbkdf2-sha256\$1000\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
  assert.notEqual(a, b, 'sal aleatório: mesmo PIN gera registros diferentes');
  assert.equal(a.includes('483920'), false);
  assert.equal(BiometricsAdapter.isLegacyPinRecord(a), false);
  assert.equal(await BiometricsAdapter.verifyPin('483920', a), true);
  assert.equal(await BiometricsAdapter.verifyPin('483921', a), false);
  assert.equal(await BiometricsAdapter.verifyPin('', a), false);
});

test('BiometricsAdapter - iterações padrão do PBKDF2 são 600 mil', async () => {
  const rec = await BiometricsAdapter.createPinRecord('1234');
  assert.equal(rec.split('$')[1], '600000');
  assert.equal(await BiometricsAdapter.verifyPin('1234', rec), true);
});

test('BiometricsAdapter - aceita PIN salvo no formato do bkp (SHA-256 fit-forca:PIN)', async () => {
  const legacy = await BiometricsAdapter.hashPin('135790');
  assert.match(legacy, /^[0-9a-f]{64}$/);
  assert.equal(BiometricsAdapter.isLegacyPinRecord(legacy), true);
  assert.equal(await BiometricsAdapter.verifyPin('135790', legacy), true);
  assert.equal(await BiometricsAdapter.verifyPin('135791', legacy), false);
});

test('BiometricsAdapter - registros inválidos ou adulterados são recusados sem exceção', async () => {
  for (const bad of [undefined, null, '', 123, 'pbkdf2-sha256$', 'pbkdf2-sha256$abc$x$y', 'pbkdf2-sha256$10$QQ==$QQ==', 'pbkdf2-sha256$99999999999$QQ==$QQ==']) {
    assert.equal(await BiometricsAdapter.verifyPin('1234', bad), false, String(bad));
  }
});

test('BiometricsAdapter - sem credencial registrada a biometria nunca autentica', async () => {
  assert.equal(await BiometricsAdapter.authenticateBiometrics(undefined), false);
  assert.equal(await BiometricsAdapter.authenticateBiometrics(''), false);
});

// ---------- Primeiro acesso x usuário existente ----------

function fakeLocalStorage() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k)
  };
}

test('LocalStorageFitnessAdapter - hasPersistedState distingue primeiro acesso de usuário existente', () => {
  globalThis.localStorage = fakeLocalStorage();
  const ad = new LocalStorageFitnessAdapter('k-teste');
  assert.equal(ad.hasPersistedState(), false);
  ad.loadState(); // ler não persiste
  assert.equal(ad.hasPersistedState(), false);
  ad.saveState({ log: [] });
  assert.equal(ad.hasPersistedState(), true);
  delete globalThis.localStorage;
});

function makeApp(storage) {
  const stub = { init() {}, render() {}, _storage: storage };
  return new AppController({
    todayController: stub,
    musclesController: stub,
    trainingController: stub,
    weekController: stub,
    settingsController: stub,
    restTimerService: {},
    bottomSheet: {},
    toast: {}
  });
}

test('AppController - primeiro acesso sem estado salvo marca criação obrigatória', () => {
  globalThis.localStorage = fakeLocalStorage();
  const ad = new LocalStorageFitnessAdapter('k-primeiro');
  assert.equal(makeApp(ad)._firstRun, true);
  ad.saveState({ log: [] });
  assert.equal(makeApp(ad)._firstRun, false, 'usuário existente não é primeiro acesso');
  delete globalThis.localStorage;
});

test('AppController - matriz de modos de bloqueio (nenhum caso apaga dados ou prende usuário existente)', () => {
  const app = makeApp({});
  assert.equal(app._lockMode({ pin: 'h' }), 'verify', 'com PIN pede o PIN (inclui PIN no formato do bkp)');
  assert.equal(app._lockMode({ pin: 'h', lockEnabled: true }), 'verify');
  assert.equal(app._lockMode({ pin: 'h', lockEnabled: false }), 'none', 'quem desligou o bloqueio fica sem');
  assert.equal(app._lockMode({ pinPending: true }), 'create', 'primeiro acesso: criação obrigatória');
  assert.equal(app._lockMode({}), 'create', 'existente sem PIN: criação obrigatória, sem "Agora não"');
  assert.equal(app._lockMode({ pinOfferDismissed: true }), 'create', 'recusa antiga não vale mais');
  assert.equal(app._lockMode({ log: [{ id: 'x' }] }), 'create', 'treinos existentes não dispensam o PIN');
  assert.equal(app._lockMode({ lockEnabled: false }), 'none');
  app._unlocked = true;
  assert.equal(app._lockMode({ pin: 'h' }), 'none', 'já desbloqueado nesta sessão');
});

// ---------- Backup não vaza segredos e restauração não derruba o bloqueio ----------

test('Backup JSON - exporta sem PIN, biometria nem 12 palavras', () => {
  const state = { log: [1], plan: [], pin: 'x', pinLen: 6, bio: 'b', seedWords: ['a'], seedHash: 'H', pinFails: 2, lockEnabled: true };
  const out = SettingsViewController.stripSecurityFields(state);
  for (const k of ['pin', 'pinLen', 'bio', 'seedWords', 'seedHash', 'pinFails', 'lockEnabled']) {
    assert.equal(k in out, false, k);
  }
  assert.deepEqual(out.log, [1]);
  assert.equal(state.pin, 'x', 'não altera o original');
});

test('Restauração - mantém o PIN local e ignora PIN vindo no arquivo', () => {
  const current = { pin: 'LOCAL', pinLen: 6, lockEnabled: true, seedWords: ['l'], seedHash: 'LH', bio: 'lb' };
  const imported = { log: [{ id: 'a' }], plan: [], pin: 'DO-ARQUIVO', lockEnabled: false, seedHash: 'X' };
  const out = SettingsViewController.keepLocalSecurity(imported, current);
  assert.equal(out.pin, 'LOCAL');
  assert.equal(out.lockEnabled, true, 'arquivo não desliga o bloqueio');
  assert.equal(out.seedHash, 'LH');
  assert.equal(out.bio, 'lb');
  assert.deepEqual(out.log, [{ id: 'a' }]);

  const semPin = SettingsViewController.keepLocalSecurity({ log: [] }, { log: [] });
  assert.equal('pin' in semPin, false);
});

// ---------- Regressão: ensureSeed chamava funções inexistentes e impedia criar o PIN ----------

test('SettingsViewController.ensureSeed - gera 12 palavras + hash que a recuperação aceita', async () => {
  let saved = null;
  const ctl = new SettingsViewController({ saveState: s => { saved = s; }, loadState: () => ({}) }, {}, {});
  const state = {};
  await ctl.ensureSeed(state);
  assert.equal(state.seedWords.length, 12);
  assert.match(state.seedHash, /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  assert.equal(saved, state, 'persistiu a semente');

  const { SecurityRecoveryService } = await import('../src/infrastructure/security/SecurityRecoveryService.js');
  assert.equal((await SecurityRecoveryService.verifyRecoveryInput(state.seedHash, state.seedHash, state.seedWords)).ok, true);
  assert.equal((await SecurityRecoveryService.verifyRecoveryInput(state.seedWords.join(' '), state.seedHash, state.seedWords)).ok, true);

  const antes = { ...state };
  await ctl.ensureSeed(state);
  assert.deepEqual(state.seedWords, antes.seedWords, 'não troca a semente existente');
});

// ---------- PinGuardService: mesmo limite para entrada e confirmações em Configurações ----------

import { PinGuardService } from '../src/application/services/PinGuardService.js';

function memStorage(initial) {
  let st = structuredClone(initial);
  return { loadState: () => structuredClone(st), saveState: s => { st = structuredClone(s); return true; }, raw: () => st };
}

test('PinGuardService - erro completo conta, 5º dispara atraso e bloqueia até o PIN certo', async () => {
  const pin = await BiometricsAdapter.createPinRecord('2468', 1000);
  const storage = memStorage({ pin, pinLen: 4 });
  assert.equal(await PinGuardService.check(storage, '24'), false, 'parcial não conta');
  assert.equal(storage.raw().pinFails || 0, 0);
  for (let i = 0; i < 4; i++) assert.equal(await PinGuardService.check(storage, '1111'), false);
  assert.match(PinGuardService.errorMessage(storage), /1 tentativa/);
  assert.equal(await PinGuardService.check(storage, '1111'), false);
  assert.equal(storage.raw().pinFails, 5);
  assert.match(PinGuardService.waitMessage(storage), /Aguarde/);
  assert.equal(await PinGuardService.check(storage, '2468'), false, 'durante o atraso o PIN certo também é recusado');
  const st = storage.raw(); st.pinLockUntil = Date.now() - 1; storage.saveState(st);
  assert.equal(await PinGuardService.check(storage, '2468'), true);
  PinGuardService.registerSuccess(storage);
  assert.equal(storage.raw().pinFails, 0);
});

test('PinGuardService - padOptions entrega len, locked, err e check', () => {
  const o = PinGuardService.padOptions(memStorage({ pinLen: 6 }));
  assert.equal(o.len, 6);
  for (const k of ['locked', 'err', 'check']) assert.equal(typeof o[k], 'function');
});
