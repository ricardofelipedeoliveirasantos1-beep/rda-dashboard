---
name: financeiro-saas
description: >-
  Regras do módulo financeiro do racha (mensalistas, diaristas com estorno automático, 8 categorias de despesas)
  e regras comerciais SaaS (Trial 7 dias, Plano Pro, bloqueio explícito, Acesso Vitalício e confirmação de preços).
---

# Skill: Financeiro do Racha e Regras SaaS — FUTCRM (RDA)

## 1. Financeiro do Racha (`Finance.tsx` / Módulo Financeiro)
- **Entradas:**
  - **Mensalistas:** Pagamentos confirmados no mês entram automaticamente na receita mensal e acumulada.
  - **Diaristas:** Confirmados/pagos na partida somam nas entradas; ao **remover/desmarcar** um diarista da partida, realizar **reembolso/estorno automático** do lançamento correspondente.
- **Saídas — 8 Categorias Padrão:**
  1. *Aluguel de campo*
  2. *Árbitro*
  3. *Goleiro*
  4. *Copo*
  5. *Gelo*
  6. *Material*
  7. *Água*
  8. *Outros*

## 2. Regras SaaS e Controle de Assinaturas
- **Trial:** Período padrão de **7 dias grátis**.
- **Plano Pro:** Liberação completa mediante assinatura ativa dentro da validade.
- **Precedência Máxima do Bloqueio:** Quando `status_assinatura = 'bloqueado'`, o bloqueio prevalece sobre **qualquer** plano, trial ou data de validade.
- **Acesso Vitalício (`is_lifetime = TRUE`):**
  - Libera **100% dos recursos Pro** sem data de expiração.
  - Deve ser **excluído do cálculo de MRR pagante** nos KPIs do Painel Master.

## 3. Regra Obrigatória de Preço Comercial
- **Nunca inventar ou fixar preços** de assinatura ao criar ou atualizar cards comerciais/planos.
- Sempre confirmar o valor exato (e dias de trial) com o usuário — ou ler diretamente da configuração oficial do banco — antes de renderizar qualquer oferta comercial.
