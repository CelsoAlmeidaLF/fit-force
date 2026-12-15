// @ts-nocheck
import { HistoricalRecordsModel } from '../../domain/models/HistoricalRecordsModel.js';
export const BACKUP_APP = 'fit-forca';
export const BACKUP_KIND = 'backup';
export const BACKUP_VERSION = 1;
/**
 * Serviço de Aplicação: backup em arquivo (salvar e restaurar).
 *
 * Formato do arquivo (o mesmo do Fit Força v1.6):
 *   { app: 'fit-forca', tipo: 'backup', versao: 1, gerado: ISO, dados: <estado sem segurança> }
 * Também lê o backup "cru" (o próprio estado), gerado pelas versões modulares anteriores.
 *
 * Regra de segurança (Pedro): o arquivo NUNCA leva PIN, biometria nem as 12 palavras, e restaurar
 * NUNCA troca nem derruba o bloqueio local deste aparelho.
 */
export class BackupService {
    static SECURITY_FIELDS = ['pin', 'pinLen', 'bio', 'seedWords', 'seedHash', 'pinFails', 'pinLockUntil', 'pinPending', 'pinOfferDismissed', 'lockEnabled'];
    static stripSecurityFields(state) {
        const out = { ...state };
        BackupService.SECURITY_FIELDS.forEach(k => delete out[k]);
        return out;
    }
    static keepLocalSecurity(imported, current) {
        const out = BackupService.stripSecurityFields(imported);
        BackupService.SECURITY_FIELDS.forEach(k => {
            if (current[k] !== undefined)
                out[k] = current[k];
        });
        return out;
    }
    constructor(storageAdapter) {
        this._storage = storageAdapter;
    }
    /** Conteúdo do arquivo de backup (objeto pronto para JSON.stringify). */
    buildEnvelope(now = new Date()) {
        return {
            app: BACKUP_APP,
            tipo: BACKUP_KIND,
            versao: BACKUP_VERSION,
            gerado: now.toISOString(),
            dados: BackupService.stripSecurityFields(this._storage.loadState())
        };
    }
    /**
     * Interpreta o texto de um arquivo. Não grava nada.
     * @returns {{error:string}|{kind:'fichas'}|{dados:object}}
     */
    parse(text) {
        let o;
        try {
            const dangerous = new Set(['__proto__', 'constructor', 'prototype']);
            o = JSON.parse(text, (k, v) => (dangerous.has(k) ? undefined : v));
        }
        catch (e) {
            return { error: 'Arquivo de backup inválido (não é um JSON legível).' };
        }
        if (!o || typeof o !== 'object')
            return { error: 'Arquivo de backup inválido.' };
        if (o.app === BACKUP_APP && o.tipo === 'fichas')
            return { kind: 'fichas' };
        const dados = o.tipo === BACKUP_KIND && o.dados && typeof o.dados === 'object' ? o.dados : o;
        // Estado legado do app anterior também trazia `mSt`; aceitamos plano/histórico como sinal de backup.
        if (!Array.isArray(dados.log) && !Array.isArray(dados.plan))
            return { error: 'Arquivo de backup inválido: não há treinos nem plano.' };
        return { dados };
    }
    /**
     * Restaura os dados do arquivo preservando o bloqueio local, recalcula últimas cargas e recordes.
     * @returns {{ok:true}|{error:string}|{kind:'fichas'}}
     */
    restoreFromText(text) {
        const parsed = this.parse(text);
        if (parsed.error || parsed.kind)
            return parsed;
        const merged = BackupService.keepLocalSecurity(parsed.dados, this._storage.loadState());
        if (!Array.isArray(merged.log))
            merged.log = [];
        if (!this._storage.saveState(merged))
            return { error: 'Não foi possível gravar os dados restaurados neste aparelho.' };
        // loadState aplica as migrações (séries em número, hc nos dois formatos, campos novos).
        const normalized = this._storage.loadState();
        const derived = HistoricalRecordsModel.compute(normalized.log);
        normalized.hc = derived.hc;
        normalized.ult = derived.ult;
        this._storage.saveState(normalized);
        return { ok: true };
    }
}
