// @ts-nocheck
import { PinCryptoCore, PIN_ITERATIONS, bytesToBase64, base64ToBytes } from './PinCryptoCore.js';
import { DevicePlatform } from '../platform/DevicePlatform.js';
/**
 * Adaptador de Segurança (Fit Força): Hashing Criptográfico PBKDF2-SHA256 e Biometria WebAuthn
 * Delega primitivas criptográficas ao núcleo compartilhado `PinCryptoCore`.
 */
export class BiometricsAdapter {
    static async createPinRecord(pin, iterations = PIN_ITERATIONS) {
        return PinCryptoCore.createPinRecord(pin, iterations);
    }
    static async createPasswordRecord(password, iterations = PIN_ITERATIONS) {
        return PinCryptoCore.createPasswordRecord(password, iterations);
    }
    static async verifyPassword(password, stored) {
        return PinCryptoCore.verifyPassword(password, stored);
    }
    static isLegacyPinRecord(stored) {
        return PinCryptoCore.isLegacyPinRecord(stored);
    }
    /** Aceita o formato forte (PBKDF2) e o formato legado do backup (SHA-256 simples). */
    static async verifyPin(pin, stored) {
        return PinCryptoCore.verifyPin(pin, stored, [p => this.hashPin(p)]);
    }
    static async hashPin(pin) {
        try {
            const data = new TextEncoder().encode('fit-forca:' + pin);
            const hashBuffer = await crypto.subtle.digest('SHA-256', data);
            return Array.from(new Uint8Array(hashBuffer))
                .map(b => b.toString(16).padStart(2, '0'))
                .join('');
        }
        catch (e) {
            let h = 0;
            for (const c of 'forca:' + pin) {
                h = (h * 31 + c.charCodeAt(0)) | 0;
            }
            return 'x' + h;
        }
    }
    static async isBiometricsAvailable() {
        if (!DevicePlatform.isBiometricsAllowed())
            return false;
        return !!(window.PublicKeyCredential &&
            PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable &&
            (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()));
    }
    /** Cria a credencial do autenticador do aparelho e devolve o id (base64) para guardar no estado. */
    static async registerBiometrics() {
        const cred = await navigator.credentials.create({
            publicKey: {
                challenge: crypto.getRandomValues(new Uint8Array(32)),
                rp: { name: 'Fit Força' },
                user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'fit-forca', displayName: 'Fit Força' },
                pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
                authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
                timeout: 60000,
                attestation: 'none'
            }
        });
        return bytesToBase64(cred.rawId);
    }
    static async authenticateBiometrics(credentialIdBase64) {
        if (!credentialIdBase64 || typeof window === 'undefined' || !window.PublicKeyCredential)
            return false;
        try {
            const challenge = crypto.getRandomValues(new Uint8Array(32));
            const cred = await navigator.credentials.get({
                publicKey: {
                    challenge,
                    allowCredentials: [{ type: 'public-key', id: base64ToBytes(credentialIdBase64), transports: ['internal'] }],
                    timeout: 60000,
                    userVerification: 'required'
                }
            });
            return !!cred;
        }
        catch (e) {
            console.warn('[BiometricsAdapter] Falha na validação biométrica:', e);
            return false;
        }
    }
}
