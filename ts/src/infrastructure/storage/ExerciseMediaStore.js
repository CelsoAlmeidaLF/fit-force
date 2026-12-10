// @ts-nocheck
import { ExerciseMediaModel } from '../../domain/models/ExerciseMediaModel.js';
const DB_NAME = 'fit-forca-media-v1';
const DB_VERSION = 1;
const STORE_NAME = 'exercise_media';
/**
 * Adapter de Infraestrutura: Armazenamento Local-First de mídias de exercícios
 * (Imagem, GIF ou Vídeo curto) em IndexedDB com cache síncrono de ObjectURL.
 * Não ocupa cota de localStorage e respeita isolamento de homologação (`hom.`).
 */
export class ExerciseMediaStore {
    constructor({ dbName = DB_NAME } = {}) {
        this._dbName = dbName;
        this._dbPromise = null;
        this._cache = new Map(); // exerciseId -> { id, kind, mimeType, size, url, updatedAt }
        this._loaded = false;
    }
    _hasIndexedDb() {
        return typeof indexedDB !== 'undefined' && indexedDB !== null;
    }
    _createObjectUrl(blob) {
        if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
            try {
                return URL.createObjectURL(blob);
            }
            catch (_) { }
        }
        return '';
    }
    _revokeObjectUrl(url) {
        if (url && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
            try {
                URL.revokeObjectURL(url);
            }
            catch (_) { }
        }
    }
    _openDb() {
        if (!this._hasIndexedDb())
            return Promise.resolve(null);
        if (this._dbPromise)
            return this._dbPromise;
        this._dbPromise = new Promise((resolve, reject) => {
            try {
                const req = indexedDB.open(this._dbName, DB_VERSION);
                req.onupgradeneeded = () => {
                    const db = req.result;
                    if (!db.objectStoreNames.contains(STORE_NAME)) {
                        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                    }
                };
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error || new Error('Falha ao abrir IndexedDB de mídia.'));
            }
            catch (e) {
                reject(e);
            }
        });
        return this._dbPromise;
    }
    /** Carrega todas as mídias do IndexedDB para o cache em memória com ObjectURLs prontos. */
    async preloadAll() {
        const db = await this._openDb().catch(() => null);
        if (!db) {
            this._loaded = true;
            return this._cache.size;
        }
        const rows = await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const req = tx.objectStore(STORE_NAME).getAll();
            req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
            req.onerror = () => reject(req.error);
        }).catch(() => []);
        for (const row of rows) {
            if (!row || !row.id || !row.blob)
                continue;
            const prev = this._cache.get(row.id);
            if (prev && prev.url)
                this._revokeObjectUrl(prev.url);
            const url = this._createObjectUrl(row.blob);
            this._cache.set(row.id, {
                id: row.id,
                kind: row.kind || ExerciseMediaModel.classifyKind(row.mimeType) || 'image',
                mimeType: row.mimeType || row.blob.type || 'image/jpeg',
                size: Number(row.size) || row.blob.size || 0,
                url,
                updatedAt: row.updatedAt || Date.now()
            });
        }
        this._loaded = true;
        return this._cache.size;
    }
    /** Leitura síncrona do cache para renderização imediata na UI. */
    getCached(exerciseId) {
        if (!exerciseId)
            return null;
        return this._cache.get(String(exerciseId)) || null;
    }
    has(exerciseId) {
        return !!this.getCached(exerciseId);
    }
    /** Valida e persiste uma imagem, GIF ou vídeo curto para o exercício informado. */
    async save(exerciseId, file) {
        const id = String(exerciseId || '').trim();
        if (!id)
            return { ok: false, error: 'Exercício inválido.' };
        const check = ExerciseMediaModel.validateFile(file);
        if (!check.ok)
            return check;
        const record = {
            id,
            blob: file,
            kind: check.kind,
            mimeType: check.mimeType,
            size: check.size,
            updatedAt: Date.now()
        };
        const db = await this._openDb().catch(() => null);
        if (db) {
            await new Promise((resolve, reject) => {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                tx.objectStore(STORE_NAME).put(record);
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error || new Error('Erro ao salvar mídia no dispositivo.'));
            });
        }
        const prev = this._cache.get(id);
        if (prev && prev.url)
            this._revokeObjectUrl(prev.url);
        const url = this._createObjectUrl(file);
        const entry = {
            id,
            kind: record.kind,
            mimeType: record.mimeType,
            size: record.size,
            url,
            updatedAt: record.updatedAt
        };
        this._cache.set(id, entry);
        return { ok: true, entry };
    }
    /** Remove a mídia customizada de um exercício. */
    async remove(exerciseId) {
        const id = String(exerciseId || '').trim();
        if (!id)
            return false;
        const prev = this._cache.get(id);
        if (prev && prev.url)
            this._revokeObjectUrl(prev.url);
        this._cache.delete(id);
        const db = await this._openDb().catch(() => null);
        if (db) {
            await new Promise((resolve, reject) => {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                tx.objectStore(STORE_NAME).delete(id);
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            }).catch(() => { });
        }
        return true;
    }
    async clearAll() {
        for (const item of this._cache.values()) {
            if (item && item.url)
                this._revokeObjectUrl(item.url);
        }
        this._cache.clear();
        const db = await this._openDb().catch(() => null);
        if (db) {
            await new Promise(resolve => {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                tx.objectStore(STORE_NAME).clear();
                tx.oncomplete = () => resolve();
                tx.onerror = () => resolve();
            });
        }
    }
}
export const sharedExerciseMediaStore = new ExerciseMediaStore();
