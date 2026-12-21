---
name: futebol-logica
description: >-
  Regras oficiais de futebol, formatos (FUT 5, FUT 7, FUT 11), sorteio equilibrado por potes,
  tabelas de torneios de 3 e 4 times, critérios de desempate, estatísticas e modo visitante do FUTCRM (RDA).
---

# Skill: Futebol e Lógica de Partidas — FUTCRM (RDA)

## 1. Formatos e Sorteio Equilibrado
- **Formatos Suportados:** `FUT 5`, `FUT 7` (Society) e `FUT 11`.
- **Times Personalizados:** Utilizar sempre os nomes e cores personalizados configurados pelo racha (ex.: *Brasil*, *Argentina*, *Chile*, *Uruguai* ou equivalentes configurados na organização).
- **Sorteio Equilibrado:**
  - Separar **goleiros** primeiro para distribuir equitativamente entre as equipes.
  - Equilibrar os jogadores de linha por **potes/nível técnico** e **posição**, evitando desequilíbrio ou panelinhas.

## 2. Regras de Tabela e Torneios (3 e 4 Times)

### Torneio com 4 Times
- **Fase de Pontos Corridos:** 6 jogos divididos em 3 rodadas:
  - **Rodada 1:** `1 x 2`, `3 x 4`
  - **Rodada 2:** `1 x 3`, `2 x 4`
  - **Rodada 3:** `1 x 4`, `2 x 3`
- **Finais:**
  - **Grande Final (`1º x 2º`):** Define **Campeão** e **Vice**.
  - **Disputa de 3º (`3º x 4º`):** Define o **3º colocado**; o perdedor recebe o título de **Ralabosta (4º)**.

### Torneio com 3 Times
- **Turno e Returno:** 6 jogos no total (cada time enfrenta cada adversário 2 vezes), exibindo claramente qual time descansa em cada rodada.
- **Definição:**
  - O **3º colocado** na classificação recebe automaticamente o título de **Ralabosta**.
  - **Grande Final (`1º x 2º`):** Define o **Campeão** e o **Vice**.

## 3. Critérios de Desempate (Ordem Estrita)
1. **Pontos** (`Vitória = 3`, `Empate = 1`, `Derrota = 0`)
2. **Vitórias**
3. **Saldo de Gols** (`GP - GC`)
4. **Confronto Direto**
5. **Gols Pró (`GP`)**

## 4. Estatísticas e Modo Visitante
- **Súmula e Estatísticas (`match_player_stats`):** Registrar gols, assistências, cartões e colocação final de cada atleta/time.
- **Link Público / Modo Visitante (`/v/:slug`):**
  - Estritamente **somente leitura**.
  - **Proibido expor dados sensíveis:** nunca exibir nota/rating individual, telefone, CPF ou dados de caixa financeiro para visitantes.
