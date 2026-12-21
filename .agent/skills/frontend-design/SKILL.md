---
name: frontend-design
description: >-
  Padrão oficial de design, responsividade mobile-first, acessibilidade e compartilhamento do FUTCRM (RDA).
  Use ao criar, editar ou revisar telas, cards, modais, formulários, toasts e botões de compartilhamento no projeto.
---

# Skill: Frontend Design — FUTCRM (RDA)

## 1. Identidade Visual ("Breu Estelar")
- **Fundo Principal:** `#04070D` (tema escuro profundo "breu estelar").
- **Cards Internos:** `#0A0F1A` com contraste nítido para leitura em ambientes externos/mobile.
- **Bordas Neon Brancas Padrão (`OUTER_CARD_NEON`):** Aplicar nos containers externos principais mantendo a consistência visual entre as seções do app.
- **Verde Neon (`#00FF66`):** Ações principais, confirmações, status positivos e botões de destaque.
- **Dourado Metálico (`#FFD700`):** Líderes de ranking, campeões, destaques individuais e selo **Vitalício**.

## 2. Mobile-First e Acessibilidade
- **Responsividade Estrita (320px+):** Garantir layout 100% responsivo sem overflow horizontal (`min-w-0`, `overflow-hidden` e `box-sizing: border-box`), mesmo em telas estreitas de `320px`.
- **Modais:** Sempre limitar a altura e habilitar rolagem interna com `max-h-[90dvh] overflow-y-auto` para não cortar conteúdo em dispositivos móveis.
- **Camada de Toasts:** Notificações/toasts devem sempre renderizar acima de qualquer modal (`z-[140]`).
- **Checkboxes (Regra Obrigatória):**
  - Todos os checkboxes devem ficar posicionados **à esquerda do texto**.
  - Quando o texto quebrar em múltiplas linhas, o checkbox deve permanecer alinhado à **primeira linha** (`items-start`).
  - Sempre envolver em um `<label>` clicável com altura mínima de **`24px`** e comportamento nativo preservado no iOS.

## 3. Fidelidade de Impressão e Compartilhamento
- Botões de copiar resumo (escalação, sorteio, tabela, ranking) devem gerar texto formatado pronto para **WhatsApp** (`*negrito*`, listas alinhadas, números de camisa e emojis limpos sem caracteres corrompidos).
- Exibir feedback visual imediato ao copiar (alteração temporária do botão + toast de confirmação).
