/* Fit Força — service worker modular. Troque VERSAO a cada atualização do app. */
const VERSAO = 'forca-v1.18.2-20261215';
const ARQUIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './catalogo_icones.html',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './assets/corpo/back-dark.webp',
  './assets/corpo/back-light.webp',
  './assets/corpo/front-dark.webp',
  './assets/corpo/front-light.webp',
  './src/Program.js',
  './src/apoio/apoio.css',
  './src/apoio/stk-pkt-doacao.js',
  './src/apoio/stk-pkt-erros.js',
  './src/apoio/stk-pkt-feedback.js',
  './src/apoio/stk-pkt-financ-icons.js',
  './src/apoio/stk-pkt-ponte.js',
  './src/apoio/stk-pkt-qrcode.js',
  './src/application/services/BackupService.js',
  './src/application/services/ExerciseService.js',
  './src/application/services/FichaService.js',
  './src/application/services/HistoryExportService.js',
  './src/application/services/MuscleReadinessService.js',
  './src/application/services/PinGuardService.js',
  './src/application/services/PlanService.js',
  './src/application/services/RestTimerService.js',
  './src/application/services/StateTransactionService.js',
  './src/application/services/StudentManagementService.js',
  './src/application/services/WorkoutService.js',
  './src/domain/catalogs/BodyMap.js',
  './src/domain/catalogs/ExerciseCatalog.js',
  './src/domain/catalogs/MuscleCatalog.js',
  './src/domain/catalogs/musculos_completo.json',
  './src/domain/entities/Exercise.js',
  './src/domain/entities/LiveWorkout.js',
  './src/domain/entities/Muscle.js',
  './src/domain/entities/WorkoutSession.js',
  './src/domain/models/BodyReadinessModel.js',
  './src/domain/models/CalorieCalculatorModel.js',
  './src/domain/models/DesignSystemThemeCatalog.js',
  './src/domain/models/ExerciseMediaModel.js',
  './src/domain/models/ExerciseSearchModel.js',
  './src/domain/models/HistoricalRecordsModel.js',
  './src/domain/models/MuscleRecoveryModel.js',
  './src/domain/models/OneRepMaxModel.js',
  './src/domain/models/PinLockPolicy.js',
  './src/domain/models/PlateCalculatorModel.js',
  './src/domain/models/ProgressionModel.js',
  './src/domain/models/SampleDataPolicy.js',
  './src/domain/models/WeeklySummaryModel.js',
  './src/domain/models/WeeklyVolumeModel.js',
  './src/domain/models/WorkoutLogModel.js',
  './src/domain/models/WorkoutSuggestionModel.js',
  './src/domain/ports/IFitnessStoragePort.js',
  './src/domain/utils/FormatUtils.js',
  './src/domain/utils/HtmlSanitizer.js',
  './src/infrastructure/audio/ResilientTimerCore.js',
  './src/infrastructure/audio/WebAudioTimerAdapter.js',
  './src/infrastructure/device/WakeLockManager.js',
  './src/infrastructure/export/CsvExporterAdapter.js',
  './src/infrastructure/export/PdfExporterAdapter.js',
  './src/infrastructure/platform/DevicePlatform.js',
  './src/infrastructure/security/BiometricsAdapter.js',
  './src/infrastructure/security/PinCryptoCore.js',
  './src/infrastructure/security/SecurityRecoveryService.js',
  './src/infrastructure/security/stk-pkt-audit-trail.js',
  './src/infrastructure/security/stk-pkt-bip39-pt.js',
  './src/infrastructure/security/stk-pkt-pii-sanitizer.js',
  './src/infrastructure/security/stk-pkt-secure-vault.js',
  './src/infrastructure/security/stk-pkt-security-certificate.js',
  './src/infrastructure/storage/CrossAppSyncEnvelope.js',
  './src/infrastructure/storage/ExerciseMediaStore.js',
  './src/infrastructure/storage/FirebaseFitnessAdapter.js',
  './src/infrastructure/storage/IndexedDbVaultStore.js',
  './src/infrastructure/storage/LocalStorageFitnessAdapter.js',
  './src/ui/assets/AppIcon.js',
  './src/ui/components/BodyMapRenderer.js',
  './src/ui/components/BottomSheet.js',
  './src/ui/components/DesktopAuthForm.js',
  './src/ui/components/DesktopSidebarController.js',
  './src/ui/components/ExerciseEditorSheet.js',
  './src/ui/components/ExercisePicker.js',
  './src/ui/components/FichaEditorSheet.js',
  './src/ui/components/Icons.js',
  './src/ui/components/LiveWorkoutView.js',
  './src/ui/components/MuscleFigureRenderer.js',
  './src/ui/components/MuscleSheets.js',
  './src/ui/components/PinPad.js',
  './src/ui/components/ThemeManager.js',
  './src/ui/components/ThemePickerRenderer.js',
  './src/ui/components/Toast.js',
  './src/ui/components/WorkoutLogSheet.js',
  './src/ui/controllers/AppController.js',
  './src/ui/controllers/MusclesViewController.js',
  './src/ui/controllers/ProManagementViewController.js',
  './src/ui/controllers/SettingsViewController.js',
  './src/ui/controllers/TodayViewController.js',
  './src/ui/controllers/TrainingViewController.js',
  './src/ui/controllers/WeekViewController.js',
  './src/ui/controllers/settings/DataSettingsSection.js',
  './src/ui/controllers/settings/SecuritySettingsSection.js',
  './src/ui/controllers/settings/TrainingSettingsSection.js',
  './src/ui/styles/design-system-themes.css',
  './src/ui/styles/styles.css',
  './src/ui/styles/tokens-base.css'
];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(
        ks.filter(k => (k.startsWith('forca-') || k.startsWith('homforca-')) && k !== VERSAO)
          .map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });

/* Página: rede primeiro (pega a versão nova), cache se estiver offline. Demais arquivos: cache da VERSAO atual primeiro. */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    const reqUrl = new URL(req.url);
    const isRootNav = reqUrl.pathname === '/' || reqUrl.pathname.endsWith('/') || reqUrl.pathname.endsWith('/index.html');
    e.respondWith(fetch(req, { cache: 'no-store' }).then(r => {
      if (r && r.ok && r.status === 200) {
        const c = r.clone();
        caches.open(VERSAO).then(x => x.put(isRootNav ? './index.html' : req, c));
      }
      return r;
    }).catch(() => caches.open(VERSAO).then(c => c.match(isRootNav ? './index.html' : req).then(m => m || c.match('./index.html')))));
    return;
  }
  e.respondWith(caches.open(VERSAO).then(cache => cache.match(req).then(r => r || fetch(req).then(res => {
    if (res && res.ok && res.status === 200 && res.type === 'basic') {
      cache.put(req, res.clone());
    }
    return res;
  }))));
});
