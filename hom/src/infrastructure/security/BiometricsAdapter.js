/**
 * Adaptador de Segurança: Hashing Criptográfico e Biometria WebAuthn
 */
const PIN_ITERATIONS = 600000;
const PIN_PREFIX = 'pbkdf2-sha256';

const toB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = txt => Uint8Array.from(atob(txt), c => c.charCodeAt(0));

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function derivePinBits(pin, salt, iterations) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, material, 256);
}

export class BiometricsAdapter {
  /**
   * Registro novo de PIN: PBKDF2-SHA256 com sal aleatório (nunca o PIN em claro).
   * Formato: pbkdf2-sha256$<iterações>$<sal b64>$<hash b64>
   */
  static async createPinRecord(pin, iterations = PIN_ITERATIONS) {
    if (!globalThis.crypto || !crypto.subtle) {
      throw new Error('WebCrypto indisponível (abra o app por HTTPS ou localhost).');
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const bits = await derivePinBits(pin, salt, iterations);
    return `${PIN_PREFIX}$${iterations}$${toB64(salt)}$${toB64(bits)}`;
  }

  static isLegacyPinRecord(stored) {
    return typeof stored === 'string' && stored.length > 0 && !stored.startsWith(PIN_PREFIX + '$');
  }

  /** Aceita o formato novo (PBKDF2) e o formato legado do bkp (SHA-256 simples). */
  static async verifyPin(pin, stored) {
    if (typeof stored !== 'string' || !stored) return false;
    if (stored.startsWith(PIN_PREFIX + '$')) {
      try {
        const [, it, saltB64, hashB64] = stored.split('$');
        const iterations = Number(it);
        if (!(iterations >= 1000 && iterations <= 5000000) || !saltB64 || !hashB64) return false;
        const bits = await derivePinBits(pin, fromB64(saltB64), iterations);
        return safeEqual(toB64(bits), hashB64);
      } catch (e) {
        return false;
      }
    }
    return safeEqual(await this.hashPin(pin), stored);
  }

  static async hashPin(pin) {
    try {
      const data = new TextEncoder().encode('fit-forca:' + pin);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(hashBuffer))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
    } catch (e) {
      // Fallback djb2
      let h = 0;
      for (const c of 'forca:' + pin) {
        h = (h * 31 + c.charCodeAt(0)) | 0;
      }
      return 'x' + h;
    }
  }

  static async isBiometricsAvailable() {
    return !!(
      window.PublicKeyCredential &&
      PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
    );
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
    return toB64(cred.rawId);
  }

  static async authenticateBiometrics(credentialIdBase64) {
    if (!credentialIdBase64 || typeof window === 'undefined' || !window.PublicKeyCredential) return false;
    try {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const cred = await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [{ type: 'public-key', id: fromB64(credentialIdBase64), transports: ['internal'] }],
          timeout: 60000,
          userVerification: 'required'
        }
      });
      return !!cred;
    } catch (e) {
      console.warn('[BiometricsAdapter] Falha na validação biométrica:', e);
      return false;
    }
  }
}
