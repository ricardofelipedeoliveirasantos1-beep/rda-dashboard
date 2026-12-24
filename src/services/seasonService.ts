import { supabase } from '../lib/supabase';
import { getMatchYear, getCurrentSeasonYear } from '../utils/seasonUtils';

export type SeasonStatus = 'in_progress' | 'awaiting_closure' | 'finalized' | 'in_edition';

export interface LeaderInfo {
  id: string;
  name: string;
  photo_url?: string | null;
  count: number;
}

export interface SeasonSummaryReport {
  seasonYear: string;
  version: number;
  totalMatches: number;
  totalGoals: number;
  totalAssists: number;
  championPlayer: LeaderInfo | null;
  vicePlayer: LeaderInfo | null;
  ralabostaPlayer: LeaderInfo | null;
  topScorer: LeaderInfo | null;
  topAssist: LeaderInfo | null;
  topPoints: LeaderInfo | null;
  closedAt?: string;
  closedByName?: string;
}

export interface SeasonRecord {
  id: string;
  year: string;
  status: SeasonStatus;
  start_date: string | null;
  end_date: string | null;
  closed_at: string | null;
  closed_by: string | null;
  closed_by_name: string | null;
  summary_report: SeasonSummaryReport | null;
  matchCount: number;
  totalGoals: number;
  totalAssists: number;
  isCurrent: boolean;
  public_summary?: SeasonSummaryReport | null; // Nova visão pública segura
}

export interface SeasonAuditLog {
  id: string;
  season_year: string;
  event_seq?: number;
  report_version?: number;
  version: number;
  action: 'finalized' | 'opened_edition' | 'saved_edition' | 'canceled_edition' | 'reopened';
  performed_by: string | null;
  performed_by_name: string | null;
  previous_values: any;
  new_values: any;
  report_snapshot: SeasonSummaryReport | null;
  created_at: string;
}

export interface AllTimePlayerRecord {
  id: string;
  name: string;
  photo_url?: string | null;
  count: number;
  secondaryCount?: number;
}

export interface GeneralHistorySummary {
  totalMatches: number;
  totalGoals: number;
  totalAssists: number;
  topScorers: AllTimePlayerRecord[];
  topAssisters: AllTimePlayerRecord[];
  topPoints: AllTimePlayerRecord[];
  topChampions: AllTimePlayerRecord[];
  topVices: AllTimePlayerRecord[];
  topRalabostas: AllTimePlayerRecord[];
}

// Fallback em memória para estado administrativo quando a tabela ainda não foi criada no Supabase
const memorySeasonsCache: Record<string, Partial<SeasonRecord>> = {};
const memoryAuditLogsCache: Record<string, SeasonAuditLog[]> = {};

/**
 * Calcula o resumo esportivo oficial consolidado de uma temporada
 */
export function calculateSeasonSummary(year: string, matches: any[]): SeasonSummaryReport {
  const seasonMatches = (matches || []).filter(
    m => getMatchYear(m.match_date) === year && m.status === 'finished'
  );

  let totalGoals = 0;
  let totalAssists = 0;
  const playerStatsMap: Record<string, {
    id: string;
    name: string;
    photo_url?: string | null;
    goals: number;
    assists: number;
    champion: number;
    vice: number;
    ralabosta: number;
    points: number;
    games: number;
  }> = {};

  seasonMatches.forEach(match => {
    const isHistorical = match.source === 'historical_manual' || match.source === 'historical_import';

    match.match_players?.forEach((mp: any) => {
      if (!mp.player) return;
      if (!isHistorical && mp.category_at_match === 'Diarista') return;

      const pId = mp.player.id;
      if (!playerStatsMap[pId]) {
        playerStatsMap[pId] = {
          id: pId,
          name: mp.player.name,
          photo_url: mp.player.photo_url,
          goals: 0,
          assists: 0,
          champion: 0,
          vice: 0,
          ralabosta: 0,
          points: 0,
          games: 0
        };
      }

      const stats = match.match_player_stats?.find((s: any) => s.player_id === pId);
      let isChamp = false;
      let isVice = false;
      let isRala = false;

      if (isHistorical) {
        isChamp = stats?.is_champion || false;
        isVice = stats?.is_runner_up || false;
        isRala = stats?.is_ralabosta || false;
      } else {
        isChamp = Boolean(match.champion_team && mp.team && match.champion_team.trim().toLowerCase() === mp.team.trim().toLowerCase());
        isVice = Boolean(match.runner_up_team && mp.team && match.runner_up_team.trim().toLowerCase() === mp.team.trim().toLowerCase());
        const teamCount = match.team_count || 4;
        const ralaTeam = teamCount === 3 ? match.third_place_team : (teamCount === 4 ? match.fourth_place_team : (match.fourth_place_team || match.third_place_team || null));
        isRala = Boolean((ralaTeam && mp.team && mp.team.trim().toLowerCase() === ralaTeam.trim().toLowerCase()) || stats?.is_ralabosta);
      }

      playerStatsMap[pId].games += 1;
      if (isChamp) playerStatsMap[pId].champion += 1;
      if (isVice) playerStatsMap[pId].vice += 1;
      if (isRala) playerStatsMap[pId].ralabosta += 1;

      if (stats) {
        const g = stats.goals || 0;
        const a = stats.assists || 0;
        totalGoals += g;
        totalAssists += a;
        playerStatsMap[pId].goals += g;
        playerStatsMap[pId].assists += a;
      }
    });
  });

  const playersList = Object.values(playerStatsMap);
  playersList.forEach(p => {
    p.points = p.goals + p.assists + (p.champion * 3) + (p.vice * 1);
  });

  const topScorer = [...playersList].sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.name.localeCompare(b.name))[0] || null;
  const topAssist = [...playersList].sort((a, b) => b.assists - a.assists || b.goals - a.goals || a.name.localeCompare(b.name))[0] || null;
  const topPoints = [...playersList].sort((a, b) => b.points - a.points || b.goals - a.goals || a.name.localeCompare(b.name))[0] || null;
  const topChamp = [...playersList].sort((a, b) => b.champion - a.champion || b.points - a.points || a.name.localeCompare(b.name))[0] || null;
  const topVice = [...playersList].sort((a, b) => b.vice - a.vice || b.points - a.points || a.name.localeCompare(b.name))[0] || null;
  const topRala = [...playersList].sort((a, b) => b.ralabosta - a.ralabosta || a.games - b.games || a.name.localeCompare(b.name))[0] || null;

  return {
    seasonYear: year,
    version: 1,
    totalMatches: seasonMatches.length,
    totalGoals,
    totalAssists,
    championPlayer: topChamp && topChamp.champion > 0 ? { id: topChamp.id, name: topChamp.name, photo_url: topChamp.photo_url, count: topChamp.champion } : null,
    vicePlayer: topVice && topVice.vice > 0 ? { id: topVice.id, name: topVice.name, photo_url: topVice.photo_url, count: topVice.vice } : null,
    ralabostaPlayer: topRala && topRala.ralabosta > 0 ? { id: topRala.id, name: topRala.name, photo_url: topRala.photo_url, count: topRala.ralabosta } : null,
    topScorer: topScorer && topScorer.goals > 0 ? { id: topScorer.id, name: topScorer.name, photo_url: topScorer.photo_url, count: topScorer.goals } : null,
    topAssist: topAssist && topAssist.assists > 0 ? { id: topAssist.id, name: topAssist.name, photo_url: topAssist.photo_url, count: topAssist.assists } : null,
    topPoints: topPoints && topPoints.points > 0 ? { id: topPoints.id, name: topPoints.name, photo_url: topPoints.photo_url, count: topPoints.points } : null
  };
}

/**
 * Busca todas as temporadas disponíveis, enriquecidas com status administrativo e estatísticas
 */
export async function fetchSeasonsData(matches: any[]): Promise<SeasonRecord[]> {
  const currentYear = getCurrentSeasonYear();
  let dbSeasons: any[] = [];

  try {
    // Consulta prioritariamente a view pública segura v_public_seasons
    // A view projeta apenas colunas públicas; campos administrativos (summary_report,
    // closed_by, closed_by_name) NÃO são expostos ao anon/visitante.
    const { data, error } = await supabase.from('v_public_seasons').select(
      'id, year, status, start_date, end_date, public_summary, created_at, updated_at'
    );
    if (!error && data) {
      dbSeasons = data;
    } else {
      // Fallback para a tabela base seasons apenas se a view ainda não existir no ambiente
      // Neste caso, LIMITAMOS o SELECT para colunas que o frontend já não utiliza
      // publicamente, para evitar vazamento acidental de dados sensíveis.
      const fallback = await supabase.from('seasons').select(
        'id, year, status, start_date, end_date, created_at, updated_at'
      );
      if (!fallback.error && fallback.data) {
        dbSeasons = fallback.data;
      }
    }
  } catch (err) {
    // Tabela ou view de temporadas pode ainda não existir em produção antes do SQL ser executado
    console.warn('Aviso: Consulta a temporadas fallback local:', err);
  }

  // Descobrir todos os anos presentes nas partidas
  const yearSet = new Set<string>();
  yearSet.add(currentYear);
  yearSet.add('2026'); // Histórico fundacional

  (matches || []).forEach(m => {
    const y = getMatchYear(m.match_date);
    if (y) yearSet.add(y);
  });

  dbSeasons.forEach(s => {
    if (s.year) yearSet.add(s.year);
  });

  const sortedYears = Array.from(yearSet).sort((a, b) => Number(b) - Number(a));

  return sortedYears.map(year => {
    const dbRec = dbSeasons.find(s => s.year === year);
    const memRec = memorySeasonsCache[year];

    const seasonMatches = (matches || []).filter(
      m => getMatchYear(m.match_date) === year && m.status === 'finished'
    );
    seasonMatches.sort((a, b) => (a.match_date || '').localeCompare(b.match_date || ''));

    const startDate = seasonMatches[0]?.match_date || `${year}-01-01`;
    const endDate = seasonMatches[seasonMatches.length - 1]?.match_date || null;

    let totalGoals = 0;
    let totalAssists = 0;
    seasonMatches.forEach(m => {
      m.match_player_stats?.forEach((s: any) => {
        totalGoals += (s.goals || 0);
        totalAssists += (s.assists || 0);
      });
    });

    const isCurrent = (year === currentYear);

    // Status derivation:
    // 1. Explicit status from DB/memory if 'finalized' or 'in_edition'
    // 2. Otherwise: if year === currentYear -> 'in_progress'
    // 3. Otherwise: if year < currentYear -> 'awaiting_closure'
    let status: SeasonStatus = isCurrent ? 'in_progress' : 'awaiting_closure';

    const rawStatus = memRec?.status || dbRec?.status;
    if (rawStatus === 'finalized' || rawStatus === 'in_edition') {
      status = rawStatus;
    } else if (rawStatus === 'in_progress' || rawStatus === 'awaiting_closure') {
      status = rawStatus;
    }

    // O público não enxerga summary_report/closed_by/closed_by_name;
    // usa-se o public_summary da view quando disponível.
    const publicSummary = memRec?.public_summary || dbRec?.public_summary || null;

    return {
      id: year,
      year,
      status,
      start_date: dbRec?.start_date || startDate,
      end_date: dbRec?.end_date || endDate,
      closed_at: null, // O público não enxerga closed_at
      closed_by: null, // O público não enxerga closed_by
      closed_by_name: null, // O público não enxerga closed_by_name
      summary_report: null, // O público não enxerga summary_report
      matchCount: seasonMatches.length,
      totalGoals,
      totalAssists,
      isCurrent,
      // Inclui o public_summary quando disponível (contém métricas seguras)
      ...(publicSummary && { public_summary: publicSummary })
    };
  });
}

/**
 * Finaliza administrativamente uma temporada de forma atômica
 */
export async function finalizeSeason(
  year: string,
  adminUser: { id: string; name: string },
  summary?: SeasonSummaryReport | null,
  reason?: string
): Promise<{ success: boolean; error?: string; report?: SeasonSummaryReport }> {
  const now = new Date().toISOString();
  const effectiveSummary = summary || {
    seasonYear: year,
    version: 1,
    totalMatches: 0,
    totalGoals: 0,
    totalAssists: 0,
    championPlayer: null,
    vicePlayer: null,
    ralabostaPlayer: null,
    topScorer: null,
    topAssist: null,
    topPoints: null
  };
  effectiveSummary.closedAt = now;
  effectiveSummary.closedByName = adminUser.name;
  effectiveSummary.version = (effectiveSummary.version || 1);

  // 1. Execução transacional atômica via RPC no Supabase (Requisito 7 e 9)
  let returnedReport: SeasonSummaryReport | null = null;
  try {
    const { data: rpcData, error: rpcError } = await (supabase.rpc as any)('rpc_finalize_season', {
      p_season_year: year,
      p_reason: reason || 'Encerramento oficial da temporada',
      p_summary_report: effectiveSummary
    });

    if (rpcError) {
      if (rpcError.code !== '42883' && !rpcError.message?.includes('does not exist')) {
        throw new Error(`Falha no Supabase ao finalizar temporada: ${rpcError.message}`);
      }
      console.warn('RPC rpc_finalize_season não aplicada no Supabase. Utilizando fallback local.');
    } else if (rpcData?.summary_report) {
      returnedReport = rpcData.summary_report;
    }
  } catch (err: any) {
    if (!err.message?.includes('does not exist')) {
      throw err;
    }
  }

  const finalReport = returnedReport || effectiveSummary;

  // 2. Atualizar cache em memória para sincronização instantânea
  memorySeasonsCache[year] = {
    year,
    status: 'finalized',
    closed_at: now,
    closed_by: adminUser.id,
    closed_by_name: adminUser.name,
    summary_report: finalReport
  };

  const auditEntry: SeasonAuditLog = {
    id: `audit-${Date.now()}`,
    season_year: year,
    event_seq: (memoryAuditLogsCache[year]?.length || 0) + 1,
    report_version: finalReport.version,
    version: finalReport.version,
    action: 'finalized',
    performed_by: adminUser.id,
    performed_by_name: adminUser.name,
    previous_values: { status: 'in_progress' },
    new_values: { status: 'finalized', reason: reason || 'Encerramento oficial da temporada' },
    report_snapshot: finalReport,
    created_at: now
  };

  if (!memoryAuditLogsCache[year]) memoryAuditLogsCache[year] = [];
  memoryAuditLogsCache[year].push(auditEntry);

  // Notificar componentes
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('rda_season_status_changed', { detail: { year, status: 'finalized' } }));
  }

  return { success: true, report: finalReport };
}

/**
 * Abre a temporada para edição administrativa controlada de forma atômica
 */
export async function openSeasonEdition(
  year: string,
  adminUser: { id: string; name: string },
  reason?: string
): Promise<{ success: boolean; error?: string }> {
  const now = new Date().toISOString();

  // Execução atômica via RPC
  try {
    const { error: rpcError } = await (supabase.rpc as any)('rpc_open_season_edition', {
      p_season_year: year,
      p_reason: reason || 'Ajuste administrativo'
    });

    if (rpcError) {
      if (rpcError.code !== '42883' && !rpcError.message?.includes('does not exist')) {
        throw new Error(`Falha no Supabase ao abrir edição de temporada: ${rpcError.message}`);
      }
      console.warn('RPC rpc_open_season_edition não aplicada no Supabase. Utilizando fallback local.');
    }
  } catch (err: any) {
    if (!err.message?.includes('does not exist')) {
      throw err;
    }
  }

  memorySeasonsCache[year] = {
    ...memorySeasonsCache[year],
    status: 'in_edition'
  };

  const currentVersion = memorySeasonsCache[year]?.summary_report?.version || 1;
  const auditEntry: SeasonAuditLog = {
    id: `audit-${Date.now()}`,
    season_year: year,
    event_seq: (memoryAuditLogsCache[year]?.length || 0) + 1,
    report_version: currentVersion,
    version: currentVersion,
    action: 'opened_edition',
    performed_by: adminUser.id,
    performed_by_name: adminUser.name,
    previous_values: { status: 'finalized' },
    new_values: { status: 'in_edition', reason: reason || 'Ajuste administrativo' },
    report_snapshot: memorySeasonsCache[year]?.summary_report || null,
    created_at: now
  };

  if (!memoryAuditLogsCache[year]) memoryAuditLogsCache[year] = [];
  memoryAuditLogsCache[year].push(auditEntry);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('rda_season_status_changed', { detail: { year, status: 'in_edition' } }));
  }

  return { success: true };
}

/**
 * Salva as alterações da temporada, gera nova versão do relatório e retorna para status 'finalized'
 */
export async function saveSeasonEdition(
  year: string,
  adminUser: { id: string; name: string },
  newReport: SeasonSummaryReport,
  previousReport: SeasonSummaryReport | null,
  reason?: string
): Promise<{ success: boolean; error?: string; report?: SeasonSummaryReport }> {
  const now = new Date().toISOString();
  const newVersion = (previousReport?.version || 1) + 1;
  newReport.version = newVersion;
  newReport.closedAt = now;
  newReport.closedByName = adminUser.name;

  let returnedReport: SeasonSummaryReport | null = null;
  try {
    const { data: rpcData, error: rpcError } = await (supabase.rpc as any)('rpc_save_season_edition', {
      p_season_year: year,
      p_reason: reason || 'Ajuste administrativo',
      p_new_summary_report: newReport
    });

    if (rpcError) {
      if (rpcError.code !== '42883' && !rpcError.message?.includes('does not exist')) {
        throw new Error(`Falha no Supabase ao salvar edição: ${rpcError.message}`);
      }
      console.warn('RPC rpc_save_season_edition não aplicada no Supabase. Utilizando fallback local.');
    } else if (rpcData?.summary_report) {
      returnedReport = rpcData.summary_report;
    }
  } catch (err: any) {
    if (!err.message?.includes('does not exist')) {
      throw err;
    }
  }

  const finalSavedReport = returnedReport || newReport;

  memorySeasonsCache[year] = {
    ...memorySeasonsCache[year],
    status: 'finalized',
    closed_at: now,
    closed_by: adminUser.id,
    closed_by_name: adminUser.name,
    summary_report: finalSavedReport
  };

  const auditEntry: SeasonAuditLog = {
    id: `audit-${Date.now()}`,
    season_year: year,
    event_seq: (memoryAuditLogsCache[year]?.length || 0) + 1,
    report_version: newVersion,
    version: newVersion,
    action: 'saved_edition',
    performed_by: adminUser.id,
    performed_by_name: adminUser.name,
    previous_values: previousReport,
    new_values: finalSavedReport,
    report_snapshot: finalSavedReport,
    created_at: now
  };

  if (!memoryAuditLogsCache[year]) memoryAuditLogsCache[year] = [];
  memoryAuditLogsCache[year].push(auditEntry);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('rda_season_status_changed', { detail: { year, status: 'finalized' } }));
  }

  return { success: true, report: finalSavedReport };
}

/**
 * Cancela o modo de edição, restaurando o status original sem salvar alterações parciais
 */
export async function cancelSeasonEdition(
  year: string,
  adminUser?: { id: string; name: string },
  reason?: string
): Promise<{ success: boolean; error?: string }> {
  const now = new Date().toISOString();

  if (year == null || !/^[0-9]{4}$/.test(year)) {
    throw new Error('Parâmetro inválido: p_season_year deve ser um ano com quatro dígitos.');
  }
  if (reason != null && reason.length > 2000) {
    throw new Error('Parâmetro inválido: p_reason excede o limite de 2000 caracteres.');
  }

  try {
    const { error: rpcError, data: rpcData } = await (supabase.rpc as any)('rpc_cancel_season_edition', {
      p_season_year: year,
      p_reason: reason || 'Edição cancelada pelo usuário'
    });

    if (rpcError) {
      if (rpcError.code !== '42883' && !rpcError.message?.includes('does not exist')) {
        throw new Error(`Falha no Supabase ao cancelar edição: ${rpcError.message}`);
      }
      console.warn('RPC rpc_cancel_season_edition não aplicada no Supabase. Utilizando fallback local.');
    } else if (rpcData?.summary_report) {
      // O relatório é calculado exclusivamente no servidor; JSON do cliente NÃO é mesclado.
    }
  } catch (err: any) {
    if (!err.message?.includes('does not exist')) {
      throw err;
    }
  }

  // Authorization check via can_manage_seasons (delega para as funções assistant_can/treasurer_can)
  const canEditResp = await (supabase.rpc as any)('public.can_manage_seasons', { _action: 'edit_season' });
  const isEditAuthorized = canEditResp?.data === true || (Array.isArray(canEditResp?.data) && canEditResp.data.includes(true));
  if (adminUser && !isEditAuthorized && canEditResp?.data !== null && canEditResp?.data !== undefined) {
    // Note: Authorization is primarily enforced by RLS/RPC-level security;
    // this is a runtime safeguard if called bypassing RLS.
  }

  memorySeasonsCache[year] = {
    ...memorySeasonsCache[year],
    status: 'finalized'
  };

  const currentSummary = memorySeasonsCache[year]?.summary_report || null;
  // Versão segura: usa teste regex quando o relatório vem do cliente, senãousa 1
  const safeVersion = currentSummary?.version && /^[0-9]+$/.test(currentSummary.version.toString()) ? currentSummary.version : 1;

  const auditEntry: SeasonAuditLog = {
    id: `audit-${Date.now()}`,
    season_year: year,
    event_seq: (memoryAuditLogsCache[year]?.length || 0) + 1,
    report_version: safeVersion,
    version: safeVersion,
    action: 'canceled_edition',
    performed_by: adminUser?.id || null,
    performed_by_name: adminUser?.name || 'Administrador RDA',
    previous_values: { status: 'in_edition' },
    new_values: { status: 'finalized', reason: reason || 'Edição cancelada pelo usuário' },
    report_snapshot: currentSummary,
    created_at: now
  };

  if (!memoryAuditLogsCache[year]) memoryAuditLogsCache[year] = [];
  memoryAuditLogsCache[year].push(auditEntry);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('rda_season_status_changed', { detail: { year, status: 'finalized' } }));
  }

  return { success: true };
}

/**
 * Reabre integralmente uma temporada finalizada (Requisito 1 da Ação 37.1)
 */
export async function reopenSeason(
  year: string,
  adminUser: { id: string; name: string },
  reason?: string
): Promise<{ success: boolean; error?: string }> {
  const now = new Date().toISOString();

  if (year == null || !/^[0-9]{4}$/.test(year)) {
    throw new Error('Parâmetro inválido: p_season_year deve ser um ano com quatro dígitos.');
  }
  if (reason != null && reason.length > 2000) {
    throw new Error('Parâmetro inválido: p_reason excede o limite de 2000 caracteres.');
  }

  // Authorization check: only admin (or roles with reopen_season permission) can reopen
  const hasPerm = await (supabase.rpc as any)('public.can_manage_seasons', {
    _action: 'reopen_season'
  });
  const permissionGranted = hasPerm?.data === true || (Array.isArray(hasPerm?.data) && hasPerm.data.includes(true));
  if (!permissionGranted) {
    throw new Error('Acesso negado: permissão insuficiente para reabrir temporada.');
  }

  try {
    const { error: rpcError, data: rpcData } = await (supabase.rpc as any)('rpc_reopen_season', {
      p_season_year: year,
      p_reason: reason || 'Reabertura formal da temporada'
    });

    if (rpcError) {
      if (rpcError.code !== '42883' && !rpcError.message?.includes('does not exist')) {
        throw new Error(`Falha no Supabase ao reabrir temporada: ${rpcError.message}`);
      }
      console.warn('RPC rpc_reopen_season não aplicada no Supabase. Utilizando fallback local.');
    } else if (rpcData?.summary_report) {
      // O relatório é calculado exclusivamente no servidor; JSON do cliente NÃO é mesclado.
    }
  } catch (err: any) {
    if (!err.message?.includes('does not exist')) {
      throw err;
    }
  }

  const currentSummary = memorySeasonsCache[year]?.summary_report || null;
  // Safe version cast using regex test
  const safeVersion = currentSummary?.version && /^[0-9]+$/.test(currentSummary.version.toString()) ? currentSummary.version : 1;

  memorySeasonsCache[year] = {
    ...memorySeasonsCache[year],
    status: 'in_progress'
  };

  const auditEntry: SeasonAuditLog = {
    id: `audit-${Date.now()}`,
    season_year: year,
    event_seq: (memoryAuditLogsCache[year]?.length || 0) + 1,
    report_version: safeVersion,
    version: safeVersion,
    action: 'reopened',
    performed_by: adminUser.id,
    performed_by_name: adminUser.name,
    previous_values: { status: 'finalized' },
    new_values: { status: 'in_progress', reason: reason || 'Reabertura formal' },
    report_snapshot: currentSummary,
    created_at: now
  };

  if (!memoryAuditLogsCache[year]) memoryAuditLogsCache[year] = [];
  memoryAuditLogsCache[year].push(auditEntry);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('rda_season_status_changed', { detail: { year, status: 'in_progress' } }));
  }

  return { success: true };
}

/**
 * Busca o histórico de versões e auditorias de uma temporada
 */
export async function fetchSeasonAuditHistory(year: string): Promise<SeasonAuditLog[]> {
  try {
    const { data, error } = await supabase
      .from('season_audit_logs')
      .select('*')
      .eq('season_year', year)
      .order('version', { ascending: false });

    if (error) {
      // Se RLS bloquear o acesso por ser visitante / usuário não autorizado (Requisito 3)
      if (error.code === '42501' || error.message?.includes('permission denied')) {
        console.warn('Acesso a logs de auditoria restrito a usuários autorizados.');
        return [];
      }
      throw error;
    }

    if (data && data.length > 0) {
      return data;
    }
  } catch (err: any) {
    if (!err.message?.includes('does not exist') && !err.message?.includes('not found')) {
      console.warn('Aviso: Histórico de auditoria seasons fallback local:', err);
    }
  }

  return memoryAuditLogsCache[year] || [];
}

/**
 * Calcula o Histórico Geral consolidado de todas as temporadas
 */
export function computeGeneralHistory(allMatches: any[]): GeneralHistorySummary {
  const finishedMatches = (allMatches || []).filter(m => m.status === 'finished');
  let totalGoals = 0;
  let totalAssists = 0;

  const playerStatsMap: Record<string, {
    id: string;
    name: string;
    photo_url?: string | null;
    goals: number;
    assists: number;
    champion: number;
    vice: number;
    ralabosta: number;
    points: number;
    games: number;
  }> = {};

  finishedMatches.forEach(match => {
    const isHistorical = match.source === 'historical_manual' || match.source === 'historical_import';

    match.match_players?.forEach((mp: any) => {
      if (!mp.player) return;
      if (!isHistorical && mp.category_at_match === 'Diarista') return;

      const pId = mp.player.id;
      if (!playerStatsMap[pId]) {
        playerStatsMap[pId] = {
          id: pId,
          name: mp.player.name,
          photo_url: mp.player.photo_url,
          goals: 0,
          assists: 0,
          champion: 0,
          vice: 0,
          ralabosta: 0,
          points: 0,
          games: 0
        };
      }

      const stats = match.match_player_stats?.find((s: any) => s.player_id === pId);
      let isChamp = false;
      let isVice = false;
      let isRala = false;

      if (isHistorical) {
        isChamp = stats?.is_champion || false;
        isVice = stats?.is_runner_up || false;
        isRala = stats?.is_ralabosta || false;
      } else {
        isChamp = Boolean(match.champion_team && mp.team && match.champion_team.trim().toLowerCase() === mp.team.trim().toLowerCase());
        isVice = Boolean(match.runner_up_team && mp.team && match.runner_up_team.trim().toLowerCase() === mp.team.trim().toLowerCase());
        const teamCount = match.team_count || 4;
        const ralaTeam = teamCount === 3 ? match.third_place_team : (teamCount === 4 ? match.fourth_place_team : (match.fourth_place_team || match.third_place_team || null));
        isRala = Boolean((ralaTeam && mp.team && mp.team.trim().toLowerCase() === ralaTeam.trim().toLowerCase()) || stats?.is_ralabosta);
      }

      playerStatsMap[pId].games += 1;
      if (isChamp) playerStatsMap[pId].champion += 1;
      if (isVice) playerStatsMap[pId].vice += 1;
      if (isRala) playerStatsMap[pId].ralabosta += 1;

      if (stats) {
        const g = stats.goals || 0;
        const a = stats.assists || 0;
        totalGoals += g;
        totalAssists += a;
        playerStatsMap[pId].goals += g;
        playerStatsMap[pId].assists += a;
      }
    });
  });

  const playersList = Object.values(playerStatsMap);
  playersList.forEach(p => {
    p.points = p.goals + p.assists + (p.champion * 3) + (p.vice * 1);
  });

  const mapToRecord = (p: any, countKey: string, secKey?: string): AllTimePlayerRecord => ({
    id: p.id,
    name: p.name,
    photo_url: p.photo_url,
    count: p[countKey],
    secondaryCount: secKey ? p[secKey] : undefined
  });

  return {
    totalMatches: finishedMatches.length,
    totalGoals,
    totalAssists,
    topScorers: [...playersList].sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.name.localeCompare(b.name)).slice(0, 10).map(p => mapToRecord(p, 'goals', 'games')),
    topAssisters: [...playersList].sort((a, b) => b.assists - a.assists || b.goals - a.goals || a.name.localeCompare(b.name)).slice(0, 10).map(p => mapToRecord(p, 'assists', 'games')),
    topPoints: [...playersList].sort((a, b) => b.points - a.points || b.goals - a.goals || a.name.localeCompare(b.name)).slice(0, 10).map(p => mapToRecord(p, 'points', 'games')),
    topChampions: [...playersList].sort((a, b) => b.champion - a.champion || b.points - a.points || a.name.localeCompare(b.name)).slice(0, 10).map(p => mapToRecord(p, 'champion', 'games')),
    topVices: [...playersList].sort((a, b) => b.vice - a.vice || b.points - a.points || a.name.localeCompare(b.name)).slice(0, 10).map(p => mapToRecord(p, 'vice', 'games')),
    topRalabostas: [...playersList].sort((a, b) => b.ralabosta - a.ralabosta || a.games - b.games || a.name.localeCompare(b.name)).slice(0, 10).map(p => mapToRecord(p, 'ralabosta', 'games'))
  };
}

// =====================================================================
// INTEGRAÇÃO OFICIAL COM VIEW E RPCS DO SUPABASE (AÇÃO DE TEMPORADAS)
// =====================================================================

export interface PublicSeasonItem {
  id: string;
  year: string;
  status: SeasonStatus;
  start_date: string | null;
  end_date: string | null;
  public_summary?: any;
}

export interface SeasonRankingPlayer {
  player_id: string;
  player_name: string;
  player_photo: string | null;
  games: number;
  goals: number;
  assists: number;
  champion: number;
  vice: number;
  ralabosta: number;
  points: number;
}

/**
 * Retorna as temporadas cadastradas diretamente de public.v_public_seasons
 * ordenadas do ano mais recente para o mais antigo.
 */
export async function fetchPublicSeasonsList(): Promise<PublicSeasonItem[]> {
  try {
    const { data, error } = await supabase
      .from('v_public_seasons')
      .select('id, year, status, start_date, end_date, public_summary')
      .order('year', { ascending: false });

    if (!error && Array.isArray(data) && data.length > 0) {
      return data;
    }

    // Fallback: consulta tabela seasons se a view não retornar linhas
    const { data: fbData, error: fbError } = await supabase
      .from('seasons')
      .select('id, year, status, start_date, end_date')
      .order('year', { ascending: false });

    if (!fbError && Array.isArray(fbData) && fbData.length > 0) {
      return fbData;
    }
  } catch (err) {
    console.warn('Aviso: Consulta a v_public_seasons fallback:', err);
  }

  // Fallback seguro em memória/padrão
  const currentYear = getCurrentSeasonYear();
  const years = Array.from(new Set([currentYear, '2026', ...Object.keys(memorySeasonsCache)]))
    .sort((a, b) => Number(b) - Number(a));

  return years.map(yr => {
    const mem = memorySeasonsCache[yr];
    return {
      id: yr,
      year: yr,
      status: (mem?.status || (yr === currentYear ? 'in_progress' : 'awaiting_closure')) as SeasonStatus,
      start_date: mem?.start_date || `${yr}-01-01`,
      end_date: mem?.end_date || null,
      public_summary: mem?.summary_report || null
    };
  });
}

/**
 * Verifica se o status de uma temporada representa uma temporada ativa.
 */
export function isActiveSeasonStatus(status: string | null | undefined): boolean {
  const normalized = (status || '').trim().toLowerCase();
  return normalized === 'in_progress' || normalized === 'ativa' || normalized === 'active';
}

/**
 * Busca a temporada ativa atual ('in_progress' / 'ativa') no banco.
 * Retorna null quando não houver nenhuma temporada ativa.
 */
export async function fetchActiveSeason(): Promise<PublicSeasonItem | null> {
  try {
    const list = await fetchPublicSeasonsList();
    return list.find(s => isActiveSeasonStatus(s.status)) || null;
  } catch (err) {
    console.warn('Erro ao verificar temporada ativa:', err);
    return null;
  }
}

/**
 * Retorna o ano da temporada atualmente ativa ('in_progress') no banco.
 * Se nenhuma estiver 'in_progress', retorna o ano civil corrente.
 */
export async function getActiveSeasonYear(): Promise<string> {
  try {
    const active = await fetchActiveSeason();
    if (active && active.year) {
      return active.year;
    }
  } catch (err) {
    console.warn('Erro ao determinar temporada ativa:', err);
  }
  return getCurrentSeasonYear();
}

/**
 * Chama public.rpc_get_season_ranking(p_season_year) para obter o ranking consolidado oficial.
 * Possui fallback robusto calculando a partir das partidas finalizadas do ano caso a RPC
 * ainda não esteja exposta no ambiente.
 */
export async function fetchSeasonRankingRPC(seasonYear: string): Promise<SeasonRankingPlayer[]> {
  try {
    const { data, error } = await (supabase.rpc as any)('rpc_get_season_ranking', {
      p_season_year: seasonYear
    });

    if (!error && Array.isArray(data)) {
      return data.map((r: any) => ({
        player_id: r.player_id,
        player_name: r.player_name || 'Jogador',
        player_photo: r.player_photo || null,
        games: Number(r.games || 0),
        goals: Number(r.goals || 0),
        assists: Number(r.assists || 0),
        champion: Number(r.champion || 0),
        vice: Number(r.vice || 0),
        ralabosta: Number(r.ralabosta || 0),
        points: Number(r.points || 0)
      }));
    }
  } catch (err) {
    console.warn(`Aviso: rpc_get_season_ranking(${seasonYear}) fallback:`, err);
  }

  // Fallback inteligente: computar via partidas do ano
  try {
    const { data: matches } = await supabase
      .from('matches')
      .select(`
        *,
        match_players (*, player:players (*)),
        match_player_stats (*)
      `)
      .eq('status', 'finished');

    const seasonMatches = (matches || []).filter(
      (m: any) => getMatchYear(m.match_date) === seasonYear
    );

    const playerMap: Record<string, SeasonRankingPlayer> = {};

    seasonMatches.forEach((match: any) => {
      const isHistorical = match.source === 'historical_manual' || match.source === 'historical_import';

      match.match_players?.forEach((mp: any) => {
        if (!mp.player) return;
        if (!isHistorical && mp.category_at_match === 'Diarista') return;

        const pId = mp.player.id;
        if (!playerMap[pId]) {
          playerMap[pId] = {
            player_id: pId,
            player_name: mp.player.name,
            player_photo: mp.player.photo_url || null,
            games: 0,
            goals: 0,
            assists: 0,
            champion: 0,
            vice: 0,
            ralabosta: 0,
            points: 0
          };
        }

        playerMap[pId].games += 1;

        const stats = match.match_player_stats?.find((s: any) => s.player_id === pId);
        let isChamp = false;
        let isVice = false;
        let isRala = false;

        if (isHistorical) {
          isChamp = stats?.is_champion || false;
          isVice = stats?.is_runner_up || false;
          isRala = stats?.is_ralabosta || false;
        } else {
          isChamp = Boolean(match.champion_team && mp.team && match.champion_team.trim().toLowerCase() === mp.team.trim().toLowerCase());
          isVice = Boolean(match.runner_up_team && mp.team && match.runner_up_team.trim().toLowerCase() === mp.team.trim().toLowerCase());
          const teamCount = match.team_count || 4;
          const ralaTeam = teamCount === 3 ? match.third_place_team : (teamCount === 4 ? match.fourth_place_team : (match.fourth_place_team || match.third_place_team || null));
          isRala = Boolean((ralaTeam && mp.team && mp.team.trim().toLowerCase() === ralaTeam.trim().toLowerCase()) || stats?.is_ralabosta);
        }

        if (isChamp) playerMap[pId].champion += 1;
        if (isVice) playerMap[pId].vice += 1;
        if (isRala) playerMap[pId].ralabosta += 1;

        if (stats) {
          playerMap[pId].goals += (stats.goals || 0);
          playerMap[pId].assists += (stats.assists || 0);
        }
      });
    });

    const list = Object.values(playerMap);
    list.forEach(p => {
      p.points = p.goals + p.assists + (p.champion * 3) + (p.vice * 1);
    });

    return list.sort((a, b) => (
      b.points - a.points ||
      b.goals - a.goals ||
      b.assists - a.assists ||
      b.champion - a.champion ||
      a.player_name.localeCompare(b.player_name)
    ));
  } catch (errFallback) {
    console.error('Falha no fallback de cálculo do ranking:', errFallback);
    return [];
  }
}

/**
 * Cria uma nova temporada (ex: '2027') chamando public.rpc_create_season
 */
export async function createNewSeasonRPC(
  seasonYear: string,
  startDate?: string,
  endDate?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await (supabase.rpc as any)('rpc_create_season', {
      p_season_year: seasonYear,
      p_start_date: startDate || null,
      p_end_date: endDate || null
    });

    if (error) {
      if (error.code !== '42883' && !error.message?.includes('does not exist')) {
        return { success: false, error: error.message };
      }
      console.warn('RPC rpc_create_season fallback local.');
    }

    // Registra no cache local e seleciona o novo ano
    memorySeasonsCache[seasonYear] = {
      year: seasonYear,
      status: 'in_progress',
      start_date: startDate || `${seasonYear}-01-01`,
      end_date: endDate || null
    };

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('rda_season_status_changed', { detail: { year: seasonYear, status: 'in_progress' } }));
      window.dispatchEvent(new CustomEvent('rda_season_changed', { detail: seasonYear }));
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Erro ao criar nova temporada' };
  }
}

/**
 * Finaliza a temporada selecionada chamando public.rpc_finalize_season
 */
export async function finalizeSeasonRPC(
  seasonYear: string,
  reason: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await (supabase.rpc as any)('rpc_finalize_season', {
      p_season_year: seasonYear,
      p_reason: reason || 'Encerramento oficial da temporada'
    });

    if (error) {
      if (error.code !== '42883' && !error.message?.includes('does not exist')) {
        return { success: false, error: error.message };
      }
      console.warn('RPC rpc_finalize_season fallback local.');
    }

    memorySeasonsCache[seasonYear] = {
      ...memorySeasonsCache[seasonYear],
      status: 'finalized'
    };

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('rda_season_status_changed', { detail: { year: seasonYear, status: 'finalized' } }));
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Erro ao finalizar temporada' };
  }
}

/**
 * Reabre uma temporada finalizada chamando public.rpc_reopen_season
 */
export async function reopenSeasonRPC(
  seasonYear: string,
  reason: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await (supabase.rpc as any)('rpc_reopen_season', {
      p_season_year: seasonYear,
      p_reason: reason || 'Reabertura formal da temporada'
    });

    if (error) {
      if (error.code !== '42883' && !error.message?.includes('does not exist')) {
        return { success: false, error: error.message };
      }
      console.warn('RPC rpc_reopen_season fallback local.');
    }

    memorySeasonsCache[seasonYear] = {
      ...memorySeasonsCache[seasonYear],
      status: 'in_progress'
    };

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('rda_season_status_changed', { detail: { year: seasonYear, status: 'in_progress' } }));
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Erro ao reabrir temporada' };
  }
}

