// @ts-nocheck
import { IFitnessStoragePort } from '../../domain/ports/IFitnessStoragePort.js';
import { HistoricalRecordsModel } from '../../domain/models/HistoricalRecordsModel.js';
import { IndexedDbVaultStore } from './IndexedDbVaultStore.js';
import { CrossAppSyncEnvelope } from './CrossAppSyncEnvelope.js';
const VAULT_META_SUFFIX = '.vault-meta';
/**
 * Adaptador de Infraestrutura: Armazenamento Local-First Híbrido (IndexedDB + LocalStorage)
 * Suporta migração automática de localStorage -> IndexedDB, cifragem AES-256-GCM opcional
 * em repouso e sincronização cross-app independente de origem via CrossAppSyncEnvelope.
 */
export class LocalStorageFitnessAdapter extends IFitnessStoragePort {
    constructor(storageKey = 'fit-forca-v1', crossAppKey = 'fit-systekna-v1', vaultStore = null) {
        super();
        this._storageKey = storageKey;
        this._crossAppKey = crossAppKey;
        this._vault = vaultStore || new IndexedDbVaultStore({ dbName: 'stk-fit-force-db' });
        this._cachedState = null;
        this._passphrase = null;
        this._vaultEncrypted = this._readVaultMeta();
        this._vaultLocked = this._vaultEncrypted;
        this._writeQueue = Promise.resolve();
    }
    _enqueueVaultWrite(fn) {
        this._writeQueue = this._writeQueue.then(fn, fn).catch(err => {
            console.error('[LocalStorageFitnessAdapter] Falha na fila IndexedDB:', err);
        });
        return this._writeQueue;
    }
    async flushVault() {
        await this._writeQueue;
    }
    async wipeAllData() {
        await this.flushVault();
        this._cachedState = null;
        this._passphrase = null;
        this._vaultEncrypted = false;
        this._vaultLocked = false;
        try {
            await this._vault.deleteKey(this._storageKey);
        }
        catch (err) {
            console.warn('[LocalStorageFitnessAdapter] Falha ao limpar IndexedDB:', err);
        }
        if (typeof localStorage !== 'undefined') {
            localStorage.removeItem(this._storageKey);
            localStorage.removeItem(this._storageKey + VAULT_META_SUFFIX);
        }
        return true;
    }
    _readVaultMeta() {
        try {
            if (typeof localStorage === 'undefined')
                return false;
            const raw = localStorage.getItem(this._storageKey + VAULT_META_SUFFIX);
            return !!(raw && JSON.parse(raw).encrypted === true);
        }
        catch (_) {
            return false;
        }
    }
    _writeVaultMeta(encrypted) {
        this._vaultEncrypted = !!encrypted;
        try {
            if (typeof localStorage !== 'undefined') {
                if (encrypted) {
                    localStorage.setItem(this._storageKey + VAULT_META_SUFFIX, JSON.stringify({ encrypted: true, alg: 'AES-256-GCM' }));
                }
                else {
                    localStorage.removeItem(this._storageKey + VAULT_META_SUFFIX);
                }
            }
        }
        catch (_) { /* ignore */ }
    }
    isVaultEncrypted() {
        return this._vaultEncrypted;
    }
    isVaultLocked() {
        return this._vaultEncrypted && this._vaultLocked;
    }
    /**
     * Hidrata estado a partir do IndexedDB na inicialização ou migra automaticamente do localStorage.
     */
    async hydrateFromIndexedDb(passphrase = null) {
        if (passphrase)
            this._passphrase = passphrase;
        const rec = await this._vault.loadRecord(this._storageKey, this._passphrase);
        if (rec.found) {
            if (rec.locked) {
                this._vaultEncrypted = true;
                this._vaultLocked = true;
                return { hydrated: false, locked: true, encrypted: true };
            }
            this._vaultEncrypted = rec.encrypted;
            this._vaultLocked = false;
            this._applyMigrations(rec.data);
            this._cachedState = rec.data;
            return { hydrated: true, locked: false, encrypted: rec.encrypted, state: rec.data };
        }
        // Migração automática transparente: se já existia dado no localStorage, copia para IndexedDB
        if (this.hasPersistedState()) {
            const legacy = this.loadState();
            await this._vault.saveRecord(this._storageKey, legacy, null);
            this._cachedState = legacy;
            return { hydrated: true, migrated: true, locked: false, encrypted: false, state: legacy };
        }
        return { hydrated: false, locked: false, encrypted: false };
    }
    async enableVaultEncryption(passphrase) {
        if (!passphrase || String(passphrase).length < 4) {
            throw new Error('Informe uma senha de pelo menos 4 caracteres para o cofre.');
        }
        const current = this.loadState();
        this._passphrase = String(passphrase);
        await this._vault.saveRecord(this._storageKey, current, this._passphrase);
        this._writeVaultMeta(true);
        this._vaultLocked = false;
        this._cachedState = current;
        // Remove cópia em texto claro do localStorage, deixando apenas metadado do cofre
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(this._storageKey, JSON.stringify({ __vaultProtected: true, engine: 'indexeddb-aes-gcm' }));
            }
        }
        catch (_) { }
        return true;
    }
    async unlockVault(passphrase) {
        const res = await this.hydrateFromIndexedDb(passphrase);
        if (res.locked)
            throw new Error('Senha do cofre inválida.');
        return res.state;
    }
    async disableVaultEncryption() {
        const current = this.loadState();
        this._passphrase = null;
        this._vaultLocked = false;
        this._writeVaultMeta(false);
        await this._vault.saveRecord(this._storageKey, current, null);
        this.saveState(current);
        return true;
    }
    async exportCrossAppEnvelope(passphrase = null) {
        const state = this.loadState();
        const workouts = (state.log || []).map(w => {
            const totalSets = (w.ex || []).reduce((acc, e) => acc + (Array.isArray(e.sets) ? e.sets.length : 0), 0);
            return {
                id: 'ff-' + w.id,
                d: HistoricalRecordsModel.isoDay(w.t || Date.now()),
                ts: w.t || Date.now(),
                tipo: `Musculação · Fit Força (${(w.ex || []).length} exercício(s), ${totalSets} séries)`,
                ic: 'dumb',
                min: Number(w.min) || 0,
                kcal: Number(w.kcal) || 0,
                src: 'fit-forca'
            };
        });
        return CrossAppSyncEnvelope.create({
            source: 'fit-force',
            weightKg: state.peso || this.getCrossAppWeight() || null,
            workouts,
            passphrase
        });
    }
    async importCrossAppEnvelope(rawOrObj, passphrase = null) {
        const parsed = await CrossAppSyncEnvelope.parse(rawOrObj, passphrase);
        const state = this.loadState();
        let updatedWeight = false;
        if (parsed.weightKg && parsed.weightKg > 0) {
            state.peso = parsed.weightKg;
            updatedWeight = true;
        }
        this.saveState(state);
        return { source: parsed.source, weightKg: parsed.weightKg, updatedWeight, workoutsReceived: parsed.workouts.length };
    }
    loadState() {
        if (this._cachedState) {
            this._applyMigrations(this._cachedState);
            return structuredClone(this._cachedState);
        }
        let state = null;
        try {
            if (typeof localStorage !== 'undefined') {
                const raw = localStorage.getItem(this._storageKey);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed && !parsed.__vaultProtected) {
                        state = parsed;
                    }
                }
            }
        }
        catch (e) {
            console.warn('[LocalStorageFitnessAdapter] Falha ao carregar estado local:', e);
        }
        if (!state) {
            state = this._createDefaultState();
        }
        this._applyMigrations(state);
        return state;
    }
    /** true se já existe estado salvo neste aparelho (distingue primeiro acesso de usuário existente). */
    hasPersistedState() {
        if (this._cachedState || this._vaultEncrypted)
            return true;
        try {
            return typeof localStorage !== 'undefined' && localStorage.getItem(this._storageKey) !== null;
        }
        catch (e) {
            return false;
        }
    }
    saveState(state) {
        if (this._vaultEncrypted && !this._passphrase) {
            console.error('[LocalStorageFitnessAdapter] Bloqueado: tentativa de salvar com cofre cifrado fechado.');
            return false;
        }
        const snapshot = structuredClone(state);
        try {
            this._cachedState = snapshot;
            if (this._vaultEncrypted && this._passphrase) {
                const pass = this._passphrase;
                this._enqueueVaultWrite(() => this._vault.saveRecord(this._storageKey, snapshot, pass));
                if (typeof localStorage !== 'undefined') {
                    localStorage.setItem(this._storageKey, JSON.stringify({ __vaultProtected: true, engine: 'indexeddb-aes-gcm' }));
                }
                return true;
            }
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(this._storageKey, JSON.stringify(snapshot));
            }
            this._enqueueVaultWrite(() => this._vault.saveRecord(this._storageKey, snapshot, null));
            return true;
        }
        catch (e) {
            // Se o localStorage estourou a cota de 5MB, ainda persiste no IndexedDB!
            if (this._vault && this._vault.isSupported()) {
                const pass = this._passphrase;
                this._enqueueVaultWrite(() => this._vault.saveRecord(this._storageKey, snapshot, pass));
                return true;
            }
            console.error('[LocalStorageFitnessAdapter] Falha ao persistir estado:', e);
            return false;
        }
    }
    getCrossAppWeight() {
        try {
            const raw = localStorage.getItem(this._crossAppKey);
            if (!raw)
                return null;
            const data = JSON.parse(raw);
            const weights = (data.pesos || []).slice().sort((a, b) => (a.d < b.d ? -1 : 1));
            if (weights.length) {
                return Number(weights[weights.length - 1].kg);
            }
            if (data.perfil && data.perfil.ini) {
                return Number(data.perfil.ini);
            }
        }
        catch (e) {
            console.warn('[LocalStorageFitnessAdapter] Falha ao ler peso de fit-systekna:', e);
        }
        return null;
    }
    syncWithSystekna(workoutSession, isDeleted = false) {
        try {
            const raw = localStorage.getItem(this._crossAppKey);
            if (!raw)
                return;
            const data = JSON.parse(raw);
            data.treinos = data.treinos || [];
            const syncId = 'ff-' + workoutSession.id;
            const index = data.treinos.findIndex(x => x.id === syncId);
            if (isDeleted || !workoutSession.durationMinutes) {
                if (index >= 0) {
                    data.treinos.splice(index, 1);
                }
            }
            else {
                const totalSets = workoutSession.totalSetsCount || 0;
                const entry = {
                    id: syncId,
                    d: workoutSession.isoDate,
                    ts: workoutSession.timestamp,
                    tipo: `Musculação · Fit Força (${workoutSession.exercises.length} exercício(s), ${totalSets} séries)`,
                    ic: 'dumb',
                    min: workoutSession.durationMinutes,
                    kcal: workoutSession.caloriesBurned,
                    src: 'fit-forca'
                };
                if (index >= 0) {
                    data.treinos[index] = entry;
                }
                else {
                    data.treinos.push(entry);
                }
            }
            localStorage.setItem(this._crossAppKey, JSON.stringify(data));
        }
        catch (e) {
            console.warn('[LocalStorageFitnessAdapter] Falha ao sincronizar com fit-systekna:', e);
        }
    }
    _createDefaultState() {
        const h = 3600 * 1000;
        const now = Date.now();
        const state = {
            sample: true,
            mode: 'auto',
            plan: [],
            log: [
                {
                    id: 's1',
                    t: now - 20 * h,
                    ex: [
                        { n: 'Supino reto', m: 'peitoral-maior', sec: ['deltoides-geral', 'triceps-braquial-geral'], sets: [{ kg: 40, reps: 12 }, { kg: 40, reps: 12 }, { kg: 40, reps: 12 }, { kg: 40, reps: 12 }] },
                        { n: 'Elevação lateral', m: 'deltoide-lateral', sec: [], sets: [{ kg: 8, reps: 12 }, { kg: 8, reps: 12 }, { kg: 8, reps: 12 }] },
                        { n: 'Tríceps na polia', m: 'triceps-braquial-geral', sec: [], sets: [{ kg: 25, reps: 12 }, { kg: 25, reps: 12 }, { kg: 25, reps: 12 }] }
                    ]
                },
                {
                    id: 's2',
                    t: now - 54 * h,
                    ex: [
                        { n: 'Puxada frontal', m: 'latissimo-do-dorso', sec: ['biceps-braquial'], sets: [{ kg: 45, reps: 12 }, { kg: 45, reps: 12 }, { kg: 45, reps: 12 }, { kg: 45, reps: 12 }] },
                        { n: 'Remada sentada', m: 'latissimo-do-dorso', sec: ['romboides', 'biceps-braquial'], sets: [{ kg: 40, reps: 12 }, { kg: 40, reps: 12 }, { kg: 40, reps: 12 }] },
                        { n: 'Rosca direta', m: 'biceps-braquial', sec: [], sets: [{ kg: 20, reps: 12 }, { kg: 20, reps: 12 }, { kg: 20, reps: 12 }] }
                    ]
                },
                {
                    id: 's3',
                    t: now - 80 * h,
                    ex: [
                        { n: 'Leg press 45°', m: 'quadriceps-geral', sec: ['gluteo-maximo'], sets: [{ kg: 120, reps: 12 }, { kg: 120, reps: 12 }, { kg: 120, reps: 12 }, { kg: 120, reps: 12 }] },
                        { n: 'Mesa flexora', m: 'isquiotibiais-geral', sec: [], sets: [{ kg: 35, reps: 12 }, { kg: 35, reps: 12 }, { kg: 35, reps: 12 }] },
                        { n: 'Panturrilha em pé', m: 'gastrocnemio', sec: [], sets: [{ kg: 60, reps: 15 }, { kg: 60, reps: 15 }, { kg: 60, reps: 15 }] }
                    ]
                }
            ],
            ult: {},
            hc: {},
            rest: 90,
            restEx: {},
            recH: {},
            noteEx: {},
            exC: [],
            exO: {},
            exDel: [],
            fichas: [],
            prog: { on: true, inc: 2.5 },
            met: 3.5,
            metV: 1,
            sync: true,
            autor: '',
            stO: {}
        };
        // As cargas do exemplo já alimentam "última carga" e evolução, como no backup v1.6.
        const derived = HistoricalRecordsModel.compute(state.log);
        state.ult = derived.ult;
        state.hc = derived.hc;
        return state;
    }
    _applyMigrations(state) {
        state.log = (state.log || []).map(w => ({
            ...w,
            ex: (w.ex || []).map(e => {
                if (Array.isArray(e.sets))
                    return e;
                return {
                    n: e.n,
                    m: e.m,
                    sec: e.sec || [],
                    sets: Array.from({ length: Number(e.sets) || 3 }, () => ({ kg: 0, reps: 0 }))
                };
            })
        }));
        state.plan = (state.plan || []).map(p => ({ ...p, sets: +p.sets || 3 }));
        state.ult = state.ult || {};
        // `hc` aceita os dois formatos (lista por dia do backup v1.6, ou objeto do app anterior);
        // o formato antigo é reconstruído a partir do histórico para o canônico (lista por dia).
        state.hc = state.hc || {};
        if (!HistoricalRecordsModel.isCanonical(state.hc)) {
            const derived = HistoricalRecordsModel.compute(state.log);
            state.hc = derived.hc;
            if (!Object.keys(state.ult).length)
                state.ult = derived.ult;
        }
        state.rest = state.rest || 90;
        state.restEx = state.restEx || {};
        state.recH = state.recH || {};
        state.noteEx = state.noteEx || {};
        state.exC = state.exC || [];
        state.exO = state.exO || {};
        state.exDel = state.exDel || [];
        state.fichas = state.fichas || [];
        state.prog = state.prog || { on: true, inc: 2.5 };
        state.met = state.met || 3.5;
        if (!state.metV) {
            if (state.met === 5)
                state.met = 3.5;
            state.metV = 1;
        }
        if (state.sync === undefined)
            state.sync = true;
        state.autor = state.autor || '';
        state.stO = state.stO || {};
    }
}
