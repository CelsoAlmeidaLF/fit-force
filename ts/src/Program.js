import { LocalStorageFitnessAdapter } from './infrastructure/storage/LocalStorageFitnessAdapter.js';
import { sharedExerciseMediaStore } from './infrastructure/storage/ExerciseMediaStore.js';
import { ExerciseService } from './application/services/ExerciseService.js';
import { WorkoutService } from './application/services/WorkoutService.js';
import { PlanService } from './application/services/PlanService.js';
import { BackupService } from './application/services/BackupService.js';
import { HistoryExportService } from './application/services/HistoryExportService.js';
import { MuscleReadinessService } from './application/services/MuscleReadinessService.js';
import { RestTimerService } from './application/services/RestTimerService.js';
import { FichaService } from './application/services/FichaService.js';
import { ThemeManager } from './ui/components/ThemeManager.js';
import { MuscleSheets } from './ui/components/MuscleSheets.js';
import { BottomSheet } from './ui/components/BottomSheet.js';
import { Toast } from './ui/components/Toast.js';
import { TodayViewController } from './ui/controllers/TodayViewController.js';
import { MusclesViewController } from './ui/controllers/MusclesViewController.js';
import { TrainingViewController } from './ui/controllers/TrainingViewController.js';
import { WeekViewController } from './ui/controllers/WeekViewController.js';
import { SettingsViewController } from './ui/controllers/SettingsViewController.js';
import { AppController } from './ui/controllers/AppController.js';

/**
 * Entrypoint Canônico da Aplicação Fit Força
 * Arquitetura Hexagonal com Injeção de Dependência via Construtor (SOLID)
 */
export class Program {
  constructor() {
    // 1. Camada de Infraestrutura (Adapters)
    this.storageAdapter = new LocalStorageFitnessAdapter();

    // 2. Camada de Aplicação (Use Cases & Services)
    this.exerciseService = new ExerciseService(this.storageAdapter);
    this.workoutService = new WorkoutService(this.storageAdapter, this.exerciseService);
    this.planService = new PlanService(this.storageAdapter, this.exerciseService);
    this.backupService = new BackupService(this.storageAdapter);
    this.historyExportService = new HistoryExportService(this.storageAdapter, this.exerciseService, this.workoutService);
    this.fichaService = new FichaService(this.storageAdapter);
    this.readinessService = new MuscleReadinessService(this.storageAdapter, this.exerciseService);
    this.timerService = new RestTimerService(this.storageAdapter.loadState().rest || 90);

    // 3. Componentes de UI Reutilizáveis
    this.bottomSheet = new BottomSheet(
      document.querySelector('#scrim'),
      document.querySelector('#sheet')
    );
    this.toast = new Toast(document.querySelector('#toast'));
    this.themeManager = new ThemeManager(this.storageAdapter);
    this.themeManager.apply();

    this.muscleSheets = new MuscleSheets({
      storage: this.storageAdapter,
      readiness: this.readinessService,
      exerciseService: this.exerciseService,
      planService: this.planService,
      sheet: this.bottomSheet,
      toast: this.toast,
      onChange: () => { this.todayController.render(); this.musclesController.render(); }
    });

    // 4. Controllers Especializados (Injeção de Dependências)
    this.todayController = new TodayViewController(
      this.storageAdapter,
      this.readinessService,
      this.exerciseService,
      this.bottomSheet,
      this.toast,
      this.planService,
      this.muscleSheets,
      this.fichaService
    );

    this.musclesController = new MusclesViewController(
      this.storageAdapter,
      this.readinessService,
      this.exerciseService,
      this.muscleSheets
    );

    // Toque numa região do corpo: abre Músculos já filtrada por ela
    this.todayController.onRegionSelect = reg => {
      this.musclesController.filterByRegion(reg);
      window.location.hash = 'musculos'; // o hashchange renderiza a aba já filtrada
    };

    this.trainingController = new TrainingViewController(
      this.storageAdapter,
      this.workoutService,
      this.exerciseService,
      this.timerService,
      this.bottomSheet,
      this.toast,
      this.planService,
      this.fichaService,
      this.muscleSheets
    );

    // Integra uso/criação de fichas direto da tela Hoje -> Treino › Hoje
    this.todayController.onOpenFichaEditor = id => this.trainingController.openFichaEditor(id);
    this.todayController.onOpenTodayTraining = () => {
      this.trainingController.openTodayTab();
      window.location.hash = 'treino';
    };
    this.todayController.onPlanChange = () => this.trainingController.renderPlanView();
    this.trainingController.onFichasChange = () => this.todayController.render();

    this.weekController = new WeekViewController(
      this.storageAdapter,
      this.readinessService,
      this.exerciseService,
      this.bottomSheet,
      this.workoutService
    );

    this.settingsController = new SettingsViewController(
      this.storageAdapter,
      this.bottomSheet,
      this.toast,
      this.backupService,
      this.historyExportService,
      this.themeManager
    );

    // 5. Orquestrador Central de Interface
    this.appController = new AppController({
      todayController: this.todayController,
      musclesController: this.musclesController,
      trainingController: this.trainingController,
      weekController: this.weekController,
      settingsController: this.settingsController,
      restTimerService: this.timerService,
      bottomSheet: this.bottomSheet,
      toast: this.toast
    });
  }

  async start() {
    try {
      const hydration = await this.storageAdapter.hydrateFromIndexedDb();
      if (hydration && hydration.locked) {
        this._promptVaultUnlock();
        this.registerServiceWorker();
        return;
      }
    } catch (err) {
      console.warn('[Program] Hidratação IndexedDB ignorada:', err);
    }
    try {
      await sharedExerciseMediaStore.preloadAll();
    } catch (_) {}
    this.themeManager.apply();
    this.appController.init();
    this.registerServiceWorker();
  }

  _promptVaultUnlock() {
    const icEye = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
    const icEyeOff = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>';
    this.bottomSheet.open(`
      <h3 style="margin-top:0">Desbloquear Cofre Local</h3>
      <p style="font-size:13px;color:var(--soft)">Seus dados estão cifrados em repouso (AES-256-GCM). Digite a senha do cofre para continuar.</p>
      <div class="f" style="position:relative;margin:12px 0">
        <input type="password" id="inpVaultUnlockForce" placeholder="Senha do cofre" autocomplete="current-password" style="padding-right:42px">
        <button type="button" id="btnToggleVaultUnlockForce" aria-label="Mostrar senha" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;border:0;color:var(--soft);cursor:pointer;display:flex;align-items:center">${icEye}</button>
      </div>
      <div id="vaultUnlockErrForce" style="color:var(--bad);font-size:12px;min-height:18px;margin-bottom:8px"></div>
      <button type="button" class="btn pri block" id="btnDoVaultUnlockForce">Desbloquear</button>
    `, { dismissible: false });
    const inp = document.querySelector('#inpVaultUnlockForce');
    const tog = document.querySelector('#btnToggleVaultUnlockForce');
    const err = document.querySelector('#vaultUnlockErrForce');
    const btn = document.querySelector('#btnDoVaultUnlockForce');
    if (tog && inp) {
      tog.onclick = () => {
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        tog.innerHTML = show ? icEyeOff : icEye;
        tog.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
      };
    }
    if (btn && inp) {
      btn.onclick = async () => {
        try {
          const unlockedState = await this.storageAdapter.unlockVault(inp.value);
          if (unlockedState && this.themeManager) this.themeManager.apply(unlockedState.mode || 'auto');
          if (unlockedState && this.timerService && unlockedState.rest) this.timerService._defaultSeconds = Number(unlockedState.rest) || 90;
          this.bottomSheet.close();
          this.appController.init();
        } catch (e) {
          if (err) err.textContent = 'Senha incorreta. Tente novamente.';
        }
      };
    }
  }

  registerServiceWorker() {
    if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      const hadController = !!navigator.serviceWorker.controller;
      let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || reloading) return;
        reloading = true;
        window.location.reload();
      });
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .then(reg => {
          reg.update().catch(() => {});
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') reg.update().catch(() => {});
          });
        })
        .catch(err => {
          console.warn('[Program] Falha ao registrar Service Worker:', err);
        });
    }
  }
}

// Alias Canônico de Retrocompatibilidade
export const App = Program;

// Inicialização segura no carregamento do DOM
if (typeof window !== 'undefined') {
  const boot = () => {
    window.program = new Program();
    window.program.start();
  };
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}


/* StkSystemBars: sincroniza topo (status bar) e rodape (nav bar) do celular com --bg do app */
(function(){
  function toHex(c){
    if(!c)return null;
    if(c[0]==="#")return c;
    var m=c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if(!m)return null;
    return "#"+[m[1],m[2],m[3]].map(function(x){return ("0"+(+x).toString(16)).slice(-2)}).join("");
  }
  function syncBars(){
    try{
      var cs=getComputedStyle(document.documentElement);
      var raw=(cs.getPropertyValue("--bg")||"").trim()||getComputedStyle(document.body).backgroundColor;
      var hex=toHex(raw);
      if(!hex)return;
      var metas=document.querySelectorAll("meta[name=theme-color]");
      if(!metas.length){
        var m=document.createElement("meta");m.name="theme-color";document.head.appendChild(m);metas=[m];
      }
      metas.forEach(function(m,i){if(i>0)m.remove();else{m.removeAttribute("media");m.setAttribute("content",hex);}});
      document.documentElement.style.backgroundColor=hex;
      var r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);
      var scheme=(0.299*r+0.587*g+0.114*b)<128?"dark":"light";
      document.documentElement.style.colorScheme=scheme;
      var cm=document.querySelector("meta[name=color-scheme]");
      if(!cm){cm=document.createElement("meta");cm.name="color-scheme";document.head.appendChild(cm);}
      cm.setAttribute("content",scheme);
    }catch(e){}
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",syncBars);else syncBars();
  window.addEventListener("arenapro:themechange",syncBars);
  window.addEventListener("storage",syncBars);
  try{
    new MutationObserver(syncBars).observe(document.documentElement,{attributes:true,attributeFilter:["data-mode","data-theme","data-club","class","style"]});
  }catch(e){}
})();
