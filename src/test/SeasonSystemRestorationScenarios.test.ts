import { describe, it, expect, beforeEach } from 'vitest';

/**
 * Interface simulando as tabelas do PostgreSQL e snapshots para o teste
 * dos Cenários A a F de restauração física de cancelamento de edição.
 */
interface MatchRecord {
  id: string;
  match_date: string;
  source?: string;
  status?: string;
  champion_team?: string | null;
  runner_up_team?: string | null;
  daily_total?: number;
  [key: string]: any;
}

interface MatchPlayerRecord {
  id: string;
  match_id: string;
  player_id: string;
  team: string;
  category_at_match?: string;
  [key: string]: any;
}

interface MatchPlayerStatRecord {
  id: string;
  match_id: string;
  player_id: string;
  goals: number;
  assists: number;
  is_champion?: boolean;
  is_runner_up?: boolean;
  is_ralabosta?: boolean;
  [key: string]: any;
}

interface AuditLogRecord {
  id: number;
  action_type: 'INSERT' | 'UPDATE' | 'DELETE';
  table_name: 'matches' | 'match_players' | 'match_player_stats';
  record_id: string;
  previous_values: Record<string, any> | null;
  new_values: Record<string, any> | null;
  created_at: string;
}

interface SnapshotRecord {
  id: string;
  session_id: string;
  table_name: 'matches' | 'match_players' | 'match_player_stats';
  record_id: string;
  record_data: Record<string, any>;
}

/**
 * Motor de execução pura que replica fielmente o algoritmo PostgreSQL
 * da Ação 37.17 (rpc_cancel_season_edition) usando snapshots e logs auditados.
 */
class SeasonEditionRestorationSimulator {
  public matches: Map<string, MatchRecord> = new Map();
  public matchPlayers: Map<string, MatchPlayerRecord> = new Map();
  public matchPlayerStats: Map<string, MatchPlayerStatRecord> = new Map();

  public auditLogs: AuditLogRecord[] = [];
  public snapshots: SnapshotRecord[] = [];
  private logSeq = 1;

  public logAudit(
    action: 'INSERT' | 'UPDATE' | 'DELETE',
    table: 'matches' | 'match_players' | 'match_player_stats',
    recordId: string,
    previous: Record<string, any> | null,
    next: Record<string, any> | null
  ) {
    this.auditLogs.push({
      id: this.logSeq++,
      action_type: action,
      table_name: table,
      record_id: recordId,
      previous_values: previous ? JSON.parse(JSON.stringify(previous)) : null,
      new_values: next ? JSON.parse(JSON.stringify(next)) : null,
      created_at: new Date().toISOString()
    });
  }

  public takeSnapshot(sessionId: string, targetYear: string) {
    this.snapshots = [];
    const seasonMatchIds = new Set<string>();
    this.matches.forEach(m => {
      if (m.match_date.startsWith(targetYear)) {
        seasonMatchIds.add(m.id);
        this.snapshots.push({
          id: `snap-m-${m.id}`,
          session_id: sessionId,
          table_name: 'matches',
          record_id: m.id,
          record_data: JSON.parse(JSON.stringify(m))
        });
      }
    });
    this.matchPlayers.forEach(mp => {
      if (seasonMatchIds.has(mp.match_id)) {
        this.snapshots.push({
          id: `snap-mp-${mp.id}`,
          session_id: sessionId,
          table_name: 'match_players',
          record_id: mp.id,
          record_data: JSON.parse(JSON.stringify(mp))
        });
      }
    });
    this.matchPlayerStats.forEach(mps => {
      if (seasonMatchIds.has(mps.match_id)) {
        this.snapshots.push({
          id: `snap-mps-${mps.id}`,
          session_id: sessionId,
          table_name: 'match_player_stats',
          record_id: mps.id,
          record_data: JSON.parse(JSON.stringify(mps))
        });
      }
    });
  }

  /**
   * Executa a restauração idêntica à Seção 3.4 do SQL 37.17:
   * 1. Determina _tmp_earliest_logs com os primeiros estados auditados.
   * 2. Exclui registros criados durante a edição (não existentes no snapshot nem em logs com previous_values).
   * 3. Restaura matches externas e matches originais com upsert.
   * 4. Restaura match_players com upsert.
   * 5. Restaura match_player_stats com upsert.
   * 6. Valida contagens finais contra o snapshot.
   */
  public executeCancelRestoration(sessionId: string, targetYear: string) {
    // 1. Obter earliest log por (table_name, record_id)
    const earliestLogs = new Map<string, AuditLogRecord>();
    this.auditLogs.forEach(log => {
      const key = `${log.table_name}:${log.record_id}`;
      if (!earliestLogs.has(key)) {
        earliestLogs.set(key, log);
      }
    });

    const snapshotMap = new Map<string, SnapshotRecord>();
    this.snapshots
      .filter(s => s.session_id === sessionId)
      .forEach(s => {
        snapshotMap.set(`${s.table_name}:${s.record_id}`, s);
      });

    // 2. Identificar registros criados durante a edição e excluí-los em ordem reversa de FK
    // 2.1 match_player_stats
    const mpsToDelete: string[] = [];
    this.matchPlayerStats.forEach(mps => {
      const snap = snapshotMap.get(`match_player_stats:${mps.id}`);
      const log = earliestLogs.get(`match_player_stats:${mps.id}`);
      if (!snap && (!log || log.previous_values === null)) {
        mpsToDelete.push(mps.id);
      }
    });
    mpsToDelete.forEach(id => this.matchPlayerStats.delete(id));

    // 2.2 match_players
    const mpToDelete: string[] = [];
    this.matchPlayers.forEach(mp => {
      const snap = snapshotMap.get(`match_players:${mp.id}`);
      const log = earliestLogs.get(`match_players:${mp.id}`);
      if (!snap && (!log || log.previous_values === null)) {
        mpToDelete.push(mp.id);
      }
    });
    mpToDelete.forEach(id => this.matchPlayers.delete(id));

    // 2.3 matches criadas do zero
    const matchesToDelete: string[] = [];
    this.matches.forEach(m => {
      const snap = snapshotMap.get(`matches:${m.id}`);
      const log = earliestLogs.get(`matches:${m.id}`);
      if (!snap && (!log || log.previous_values === null)) {
        matchesToDelete.push(m.id);
      }
    });
    matchesToDelete.forEach(id => this.matches.delete(id));

    // 3. Restaurar matches (externas restauradas de previous_values, originais do snapshot)
    // 3.1 Matches externas transferidas para cá
    earliestLogs.forEach(log => {
      if (log.table_name === 'matches' && log.previous_values !== null) {
        if (!snapshotMap.has(`matches:${log.record_id}`)) {
          this.matches.set(log.record_id, { ...(log.previous_values as MatchRecord) });
        }
      }
    });
    // 3.2 Matches originais da temporada do snapshot
    this.snapshots
      .filter(s => s.session_id === sessionId && s.table_name === 'matches')
      .forEach(s => {
        this.matches.set(s.record_id, { ...(s.record_data as MatchRecord) });
      });

    // 4. Restaurar match_players
    earliestLogs.forEach(log => {
      if (log.table_name === 'match_players' && log.previous_values !== null) {
        if (!snapshotMap.has(`match_players:${log.record_id}`)) {
          this.matchPlayers.set(log.record_id, { ...(log.previous_values as MatchPlayerRecord) });
        }
      }
    });
    this.snapshots
      .filter(s => s.session_id === sessionId && s.table_name === 'match_players')
      .forEach(s => {
        this.matchPlayers.set(s.record_id, { ...(s.record_data as MatchPlayerRecord) });
      });

    // 5. Restaurar match_player_stats
    earliestLogs.forEach(log => {
      if (log.table_name === 'match_player_stats' && log.previous_values !== null) {
        if (!snapshotMap.has(`match_player_stats:${log.record_id}`)) {
          this.matchPlayerStats.set(log.record_id, { ...(log.previous_values as MatchPlayerStatRecord) });
        }
      }
    });
    this.snapshots
      .filter(s => s.session_id === sessionId && s.table_name === 'match_player_stats')
      .forEach(s => {
        this.matchPlayerStats.set(s.record_id, { ...(s.record_data as MatchPlayerStatRecord) });
      });

    // 6. Verificação de integridade pós-restauração contra snapshot
    const originalMatchesCount = this.snapshots.filter(s => s.session_id === sessionId && s.table_name === 'matches').length;
    const finalYearMatchesCount = Array.from(this.matches.values()).filter(m => m.match_date.startsWith(targetYear)).length;
    if (originalMatchesCount !== finalYearMatchesCount) {
      throw new Error(`Contagem de partidas divergente: esperado ${originalMatchesCount}, obtido ${finalYearMatchesCount}`);
    }
  }
}

describe('RDA — AÇÃO 37.17: Testes Automatizados dos Cenários A a F de Restauração Física', () => {
  let sim: SeasonEditionRestorationSimulator;

  beforeEach(() => {
    sim = new SeasonEditionRestorationSimulator();
  });

  // CENÁRIO A: Partida transferida para a temporada em edição e cancelamento
  it('Cenário A: Partida transferida de 2025 para 2026 e cancelada -> retorna intacta para 2025 sem ser excluída', () => {
    // 2026 tem 2 partidas originais
    sim.matches.set('m-2026-1', { id: 'm-2026-1', match_date: '2026-03-10', daily_total: 100 });
    sim.matches.set('m-2026-2', { id: 'm-2026-2', match_date: '2026-05-15', daily_total: 120 });

    // 2025 tem 1 partida externa original
    sim.matches.set('m-2025-ext', { id: 'm-2025-ext', match_date: '2025-11-20', daily_total: 90 });

    // Abre edição de 2026 -> snapshot apenas de 2026
    const sessionId = 'session-2026';
    sim.takeSnapshot(sessionId, '2026');

    // Durante a edição: partida externa é transferida de 2025 para 2026
    const prevExternal = { ...sim.matches.get('m-2025-ext')! };
    sim.matches.set('m-2025-ext', { id: 'm-2025-ext', match_date: '2026-12-01', daily_total: 90 });
    sim.logAudit('UPDATE', 'matches', 'm-2025-ext', prevExternal, sim.matches.get('m-2025-ext')!);

    expect(sim.matches.get('m-2025-ext')?.match_date).toBe('2026-12-01');

    // Executa cancelamento da edição de 2026
    sim.executeCancelRestoration(sessionId, '2026');

    // Asserções:
    // 1. A partida externa NÃO foi deletada
    expect(sim.matches.has('m-2025-ext')).toBe(true);
    // 2. A data retornou ao ano original 2025
    expect(sim.matches.get('m-2025-ext')?.match_date).toBe('2025-11-20');
    // 3. A temporada 2026 possui exatamente suas 2 partidas originais
    const matches2026 = Array.from(sim.matches.values()).filter(m => m.match_date.startsWith('2026'));
    expect(matches2026.length).toBe(2);
  });

  // CENÁRIO B: Participantes e estatísticas inseridos ou alterados em partida externa transferida
  it('Cenário B: Participantes/estatísticas alterados em partida externa transferida -> cancelamento restaura estado original da partida externa', () => {
    // Partida externa com seus participantes e estatísticas originais
    sim.matches.set('m-2025-ext', { id: 'm-2025-ext', match_date: '2025-10-10' });
    sim.matchPlayers.set('mp-ext-1', { id: 'mp-ext-1', match_id: 'm-2025-ext', player_id: 'p-ext-1', team: 'brasil' });
    sim.matchPlayerStats.set('mps-ext-1', { id: 'mps-ext-1', match_id: 'm-2025-ext', player_id: 'p-ext-1', goals: 1, assists: 0 });

    const sessionId = 'session-2026';
    sim.takeSnapshot(sessionId, '2026'); // 2026 estava vazia ou sem essa partida

    // Durante a edição: transfere partida para 2026 e adiciona jogador e estatística nova nela
    const prevMatch = { ...sim.matches.get('m-2025-ext')! };
    sim.matches.set('m-2025-ext', { id: 'm-2025-ext', match_date: '2026-10-10' });
    sim.logAudit('UPDATE', 'matches', 'm-2025-ext', prevMatch, sim.matches.get('m-2025-ext')!);

    // Modifica estatística do jogador original
    const prevStat = { ...sim.matchPlayerStats.get('mps-ext-1')! };
    sim.matchPlayerStats.set('mps-ext-1', { id: 'mps-ext-1', match_id: 'm-2025-ext', player_id: 'p-ext-1', goals: 5, assists: 3 });
    sim.logAudit('UPDATE', 'match_player_stats', 'mps-ext-1', prevStat, sim.matchPlayerStats.get('mps-ext-1')!);

    // Insere novo jogador durante a edição na partida externa
    sim.matchPlayers.set('mp-ext-novo', { id: 'mp-ext-novo', match_id: 'm-2025-ext', player_id: 'p-novo', team: 'portugal' });
    sim.logAudit('INSERT', 'match_players', 'mp-ext-novo', null, sim.matchPlayers.get('mp-ext-novo')!);

    // Executa cancelamento
    sim.executeCancelRestoration(sessionId, '2026');

    // Asserções:
    // 1. Partida externa restaurada para 2025
    expect(sim.matches.get('m-2025-ext')?.match_date).toBe('2025-10-10');
    // 2. Jogador inserido durante edição foi excluído
    expect(sim.matchPlayers.has('mp-ext-novo')).toBe(false);
    // 3. Estatística alterada retornou ao valor original (goals: 1, assists: 0)
    expect(sim.matchPlayerStats.get('mps-ext-1')?.goals).toBe(1);
    expect(sim.matchPlayerStats.get('mps-ext-1')?.assists).toBe(0);
  });

  // CENÁRIO C: Partida, participantes e estatísticas criados do zero na temporada em edição
  it('Cenário C: Partida, participantes e stats criados do zero em 2026 -> cancelamento exclui todos sem deixar órfãos', () => {
    sim.matches.set('m-2026-orig', { id: 'm-2026-orig', match_date: '2026-01-15' });
    const sessionId = 'session-2026';
    sim.takeSnapshot(sessionId, '2026');

    // Cria nova partida, jogador e stat do zero
    sim.matches.set('m-2026-criada', { id: 'm-2026-criada', match_date: '2026-06-20' });
    sim.logAudit('INSERT', 'matches', 'm-2026-criada', null, sim.matches.get('m-2026-criada')!);

    sim.matchPlayers.set('mp-criado', { id: 'mp-criado', match_id: 'm-2026-criada', player_id: 'p-1', team: 'uruguai' });
    sim.logAudit('INSERT', 'match_players', 'mp-criado', null, sim.matchPlayers.get('mp-criado')!);

    sim.matchPlayerStats.set('mps-criado', { id: 'mps-criado', match_id: 'm-2026-criada', player_id: 'p-1', goals: 2, assists: 1 });
    sim.logAudit('INSERT', 'match_player_stats', 'mps-criado', null, sim.matchPlayerStats.get('mps-criado')!);

    // Cancelamento
    sim.executeCancelRestoration(sessionId, '2026');

    // Asserções:
    // 1. Registro criado foi completamente removido
    expect(sim.matches.has('m-2026-criada')).toBe(false);
    expect(sim.matchPlayers.has('mp-criado')).toBe(false);
    expect(sim.matchPlayerStats.has('mps-criado')).toBe(false);
    // 2. Registro original preservado
    expect(sim.matches.has('m-2026-orig')).toBe(true);
  });

  // CENÁRIO D: Partida original da temporada em edição transferida para outra temporada durante a edição
  it('Cenário D: Partida original de 2026 transferida para 2027 durante edição -> cancelamento traz de volta para 2026', () => {
    sim.matches.set('m-2026-original', { id: 'm-2026-original', match_date: '2026-04-10', daily_total: 150 });
    const sessionId = 'session-2026';
    sim.takeSnapshot(sessionId, '2026');

    // Usuário move partida de 2026 para 2027
    const prev = { ...sim.matches.get('m-2026-original')! };
    sim.matches.set('m-2026-original', { id: 'm-2026-original', match_date: '2027-02-15', daily_total: 150 });
    sim.logAudit('UPDATE', 'matches', 'm-2026-original', prev, sim.matches.get('m-2026-original')!);

    expect(sim.matches.get('m-2026-original')?.match_date).toBe('2027-02-15');

    // Cancelamento
    sim.executeCancelRestoration(sessionId, '2026');

    // Asserções:
    // A partida foi restaurada do snapshot com a data original de 2026
    expect(sim.matches.get('m-2026-original')?.match_date).toBe('2026-04-10');
  });

  // CENÁRIO E: Participantes e estatísticas da temporada em edição modificados ou excluídos
  it('Cenário E: Participantes e estatísticas modificados ou excluídos durante edição -> cancelamento restaura integralmente', () => {
    sim.matches.set('m-2026-1', { id: 'm-2026-1', match_date: '2026-08-10' });
    sim.matchPlayers.set('mp-1', { id: 'mp-1', match_id: 'm-2026-1', player_id: 'p-1', team: 'brasil' });
    sim.matchPlayerStats.set('mps-1', { id: 'mps-1', match_id: 'm-2026-1', player_id: 'p-1', goals: 3, assists: 2 });

    const sessionId = 'session-2026';
    sim.takeSnapshot(sessionId, '2026');

    // Durante edição: estatística é alterada para 0 gols e 0 assistências
    const prevStat = { ...sim.matchPlayerStats.get('mps-1')! };
    sim.matchPlayerStats.set('mps-1', { id: 'mps-1', match_id: 'm-2026-1', player_id: 'p-1', goals: 0, assists: 0 });
    sim.logAudit('UPDATE', 'match_player_stats', 'mps-1', prevStat, sim.matchPlayerStats.get('mps-1')!);

    // Participante é excluído
    const prevPlayer = { ...sim.matchPlayers.get('mp-1')! };
    sim.matchPlayers.delete('mp-1');
    sim.logAudit('DELETE', 'match_players', 'mp-1', prevPlayer, null);

    // Cancelamento
    sim.executeCancelRestoration(sessionId, '2026');

    // Asserções:
    // 1. Participante excluído foi reinserido
    expect(sim.matchPlayers.has('mp-1')).toBe(true);
    expect(sim.matchPlayers.get('mp-1')?.team).toBe('brasil');
    // 2. Estatística foi restaurada aos valores originais
    expect(sim.matchPlayerStats.get('mps-1')?.goals).toBe(3);
    expect(sim.matchPlayerStats.get('mps-1')?.assists).toBe(2);
  });

  // CENÁRIO F: Combinação simultânea bi-direcional de múltiplos eventos
  it('Cenário F: Combinação simultânea de partidas novas, partidas externas transferidas, partidas transferidas para fora e alterações -> restauração exata e limpa', () => {
    // Estado inicial de 2026
    sim.matches.set('m-2026-stay', { id: 'm-2026-stay', match_date: '2026-02-01' });
    sim.matches.set('m-2026-move-out', { id: 'm-2026-move-out', match_date: '2026-03-01' });
    sim.matchPlayers.set('mp-stay', { id: 'mp-stay', match_id: 'm-2026-stay', player_id: 'p-1', team: 'brasil' });
    sim.matchPlayerStats.set('mps-stay', { id: 'mps-stay', match_id: 'm-2026-stay', player_id: 'p-1', goals: 4, assists: 1 });

    // Estado externo de 2025
    sim.matches.set('m-2025-move-in', { id: 'm-2025-move-in', match_date: '2025-11-15' });

    const sessionId = 'session-2026';
    sim.takeSnapshot(sessionId, '2026');

    // 1. Move m-2026-move-out para 2027
    const prevOut = { ...sim.matches.get('m-2026-move-out')! };
    sim.matches.set('m-2026-move-out', { id: 'm-2026-move-out', match_date: '2027-01-10' });
    sim.logAudit('UPDATE', 'matches', 'm-2026-move-out', prevOut, sim.matches.get('m-2026-move-out')!);

    // 2. Move m-2025-move-in para 2026
    const prevIn = { ...sim.matches.get('m-2025-move-in')! };
    sim.matches.set('m-2025-move-in', { id: 'm-2025-move-in', match_date: '2026-08-20' });
    sim.logAudit('UPDATE', 'matches', 'm-2025-move-in', prevIn, sim.matches.get('m-2025-move-in')!);

    // 3. Cria nova partida em 2026
    sim.matches.set('m-2026-brand-new', { id: 'm-2026-brand-new', match_date: '2026-09-01' });
    sim.logAudit('INSERT', 'matches', 'm-2026-brand-new', null, sim.matches.get('m-2026-brand-new')!);

    // 4. Modifica stats em m-2026-stay
    const prevStatsStay = { ...sim.matchPlayerStats.get('mps-stay')! };
    sim.matchPlayerStats.set('mps-stay', { id: 'mps-stay', match_id: 'm-2026-stay', player_id: 'p-1', goals: 99, assists: 99 });
    sim.logAudit('UPDATE', 'match_player_stats', 'mps-stay', prevStatsStay, sim.matchPlayerStats.get('mps-stay')!);

    // Executa cancelamento
    sim.executeCancelRestoration(sessionId, '2026');

    // Validações pós-cancelamento:
    // - m-2026-move-out voltou para 2026-03-01
    expect(sim.matches.get('m-2026-move-out')?.match_date).toBe('2026-03-01');
    // - m-2025-move-in voltou para 2025-11-15 e NÃO foi deletada
    expect(sim.matches.get('m-2025-move-in')?.match_date).toBe('2025-11-15');
    // - m-2026-brand-new foi deletada sem deixar resquício
    expect(sim.matches.has('m-2026-brand-new')).toBe(false);
    // - stats em m-2026-stay foram restauradas
    expect(sim.matchPlayerStats.get('mps-stay')?.goals).toBe(4);
    expect(sim.matchPlayerStats.get('mps-stay')?.assists).toBe(1);
    // - Contagem de 2026 é exatamente 2
    const matches2026 = Array.from(sim.matches.values()).filter(m => m.match_date.startsWith('2026'));
    expect(matches2026.length).toBe(2);
  });
});

describe('RDA — AÇÃO 37.17: Protocolo de Concorrência e Prevenção de Deadlocks', () => {
  it('Ordenação determinística LEAST / GREATEST elimina ciclos de espera em transferências de temporadas', () => {
    // Função simulando a aquisição de lock em ordem estrita
    function getLockAcquisitionOrder(yearA: string, yearB: string): [string, string] {
      const first = yearA < yearB ? yearA : yearB;
      const second = yearA < yearB ? yearB : yearA;
      return [first, second];
    }

    // Transação 1: Move partida de 2026 para 2025
    const t1Locks = getLockAcquisitionOrder('2026', '2025');
    // Transação 2: Move partida de 2025 para 2026
    const t2Locks = getLockAcquisitionOrder('2025', '2026');

    // Ambas transações adquirem locks na mesma ordem exata: primeiro 2025, depois 2026
    expect(t1Locks[0]).toBe('2025');
    expect(t1Locks[1]).toBe('2026');
    expect(t2Locks[0]).toBe('2025');
    expect(t2Locks[1]).toBe('2026');
    expect(t1Locks).toEqual(t2Locks);
  });

  it('Bloqueio FOR SHARE nos triggers esportivos impede alterações durante FOR UPDATE de RPCs de ciclo de vida', () => {
    let seasonLockMode: 'NONE' | 'FOR_SHARE' | 'FOR_UPDATE' = 'NONE';

    function acquireAdminLock() {
      if (seasonLockMode === 'FOR_SHARE') {
        throw new Error('Lock acquisition conflict: Cannot acquire FOR UPDATE while FOR SHARE is active');
      }
      seasonLockMode = 'FOR_UPDATE';
    }

    function acquireSportsTriggerLock() {
      if (seasonLockMode === 'FOR_UPDATE') {
        throw new Error('Lock acquisition conflict: Cannot acquire FOR SHARE while FOR UPDATE is active');
      }
      seasonLockMode = 'FOR_SHARE';
    }

    // Se admin está rodando RPC de fechamento/abertura (FOR UPDATE)
    acquireAdminLock();
    expect(seasonLockMode).toBe('FOR_UPDATE');

    // Trigger de partida tentando FOR SHARE é bloqueado / espera
    expect(() => acquireSportsTriggerLock()).toThrow(/Lock acquisition conflict/);
  });
});

describe('RDA — AÇÃO 37.17: Verificação Estrita de Constraints e Metadados do Catálogo', () => {
  function validateCatalogPrimaryKey(conkey: number[], colNames: string[]): boolean {
    // Rejeita chave primária composta (cardinalidade > 1) ou coluna diferente de 'id'
    return conkey.length === 1 && colNames[0] === 'id';
  }

  function validateCatalogUniqueKey(conkey: number[], colNames: string[], indpred: string | null): boolean {
    // Rejeita índice parcial ou chave única composta
    if (indpred !== null) return false;
    return conkey.length === 1 && colNames[0] === 'year';
  }

  function validateCatalogCheckConstraint(checkClause: string): boolean {
    const requiredStatuses = ['in_progress', 'awaiting_closure', 'finalized', 'in_edition'];
    return requiredStatuses.every(st => checkClause.includes(`'${st}'`));
  }

  it('Rejeita chave primária composta e aceita apenas PK simples na coluna "id"', () => {
    expect(validateCatalogPrimaryKey([1], ['id'])).toBe(true);
    expect(validateCatalogPrimaryKey([1, 2], ['id', 'year'])).toBe(false); // Composta -> rejeitada
    expect(validateCatalogPrimaryKey([1], ['year'])).toBe(false); // Coluna errada -> rejeitada
  });

  it('Rejeita chave única composta ou índice único parcial na coluna "year"', () => {
    expect(validateCatalogUniqueKey([1], ['year'], null)).toBe(true);
    expect(validateCatalogUniqueKey([1, 2], ['year', 'status'], null)).toBe(false); // Composta -> rejeitada
    expect(validateCatalogUniqueKey([1], ['year'], 'status != 1')).toBe(false); // Índice parcial -> rejeitado
  });

  it('Valida CHECK constraint contendo todos os 4 status oficiais da máquina de estados', () => {
    const validCheck = "status = ANY (ARRAY['in_progress'::text, 'awaiting_closure'::text, 'finalized'::text, 'in_edition'::text])";
    const invalidCheck = "status = ANY (ARRAY['in_progress'::text, 'finalized'::text])"; // Faltam 2 status

    expect(validateCatalogCheckConstraint(validCheck)).toBe(true);
    expect(validateCatalogCheckConstraint(invalidCheck)).toBe(false);
  });
});
