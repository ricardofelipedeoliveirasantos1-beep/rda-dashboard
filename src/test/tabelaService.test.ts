import { describe, it, expect } from 'vitest';
import {
  generateGroupFixtures,
  calculateStandings,
  syncKnockoutFixtures,
  deriveFinalClassification,
  formatTabelaForWhatsApp,
  type TeamCode,
  type TournamentFixture
} from '../services/tabelaService';

describe('tabelaService — Motor de Torneio e Classificação', () => {
  const fourTeams: TeamCode[] = ['brasil', 'portugal', 'japao', 'uruguai'];
  const threeTeams: TeamCode[] = ['brasil', 'portugal', 'uruguai'];

  it('gera exatamente 6 jogos em 3 rodadas para 4 times (todos contra todos)', () => {
    const fixtures = generateGroupFixtures(fourTeams);
    expect(fixtures).toHaveLength(6);
    expect(fixtures.filter(f => f.round === 1)).toHaveLength(2);
    expect(fixtures.filter(f => f.round === 2)).toHaveLength(2);
    expect(fixtures.filter(f => f.round === 3)).toHaveLength(2);

    // Rodada 1: 1x2, 3x4
    expect([fixtures[0].homeTeam, fixtures[0].awayTeam]).toEqual(['brasil', 'portugal']);
    expect([fixtures[1].homeTeam, fixtures[1].awayTeam]).toEqual(['japao', 'uruguai']);
    // Rodada 2: 1x3, 2x4
    expect([fixtures[2].homeTeam, fixtures[2].awayTeam]).toEqual(['brasil', 'japao']);
    expect([fixtures[3].homeTeam, fixtures[3].awayTeam]).toEqual(['portugal', 'uruguai']);
    // Rodada 3: 1x4, 2x3
    expect([fixtures[4].homeTeam, fixtures[4].awayTeam]).toEqual(['brasil', 'uruguai']);
    expect([fixtures[5].homeTeam, fixtures[5].awayTeam]).toEqual(['portugal', 'japao']);
  });

  it('gera exatamente 6 jogos em turno e returno para 3 times indicando quem descansa', () => {
    const fixtures = generateGroupFixtures(threeTeams);
    expect(fixtures).toHaveLength(6);

    // Turno
    expect([fixtures[0].homeTeam, fixtures[0].awayTeam, fixtures[0].restingTeam]).toEqual(['brasil', 'portugal', 'uruguai']);
    expect([fixtures[1].homeTeam, fixtures[1].awayTeam, fixtures[1].restingTeam]).toEqual(['uruguai', 'brasil', 'portugal']);
    expect([fixtures[2].homeTeam, fixtures[2].awayTeam, fixtures[2].restingTeam]).toEqual(['portugal', 'uruguai', 'brasil']);

    // Returno
    expect([fixtures[3].homeTeam, fixtures[3].awayTeam, fixtures[3].restingTeam]).toEqual(['portugal', 'brasil', 'uruguai']);
    expect([fixtures[4].homeTeam, fixtures[4].awayTeam, fixtures[4].restingTeam]).toEqual(['brasil', 'uruguai', 'portugal']);
    expect([fixtures[5].homeTeam, fixtures[5].awayTeam, fixtures[5].restingTeam]).toEqual(['uruguai', 'portugal', 'brasil']);
  });

  it('aplica critérios oficiais de desempate: Pontos -> Vitórias -> Saldo de Gols -> Confronto Direto -> Gols Pró', () => {
    // Cenário: brasil e portugal empatados em Pontos (6), Vitórias (2) e Saldo (+2),
    // mas portugal venceu o confronto direto contra brasil (2x1).
    const fixtures: TournamentFixture[] = [
      // R1: brasil 1 x 2 portugal | japao 0 x 0 uruguai
      { id: '1', phase: 'group', round: 1, roundLabel: 'R1', homeTeam: 'brasil', awayTeam: 'portugal', homeScore: 1, awayScore: 2, finished: true },
      { id: '2', phase: 'group', round: 1, roundLabel: 'R1', homeTeam: 'japao', awayTeam: 'uruguai', homeScore: 0, awayScore: 0, finished: true },
      // R2: brasil 3 x 1 japao | portugal 2 x 0 uruguai
      { id: '3', phase: 'group', round: 2, roundLabel: 'R2', homeTeam: 'brasil', awayTeam: 'japao', homeScore: 3, awayScore: 1, finished: true },
      { id: '4', phase: 'group', round: 2, roundLabel: 'R2', homeTeam: 'portugal', awayTeam: 'uruguai', homeScore: 2, awayScore: 0, finished: true },
      // R3: brasil 1 x 0 uruguai | portugal 0 x 1 japao
      { id: '5', phase: 'group', round: 3, roundLabel: 'R3', homeTeam: 'brasil', awayTeam: 'uruguai', homeScore: 1, awayScore: 0, finished: true },
      { id: '6', phase: 'group', round: 3, roundLabel: 'R3', homeTeam: 'portugal', awayTeam: 'japao', homeScore: 0, awayScore: 1, finished: true }
    ];

    const standings = calculateStandings(fourTeams, fixtures);
    // portugal: 6 pts, 2V, GP 4 GC 2 SG +2 (venceu brasil no confronto direto)
    // brasil:   6 pts, 2V, GP 5 GC 3 SG +2 (tem mais GP, mas perde no confronto direto!)
    // japao:    4 pts, 1V, 1E, 1D
    // uruguai:  1 pt,  0V, 1E, 2D
    expect(standings[0].team).toBe('portugal');
    expect(standings[1].team).toBe('brasil');
    expect(standings[2].team).toBe('japao');
    expect(standings[3].team).toBe('uruguai');
  });

  it('gera Grande Final (1º x 2º) e Disputa 3º/Ralabosta (3º x 4º) automaticamente para 4 times e define títulos', () => {
    const fixtures = generateGroupFixtures(fourTeams).map((fx, i) => ({
      ...fx,
      homeScore: i % 2 === 0 ? 2 : 1,
      awayScore: i % 2 === 0 ? 0 : 2,
      finished: true
    }));

    const standings = calculateStandings(fourTeams, fixtures);
    const knockout = syncKnockoutFixtures(fourTeams, fixtures, standings, null, null);

    expect(knockout.allGroupFinished).toBe(true);
    expect(knockout.finalFixture?.homeTeam).toBe(standings[0].team);
    expect(knockout.finalFixture?.awayTeam).toBe(standings[1].team);
    expect(knockout.thirdPlaceFixture?.homeTeam).toBe(standings[2].team);
    expect(knockout.thirdPlaceFixture?.awayTeam).toBe(standings[3].team);

    // Encerrar final (empate decidido nos pênaltis para o visitante) e disputa de 3º
    const doneFinal: TournamentFixture = {
      ...knockout.finalFixture!,
      homeScore: 1,
      awayScore: 1,
      winnerOnPenalties: knockout.finalFixture!.awayTeam,
      finished: true
    };
    const doneThird: TournamentFixture = {
      ...knockout.thirdPlaceFixture!,
      homeScore: 3,
      awayScore: 1,
      finished: true
    };

    const classification = deriveFinalClassification(fourTeams, fixtures, standings, doneFinal, doneThird);
    expect(classification.isComplete).toBe(true);
    expect(classification.champion).toBe(standings[1].team);
    expect(classification.runnerUp).toBe(standings[0].team);
    expect(classification.thirdPlace).toBe(standings[2].team);
    expect(classification.fourthPlace).toBe(standings[3].team);
    expect(classification.ralabosta).toBe(standings[3].team);
  });

  it('define 3º colocado como Ralabosta automático e gera Grande Final (1º x 2º) no formato de 3 times', () => {
    const fixtures = generateGroupFixtures(threeTeams).map(fx => {
      // brasil vence todos, portugal vence uruguai
      if (fx.homeTeam === 'brasil') return { ...fx, homeScore: 2, awayScore: 0, finished: true };
      if (fx.awayTeam === 'brasil') return { ...fx, homeScore: 0, awayScore: 2, finished: true };
      if (fx.homeTeam === 'portugal') return { ...fx, homeScore: 1, awayScore: 0, finished: true };
      return { ...fx, homeScore: 0, awayScore: 1, finished: true };
    });

    const standings = calculateStandings(threeTeams, fixtures);
    expect(standings.map(s => s.team)).toEqual(['brasil', 'portugal', 'uruguai']);

    const knockout = syncKnockoutFixtures(threeTeams, fixtures, standings, null, null);
    expect(knockout.thirdPlaceFixture).toBeNull();
    expect(knockout.finalFixture?.homeTeam).toBe('brasil');
    expect(knockout.finalFixture?.awayTeam).toBe('portugal');

    // Antes mesmo de encerrar a final, uruguai já é Ralabosta automático
    const partialClass = deriveFinalClassification(threeTeams, fixtures, standings, knockout.finalFixture, null);
    expect(partialClass.ralabosta).toBe('uruguai');
    expect(partialClass.isComplete).toBe(false);

    // Após encerrar a Grande Final
    const doneFinal: TournamentFixture = { ...knockout.finalFixture!, homeScore: 3, awayScore: 2, finished: true };
    const finalClass = deriveFinalClassification(threeTeams, fixtures, standings, doneFinal, null);
    expect(finalClass.isComplete).toBe(true);
    expect(finalClass.champion).toBe('brasil');
    expect(finalClass.runnerUp).toBe('portugal');
    expect(finalClass.ralabosta).toBe('uruguai');

    const wpp = formatTabelaForWhatsApp({
      organizationName: 'RDA',
      matchDate: '2026-12-20',
      matchTime: '17:00',
      location: 'Arena Ouro Preto',
      matchStatus: 'in_progress',
      teams: threeTeams,
      groupFixtures: fixtures,
      finalFixture: doneFinal,
      thirdPlaceFixture: null,
      standings,
      classification: finalClass,
      playerStatsByTeam: [
        {
          team: 'brasil',
          players: [
            { name: 'Anthony', shirtNumber: 22, goals: 3, assists: 2, yellow: 1, red: 0 },
            { name: 'Carlos', shirtNumber: 23, goals: 1, assists: 0, yellow: 0, red: 0 }
          ]
        }
      ]
    });

    expect(wpp).toContain('🏆 *TABELA OFICIAL — RDA*');
    expect(wpp).toContain('📌 Status: *Em andamento*');
    expect(wpp).toContain('🏆 *1º Lugar (CAMPEÃO):* BRASIL');
    expect(wpp).toContain('💩 *3º Lugar (RALABOSTA):* URUGUAI');
    expect(wpp).toContain('📈 *ESTATÍSTICAS INDIVIDUAIS*');
    expect(wpp).toContain('🟡 *BRASIL*\n• *22 Anthony*\n   ⚽ 3G  •  👟 2A  •  🟨 1\n• *23 Carlos*\n   ⚽ 1G  •  👟 0A');
    expect(wpp).not.toContain('🇧🇷');
    expect(wpp).not.toContain('🟥 0');
  });
});
