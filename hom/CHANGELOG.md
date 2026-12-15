# Changelog — Fit Força

## [1.14.0] - 2026-12-08
### Adicionado (`feat`)
- **Substituição da imagem nos cards de `Treino › Hoje` e da aba `Músculos` (`TrainingViewController` + `MusclesViewController` + `MuscleSheets`):**
  - Cada exercício no plano de **Treino › Hoje** exibe agora a miniatura da mídia customizada (imagem, GIF ou vídeo curto em loop) ou botão tátil rápido para subir mídia em 1 toque.
  - Na aba **Músculos**, cada card (`.mcard .mimg`) e o topo da ficha (`.dhero`) substituem a imagem anatômica padrão pela mídia customizada (`muscle:<id>`), com upload, troca e restauração da imagem padrão diretamente na ficha do músculo.

## [1.13.0] - 2026-12-08
### Adicionado (`feat`)
- **Mídia customizada por atividade — Imagem, GIF ou Vídeo curto (`ExerciseMediaModel` + `ExerciseMediaStore` + `ExerciseEditorSheet` + `LiveWorkoutView` + `TrainingViewController`):**
  - Permite subir imagens (`JPG/PNG/WebP` até `8 MB`), `GIF` animado ou vídeos curtos (`MP4/WebM/MOV` até `15 MB`) para qualquer exercício, salvos 100% localmente em **IndexedDB** dedicado (`fit-forca-media-v1`, sem consumir cota de `localStorage`), com bloqueio de `image/svg+xml` contra XSS.
  - Upload, preview em loop (`autoplay loop muted playsinline`) e remoção no editor de exercício (`ExerciseEditorSheet`).
  - Exibição automática no **Treino ao Vivo** (banner clicável + atalho `Mídia`/`Ver mídia`) e miniaturas clicáveis em **Treino › Exercícios** com player/preview ampliado no `BottomSheet`.
  - Diretiva CSP atualizada com `media-src 'self' blob: data:` para reprodução segura de vídeos locais.

## [1.12.0] - 2026-12-08
### Adicionado (`feat`)
- **Tipos de série no Treino ao Vivo (`LiveWorkout` + `LiveWorkoutView`):** botão tátil por linha para alternar entre **Válida (`S`)**, **Aquecimento (`W`)**, **Drop-set (`D`)** e **Falha (`F`)**. Séries de aquecimento (`W`) são excluídas automaticamente da contagem de volume válido semanal.
- **Calculadora de Anilhas com 1 toque (`LiveWorkoutView` + `TrainingViewController`):** botão de anilha direto na célula de carga (`kg`) de cada série pré-preenchendo o peso real no bottom-sheet, com seletor de barra (`Olímpica 20 kg`, `Barra W 10 kg`, `Sem barra 0 kg`) e visualização gráfica dos discos por lado.
- **Timer de Descanso Tátil (`LiveWorkoutView` + `RestTimerService`):** controles rápidos `-15s`, `+15s` e `Pular` no cartão fixo de descanso, com alerta sonoro via Web Audio API e feedback háptico (`navigator.vibrate`).
- **Balanço Muscular & Volume Semanal integrado ao Mapa Anatômico (`WeeklySummaryModel` + `BodyMapRenderer.renderVolume` + `TodayViewController` + `MuscleSheets` + `MusclesViewController`):** alternador `Prontidão | Volume 7d (10–20 sér.)` no mapa corporal com selos numéricos de séries válidas por região, indicador semanal nos cards de músculo e barra de meta `10–20` séries na ficha de cada músculo.

## [1.11.2] - 2026-12-08
### Corrigido (`fix`)
- **Redesign Mobile-Native de botões, controles e silhueta de smartphone (`stk-fit-core` v1.1.1):**
  - Moldura de smartphone (`490px` centralizada com bordas `34px` em telas `>= 560px` e borda a borda no celular), eliminando o estiramento de botões para `1200px` em telas largas.
  - Botões squircle nativos iOS/OneUI (`.btn` `border-radius: 16px`, `min-height: 50px`, feedback tátil `scale(0.97)`, `.btn.sm` e `.it .btn` calibrados) e conversão dos botões secundários de `Configurações` em células agrupadas alinhadas à esquerda com chevron SVG nativo.
  - Correção do seletor `.qa.pri span` (preservando wrapper `.qa` transparente e estilizando apenas o tile squircle `58×58px`), remoção do azul hardcoded em modo escuro (`.segc`, `.seg`, `.tabs`, `.mini`, `.pp-k`) e indicador pílula na bottom navigation bar (`nav a.on span`).
  - Substituição da grade web de temas por carrossel horizontal swipeable (`scroll-snap-type: x mandatory`) de mini-smartphones em `Configurações › Aparência`.

## [1.11.1] - 2026-12-08
### Corrigido (`fix`)
- **Invalidação imediata de cache do Service Worker em `/hom/` e produção (`sw.js`):** adicionado `self.skipWaiting()` no `install` (evitando SW preso em `waiting`), limpeza explícita de caches `homforca-*` além de `forca-*` no `activate`, e leitura escopada `caches.open(VERSAO)` no `fetch` (impedindo `caches.match` global de retornar módulos JS/CSS antigos de versões anteriores).

## [1.11.0] - 2026-12-08
### Adicionado (`feat`)
- **10 Temas de Design System + Seletor em Configurações (`stk-fit-core` v1.1.0):** integração completa dos 10 Design Systems baseados em benchmarks globais de Fitness/Esportes e Adobe Spectrum 2 (`01 Kinetic Endurance`, `02 Biometric Stealth`, `03 Iron Hypertrophy`, `04 Circadian Aura`, `05 Volt Studio HIIT`, `06 Macro Precision`, `07 Watts HUD Virtual`, `08 Alpine Expedition`, `09 Atelier Luxe`, `10 Spectrum Emerald`) além do `00 Aero Blue (Padrão)`.
- **Galeria interativa em `Configurações › Aparência` (`ThemePickerRenderer` + `ThemeManager`):** permite trocar o Design System do aplicativo ao vivo em modo Claro, Escuro ou Automático, sincronizando tokens CSS, geometria de cartões/CTAs, `<meta name="theme-color">` e gradientes SVG (`#gRing`), com persistência Local-First em `state.dsTheme`.

## [1.10.3] - 2026-12-04
### Corrigido (`fix`)
- **Persistência de tela, sub-abas, filtros e rolagem no reload (`F5`):** URLs com sub-rota (`#treino/hoje`, `#treino/fichas`, `#treino/hist`, `#treino/ex`) + `sessionStorage` (`fit_forca_ui_v1`) preservam a sub-aba ativa de Treino, filtros/busca de Músculos e Exercícios, posição de rolagem (`scrollY`) e sessão desbloqueada na mesma aba dentro da janela de atividade (`RELOCK_AFTER_MS`).

## [1.10.2] - 2026-12-04
### Corrigido (`fix`)
- **Responsividade multi-tela (`styles.css` + `stk-fit-core` `tokens-base.css` v1.0.2):** adicionados breakpoints canônicos de Tablet (`>= 600px`, container `760px`, grade `3` colunas), Notebook (`>= 1024px`, container `1040px`, grade `4` colunas) e Monitor Grande (`>= 1200px`, container `1200px`, grade `5` colunas, `.sheet` flutuante arredondada), eliminando a trava mobile-only de `480px`.
- **Acessibilidade tátil em telas pequenas (`<= 360px`):** `.del` e `.btn.sm` com alvo mínimo `--stk-touch-min` (`44px`) e `.stp2 button` elevado de `28px` para `36px`.

## [1.10.1] - 2026-12-04
### Segurança & Hardening
- **Bypass de recuperação de PIN corrigido (`SecurityRecoveryService`):** rejeita frases BIP39 arbitrárias sem correspondência criptográfica com `seedHash`.
- **Content-Security-Policy (CSP):** adicionada diretiva restritiva em `index.html`.
- **XSS, Prototype Pollution & CSV Injection:** escape em `_renderWords` (`AppController`), `FormatUtils.escapeHtml`, `FinancIcons.svg`, `HtmlSanitizer.safeUrl`, filtro de chaves de protótipo em `BackupService` e `HistoricalRecordsModel`, neutralização de fórmulas (`=`, `+`, `-`, `@`) em `CsvExporterAdapter`, e correção da regex invertida em `stk-pkt-pii-sanitizer.js`.
- **Núcleo `stk-fit-core` v1.0.1:** sincronização `sync-core.mjs` corrigida para `stk-wb-fit-force`/`stk-wb-fit-smart`, `bytesToBase64` em chunks, checksum obrigatório em `CrossAppSyncEnvelope`, limites PBKDF2 em `VaultCipher`, `PinGuardService` serializado, `MuscleRecoveryModel` corrigido.

### Corrigido
- **CRUD de Exercícios & Filtros por Categoria (`ExerciseEditorSheet`, `TrainingViewController`, `ExerciseService`):** corrigido filtro de categoria (`m.c` em vez de `m.r`) e grupos canônicos (`m.g`), restaurando os 41 músculos nos seletores e todos os filtros de categoria em `Treino › Exercícios`.
- **Apagar todos os dados (LGPD):** `wipeAllData()` limpa simultaneamente `localStorage` e `IndexedDbVaultStore`.
- **Cofre & Persistência (`LocalStorageFitnessAdapter`, `BottomSheet`, `Program`):** fila serializada no IndexedDB, bloqueio de sobrescrita quando cofre está travado, `dismissible: false` no modal de desbloqueio e reaplicação de tema/descanso pós-desbloqueio.
- **Regras de Negócio:** propagação de renomeação de exercício para `log`, `hc` e `ult`; correção de timezone local na exportação cross-app; clamp de carga/reps/peso/descanso; barra `0 kg` em `PlateCalculatorModel`; inclusão de músculos secundários em `WeeklySummaryModel.neglectedByCategory`; correção da aba `'sugerir'` no botão Feedback; e `sw.js` validando `res.ok`.

## [1.9.2] - 2026-12-03
### Corrigido
- **Padronização de campos e ações nos modais de edição (`styles.css`, `ExerciseEditorSheet`, `FichaEditorSheet`):** `text-overflow: ellipsis` em todos os `<select>`, foco canônico em `<textarea>` e alinhamento de altura (50px) entre botões primários e de exclusão.

## [1.9.1] - 2026-12-03
### Corrigido
- **Desmarcar exercício ou série marcada por engano:**
  - `PlanService.toggleExercise` permite desmarcar (com Desfazer) exercícios marcados na tela `Hoje`, na ficha do músculo (`MuscleSheets`) e em `Treino › Exercícios` (`No treino` ↔ `+ Hoje`).
  - No treino ao vivo (`LiveWorkoutView`), adicionadas ações `Desmarcar` (desmarca todas as séries do exercício em 1 toque) e `- Remover última` (remove série adicionada por engano), além do toggle individual por série com parada automática do timer.

## [1.9.0] - 2026-12-03
### Adicionado
- **Usar ficha de exercício diretamente na tela `Hoje` (`#hojeFichas`) e em `Treino › Hoje` (`#hojeFichaBar`):** Usuário ou Treinador pode selecionar qualquer ficha salva em 1 toque para carregar o treino de hoje (com Desfazer), editar a ficha ou criar uma nova ficha direto da tela `Hoje`.

## [1.8.0] - 2026-12-03
### Adicionado
- **CRUD completo de Exercícios (`Treino › Exercícios`):** cadastrar novo exercício (`ExerciseEditorSheet`), editar nome/músculo principal/secundários/grupo/séries/dica (propagando renomeação para plano e fichas) e excluir com Desfazer (Undo).
- **CRUD completo de Fichas (`Treino › Fichas`):** botão `+ Nova ficha`, editor completo (`FichaEditorSheet`) para cadastrar e editar nome, exercícios, ordem (`↑`/`↓`) e séries (`-`/`+`), além de excluir com Desfazer.
- **Navegação fluida na lista de Exercícios:** busca em tempo real + filtros por categoria muscular em rolagem livre na página (removida caixa travada de `max-height: 300px`), botão `+ Hoje` direto em cada item e atalho rápido em `Treino › Hoje`.

### Corrigido
- **Navegação da lista de exercícios em `Treino › Hoje` (`ExercisePicker`):** removido corte de 40 itens, removida seleção em `pointerdown` que impedia rolar a lista por toque/scrollbar e fechamento precoce no `blur`; adicionada navegação por teclado (`↑`/`↓`/`Enter`/`Escape`), botão limpar busca e cadastro rápido inline.

## [1.7.0] - 2026-12-03
### Adicionado
- **Núcleo compartilhado (`stk-fit-core`)**: integração canônica com `PinCryptoCore`, `PinLockPolicy`, `PinGuardService`, `StateTransactionService`, `HtmlSanitizer`, `IndexedDbVaultStore`, `CrossAppSyncEnvelope`, `WakeLockManager`, `ResilientTimerCore` e `tokens-base.css`.
- **Persistência IndexedDB + Cofre AES-256-GCM opcional em repouso**: migração automática de `localStorage`, desbloqueio de cofre na inicialização e toggle em Configurações › Segurança.
- **Sincronização Cross-App portátil (`stk-fitness-sync-v1`)**: exportação/importação de peso corporal e treinos com verificação SHA-256 e cifragem opcional independente de domínio/origem.
- **UX de academia (PWA Mobile)**: `WakeLockManager` mantendo tela acesa durante `LiveWorkout` e descanso ativo, `RestTimerService` resiliente a segundo plano via `visibilitychange` + `AudioContext` reutilizado + feedback háptico.
- **Automação de Service Worker (`tools/sync-sw.mjs`)**: pré-cache de 100% dos módulos JS/CSS/JSON em `src/` vinculado automaticamente ao SemVer (`package.json`).

### Alterado
- **Refatoração de `SettingsViewController`**: fatiado em `TrainingSettingsSection`, `SecuritySettingsSection` e `DataSettingsSection` (remoção de ~420 linhas de código legado duplicado) com blindagem XSS (`HtmlSanitizer`) e testes estáticos.
