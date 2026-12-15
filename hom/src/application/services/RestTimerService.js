// @ts-nocheck
import { WebAudioTimerAdapter } from '../../infrastructure/audio/WebAudioTimerAdapter.js';
import { ResilientTimerCore } from '../../infrastructure/audio/ResilientTimerCore.js';
import { sharedWakeLock } from '../../infrastructure/device/WakeLockManager.js';
/**
 * Serviço de Aplicação: Cronômetro de Descanso entre Séries (Resiliente a Background + Wake Lock)
 */
export class RestTimerService {
    constructor(defaultRestSeconds = 90, { wakeLock = sharedWakeLock, now = () => Date.now() } = {}) {
        this._defaultSeconds = defaultRestSeconds;
        this._listeners = new Set();
        this._core = new ResilientTimerCore({
            now,
            wakeLock,
            reason: 'force-rest-timer',
            onTick: () => this._notify(),
            onComplete: () => WebAudioTimerAdapter.playRestCompletedAlert()
        });
    }
    get isRunning() {
        return this._core.isRunning;
    }
    get secondsLeft() {
        return this._core.secondsLeft;
    }
    get formattedTime() {
        return this._core.formattedTime;
    }
    subscribe(callback) {
        this._listeners.add(callback);
        return () => this._listeners.delete(callback);
    }
    start(seconds = null) {
        const duration = seconds !== null ? Number(seconds) : this._defaultSeconds;
        this._core.start(Math.max(1, duration));
    }
    addTime(seconds = 30) {
        this._core.addTime(seconds);
    }
    /** Pula o descanso restante imediatamente (sem disparar alerta de conclusão). */
    skip() {
        this._core.stop();
    }
    /** Testa ou dispara o alerta sonoro + vibração (Web Audio API + navigator.vibrate). */
    playAlert() {
        WebAudioTimerAdapter.playRestCompletedAlert();
    }
    reconcile() {
        return this._core.reconcile();
    }
    stop() {
        this._core.stop();
    }
    _notify() {
        this._listeners.forEach(cb => {
            try {
                cb({
                    isRunning: this.isRunning,
                    secondsLeft: this.secondsLeft,
                    formatted: this.formattedTime
                });
            }
            catch (e) {
                console.error('[RestTimerService] Erro no listener:', e);
            }
        });
    }
}
