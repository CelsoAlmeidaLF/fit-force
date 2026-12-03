import { BiometricsAdapter } from '../../infrastructure/security/BiometricsAdapter.js';
import { PinLockPolicy } from '../../domain/models/PinLockPolicy.js';

/**
 * Verificação de PIN com limite de tentativas, compartilhada pelo bloqueio de entrada
 * e pelas confirmações em Configurações (alterar PIN, desligar bloqueio, ver palavras).
 * Os contadores ficam no estado persistido: recarregar a página não os zera.
 */
export class PinGuardService {
  static fmtWait(ms) {
    const sec = Math.ceil(ms / 1000);
    return sec >= 60 ? `${Math.ceil(sec / 60)} min` : `${sec} s`;
  }

  static waitMessage(storage) {
    const ms = PinLockPolicy.remainingMs(storage.loadState());
    return ms > 0 ? `Muitas tentativas. Aguarde ${this.fmtWait(ms)}.` : '';
  }

  static errorMessage(storage) {
    const st = storage.loadState();
    if (PinLockPolicy.remainingMs(st) > 0) return this.waitMessage(storage);
    const left = PinLockPolicy.attemptsLeft(st);
    return left > 0 ? `PIN incorreto. ${left} tentativa(s) antes do bloqueio temporário.` : 'PIN incorreto.';
  }

  /** true se o PIN digitado confere. Erro com o PIN completo conta como tentativa. */
  static async check(storage, v) {
    const st = storage.loadState();
    if (PinLockPolicy.remainingMs(st) > 0) return false;
    const len = st.pinLen || 6;
    if (st.pinLen && v.length !== len) return false;
    if (await BiometricsAdapter.verifyPin(v, st.pin)) return true;
    if (v.length === len) {
      PinLockPolicy.registerFailure(st);
      storage.saveState(st);
    }
    return false;
  }

  static registerSuccess(storage) {
    const st = storage.loadState();
    PinLockPolicy.registerSuccess(st);
    storage.saveState(st);
  }

  /** Opções prontas para PinPad.render({ mode: 'verify', ... }). */
  static padOptions(storage) {
    return {
      len: storage.loadState().pinLen,
      locked: () => this.waitMessage(storage),
      err: () => this.errorMessage(storage),
      check: v => this.check(storage, v)
    };
  }
}
