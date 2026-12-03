# Changelog — Fit Força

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
