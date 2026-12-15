// @ts-nocheck
import { CsvExporterAdapter } from '../../../infrastructure/export/CsvExporterAdapter.js';
import { FormatUtils } from '../../../domain/utils/FormatUtils.js';
import { Icons } from '../../components/Icons.js';
import { DevicePlatform } from '../../../infrastructure/platform/DevicePlatform.js';
/**
 * Seção de Instalação PWA, Backup, Sincronização Cross-App, Sobre e Apoio (Fit Força)
 */
export class DataSettingsSection {
    static renderMarkup() {
        const pwaInstallBlock = DevicePlatform.isPwaInstallAllowed()
            ? `
      <!-- SEÇÃO 3: INSTALAÇÃO DO APP (PWA - APENAS MOBILE) -->
      <div class="sec-h"><b>Instalação do Aplicativo</b></div>
      <div class="glass pad" style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px">
        <div style="display:flex;align-items:center;gap:12px">
          <span class="stat"><span class="ic t-acc">${Icons.get('smartphone', 22)}</span></span>
          <div style="flex:1">
            <b>Adicionar Fit Força à Tela Inicial</b>
            <small style="display:block;color:var(--soft);font-size:12px">PWA offline com acesso rápido instantâneo</small>
          </div>
        </div>
        <button type="button" class="btn sec block" id="btnInstalarPwaForce" style="display:flex;align-items:center;justify-content:center;gap:8px">
          ${Icons.get('download', 20)}
          Instalar / Como Adicionar
        </button>
      </div>`
            : '';
        return `
      ${pwaInstallBlock}

      <!-- SEÇÃO 4: DADOS, BACKUP E SYNC CROSS-APP -->
      <div class="sec-h"><b>Dados, Backup &amp; Sincronização</b></div>
      <div class="glass pad form" style="margin-bottom:14px">
        <p style="font-size:13px;color:var(--soft);margin-bottom:12px">Seus treinos, séries e cargas ficam no armazenamento local (IndexedDB + LocalStorage) sem envio para servidores.</p>
        <div style="display:flex;flex-direction:column;gap:10px">
          <button type="button" class="btn sec block" id="btnExportJsonForce">Fazer Backup Completo (JSON)</button>
          <button type="button" class="btn sec block" id="btnExportCsvForce">Exportar Histórico de Séries e Cargas (CSV)</button>
          <label class="btn sec block" style="cursor:pointer;text-align:center;position:relative">
            Restaurar Backup de Arquivo (JSON)
            <input type="file" id="inpImportJsonForce" accept=".json" style="position:absolute;inset:0;opacity:0;cursor:pointer">
          </label>
          <button type="button" class="btn sec block" id="btnExportCrossSyncForce">Exportar Pacote para Fit Smart (Sync)</button>
          <label class="btn sec block" style="cursor:pointer;text-align:center;position:relative">
            Importar Pacote do Fit Smart (Peso)
            <input type="file" id="inpImportCrossSyncForce" accept=".json" style="position:absolute;inset:0;opacity:0;cursor:pointer">
          </label>
        </div>
        <div style="border-top:1px solid var(--line);margin-top:18px;padding-top:14px">
          <button type="button" class="btn dng block" id="btnResetDataForce">Apagar Todos os Dados Locais</button>
        </div>
      </div>

      <!-- SEÇÃO 5: SOBRE E VERSÃO -->
      <div class="sec-h"><b>Sobre o Aplicativo</b></div>
      <div class="glass list" style="margin-bottom:14px">
        <div class="it"><div class="t"><b>Fit Força</b><small>Versão 1.15.0 · Musculação Inteligente &amp; Sobrecarga Progressiva</small></div></div>
        <button type="button" class="row" id="btnPrivacyPolicyForce"><div class="t"><b>Política de Privacidade (LGPD)</b><small>Zero-Knowledge, Local-First e sem rastreadores</small></div>${Icons.get('chevron-right', 20, 'go')}</button>
        <div class="it"><div class="t"><b>Catálogo Anatômico</b><small>41 músculos mapeados com estimativa de recuperação neuromuscular</small></div></div>
      </div>

      <!-- SEÇÃO 6: APOIO E COMUNIDADE -->
      <div class="sec-h"><b>Apoio &amp; Comunidade</b></div>
      <div class="glass pad" style="display:flex;flex-direction:column;gap:10px;margin-bottom:16px">
        <p style="font-size:13px;color:var(--soft);margin:0 0 4px">Este app é gratuito e independente. Você pode apoiar o desenvolvimento ou avaliar a sua experiência:</p>
        <button type="button" class="btn pri block" id="btnApoiarPixForce" style="display:flex;align-items:center;justify-content:center;gap:8px">
          ${Icons.get('heart-handshake', 20)}
          Apoiar com PIX ou Bitcoin
        </button>
        <div style="display:flex;gap:10px">
          <button type="button" class="btn sec flex1" id="btnAvaliarAppForce" style="display:flex;align-items:center;justify-content:center;gap:6px">
            ${Icons.get('star', 20)}
            Avaliar (1 a 5 estrelas)
          </button>
          <button type="button" class="btn sec flex1" id="btnSugerirForce" style="display:flex;align-items:center;justify-content:center;gap:6px">
            ${Icons.get('message-square-text', 20)}
            Sugerir / Feedback
          </button>
        </div>
      </div>
    `;
    }
    static bindEvents(container, { storage, sheet, toast, backup, historyExport, onReload }) {
        const btnInstPwa = container.querySelector('#btnInstalarPwaForce');
        if (btnInstPwa) {
            btnInstPwa.onclick = () => {
                if (window.deferredPwaPromptForce) {
                    window.deferredPwaPromptForce.prompt();
                    window.deferredPwaPromptForce.userChoice.then(choiceResult => {
                        if (choiceResult.outcome === 'accepted')
                            toast.show('Instalação iniciada!');
                        window.deferredPwaPromptForce = null;
                    });
                }
                else {
                    sheet.open(`
            <h3 style="margin-top:0">Instalação do Fit Força</h3>
            <p style="font-size:14px;color:var(--soft);line-height:1.5">Para instalar este aplicativo no seu aparelho:</p>
            <div class="glass pad" style="margin:12px 0;font-size:13px;line-height:1.6">
              <b>No Chrome / Android:</b> Toque no menu (três pontos) e selecione <b>"Instalar aplicativo"</b>.<br><br>
              <b>No Safari / iOS:</b> Toque em <b>Compartilhar</b> e selecione <b>"Adicionar à Tela de Início"</b>.
            </div>
            <button class="btn pri block" id="bOkInstF">Entendido</button>
          `);
                    const bOkInstF = document.querySelector('#bOkInstF');
                    if (bOkInstF)
                        bOkInstF.onclick = () => sheet.close();
                }
            };
        }
        const btnJson = container.querySelector('#btnExportJsonForce');
        if (btnJson) {
            btnJson.onclick = () => {
                const envelope = backup.buildEnvelope();
                const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
                CsvExporterAdapter.downloadBlob(blob, `fit-forca-backup-${FormatUtils.getTodayIso()}.json`);
                toast.show('Backup JSON gerado com sucesso.');
            };
        }
        const btnCsv = container.querySelector('#btnExportCsvForce');
        if (btnCsv) {
            btnCsv.onclick = () => {
                CsvExporterAdapter.downloadBlob(historyExport.buildBlob(), `fit-forca-series-${FormatUtils.getTodayIso()}.csv`);
                toast.show('Exportação CSV gerada com sucesso.');
            };
        }
        const inpImport = container.querySelector('#inpImportJsonForce');
        if (inpImport) {
            inpImport.onchange = ev => {
                const file = ev.target.files && ev.target.files[0];
                if (!file)
                    return;
                const reader = new FileReader();
                reader.onload = e => {
                    const r = backup.restoreFromText(String(e.target.result));
                    if (r.kind === 'fichas') {
                        toast.show('Esse arquivo é de fichas, não de backup. Importe em Treino › Fichas.');
                    }
                    else if (r.error) {
                        toast.show(r.error);
                    }
                    else {
                        toast.show('Backup restaurado! Recarregando...');
                        setTimeout(() => window.location.reload(), 1000);
                    }
                    ev.target.value = '';
                };
                reader.onerror = () => toast.show('Não foi possível ler o arquivo.');
                reader.readAsText(file);
            };
        }
        const btnCrossExport = container.querySelector('#btnExportCrossSyncForce');
        if (btnCrossExport) {
            btnCrossExport.onclick = async () => {
                try {
                    const env = await storage.exportCrossAppEnvelope();
                    const blob = new Blob([JSON.stringify(env, null, 2)], { type: 'application/json' });
                    CsvExporterAdapter.downloadBlob(blob, `fit-forca-sync-${FormatUtils.getTodayIso()}.json`);
                    toast.show('Pacote de sincronização exportado para o Fit Smart.');
                }
                catch (e) {
                    toast.show('Falha ao exportar sincronização: ' + e.message);
                }
            };
        }
        const inpCrossImport = container.querySelector('#inpImportCrossSyncForce');
        if (inpCrossImport) {
            inpCrossImport.onchange = ev => {
                const file = ev.target.files && ev.target.files[0];
                if (!file)
                    return;
                const reader = new FileReader();
                reader.onload = async (e) => {
                    try {
                        const res = await storage.importCrossAppEnvelope(String(e.target.result));
                        toast.show(res.updatedWeight ? `Peso sincronizado (${res.weightKg} kg)!` : 'Pacote validado sem alterações de peso.');
                        if (onReload)
                            onReload();
                    }
                    catch (err) {
                        toast.show(err.message || 'Pacote de sincronização inválido.');
                    }
                    ev.target.value = '';
                };
                reader.readAsText(file);
            };
        }
        const btnReset = container.querySelector('#btnResetDataForce');
        if (btnReset) {
            btnReset.onclick = () => {
                sheet.open(`
          <h3 style="margin-top:0;color:var(--bad)">Apagar Todos os Dados</h3>
          <p style="color:var(--soft);font-size:13px">Esta ação apagará permanentemente todos os seus treinos, cargas, histórico e chaves de segurança deste aparelho. Esta operação é irreversível.</p>
          <div style="display:flex;gap:10px;margin-top:16px">
            <button type="button" class="btn sec flex1" id="btnCancelResetForce">Cancelar</button>
            <button type="button" class="btn dng flex1" id="btnConfirmResetForce">Sim, Apagar Tudo</button>
          </div>
        `);
                const btnCancel = document.querySelector('#btnCancelResetForce');
                if (btnCancel)
                    btnCancel.onclick = () => sheet.close();
                const btnConfirm = document.querySelector('#btnConfirmResetForce');
                if (btnConfirm) {
                    btnConfirm.onclick = async () => {
                        if (typeof storage.wipeAllData === 'function') {
                            await storage.wipeAllData();
                        }
                        else {
                            localStorage.removeItem('fit-forca-v1');
                            localStorage.removeItem('fit-forca-v1.vault-meta');
                        }
                        window.location.reload();
                    };
                }
            };
        }
        const openDoacao = (tab = undefined, fallbackMsg = 'Módulo indisponível.') => {
            if (window.Doacao && typeof window.Doacao.abrir === 'function') {
                window.Doacao.abrir(tab);
            }
            else {
                toast.show(fallbackMsg);
            }
        };
        const btnApoiar = container.querySelector('#btnApoiarPixForce');
        if (btnApoiar)
            btnApoiar.onclick = () => openDoacao(undefined, 'Módulo de doação indisponível.');
        const btnAvaliar = container.querySelector('#btnAvaliarAppForce');
        if (btnAvaliar)
            btnAvaliar.onclick = () => openDoacao('avaliar', 'Módulo de avaliação indisponível.');
        const btnSugerir = container.querySelector('#btnSugerirForce');
        if (btnSugerir)
            btnSugerir.onclick = () => openDoacao('sugerir', 'Módulo de feedback indisponível.');
    }
}
