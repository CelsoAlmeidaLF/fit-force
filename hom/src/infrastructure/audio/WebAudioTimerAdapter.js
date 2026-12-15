// @ts-nocheck
import { ResilientAudioHaptics } from './ResilientTimerCore.js';
/**
 * Adaptador de Áudio e Feedback Háptico para Cronômetro (Fit Força)
 * Delega ao núcleo compartilhado ResilientAudioHaptics (AudioContext reutilizado + vibração).
 */
export class WebAudioTimerAdapter {
    static unlock() {
        return ResilientAudioHaptics.unlock();
    }
    static playRestCompletedAlert() {
        ResilientAudioHaptics.playAlert({
            frequencies: [880, 880, 1174.66],
            pattern: [200, 100, 200, 100, 300]
        });
    }
}
