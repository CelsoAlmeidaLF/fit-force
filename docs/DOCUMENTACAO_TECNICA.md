# Documentação Técnica — Fit Força (`v1.14.0`)

**Projeto:** Fit Força (Treino de Força, Progressão de Carga & Mapa Muscular)  
**Diretório:** `11. STK-CRM-FITNESS/preview/stk-wb-fit-force`  
**URL de Homologação:** https://celsoalmeidalf.github.io/fit-force/hom/  
**Arquitetura:** Hexagonal (Ports & Adapters) · PWA Local-First  
**Data:** 2026-12-10  

---

## 1. Índice

1. [Índice](#1-índice)
2. [Apresentação](#2-apresentação)
3. [Arquitetura](#3-arquitetura)
4. [Regras de Negócio](#4-regras-de-negócio)
5. [Regras Técnicas](#5-regras-técnicas)
6. [Requisitos Funcionais](#6-requisitos-funcionais)
7. [Requisitos Não Funcionais](#7-requisitos-não-funcionais)
8. [Critérios de Aceite](#8-critérios-de-aceite)
9. [Critérios de Teste](#9-critérios-de-teste)
10. [Glossário](#10-glossário)
11. [Referências](#11-referências)

---

## 2. Apresentação

O **Fit Força** é um aplicativo Web Progressivo (PWA) local-first para praticantes de musculação e treino de força. Desenvolvido em Arquitetura Hexagonal com 10 temas de Design System, oferece:
- **Treino ao Vivo (`LiveWorkoutView`):** registro de séries com tipos (`W` Aquecimento, `S` Válida, `D` Drop-set, `F` Falha), calculadora de anilhas por lado em 1 toque (`PlateCalculatorModel`), timer de descanso tátil (`-15s/+15s/Pular` + alerta sonoro Web Audio + vibração).
- **Balanço Muscular & Mapa Anatômico:** meta semanal de séries válidas por grupo muscular (`10–20` séries/semana) integrada ao mapa anatômico interativo.
- **Mídia Personalizada de Exercícios e Músculos:** upload de JPG/PNG/WebP/GIF/MP4/WebM armazenados localmente em IndexedDB (`fit-forca-media-v1`, SVG bloqueado por segurança).
- **Segurança & Privacidade:** bloqueio por PIN local, backup/restauração e sincronização opcional via Firebase.

---

## 3. Arquitetura

```mermaid
flowchart TD
    UI["UI Layer (src/ui — Views, LiveWorkoutView, Mapa Muscular, 10 Temas)"]
    APP["Application Layer (src/application — Controllers, Services)"]
    DOM["Domain Layer (src/domain — Models, PlateCalculatorModel, Volume Semanal)"]
    INFRA["Infrastructure Layer (src/infrastructure — Storage, IndexedDB Media, Firebase, sw.js)"]
    EXT["External (LocalStorage / IndexedDB / Cache API / Firebase)"]

    UI --> APP
    APP --> DOM
    APP --> INFRA
    INFRA --> EXT
```

---

## 4. Regras de Negócio

| ID | Regra | Detalhamento |
| :--- | :--- | :--- |
| **RN-01** | Classificação de Séries | Apenas séries válidas (`S`, `D`, `F`) contam para o volume semanal; aquecimento (`W`) é excluído da meta muscular. |
| **RN-02** | Meta de Volume Semanal | Faixa recomendada de `10–20` séries válidas por grupo muscular nos últimos 7 dias, refletida no mapa anatômico. |
| **RN-03** | Calculadora de Anilhas | Calcula a distribuição simétrica por lado descontando o peso da barra selecionada (`20 kg`, `15 kg`, `10 kg`, etc.). |
| **RN-04** | Segurança de Mídia | Aceita apenas `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `video/mp4`, `video/webm`; `image/svg+xml` é bloqueado (anti-XSS). |

---

## 5. Regras Técnicas

- **RT-01:** Arquitetura Hexagonal estrita (`src/domain`, `src/application`, `src/infrastructure`, `src/ui`) + núcleo compartilhado `stk-fit-core`.
- **RT-02:** CSP rigorosa com `media-src 'self' blob: data:` e sanitização HTML contra XSS.
- **RT-03:** Service Worker validado por `tools/sync-sw.mjs` (`sw:check` `102/102` assets sincronizados).
- **RT-04:** 10 temas de Design System selecionáveis em Configurações com persistência local.

---

## 6. Requisitos Funcionais

- **RF-01:** Criar, editar e executar treinos ao vivo com tipos de série (`W/S/D/F`).
- **RF-02:** Abrir calculadora de anilhas por lado com 1 toque na carga.
- **RF-03:** Timer de descanso com ajustes rápidos (`-15s`, `+15s`, `Pular`), áudio e vibração.
- **RF-04:** Acompanhar balanço muscular semanal no mapa anatômico interativo.
- **RF-05:** Anexar imagem, GIF ou vídeo curto personalizado a qualquer exercício ou grupo muscular.
- **RF-06:** Alternar entre os 10 temas de Design System em Configurações.

---

## 7. Requisitos Não Funcionais

- **RNF-01:** Operação 100% offline-first (LocalStorage + IndexedDB + Service Worker).
- **RNF-02:** Layout mobile-native com botões táteis, zero overflow horizontal e animações GPU.
- **RNF-03:** Zero emojis como ícones de UI (100% SVG 24×24).

---

## 8. Critérios de Aceite

- **CA-01:** Todos os `108/108` testes unitários passam (`npm test`).
- **CA-02:** `sw:check` aprova `102/102` assets no Service Worker.
- **CA-03:** Upload de SVG é rejeitado; upload de imagem/GIF/vídeo renderiza em `LiveWorkoutView`, `Exercícios`, `Hoje` e `Músculos`.

---

## 9. Critérios de Teste

- **Unitários (`test/*.test.js`):** 19 arquivos de teste (`108/108 PASS`) cobrindo domínio, segurança, PIN, mídia, temas e hardening XSS.
- **Integridade PWA:** `node tools/sync-sw.mjs --check`.

---

## 10. Glossário

- **Drop-set (`D`):** Série executada imediatamente com redução de carga após atingir a fadiga.
- **IndexedDB:** Banco de dados transacional do navegador usado para armazenar blobs de mídia (`fit-forca-media-v1`).
- **Plate Calculator:** Calculadora de combinação de anilhas por lado da barra.

---

## 11. Referências

- **Homologação:** https://celsoalmeidalf.github.io/fit-force/hom/
- **Documentação de Músculos:** `assets/musculos/DOCUMENTACAO_MUSCULOS.md`
- **Histórico de Versões:** `CHANGELOG.md`
