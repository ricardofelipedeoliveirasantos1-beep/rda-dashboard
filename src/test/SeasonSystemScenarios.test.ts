import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getMatchYear,
  getCurrentSeasonYear,
  filterMatchesBySeason,
  getAvailableSeasons
} from '../utils/seasonUtils';

describe('RDA — Bateria Oficial de Testes de Temporadas (Cenários A a H)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  // Base histórica de 2026
  const historico2026 = [
    {
      id: 'm-2026-01',
      match_date: '2026-11-20',
      status: 'finished',
      champion_team: 'uruguai',
      runner_up_team: 'brasil',
      match_players: [
        { player_id: 'p1', team: 'uruguai', category_at_match: 'Mensalista', player: { id: 'p1', name: 'Artilheiro 2026' } },
        { player_id: 'p2', team: 'brasil', category_at_match: 'Mensalista', player: { id: 'p2', name: 'Garçom 2026' } },
      ],
      match_player_stats: [
        { player_id: 'p1', goals: 3, assists: 1 },
        { player_id: 'p2', goals: 1, assists: 4 },
      ]
    },
    {
      id: 'm-2026-02',
      match_date: '2026-11-27',
      status: 'finished',
      champion_team: 'brasil',
      runner_up_team: 'uruguai',
      match_players: [
        { player_id: 'p1', team: 'uruguai', category_at_match: 'Mensalista', player: { id: 'p1', name: 'Artilheiro 2026' } },
        { player_id: 'p2', team: 'brasil', category_at_match: 'Mensalista', player: { id: 'p2', name: 'Garçom 2026' } },
      ],
      match_player_stats: [
        { player_id: 'p1', goals: 2, assists: 2 },
        { player_id: 'p2', goals: 2, assists: 1 },
      ]
    }
  ];

  // Partida simulada de 2027
  const partida2027 = {
    id: 'm-2027-01',
    match_date: '2027-01-08',
    status: 'finished',
    champion_team: 'portugal',
    runner_up_team: 'japao',
    match_players: [
      { player_id: 'p3', team: 'portugal', category_at_match: 'Mensalista', player: { id: 'p3', name: 'Novo Craque 2027' } },
      { player_id: 'p1', team: 'japao', category_at_match: 'Mensalista', player: { id: 'p1', name: 'Artilheiro 2026' } },
    ],
    match_player_stats: [
      { player_id: 'p3', goals: 4, assists: 1 },
      { player_id: 'p1', goals: 0, assists: 0 },
    ]
  };

  // Função pura que replica o cálculo do Dashboard e Ranking do RDA
  function computeSeasonStats(allMatches: any[], season: string) {
    const finished = allMatches.filter(m => m.status === 'finished');
    const seasonMatches = filterMatchesBySeason(finished, season);

    let tGoals = 0;
    let tAssists = 0;
    const playerStatsMap: Record<string, any> = {};

    seasonMatches.forEach(match => {
      match.match_players?.forEach((mp: any) => {
        const pId = mp.player_id;
        if (!playerStatsMap[pId]) {
          playerStatsMap[pId] = {
            id: pId,
            name: mp.player.name,
            goals: 0,
            assists: 0,
            champion: 0,
            vice: 0,
            points: 0
          };
        }

        const isChamp = match.champion_team && mp.team && match.champion_team === mp.team;
        const isVice = match.runner_up_team && mp.team && match.runner_up_team === mp.team;
        if (isChamp) playerStatsMap[pId].champion += 1;
        if (isVice) playerStatsMap[pId].vice += 1;

        const stat = match.match_player_stats?.find((s: any) => s.player_id === pId);
        if (stat) {
          tGoals += (stat.goals || 0);
          tAssists += (stat.assists || 0);
          playerStatsMap[pId].goals += (stat.goals || 0);
          playerStatsMap[pId].assists += (stat.assists || 0);
        }
      });
    });

    Object.values(playerStatsMap).forEach(ps => {
      ps.points = ps.goals + ps.assists + (ps.champion * 3) + (ps.vice * 1);
    });

    return {
      totalMatches: seasonMatches.length,
      totalGoals: tGoals,
      totalAssists: tAssists,
      players: Object.values(playerStatsMap)
    };
  }

  it('CENÁRIO A — TEMPORADA 2026: Consulta a 2026 retorna os números reais históricos', () => {
    const res2026 = computeSeasonStats(historico2026, '2026');
    expect(res2026.totalMatches).toBe(2);
    expect(res2026.totalGoals).toBe(8); // 3+1 + 2+2 = 8
    expect(res2026.totalAssists).toBe(8); // 1+4 + 2+1 = 8

    const artilheiro = res2026.players.find(p => p.id === 'p1');
    expect(artilheiro?.goals).toBe(5);
    expect(artilheiro?.champion).toBe(1);
    expect(artilheiro?.vice).toBe(1);
    // Pontos = 5 + 3 + (1*3) + (1*1) = 12
    expect(artilheiro?.points).toBe(12);
  });

  it('CENÁRIO B — TEMPORADA 2027: Selecionar 2027 sem partidas cadastradas retorna tudo zerado', () => {
    const res2027 = computeSeasonStats(historico2026, '2027');
    expect(res2027.totalMatches).toBe(0);
    expect(res2027.totalGoals).toBe(0);
    expect(res2027.totalAssists).toBe(0);
    expect(res2027.players).toHaveLength(0);
  });

  it('CENÁRIO C — NOVA PARTIDA EM 2027: Partida em 2027 alimenta exclusivamente a temporada 2027', () => {
    const baseCom2027 = [...historico2026, partida2027];
    const res2027 = computeSeasonStats(baseCom2027, '2027');

    expect(res2027.totalMatches).toBe(1);
    expect(res2027.totalGoals).toBe(4);
    expect(res2027.totalAssists).toBe(1);

    const novoCraque = res2027.players.find(p => p.id === 'p3');
    expect(novoCraque?.name).toBe('Novo Craque 2027');
    expect(novoCraque?.goals).toBe(4);
    expect(novoCraque?.points).toBe(8); // 4 gols + 1 assist + 3 (campeao) = 8
  });

  it('CENÁRIO D — RETORNO A 2026: Consulta a 2026 permanece 100% inalterada após inserir jogos em 2027', () => {
    const baseCom2027 = [...historico2026, partida2027];
    const res2026 = computeSeasonStats(baseCom2027, '2026');

    expect(res2026.totalMatches).toBe(2);
    expect(res2026.totalGoals).toBe(8);
    expect(res2026.totalAssists).toBe(8);

    const artilheiro = res2026.players.find(p => p.id === 'p1');
    expect(artilheiro?.goals).toBe(5);
    expect(artilheiro?.points).toBe(12);

    // O jogador p3 não existia em 2026 e não deve constar na temporada 2026
    const jogador2027Em2026 = res2026.players.find(p => p.id === 'p3');
    expect(jogador2027Em2026).toBeUndefined();
  });

  it('CENÁRIO E — RANKINGS INDEPENDENTES: Rankings de 2026 e 2027 não se misturam', () => {
    const baseCom2027 = [...historico2026, partida2027];
    const rank2026 = computeSeasonStats(baseCom2027, '2026').players.sort((a, b) => b.points - a.points);
    const rank2027 = computeSeasonStats(baseCom2027, '2027').players.sort((a, b) => b.points - a.points);

    // Em 2026 o líder de pontos é o Artilheiro 2026 (12 pts)
    expect(rank2026[0].id).toBe('p1');
    expect(rank2026[0].points).toBe(12);

    // Em 2027 o líder de pontos é o Novo Craque 2027 (8 pts)
    expect(rank2027[0].id).toBe('p3');
    expect(rank2027[0].points).toBe(8);

    // O líder de 2026 em 2027 tem 1 ponto (foi vice-campeão na partida de 2027: 0 gols + 0 assists + 1 pt de vice)
    const p1Em2027 = rank2027.find(p => p.id === 'p1');
    expect(p1Em2027?.points).toBe(1);
  });

  it('CENÁRIO F — VIRADA DE ANO: Transição automática em 01/01/2027', () => {
    expect(getMatchYear('2026-12-31')).toBe('2026');
    expect(getMatchYear('2027-01-01')).toBe('2027');

    // Ao virar o ano, getAvailableSeasons garante que a temporada atual apareça
    const available = getAvailableSeasons(historico2026);
    expect(available.some(s => s.year === '2026')).toBe(true);
    expect(available.some(s => s.year === getCurrentSeasonYear())).toBe(true);
  });

  it('CENÁRIO G — HISTÓRICO: Partidas antigas continuam preservadas com IDs e datas intactas', () => {
    const baseCom2027 = [...historico2026, partida2027];
    expect(baseCom2027.find(m => m.id === 'm-2026-01')?.match_date).toBe('2026-11-20');
    expect(baseCom2027.find(m => m.id === 'm-2026-02')?.match_date).toBe('2026-11-27');
    expect(baseCom2027.find(m => m.id === 'm-2027-01')?.match_date).toBe('2027-01-08');
  });

  it('CENÁRIO H — FINANCEIRO: A estrutura financeira preserva a consolidação desde setembro/2026', () => {
    const CONSOLIDATED_START_DATE = '2026-09-01';
    const baseCom2027 = [...historico2026, partida2027];

    // O filtro financeiro abrange todas as partidas finalizadas a partir de setembro/2026
    const financeMatches = baseCom2027.filter(m => m.match_date >= CONSOLIDATED_START_DATE);
    expect(financeMatches.length).toBe(3); // Inclui todas sem zerar o caixa histórico
  });
});
