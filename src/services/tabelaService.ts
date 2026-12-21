export type TeamCode = 'brasil' | 'portugal' | 'japao' | 'uruguai';

export interface TeamMeta {
  code: TeamCode;
  name: string;
  emoji: string;
  color: string;
  bg: string;
  border: string;
}

export const TEAM_META_MAP: Record<TeamCode, TeamMeta> = {
  brasil: {
    code: 'brasil',
    name: 'BRASIL',
    emoji: '🇧🇷',
    color: '#facc15',
    bg: 'rgba(250, 204, 21, 0.12)',
    border: 'rgba(250, 204, 21, 0.45)'
  },
  portugal: {
    code: 'portugal',
    name: 'PORTUGAL',
    emoji: '🇵🇹',
    color: '#ef4444',
    bg: 'rgba(239, 68, 68, 0.12)',
    border: 'rgba(239, 68, 68, 0.45)'
  },
  japao: {
    code: 'japao',
    name: 'JAPÃO',
    emoji: '🇯🇵',
    color: '#f8fafc',
    bg: 'rgba(248, 250, 252, 0.10)',
    border: 'rgba(248, 250, 252, 0.35)'
  },
  uruguai: {
    code: 'uruguai',
    name: 'URUGUAI',
    emoji: '🇺🇾',
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.12)',
    border: 'rgba(56, 189, 248, 0.45)'
  }
};

export const ORDERED_TEAM_CODES: TeamCode[] = ['brasil', 'portugal', 'japao', 'uruguai'];

export interface TournamentFixture {
  id: string;
  phase: 'group' | 'final' | 'third_place';
  round: number;
  roundLabel: string;
  homeTeam: TeamCode;
  awayTeam: TeamCode;
  restingTeam?: TeamCode;
  homeScore: number;
  awayScore: number;
  finished: boolean;
  winnerOnPenalties?: TeamCode | null;
}

export interface StandingRow {
  position: number;
  team: TeamCode;
  points: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
}

export interface TournamentClassification {
  champion: TeamCode | null;
  runnerUp: TeamCode | null;
  thirdPlace: TeamCode | null;
  fourthPlace: TeamCode | null;
  ralabosta: TeamCode | null;
  isComplete: boolean;
}

export interface SavedTournamentState {
  matchId: string;
  teams: TeamCode[];
  groupFixtures: TournamentFixture[];
  finalFixture: TournamentFixture | null;
  thirdPlaceFixture: TournamentFixture | null;
  updatedAt: string;
}

/**
 * Gera os confrontos da fase classificatória para 4 times (6 jogos em 3 rodadas),
 * 3 times (6 jogos em turno e returno com indicação de quem descansa) ou 2 times (jogo único).
 */
export function generateGroupFixtures(teams: TeamCode[]): TournamentFixture[] {
  if (teams.length === 4) {
    const [t1, t2, t3, t4] = teams;
    return [
      { id: 'g-r1-1', phase: 'group', round: 1, roundLabel: 'Rodada 1', homeTeam: t1, awayTeam: t2, homeScore: 0, awayScore: 0, finished: false },
      { id: 'g-r1-2', phase: 'group', round: 1, roundLabel: 'Rodada 1', homeTeam: t3, awayTeam: t4, homeScore: 0, awayScore: 0, finished: false },
      { id: 'g-r2-1', phase: 'group', round: 2, roundLabel: 'Rodada 2', homeTeam: t1, awayTeam: t3, homeScore: 0, awayScore: 0, finished: false },
      { id: 'g-r2-2', phase: 'group', round: 2, roundLabel: 'Rodada 2', homeTeam: t2, awayTeam: t4, homeScore: 0, awayScore: 0, finished: false },
      { id: 'g-r3-1', phase: 'group', round: 3, roundLabel: 'Rodada 3', homeTeam: t1, awayTeam: t4, homeScore: 0, awayScore: 0, finished: false },
      { id: 'g-r3-2', phase: 'group', round: 3, roundLabel: 'Rodada 3', homeTeam: t2, awayTeam: t3, homeScore: 0, awayScore: 0, finished: false }
    ];
  }

  if (teams.length === 3) {
    const [t1, t2, t3] = teams;
    return [
      // Turno
      { id: 'g-t1-1', phase: 'group', round: 1, roundLabel: 'Turno • Jogo 1', homeTeam: t1, awayTeam: t2, restingTeam: t3, homeScore: 0, awayScore: 0, finished: false },
      { id: 'g-t1-2', phase: 'group', round: 2, roundLabel: 'Turno • Jogo 2', homeTeam: t3, awayTeam: t1, restingTeam: t2, homeScore: 0, awayScore: 0, finished: false },
      { id: 'g-t1-3', phase: 'group', round: 3, roundLabel: 'Turno • Jogo 3', homeTeam: t2, awayTeam: t3, restingTeam: t1, homeScore: 0, awayScore: 0, finished: false },
      // Returno
      { id: 'g-t2-4', phase: 'group', round: 4, roundLabel: 'Returno • Jogo 4', homeTeam: t2, awayTeam: t1, restingTeam: t3, homeScore: 0, awayScore: 0, finished: false },
      { id: 'g-t2-5', phase: 'group', round: 5, roundLabel: 'Returno • Jogo 5', homeTeam: t1, awayTeam: t3, restingTeam: t2, homeScore: 0, awayScore: 0, finished: false },
      { id: 'g-t2-6', phase: 'group', round: 6, roundLabel: 'Returno • Jogo 6', homeTeam: t3, awayTeam: t2, restingTeam: t1, homeScore: 0, awayScore: 0, finished: false }
    ];
  }

  if (teams.length === 2) {
    const [t1, t2] = teams;
    return [
      { id: 'g-r1-1', phase: 'group', round: 1, roundLabel: 'Jogo Único', homeTeam: t1, awayTeam: t2, homeScore: 0, awayScore: 0, finished: false }
    ];
  }

  return [];
}

function buildRawStats(teams: TeamCode[], fixtures: TournamentFixture[]): Record<TeamCode, Omit<StandingRow, 'position'>> {
  const map = {} as Record<TeamCode, Omit<StandingRow, 'position'>>;
  for (const team of teams) {
    map[team] = {
      team,
      points: 0,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDiff: 0
    };
  }

  for (const fx of fixtures) {
    if (!fx.finished) continue;
    const home = map[fx.homeTeam];
    const away = map[fx.awayTeam];
    if (!home || !away) continue;

    home.played += 1;
    away.played += 1;
    home.goalsFor += fx.homeScore;
    home.goalsAgainst += fx.awayScore;
    away.goalsFor += fx.awayScore;
    away.goalsAgainst += fx.homeScore;

    if (fx.homeScore > fx.awayScore) {
      home.wins += 1;
      home.points += 3;
      away.losses += 1;
    } else if (fx.awayScore > fx.homeScore) {
      away.wins += 1;
      away.points += 3;
      home.losses += 1;
    } else {
      home.draws += 1;
      away.draws += 1;
      home.points += 1;
      away.points += 1;
    }
  }

  for (const team of teams) {
    map[team].goalDiff = map[team].goalsFor - map[team].goalsAgainst;
  }

  return map;
}

/**
 * Calcula a classificação com critérios oficiais de desempate:
 * 1º Pontos (V=3, E=1, D=0)
 * 2º Vitórias
 * 3º Saldo de Gols (GP - GC)
 * 4º Confronto Direto (pontos -> vitórias -> saldo -> gols pró apenas entre os times empatados)
 * 5º Gols Pró (fallback)
 */
export function calculateStandings(teams: TeamCode[], groupFixtures: TournamentFixture[]): StandingRow[] {
  if (teams.length === 0) return [];

  const statsMap = buildRawStats(teams, groupFixtures);
  const rows = teams.map(t => statsMap[t]);

  // Agrupar por chave primária (P, V, SG) para aplicar Confronto Direto exatamente entre times empatados
  const primarySort = (a: Omit<StandingRow, 'position'>, b: Omit<StandingRow, 'position'>) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff;
    return 0;
  };

  rows.sort(primarySort);

  const finalOrdered: Array<Omit<StandingRow, 'position'>> = [];
  let idx = 0;

  while (idx < rows.length) {
    const groupStart = idx;
    const base = rows[groupStart];
    while (
      idx < rows.length &&
      rows[idx].points === base.points &&
      rows[idx].wins === base.wins &&
      rows[idx].goalDiff === base.goalDiff
    ) {
      idx++;
    }

    const tiedSlice = rows.slice(groupStart, idx);
    if (tiedSlice.length > 1) {
      const tiedCodes = tiedSlice.map(r => r.team);
      const tiedSet = new Set<TeamCode>(tiedCodes);
      const h2hFixtures = groupFixtures.filter(
        fx => fx.finished && tiedSet.has(fx.homeTeam) && tiedSet.has(fx.awayTeam)
      );
      const h2hStats = buildRawStats(tiedCodes, h2hFixtures);

      tiedSlice.sort((a, b) => {
        const ha = h2hStats[a.team];
        const hb = h2hStats[b.team];
        // 4º Critério: Confronto Direto
        if (hb.points !== ha.points) return hb.points - ha.points;
        if (hb.wins !== ha.wins) return hb.wins - ha.wins;
        if (hb.goalDiff !== ha.goalDiff) return hb.goalDiff - ha.goalDiff;
        if (hb.goalsFor !== ha.goalsFor) return hb.goalsFor - ha.goalsFor;
        // 5º Critério (fallback): Gols Pró gerais
        if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
        return teams.indexOf(a.team) - teams.indexOf(b.team);
      });
    }

    finalOrdered.push(...tiedSlice);
  }

  return finalOrdered.map((row, i) => ({
    ...row,
    position: i + 1
  }));
}

export function getFixtureWinnerAndLoser(
  fixture: TournamentFixture | null
): { winner: TeamCode | null; loser: TeamCode | null } {
  if (!fixture || !fixture.finished) {
    return { winner: null, loser: null };
  }
  if (fixture.homeScore > fixture.awayScore) {
    return { winner: fixture.homeTeam, loser: fixture.awayTeam };
  }
  if (fixture.awayScore > fixture.homeScore) {
    return { winner: fixture.awayTeam, loser: fixture.homeTeam };
  }
  if (fixture.winnerOnPenalties === fixture.homeTeam) {
    return { winner: fixture.homeTeam, loser: fixture.awayTeam };
  }
  if (fixture.winnerOnPenalties === fixture.awayTeam) {
    return { winner: fixture.awayTeam, loser: fixture.homeTeam };
  }
  return { winner: null, loser: null };
}

/**
 * Sincroniza automaticamente os jogos decisivos (Grande Final e Disputa 3º/Ralabosta)
 * assim que todos os jogos da fase classificatória terminarem.
 */
export function syncKnockoutFixtures(
  teams: TeamCode[],
  groupFixtures: TournamentFixture[],
  standings: StandingRow[],
  prevFinal: TournamentFixture | null,
  prevThirdPlace: TournamentFixture | null
): {
  allGroupFinished: boolean;
  finalFixture: TournamentFixture | null;
  thirdPlaceFixture: TournamentFixture | null;
} {
  const allGroupFinished = groupFixtures.length > 0 && groupFixtures.every(f => f.finished);

  if (!allGroupFinished || teams.length < 3 || standings.length < 3) {
    return {
      allGroupFinished,
      finalFixture: null,
      thirdPlaceFixture: null
    };
  }

  const first = standings[0].team;
  const second = standings[1].team;

  const finalFixture: TournamentFixture =
    prevFinal && prevFinal.homeTeam === first && prevFinal.awayTeam === second
      ? prevFinal
      : {
          id: 'knockout-final',
          phase: 'final',
          round: 99,
          roundLabel: 'Grande Final (1º x 2º)',
          homeTeam: first,
          awayTeam: second,
          homeScore: 0,
          awayScore: 0,
          finished: false,
          winnerOnPenalties: null
        };

  let thirdPlaceFixture: TournamentFixture | null = null;
  if (teams.length === 4 && standings.length >= 4) {
    const third = standings[2].team;
    const fourth = standings[3].team;
    thirdPlaceFixture =
      prevThirdPlace && prevThirdPlace.homeTeam === third && prevThirdPlace.awayTeam === fourth
        ? prevThirdPlace
        : {
            id: 'knockout-third',
            phase: 'third_place',
            round: 98,
            roundLabel: 'Disputa 3º Lugar / Ralabosta (3º x 4º)',
            homeTeam: third,
            awayTeam: fourth,
            homeScore: 0,
            awayScore: 0,
            finished: false,
            winnerOnPenalties: null
          };
  }

  return {
    allGroupFinished,
    finalFixture,
    thirdPlaceFixture
  };
}

/**
 * Calcula a classificação final oficial (Campeão, Vice, 3º, 4º e Ralabosta)
 * conforme regras de 4 times, 3 times ou 2 times.
 */
export function deriveFinalClassification(
  teams: TeamCode[],
  groupFixtures: TournamentFixture[],
  standings: StandingRow[],
  finalFixture: TournamentFixture | null,
  thirdPlaceFixture: TournamentFixture | null
): TournamentClassification {
  const allGroupFinished = groupFixtures.length > 0 && groupFixtures.every(f => f.finished);

  if (teams.length === 2) {
    const { winner, loser } = getFixtureWinnerAndLoser(groupFixtures[0] || null);
    return {
      champion: winner,
      runnerUp: loser,
      thirdPlace: null,
      fourthPlace: null,
      ralabosta: null,
      isComplete: Boolean(winner && loser)
    };
  }

  if (!allGroupFinished) {
    return {
      champion: null,
      runnerUp: null,
      thirdPlace: null,
      fourthPlace: null,
      ralabosta: null,
      isComplete: false
    };
  }

  if (teams.length === 3) {
    const autoThird = standings[2]?.team || null;
    const { winner: champ, loser: vice } = getFixtureWinnerAndLoser(finalFixture);
    return {
      champion: champ,
      runnerUp: vice,
      thirdPlace: autoThird,
      fourthPlace: null,
      ralabosta: autoThird,
      isComplete: Boolean(champ && vice && autoThird)
    };
  }

  // 4 times
  const { winner: champ, loser: vice } = getFixtureWinnerAndLoser(finalFixture);
  const { winner: third, loser: fourth } = getFixtureWinnerAndLoser(thirdPlaceFixture);

  return {
    champion: champ,
    runnerUp: vice,
    thirdPlace: third,
    fourthPlace: fourth,
    ralabosta: fourth,
    isComplete: Boolean(champ && vice && third && fourth)
  };
}

export function getTabelaStorageKey(matchId: string): string {
  return `rda_tabela_v1_${matchId}`;
}

export function loadTournamentState(matchId: string, activeTeams: TeamCode[]): SavedTournamentState {
  const defaultState: SavedTournamentState = {
    matchId,
    teams: activeTeams,
    groupFixtures: generateGroupFixtures(activeTeams),
    finalFixture: null,
    thirdPlaceFixture: null,
    updatedAt: new Date().toISOString()
  };

  try {
    const raw = localStorage.getItem(getTabelaStorageKey(matchId));
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw) as SavedTournamentState;
    const sameTeams =
      Array.isArray(parsed.teams) &&
      parsed.teams.length === activeTeams.length &&
      parsed.teams.every((t, i) => t === activeTeams[i]);

    if (!sameTeams || !Array.isArray(parsed.groupFixtures) || parsed.groupFixtures.length === 0) {
      return defaultState;
    }

    return parsed;
  } catch {
    return defaultState;
  }
}

export function saveTournamentState(state: SavedTournamentState): void {
  try {
    localStorage.setItem(getTabelaStorageKey(state.matchId), JSON.stringify(state));
  } catch (err) {
    console.warn('Não foi possível salvar estado local da tabela:', err);
  }
}

export interface WhatsAppPlayerStatSummary {
  name: string;
  shirtNumber?: number | null;
  isDiarista?: boolean;
  goals: number;
  assists: number;
  yellow: number;
  blue?: number;
  red: number;
}

const WHATSAPP_TEAM_DOT: Record<TeamCode, string> = {
  brasil: '🟡',
  portugal: '🔴',
  japao: '⚪',
  uruguai: '🔵'
};

export function formatTabelaForWhatsApp(params: {
  organizationName?: string;
  matchDate: string;
  matchTime: string;
  location: string;
  matchStatus?: 'in_progress' | 'finished';
  teams: TeamCode[];
  groupFixtures: TournamentFixture[];
  finalFixture: TournamentFixture | null;
  thirdPlaceFixture: TournamentFixture | null;
  standings: StandingRow[];
  classification: TournamentClassification;
  playerStatsByTeam?: Array<{
    team: TeamCode;
    players: WhatsAppPlayerStatSummary[];
  }>;
}): string {
  const {
    organizationName = 'RDA',
    matchDate,
    matchTime,
    location,
    matchStatus = 'in_progress',
    teams,
    groupFixtures,
    finalFixture,
    thirdPlaceFixture,
    standings,
    classification,
    playerStatsByTeam
  } = params;

  const formattedDate = matchDate ? matchDate.split('-').reverse().join('/') : '';
  const formattedTime = matchTime ? matchTime.slice(0, 5) : '';
  const cleanLocation = (location || '').split('|')[0].trim() || 'Local a definir';
  const statusText = matchStatus === 'finished' ? 'Finalizada' : 'Em andamento';

  const lines: string[] = [
    `🏆 *TABELA OFICIAL — ${organizationName}*`,
    `📅 ${formattedDate} às ${formattedTime}`,
    `📍 ${cleanLocation}`,
    `📌 Status: *${statusText}* • ${teams.length} Times`,
    ''
  ];

  // Jogos da fase classificatória
  lines.push('📋 *FASE CLASSIFICATÓRIA*');
  for (const fx of groupFixtures) {
    const home = TEAM_META_MAP[fx.homeTeam];
    const away = TEAM_META_MAP[fx.awayTeam];
    const homeDot = WHATSAPP_TEAM_DOT[fx.homeTeam];
    const awayDot = WHATSAPP_TEAM_DOT[fx.awayTeam];
    const scoreStr = fx.finished ? `*${fx.homeScore} x ${fx.awayScore}*` : 'vs';
    const restStr = fx.restingTeam ? ` _(Descansa: ${TEAM_META_MAP[fx.restingTeam].name})_` : '';
    lines.push(`• ${fx.roundLabel}: ${homeDot} ${home.name} ${scoreStr} ${away.name} ${awayDot}${restStr}`);
  }

  // Classificação
  lines.push('');
  lines.push('📊 *CLASSIFICAÇÃO*');
  for (const row of standings) {
    const meta = TEAM_META_MAP[row.team];
    const dot = WHATSAPP_TEAM_DOT[row.team];
    const sgSign = row.goalDiff > 0 ? `+${row.goalDiff}` : `${row.goalDiff}`;
    lines.push(
      `${row.position}º Lugar • ${dot} *${meta.name}* — *${row.points} pts* (${row.played}J • ${row.wins}V • ${row.draws}E • ${row.losses}D • GP ${row.goalsFor} • GC ${row.goalsAgainst} • SG ${sgSign})`
    );
  }

  // Jogos decisivos
  if (finalFixture || thirdPlaceFixture) {
    lines.push('');
    lines.push('🔥 *FINAIS*');
    if (thirdPlaceFixture) {
      const h = TEAM_META_MAP[thirdPlaceFixture.homeTeam];
      const a = TEAM_META_MAP[thirdPlaceFixture.awayTeam];
      const hDot = WHATSAPP_TEAM_DOT[thirdPlaceFixture.homeTeam];
      const aDot = WHATSAPP_TEAM_DOT[thirdPlaceFixture.awayTeam];
      const score = thirdPlaceFixture.finished
        ? `*${thirdPlaceFixture.homeScore} x ${thirdPlaceFixture.awayScore}*${thirdPlaceFixture.winnerOnPenalties ? ` (Pên: ${TEAM_META_MAP[thirdPlaceFixture.winnerOnPenalties].name})` : ''}`
        : 'vs';
      lines.push(`• 3º / 4º Lugar: ${hDot} ${h.name} ${score} ${a.name} ${aDot}`);
    }
    if (finalFixture) {
      const h = TEAM_META_MAP[finalFixture.homeTeam];
      const a = TEAM_META_MAP[finalFixture.awayTeam];
      const hDot = WHATSAPP_TEAM_DOT[finalFixture.homeTeam];
      const aDot = WHATSAPP_TEAM_DOT[finalFixture.awayTeam];
      const score = finalFixture.finished
        ? `*${finalFixture.homeScore} x ${finalFixture.awayScore}*${finalFixture.winnerOnPenalties ? ` (Pên: ${TEAM_META_MAP[finalFixture.winnerOnPenalties].name})` : ''}`
        : 'vs';
      lines.push(`• Grande Final: ${hDot} ${h.name} ${score} ${a.name} ${aDot}`);
    }
  }

  // Pódio e Títulos
  if (classification.champion || classification.ralabosta) {
    lines.push('');
    lines.push('🏅 *RESULTADO FINAL*');
    if (classification.champion) {
      const c = TEAM_META_MAP[classification.champion];
      lines.push(`🏆 *1º Lugar (CAMPEÃO):* ${c.name}`);
    }
    if (classification.runnerUp) {
      const v = TEAM_META_MAP[classification.runnerUp];
      lines.push(`🥈 *2º Lugar (VICE):* ${v.name}`);
    }
    if (classification.thirdPlace && classification.thirdPlace !== classification.ralabosta) {
      const t = TEAM_META_MAP[classification.thirdPlace];
      lines.push(`🥉 *3º Lugar:* ${t.name}`);
    }
    if (classification.ralabosta) {
      const r = TEAM_META_MAP[classification.ralabosta];
      const posLabel = teams.length === 3 ? '3º Lugar' : '4º Lugar';
      lines.push(`💩 *${posLabel} (RALABOSTA):* ${r.name}`);
    }
  }

  // Estatísticas individuais por time (layout em 2 linhas por atleta, sem zigue-zague)
  if (playerStatsByTeam && playerStatsByTeam.length > 0) {
    lines.push('');
    lines.push('📈 *ESTATÍSTICAS INDIVIDUAIS*');
    for (const group of playerStatsByTeam) {
      if (group.players.length === 0) continue;
      const meta = TEAM_META_MAP[group.team];
      const dot = WHATSAPP_TEAM_DOT[group.team];
      lines.push('');
      lines.push(`${dot} *${meta.name}*`);
      for (const p of group.players) {
        const shirtPrefix = p.shirtNumber != null ? `${String(p.shirtNumber).padStart(2, '0')} ` : '';
        const diaristaTag = p.isDiarista ? ' (Diarista)' : '';
        lines.push(`• *${shirtPrefix}${p.name}*${diaristaTag}`);

        const statParts = [`⚽ ${p.goals}G`, `👟 ${p.assists}A`];
        if (p.yellow > 0) statParts.push(`🟨 ${p.yellow}`);
        if (p.blue && p.blue > 0) statParts.push(`🟦 ${p.blue}`);
        if (p.red > 0) statParts.push(`🟥 ${p.red}`);
        lines.push(`   ${statParts.join('  •  ')}`);
      }
    }
  }

  return lines.join('\n');
}
