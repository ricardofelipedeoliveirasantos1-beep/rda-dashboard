import { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { invalidateCache } from '../services/dataCache';
import {
  type TeamCode,
  TEAM_META_MAP,
  ORDERED_TEAM_CODES,
  type TournamentFixture,
  generateGroupFixtures,
  calculateStandings,
  syncKnockoutFixtures,
  deriveFinalClassification,
  loadTournamentState,
  saveTournamentState,
  formatTabelaForWhatsApp
} from '../services/tabelaService';
import {
  Trophy,
  Calendar,
  MapPin,
  CheckCircle2,
  RotateCcw,
  Save,
  Flag,
  User,
  AlertCircle,
  Loader2,
  Shield,
  ArrowRight,
  ChevronDown
} from 'lucide-react';

interface MatchPlayerRow {
  id: string;
  match_id: string;
  player_id: string;
  team: TeamCode | null;
  category_at_match: 'Mensalista' | 'Diarista';
  shirt_number?: number | null;
  player: {
    name: string;
    photo_url: string | null;
    position: string | null;
  };
}

interface PlayerStatRow {
  id?: string;
  match_id: string;
  player_id: string;
  goals: number;
  assists: number;
  yellow_cards: number;
  blue_cards: number;
  red_cards: number;
  is_champion?: boolean;
  is_runner_up?: boolean;
  is_ralabosta?: boolean;
}

interface InProgressMatch {
  id: string;
  match_date: string;
  match_time: string;
  location: string;
  status: 'in_progress' | 'finished';
  team_count?: number;
  players_per_team?: number;
  champion_team?: string | null;
  runner_up_team?: string | null;
  third_place_team?: string | null;
  fourth_place_team?: string | null;
  finished_at?: string | null;
  match_players?: MatchPlayerRow[];
  match_player_stats?: PlayerStatRow[];
}

interface LocalPlayerStat {
  goals: number;
  assists: number;
  yellow: number;
  blue: number;
  red: number;
}

interface TabelaProps {
  userRole: 'admin' | 'assistant' | 'visitor' | 'treasurer';
  can: (action: any) => boolean;
  onGoToPartidas?: () => void;
}

export default function Tabela({ userRole, can, onGoToPartidas }: TabelaProps) {
  const isReadOnly = userRole === 'visitor' || (!can('edit_match') && !can('insert_stats') && userRole !== 'admin');

  const [loading, setLoading] = useState(true);
  const [matches, setMatches] = useState<InProgressMatch[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Estado dos confrontos do torneio da partida selecionada
  const [groupFixtures, setGroupFixtures] = useState<TournamentFixture[]>([]);
  const [finalFixture, setFinalFixture] = useState<TournamentFixture | null>(null);
  const [thirdPlaceFixture, setThirdPlaceFixture] = useState<TournamentFixture | null>(null);

  // Estado das estatísticas individuais por jogador
  const [localStats, setLocalStats] = useState<Record<string, LocalPlayerStat>>({});
  const [savingStats, setSavingStats] = useState(false);
  const [partialSaved, setPartialSaved] = useState(false);
  const [matchFinalized, setMatchFinalized] = useState(false);
  const [showFinalizeModal, setShowFinalizeModal] = useState(false);

  // Acordeões recolhidos por padrão (Rodadas e Times nas Estatísticas)
  const [expandedRounds, setExpandedRounds] = useState<Set<string>>(() => new Set());
  const [expandedStatsTeam, setExpandedStatsTeam] = useState<TeamCode | null>(null);

  const toggleRoundAccordion = (roundTitle: string) => {
    setExpandedRounds(prev => {
      const next = new Set(prev);
      if (next.has(roundTitle)) {
        next.delete(roundTitle);
      } else {
        next.add(roundTitle);
      }
      return next;
    });
  };

  const toggleTeamStatsAccordion = (teamCode: TeamCode) => {
    setExpandedStatsTeam(prev => (prev === teamCode ? null : teamCode));
  };

  // Feedbacks e WhatsApp
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ type, message });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const fetchActiveMatches = async () => {
    try {
      setLoading(true);
      setError(null);
      const { data, error: fetchError } = await supabase
        .from('matches')
        .select(`
          id,
          match_date,
          match_time,
          location,
          status,
          team_count,
          players_per_team,
          champion_team,
          runner_up_team,
          third_place_team,
          fourth_place_team,
          finished_at,
          match_players (
            id,
            match_id,
            player_id,
            team,
            category_at_match,
            shirt_number,
            player:players (
              name,
              photo_url,
              position
            )
          ),
          match_player_stats (
            id,
            match_id,
            player_id,
            goals,
            assists,
            yellow_cards,
            blue_cards,
            red_cards,
            is_champion,
            is_runner_up,
            is_ralabosta
          )
        `)
        .eq('status', 'in_progress')
        .order('match_date', { ascending: false })
        .order('match_time', { ascending: false });

      if (fetchError) throw fetchError;
      const list = (data || []) as unknown as InProgressMatch[];
      setMatches(list);
      if (list.length > 0) {
        setSelectedMatchId(prev => (prev && list.some(m => m.id === prev) ? prev : list[0].id));
      } else {
        setSelectedMatchId(null);
      }
    } catch (err: any) {
      console.error('Erro ao carregar partidas em andamento na Tabela:', err);
      setError('Não foi possível carregar os confrontos da partida.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActiveMatches();
  }, []);

  const activeMatch = useMemo(() => {
    return matches.find(m => m.id === selectedMatchId) || matches[0] || null;
  }, [matches, selectedMatchId]);

  // Determinar os times escalados na partida ativa (na ordem canônica, filtrando os que têm jogadores)
  const activeTeams = useMemo<TeamCode[]>(() => {
    if (!activeMatch) return [];
    const present = new Set<TeamCode>();
    (activeMatch.match_players || []).forEach(mp => {
      if (mp.team && ORDERED_TEAM_CODES.includes(mp.team)) {
        present.add(mp.team);
      }
    });
    const list = ORDERED_TEAM_CODES.filter(code => present.has(code));
    if (list.length > 0) return list;
    const count = activeMatch.team_count || 4;
    return ORDERED_TEAM_CODES.slice(0, Math.max(2, Math.min(4, count)));
  }, [activeMatch]);

  // Carregar estado dos confrontos e estatísticas ao trocar de partida
  useEffect(() => {
    if (!activeMatch || activeTeams.length < 2) {
      setGroupFixtures([]);
      setFinalFixture(null);
      setThirdPlaceFixture(null);
      setLocalStats({});
      return;
    }

    const saved = loadTournamentState(activeMatch.id, activeTeams);
    setGroupFixtures(saved.groupFixtures);
    setFinalFixture(saved.finalFixture);
    setThirdPlaceFixture(saved.thirdPlaceFixture);
    setExpandedRounds(new Set());
    setExpandedStatsTeam(null);
    setPartialSaved(false);
    setMatchFinalized(activeMatch.status === 'finished');

    // Inicializar estatísticas locais com os dados do banco
    const initialStats: Record<string, LocalPlayerStat> = {};
    (activeMatch.match_players || []).forEach(mp => {
      const existing = (activeMatch.match_player_stats || []).find(st => st.player_id === mp.player_id);
      initialStats[mp.player_id] = {
        goals: existing?.goals || 0,
        assists: existing?.assists || 0,
        yellow: existing?.yellow_cards || 0,
        blue: existing?.blue_cards || 0,
        red: existing?.red_cards || 0
      };
    });
    setLocalStats(initialStats);
  }, [activeMatch, activeTeams]);

  // Classificação ao vivo com critérios oficiais de desempate
  const standings = useMemo(() => {
    return calculateStandings(activeTeams, groupFixtures);
  }, [activeTeams, groupFixtures]);

  // Sincronização automática de Finais (Grande Final e Disputa 3º/Ralabosta)
  const knockout = useMemo(() => {
    return syncKnockoutFixtures(activeTeams, groupFixtures, standings, finalFixture, thirdPlaceFixture);
  }, [activeTeams, groupFixtures, standings, finalFixture, thirdPlaceFixture]);

  const effectiveFinal = knockout.finalFixture;
  const effectiveThirdPlace = knockout.thirdPlaceFixture;

  // Classificação final oficial (Campeão, Vice, 3º, 4º, Ralabosta)
  const classification = useMemo(() => {
    return deriveFinalClassification(
      activeTeams,
      groupFixtures,
      standings,
      effectiveFinal,
      effectiveThirdPlace
    );
  }, [activeTeams, groupFixtures, standings, effectiveFinal, effectiveThirdPlace]);

  // Persistir estado do torneio no localStorage sempre que mudar
  const persistState = (
    nextGroup: TournamentFixture[],
    nextFinal: TournamentFixture | null,
    nextThird: TournamentFixture | null
  ) => {
    if (!activeMatch) return;
    saveTournamentState({
      matchId: activeMatch.id,
      teams: activeTeams,
      groupFixtures: nextGroup,
      finalFixture: nextFinal,
      thirdPlaceFixture: nextThird,
      updatedAt: new Date().toISOString()
    });
  };

  // Atualizar placar de jogo da fase classificatória
  const handleUpdateGroupScore = (fixtureId: string, side: 'home' | 'away', delta: number) => {
    if (isReadOnly || matchFinalized) return;
    const target = groupFixtures.find(fx => fx.id === fixtureId);
    if (!target || target.finished) return;
    const nextGroup = groupFixtures.map(fx => {
      if (fx.id !== fixtureId) return fx;
      if (side === 'home') return { ...fx, homeScore: Math.max(0, fx.homeScore + delta) };
      return { ...fx, awayScore: Math.max(0, fx.awayScore + delta) };
    });
    setGroupFixtures(nextGroup);
    if (partialSaved) setPartialSaved(false);
    persistState(nextGroup, finalFixture, thirdPlaceFixture);
  };

  const handleToggleGroupFinished = (fixtureId: string) => {
    if (isReadOnly || matchFinalized) return;
    const nextGroup = groupFixtures.map(fx =>
      fx.id === fixtureId ? { ...fx, finished: !fx.finished } : fx
    );
    const nextStandings = calculateStandings(activeTeams, nextGroup);
    const synced = syncKnockoutFixtures(activeTeams, nextGroup, nextStandings, finalFixture, thirdPlaceFixture);
    setGroupFixtures(nextGroup);
    setFinalFixture(synced.finalFixture);
    setThirdPlaceFixture(synced.thirdPlaceFixture);
    if (partialSaved) setPartialSaved(false);
    persistState(nextGroup, synced.finalFixture, synced.thirdPlaceFixture);
  };

  // Atualizar placar de jogos decisivos (Final / 3º Lugar)
  const handleUpdateKnockout = (
    phase: 'final' | 'third_place',
    updater: (fx: TournamentFixture) => TournamentFixture
  ) => {
    if (isReadOnly || matchFinalized) return;
    if (phase === 'final' && effectiveFinal) {
      const updated = updater(effectiveFinal);
      setFinalFixture(updated);
      if (partialSaved) setPartialSaved(false);
      persistState(groupFixtures, updated, effectiveThirdPlace);
    } else if (phase === 'third_place' && effectiveThirdPlace) {
      const updated = updater(effectiveThirdPlace);
      setThirdPlaceFixture(updated);
      if (partialSaved) setPartialSaved(false);
      persistState(groupFixtures, effectiveFinal, updated);
    }
  };

  const handleResetTabela = () => {
    if (isReadOnly || matchFinalized || !activeMatch) return;
    if (!confirm('Deseja zerar todos os placares desta tabela?')) return;
    const fresh = generateGroupFixtures(activeTeams);
    setGroupFixtures(fresh);
    setFinalFixture(null);
    setThirdPlaceFixture(null);
    setPartialSaved(false);
    persistState(fresh, null, null);
    showToast('Placares da tabela zerados.');
  };

  const handleUpdatePlayerStat = (playerId: string, field: keyof LocalPlayerStat, delta: number) => {
    if (isReadOnly || matchFinalized) return;
    setLocalStats(prev => {
      const cur = prev[playerId] || { goals: 0, assists: 0, yellow: 0, blue: 0, red: 0 };
      return {
        ...prev,
        [playerId]: {
          ...cur,
          [field]: Math.max(0, cur[field] + delta)
        }
      };
    });
    if (partialSaved) setPartialSaved(false);
  };

  // Copiar Tabela e Estatísticas Completas para WhatsApp (sincronizando pendências antes)
  const handleCopyWhatsApp = async () => {
    if (!activeMatch) return;

    // Se houver alterações pendentes e o usuário tiver permissão, sincroniza no banco antes de copiar
    if (!isReadOnly && !matchFinalized && !partialSaved) {
      await handleSaveStatsToSupabase(false, true);
    }

    const playerStatsByTeam = activeTeams.map(teamCode => {
      const teamPlayers = (activeMatch.match_players || []).filter(mp => mp.team === teamCode);
      return {
        team: teamCode,
        players: teamPlayers.map(mp => {
          const st = localStats[mp.player_id] || { goals: 0, assists: 0, yellow: 0, blue: 0, red: 0 };
          return {
            name: mp.player?.name || 'Jogador',
            shirtNumber: mp.shirt_number,
            isDiarista: mp.category_at_match === 'Diarista',
            goals: st.goals,
            assists: st.assists,
            yellow: st.yellow,
            blue: st.blue,
            red: st.red
          };
        })
      };
    });

    const text = formatTabelaForWhatsApp({
      organizationName: 'RDA',
      matchDate: activeMatch.match_date,
      matchTime: activeMatch.match_time,
      location: activeMatch.location,
      matchStatus: matchFinalized ? 'finished' : activeMatch.status,
      teams: activeTeams,
      groupFixtures,
      finalFixture: effectiveFinal,
      thirdPlaceFixture: effectiveThirdPlace,
      standings,
      classification,
      playerStatsByTeam
    });

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedWhatsApp(true);
      showToast('Tabela e estatísticas copiadas! Cole no grupo do WhatsApp.');
      setTimeout(() => setCopiedWhatsApp(false), 3000);
    } catch (err) {
      console.error('Erro ao copiar tabela:', err);
      showToast('Não foi possível copiar a tabela.', 'error');
    }
  };

  // Salvar classificação e estatísticas no Supabase (mesmo contrato de Partidas.tsx)
  const handleSaveStatsToSupabase = async (shouldFinalizeMatch = false, silent = false): Promise<boolean> => {
    if (isReadOnly || !activeMatch || matchFinalized) return false;

    if (shouldFinalizeMatch && !partialSaved) {
      return false;
    }

    if (shouldFinalizeMatch && !classification.isComplete) {
      showToast('Encerre todos os jogos decisivos para definir a classificação final antes de finalizar.', 'error');
      return false;
    }

    setSavingStats(true);
    try {
      const baseLocation = (activeMatch.location || '').split('|')[0].trim();
      let updatedLocation = activeMatch.location;

      if (effectiveFinal && effectiveFinal.finished) {
        const fh = TEAM_META_MAP[effectiveFinal.homeTeam].name;
        const fa = TEAM_META_MAP[effectiveFinal.awayTeam].name;
        const fPen = effectiveFinal.winnerOnPenalties ? ' (Pên.)' : '';
        const parts = [`Final: ${fh} ${effectiveFinal.homeScore} x ${effectiveFinal.awayScore} ${fa}${fPen}`];
        if (effectiveThirdPlace && effectiveThirdPlace.finished) {
          const th = TEAM_META_MAP[effectiveThirdPlace.homeTeam].name;
          const ta = TEAM_META_MAP[effectiveThirdPlace.awayTeam].name;
          const tPen = effectiveThirdPlace.winnerOnPenalties ? ' (Pên.)' : '';
          parts.push(`Ralabosta: ${th} ${effectiveThirdPlace.homeScore} x ${effectiveThirdPlace.awayScore} ${ta}${tPen}`);
        }
        updatedLocation = `${baseLocation} | ${parts.join(' • ')}`;
      }

      // 1. Atualizar classificação na tabela matches
      const matchPayload: Record<string, any> = {
        champion_team: classification.champion || activeMatch.champion_team || null,
        runner_up_team: classification.runnerUp || activeMatch.runner_up_team || null,
        third_place_team: activeTeams.length >= 3 ? (classification.thirdPlace || activeMatch.third_place_team || null) : null,
        fourth_place_team: activeTeams.length >= 4 ? (classification.fourthPlace || activeMatch.fourth_place_team || null) : null,
        location: updatedLocation,
        updated_at: new Date().toISOString()
      };

      if (shouldFinalizeMatch) {
        matchPayload.status = 'finished';
        matchPayload.finished_at = new Date().toISOString();
      }

      const { error: matchError } = await supabase
        .from('matches')
        .update(matchPayload)
        .eq('id', activeMatch.id);

      if (matchError) throw matchError;

      // 2. Upsert de match_player_stats para os Mensalistas
      const mensalistas = (activeMatch.match_players || []).filter(mp => mp.category_at_match === 'Mensalista');
      const statsRows = mensalistas.map(mp => {
        const st = localStats[mp.player_id] || { goals: 0, assists: 0, yellow: 0, blue: 0, red: 0 };
        return {
          match_id: activeMatch.id,
          player_id: mp.player_id,
          goals: st.goals,
          assists: st.assists,
          yellow_cards: st.yellow,
          blue_cards: st.blue,
          red_cards: st.red,
          is_champion: classification.champion ? mp.team === classification.champion : false,
          is_runner_up: classification.runnerUp ? mp.team === classification.runnerUp : false,
          is_ralabosta: classification.ralabosta ? mp.team === classification.ralabosta : false,
          updated_at: new Date().toISOString()
        };
      });

      if (statsRows.length > 0) {
        const { error: statsError } = await supabase
          .from('match_player_stats')
          .upsert(statsRows, { onConflict: 'match_id, player_id' });
        if (statsError) throw statsError;
      }

      invalidateCache('matches');

      if (shouldFinalizeMatch) {
        setMatchFinalized(true);
        setShowFinalizeModal(false);
        showToast('Partida finalizada e estatísticas oficiais consolidadas!');
        await fetchActiveMatches();
      } else {
        setPartialSaved(true);
        if (!silent) {
          showToast('Etapa 1 concluída! Parcial salvo — Finalizar Partida liberado.');
        }
      }
      return true;
    } catch (err: any) {
      console.error('Erro ao salvar estatísticas da Tabela:', err);
      if (!silent) {
        showToast('Erro ao salvar estatísticas no banco.', 'error');
      }
      return false;
    } finally {
      setSavingStats(false);
    }
  };

  // Agrupar jogos da fase classificatória por rodada (para 4 times) ou Turno/Returno (para 3 times)
  const groupedFixtures = useMemo(() => {
    if (activeTeams.length === 4) {
      return [1, 2, 3].map(r => ({
        title: `Rodada ${r}`,
        fixtures: groupFixtures.filter(f => f.round === r)
      }));
    }
    if (activeTeams.length === 3) {
      return [
        { title: '1º Turno', fixtures: groupFixtures.filter(f => f.round <= 3) },
        { title: '2º Turno (Returno)', fixtures: groupFixtures.filter(f => f.round > 3) }
      ];
    }
    return [{ title: 'Confronto', fixtures: groupFixtures }];
  }, [activeTeams, groupFixtures]);

  const getTeamPlacementBadge = (team: TeamCode) => {
    if (classification.champion === team) {
      return { label: '1º Lugar', color: '#FACC15', bg: 'rgba(250, 204, 21, 0.12)', border: '1px solid rgba(250, 204, 21, 0.45)' };
    }
    if (classification.runnerUp === team) {
      return { label: '2º Lugar', color: '#CBD5E1', bg: 'rgba(203, 213, 225, 0.10)', border: '1px solid rgba(203, 213, 225, 0.40)' };
    }
    if (classification.thirdPlace === team) {
      return { label: '3º Lugar', color: '#D97706', bg: 'rgba(217, 119, 6, 0.12)', border: '1px solid rgba(217, 119, 6, 0.45)' };
    }
    if (classification.fourthPlace === team) {
      return { label: '4º Lugar', color: '#F87171', bg: 'rgba(248, 113, 113, 0.12)', border: '1px solid rgba(248, 113, 113, 0.45)' };
    }
    return null;
  };

  const renderFixtureCard = (fx: TournamentFixture, isKnockout = false) => {
    const home = TEAM_META_MAP[fx.homeTeam];
    const away = TEAM_META_MAP[fx.awayTeam];
    const isScoreLocked = fx.finished || matchFinalized;
    const isTiedKnockout = isKnockout && fx.homeScore === fx.awayScore;
    const needsPenaltyPick = isTiedKnockout && fx.finished && !fx.winnerOnPenalties;

    const onChangeScore = (side: 'home' | 'away', delta: number) => {
      if (fx.finished || isReadOnly || matchFinalized) return;
      if (!isKnockout) {
        handleUpdateGroupScore(fx.id, side, delta);
      } else {
        handleUpdateKnockout(fx.phase as 'final' | 'third_place', cur => {
          if (cur.finished) return cur;
          const nextHome = side === 'home' ? Math.max(0, cur.homeScore + delta) : cur.homeScore;
          const nextAway = side === 'away' ? Math.max(0, cur.awayScore + delta) : cur.awayScore;
          return {
            ...cur,
            homeScore: nextHome,
            awayScore: nextAway,
            winnerOnPenalties: nextHome !== nextAway ? null : cur.winnerOnPenalties
          };
        });
      }
    };

    const onToggleFinish = () => {
      if (!isKnockout) {
        handleToggleGroupFinished(fx.id);
      } else {
        handleUpdateKnockout(fx.phase as 'final' | 'third_place', cur => ({
          ...cur,
          finished: !cur.finished
        }));
      }
    };

    const onSelectPenaltyWinner = (winner: TeamCode) => {
      handleUpdateKnockout(fx.phase as 'final' | 'third_place', cur => ({
        ...cur,
        winnerOnPenalties: winner,
        finished: true
      }));
    };

    return (
      <div
        key={fx.id}
        data-testid={`fixture-card-${fx.id}`}
        style={{
          backgroundColor: '#0A0F1A',
          borderRadius: '14px',
          padding: '12px',
          border: isKnockout
            ? fx.phase === 'final'
              ? '1.5px solid rgba(255, 215, 0, 0.6)'
              : '1.5px solid rgba(239, 68, 68, 0.55)'
            : fx.finished
              ? '1px solid rgba(0, 255, 102, 0.35)'
              : '1px solid rgba(255, 255, 255, 0.08)',
          boxShadow: isKnockout && fx.phase === 'final' ? '0 0 16px rgba(255, 215, 0, 0.16)' : 'none',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          boxSizing: 'border-box',
          width: '100%',
          overflow: 'hidden'
        }}
      >
        {/* Topo do Confronto */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 800,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              color: isKnockout
                ? fx.phase === 'final' ? '#FFD700' : '#f87171'
                : '#94a3b8'
            }}
          >
            {isKnockout && fx.phase === 'final' ? '👑 ' : isKnockout ? '💩 ' : ''}
            {fx.roundLabel}
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {fx.restingTeam && (
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: '#cbd5e1',
                  backgroundColor: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  padding: '2px 7px',
                  borderRadius: '8px',
                  whiteSpace: 'nowrap'
                }}
              >
                Descansa: {TEAM_META_MAP[fx.restingTeam].emoji} {TEAM_META_MAP[fx.restingTeam].name}
              </span>
            )}
            <span
              style={{
                fontSize: '10px',
                fontWeight: 800,
                padding: '2px 8px',
                borderRadius: '8px',
                color: fx.finished ? '#00FF66' : '#facc15',
                backgroundColor: fx.finished ? 'rgba(0, 255, 102, 0.12)' : 'rgba(250, 204, 21, 0.12)',
                border: fx.finished ? '1px solid rgba(0, 255, 102, 0.4)' : '1px solid rgba(250, 204, 21, 0.35)',
                whiteSpace: 'nowrap'
              }}
            >
              {fx.finished ? 'ENCERRADO' : 'EM ABERTO'}
            </span>
          </div>
        </div>

        {/* Linha do Placar */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
            alignItems: 'center',
            gap: '8px',
            width: '100%'
          }}
        >
          {/* Mandante */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', maxWidth: '100%' }}>
              <span style={{ fontSize: '15px', lineHeight: 1 }}>{home.emoji}</span>
              <span style={{ fontSize: '12px', fontWeight: 800, color: home.color, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {home.name}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {!isReadOnly && (
                <button
                  type="button"
                  disabled={isScoreLocked}
                  aria-label={`Diminuir placar ${home.name}`}
                  onClick={() => onChangeScore('home', -1)}
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '10px',
                    backgroundColor: isScoreLocked ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.06)',
                    border: isScoreLocked ? '1px solid rgba(255,255,255,0.06)' : '1px solid rgba(255,255,255,0.12)',
                    color: isScoreLocked ? '#64748b' : '#ffffff',
                    fontSize: '16px',
                    fontWeight: 800,
                    cursor: isScoreLocked ? 'not-allowed' : 'pointer',
                    opacity: isScoreLocked ? 0.3 : 1,
                    pointerEvents: isScoreLocked ? 'none' : 'auto',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  −
                </button>
              )}
              <span
                data-testid={`score-home-${fx.id}`}
                style={{
                  minWidth: '28px',
                  textAlign: 'center',
                  fontSize: '22px',
                  fontWeight: 900,
                  color: '#ffffff',
                  fontVariantNumeric: 'tabular-nums'
                }}
              >
                {fx.homeScore}
              </span>
              {!isReadOnly && (
                <button
                  type="button"
                  disabled={isScoreLocked}
                  aria-label={`Aumentar placar ${home.name}`}
                  onClick={() => onChangeScore('home', 1)}
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '10px',
                    backgroundColor: isScoreLocked ? 'rgba(255,255,255,0.03)' : 'rgba(0, 255, 102, 0.14)',
                    border: isScoreLocked ? '1px solid rgba(255,255,255,0.06)' : '1px solid rgba(0, 255, 102, 0.45)',
                    color: isScoreLocked ? '#64748b' : '#00FF66',
                    fontSize: '16px',
                    fontWeight: 800,
                    cursor: isScoreLocked ? 'not-allowed' : 'pointer',
                    opacity: isScoreLocked ? 0.3 : 1,
                    pointerEvents: isScoreLocked ? 'none' : 'auto',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  +
                </button>
              )}
            </div>
          </div>

          {/* X central */}
          <span style={{ fontSize: '13px', fontWeight: 900, color: '#64748b' }}>X</span>

          {/* Visitante */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', maxWidth: '100%' }}>
              <span style={{ fontSize: '15px', lineHeight: 1 }}>{away.emoji}</span>
              <span style={{ fontSize: '12px', fontWeight: 800, color: away.color, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {away.name}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {!isReadOnly && (
                <button
                  type="button"
                  disabled={isScoreLocked}
                  aria-label={`Diminuir placar ${away.name}`}
                  onClick={() => onChangeScore('away', -1)}
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '10px',
                    backgroundColor: isScoreLocked ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.06)',
                    border: isScoreLocked ? '1px solid rgba(255,255,255,0.06)' : '1px solid rgba(255,255,255,0.12)',
                    color: isScoreLocked ? '#64748b' : '#ffffff',
                    fontSize: '16px',
                    fontWeight: 800,
                    cursor: isScoreLocked ? 'not-allowed' : 'pointer',
                    opacity: isScoreLocked ? 0.3 : 1,
                    pointerEvents: isScoreLocked ? 'none' : 'auto',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  −
                </button>
              )}
              <span
                data-testid={`score-away-${fx.id}`}
                style={{
                  minWidth: '28px',
                  textAlign: 'center',
                  fontSize: '22px',
                  fontWeight: 900,
                  color: '#ffffff',
                  fontVariantNumeric: 'tabular-nums'
                }}
              >
                {fx.awayScore}
              </span>
              {!isReadOnly && (
                <button
                  type="button"
                  disabled={isScoreLocked}
                  aria-label={`Aumentar placar ${away.name}`}
                  onClick={() => onChangeScore('away', 1)}
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '10px',
                    backgroundColor: isScoreLocked ? 'rgba(255,255,255,0.03)' : 'rgba(0, 255, 102, 0.14)',
                    border: isScoreLocked ? '1px solid rgba(255,255,255,0.06)' : '1px solid rgba(0, 255, 102, 0.45)',
                    color: isScoreLocked ? '#64748b' : '#00FF66',
                    fontSize: '16px',
                    fontWeight: 800,
                    cursor: isScoreLocked ? 'not-allowed' : 'pointer',
                    opacity: isScoreLocked ? 0.3 : 1,
                    pointerEvents: isScoreLocked ? 'none' : 'auto',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  +
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Desempate por Pênaltis em Jogo Decisivo */}
        {isTiedKnockout && (
          <div
            style={{
              backgroundColor: 'rgba(255, 215, 0, 0.08)',
              border: needsPenaltyPick ? '1px solid #facc15' : '1px solid rgba(255, 215, 0, 0.25)',
              borderRadius: '10px',
              padding: '8px 10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}
          >
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#facc15', textAlign: 'center' }}>
              Empate no tempo normal — Vencedor nos Pênaltis:
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              {[fx.homeTeam, fx.awayTeam].map(code => {
                const m = TEAM_META_MAP[code];
                const isSelected = fx.winnerOnPenalties === code;
                return (
                  <button
                    key={code}
                    type="button"
                    disabled={isReadOnly}
                    onClick={() => onSelectPenaltyWinner(code)}
                    style={{
                      height: '36px',
                      borderRadius: '8px',
                      border: isSelected ? '1.5px solid #00FF66' : '1px solid rgba(255,255,255,0.12)',
                      backgroundColor: isSelected ? 'rgba(0, 255, 102, 0.18)' : 'rgba(255,255,255,0.04)',
                      color: isSelected ? '#00FF66' : '#e2e8f0',
                      fontSize: '11px',
                      fontWeight: 800,
                      cursor: isReadOnly ? 'default' : 'pointer'
                    }}
                  >
                    {m.emoji} {m.name} {isSelected ? '✓' : ''}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Botão Encerrar / Reabrir Jogo */}
        {!isReadOnly && (
          <button
            type="button"
            data-testid={`btn-finish-${fx.id}`}
            onClick={onToggleFinish}
            style={{
              width: '100%',
              height: '40px',
              borderRadius: '10px',
              backgroundColor: fx.finished ? 'rgba(255,255,255,0.05)' : 'rgba(0, 255, 102, 0.14)',
              border: fx.finished ? '1px solid rgba(255,255,255,0.14)' : '1px solid #00FF66',
              color: fx.finished ? '#cbd5e1' : '#00FF66',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <CheckCircle2 size={15} />
            <span>{fx.finished ? 'Reabrir Placar' : 'Encerrar Jogo / Confirmar Placar'}</span>
          </button>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '240px', gap: '12px', color: '#94a3b8' }}>
        <Loader2 size={28} className="spinner" />
        <span style={{ fontSize: '0.88rem' }}>Carregando tabela do torneio...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="dashboard-card" style={{ padding: '24px', textAlign: 'center', color: '#f87171', gap: '10px', alignItems: 'center' }}>
        <AlertCircle size={28} />
        <p style={{ margin: 0, fontSize: '0.9rem' }}>{error}</p>
      </div>
    );
  }

  if (!activeMatch) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
        <div style={{ padding: '0 4px' }}>
          <h1 style={{ fontSize: 'clamp(1.35rem, 5vw, 1.75rem)', fontWeight: 800, margin: 0, lineHeight: 1.2, background: 'linear-gradient(135deg, #ffffff, #a3a3a3)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            Tabela e Estatística
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: '4px' }}>
            Confrontos, classificação ao vivo e finais do racha.
          </p>
        </div>

        <div
          className="rda-premium-card"
          style={{
            backgroundColor: '#0A0F1A',
            borderRadius: '20px',
            padding: '32px 20px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '14px'
          }}
        >
          <Trophy size={40} color="#FFD700" />
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#ffffff' }}>
              Nenhuma partida em andamento
            </h2>
            <p style={{ margin: '6px 0 0', fontSize: '0.82rem', color: '#94a3b8', lineHeight: 1.5 }}>
              Sorteie e confirme os times na aba <strong>Partidas</strong> para gerar automaticamente os confrontos e a tabela de classificação aqui.
            </p>
          </div>
          {!isReadOnly && onGoToPartidas && (
            <button
              type="button"
              onClick={onGoToPartidas}
              style={{
                height: '44px',
                padding: '0 20px',
                borderRadius: '12px',
                backgroundColor: '#00FF66',
                color: '#04070D',
                border: 'none',
                fontWeight: 800,
                fontSize: '0.85rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <span>Ir para Partidas</span>
              <ArrowRight size={16} />
            </button>
          )}
        </div>
      </div>
    );
  }

  const formattedDate = activeMatch.match_date.split('-').reverse().join('/');
  const formattedTime = (activeMatch.match_time || '').slice(0, 5);
  const cleanLocation = (activeMatch.location || '').split('|')[0].trim() || 'Local a definir';
  const finishedGroupCount = groupFixtures.filter(f => f.finished).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%', boxSizing: 'border-box', paddingBottom: '24px' }}>
      {/* TÍTULO E SELETOR DE PARTIDA */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', padding: '0 4px' }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.35rem, 5vw, 1.75rem)', fontWeight: 800, margin: 0, lineHeight: 1.2, background: 'linear-gradient(135deg, #ffffff, #a3a3a3)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            Tabela e Estatística
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: '4px 0 0' }}>
            Confrontos, classificação ao vivo, finais e súmula oficial.
          </p>
        </div>

        {!isReadOnly && (
          <button
            type="button"
            onClick={handleResetTabela}
            title="Zerar placares da tabela"
            style={{
              height: '38px',
              padding: '0 12px',
              borderRadius: '10px',
              backgroundColor: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#cbd5e1',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <RotateCcw size={14} />
            <span>Zerar Placares</span>
          </button>
        )}
      </div>

      {/* SELETOR SE HOUVER MAIS DE 1 PARTIDA EM ANDAMENTO */}
      {matches.length > 1 && (
        <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '2px' }}>
          {matches.map(m => {
            const isSel = m.id === activeMatch.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedMatchId(m.id)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '10px',
                  border: isSel ? '1.5px solid #00FF66' : '1px solid rgba(255,255,255,0.1)',
                  backgroundColor: isSel ? 'rgba(0, 255, 102, 0.14)' : '#0A0F1A',
                  color: isSel ? '#00FF66' : '#cbd5e1',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  cursor: 'pointer'
                }}
              >
                {m.match_date.split('-').reverse().join('/')} • {(m.match_time || '').slice(0, 5)}
              </button>
            );
          })}
        </div>
      )}

      {/* CARD DE CABEÇALHO DA PARTIDA ATIVA + BOTÃO WHATSAPP */}
      <div
        style={{
          backgroundColor: '#04070D',
          border: '1.5px solid rgba(255, 255, 255, 0.22)',
          boxShadow: '0 0 18px rgba(255, 255, 255, 0.08)',
          borderRadius: '18px',
          padding: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          boxSizing: 'border-box',
          width: '100%'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#00FF66', backgroundColor: 'rgba(0,255,102,0.12)', border: '1px solid rgba(0,255,102,0.4)', padding: '3px 8px', borderRadius: '8px' }}>
                ● EM ANDAMENTO
              </span>
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#FFD700', backgroundColor: 'rgba(255,215,0,0.12)', border: '1px solid rgba(255,215,0,0.35)', padding: '3px 8px', borderRadius: '8px' }}>
                {activeTeams.length} TIMES • {finishedGroupCount}/{groupFixtures.length} JOGOS
              </span>
              {isReadOnly && (
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', backgroundColor: 'rgba(255,255,255,0.06)', padding: '3px 8px', borderRadius: '8px' }}>
                  Somente Leitura
                </span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px', fontSize: '0.82rem', color: '#e2e8f0', fontWeight: 700 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Calendar size={13} color="#38bdf8" /> {formattedDate} às {formattedTime}
              </span>
            </div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', color: '#94a3b8' }}>
              <MapPin size={12} /> {cleanLocation}
            </span>
          </div>
        </div>
      </div>

      {/* TABELA DE CLASSIFICAÇÃO AO VIVO */}
      <section
        style={{
          backgroundColor: '#04070D',
          border: '1.5px solid rgba(255, 255, 255, 0.22)',
          borderRadius: '18px',
          padding: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          boxSizing: 'border-box',
          width: '100%',
          overflow: 'hidden'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: '#ffffff', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Trophy size={16} color="#FFD700" />
            CLASSIFICAÇÃO AO VIVO
          </h2>
          <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 600 }}>
            Desempate: P → V → SG → CD → GP
          </span>
        </div>

        <div style={{ width: '100%', overflowX: 'auto' }}>
          <div
            data-testid="tabela-classificacao"
            style={{
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              boxSizing: 'border-box'
            }}
          >
            {/* Cabeçalho da Classificação — Grid Alinhado */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '32px minmax(0, 1fr) repeat(8, clamp(23px, 5.8vw, 30px))',
                gap: '3px',
                alignItems: 'center',
                padding: '8px 2px',
                borderBottom: '1px solid rgba(255,255,255,0.1)',
                color: '#94a3b8',
                fontSize: '10px',
                fontWeight: 800,
                fontVariantNumeric: 'tabular-nums',
                boxSizing: 'border-box',
                width: '100%'
              }}
            >
              <span style={{ textAlign: 'center' }}>POS</span>
              <span style={{ textAlign: 'left', paddingLeft: '2px' }}>TIME</span>
              <span style={{ textAlign: 'center', color: '#00FF66' }}>P</span>
              <span style={{ textAlign: 'center' }}>J</span>
              <span style={{ textAlign: 'center' }}>V</span>
              <span style={{ textAlign: 'center' }}>E</span>
              <span style={{ textAlign: 'center' }}>D</span>
              <span style={{ textAlign: 'center' }}>GP</span>
              <span style={{ textAlign: 'center' }}>GC</span>
              <span style={{ textAlign: 'center' }}>SG</span>
            </div>

            {/* Linhas dos Times — Mesmo Grid Exato do Cabeçalho */}
            {standings.map(row => {
              const meta = TEAM_META_MAP[row.team];
              const isFinalZone = row.position <= 2;
              const isRalaZone = activeTeams.length === 3 ? row.position === 3 : row.position >= 3;
              const posColor = isFinalZone ? '#FFD700' : isRalaZone ? '#f87171' : '#cbd5e1';

              return (
                <div
                  key={row.team}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '32px minmax(0, 1fr) repeat(8, clamp(23px, 5.8vw, 30px))',
                    gap: '3px',
                    alignItems: 'center',
                    padding: '10px 2px',
                    borderBottom: '1px solid rgba(255,255,255,0.05)',
                    backgroundColor: row.position === 1 ? 'rgba(255, 215, 0, 0.05)' : 'transparent',
                    fontSize: '12px',
                    fontVariantNumeric: 'tabular-nums',
                    boxSizing: 'border-box',
                    width: '100%'
                  }}
                >
                  <span style={{ textAlign: 'center', fontWeight: 900, color: posColor }}>
                    {row.position}º
                  </span>
                  <span
                    style={{
                      textAlign: 'left',
                      paddingLeft: '2px',
                      fontWeight: 800,
                      color: meta.color,
                      minWidth: 0,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    {meta.name}
                  </span>
                  <span style={{ textAlign: 'center', fontWeight: 900, color: '#00FF66' }}>{row.points}</span>
                  <span style={{ textAlign: 'center', color: '#cbd5e1' }}>{row.played}</span>
                  <span style={{ textAlign: 'center', color: '#e2e8f0' }}>{row.wins}</span>
                  <span style={{ textAlign: 'center', color: '#94a3b8' }}>{row.draws}</span>
                  <span style={{ textAlign: 'center', color: '#94a3b8' }}>{row.losses}</span>
                  <span style={{ textAlign: 'center', color: '#cbd5e1' }}>{row.goalsFor}</span>
                  <span style={{ textAlign: 'center', color: '#cbd5e1' }}>{row.goalsAgainst}</span>
                  <span
                    style={{
                      textAlign: 'center',
                      fontWeight: 800,
                      color: row.goalDiff > 0 ? '#00FF66' : row.goalDiff < 0 ? '#f87171' : '#94a3b8'
                    }}
                  >
                    {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Legenda de Zonas */}
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '10px', color: '#94a3b8', paddingTop: '4px' }}>
          <span><strong style={{ color: '#FFD700' }}>1º–2º:</strong> Grande Final</span>
          {activeTeams.length === 4 ? (
            <span><strong style={{ color: '#f87171' }}>3º–4º:</strong> Disputa 3º / Ralabosta</span>
          ) : activeTeams.length === 3 ? (
            <span><strong style={{ color: '#f87171' }}>3º:</strong> Ralabosta Automático</span>
          ) : null}
        </div>
      </section>

      {/* CONFRONTOS DA FASE CLASSIFICATÓRIA — RODADAS EM ACORDEÃO RECOLHIDAS POR PADRÃO */}
      <section
        style={{
          backgroundColor: '#04070D',
          border: '1.5px solid rgba(255, 255, 255, 0.22)',
          borderRadius: '18px',
          padding: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          boxSizing: 'border-box',
          width: '100%'
        }}
      >
        <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: '#ffffff' }}>
          ⚽ FASE CLASSIFICATÓRIA ({activeTeams.length === 3 ? 'Turno e Returno' : 'Todos contra Todos'})
        </h2>

        {groupedFixtures.map(group => {
          const isRoundOpen = expandedRounds.has(group.title);
          const totalInRound = group.fixtures.length;
          const doneInRound = group.fixtures.filter(f => f.finished).length;
          const allDone = totalInRound > 0 && doneInRound === totalInRound;

          return (
            <div
              key={group.title}
              data-testid={`round-accordion-${group.title}`}
              style={{
                backgroundColor: '#0A0F1A',
                border: allDone
                  ? '1px solid rgba(0, 255, 102, 0.4)'
                  : isRoundOpen
                    ? '1px solid rgba(56, 189, 248, 0.45)'
                    : '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '14px',
                overflow: 'hidden',
                boxSizing: 'border-box',
                width: '100%'
              }}
            >
              <button
                type="button"
                aria-expanded={isRoundOpen}
                onClick={() => toggleRoundAccordion(group.title)}
                style={{
                  width: '100%',
                  minHeight: '50px',
                  padding: '12px 14px',
                  backgroundColor: 'transparent',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  cursor: 'pointer',
                  boxSizing: 'border-box'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#38bdf8', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>
                    {group.title}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 800,
                      padding: '3px 8px',
                      borderRadius: '8px',
                      color: allDone ? '#00FF66' : '#cbd5e1',
                      backgroundColor: allDone ? 'rgba(0, 255, 102, 0.12)' : 'rgba(255, 255, 255, 0.06)',
                      border: allDone ? '1px solid rgba(0, 255, 102, 0.4)' : '1px solid rgba(255, 255, 255, 0.1)',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {totalInRound} {totalInRound === 1 ? 'JOGO' : 'JOGOS'} • {doneInRound}/{totalInRound} CONCLUÍDOS
                  </span>
                  <ChevronDown
                    size={16}
                    color="#94a3b8"
                    style={{
                      transform: isRoundOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 0.2s ease',
                      flexShrink: 0
                    }}
                  />
                </div>
              </button>

              {isRoundOpen && (
                <div
                  style={{
                    padding: '0 10px 12px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                    borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                    paddingTop: '10px'
                  }}
                >
                  {group.fixtures.map(fx => renderFixtureCard(fx, false))}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* JOGOS DECISIVOS (FINAIS AUTOMÁTICAS) */}
      {activeTeams.length >= 3 && (
        <section
          style={{
            backgroundColor: '#04070D',
            border: knockout.allGroupFinished ? '1.5px solid rgba(255, 215, 0, 0.55)' : '1px dashed rgba(255, 255, 255, 0.16)',
            borderRadius: '18px',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            boxSizing: 'border-box',
            width: '100%'
          }}
        >
          <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: knockout.allGroupFinished ? '#FFD700' : '#94a3b8', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Flag size={16} />
            FINAIS E DEFINIÇÃO DE TÍTULOS
          </h2>

          {!knockout.allGroupFinished ? (
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#94a3b8', lineHeight: 1.5 }}>
              Encerre todos os {groupFixtures.length} jogos da fase classificatória para liberar automaticamente{' '}
              {activeTeams.length === 4
                ? 'a Grande Final (1º x 2º) e a Disputa de 3º / Ralabosta (3º x 4º).'
                : 'a Grande Final (1º x 2º) e o título automático de Ralabosta (3º colocado).'}
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {activeTeams.length === 3 && classification.ralabosta && (
                <div
                  style={{
                    backgroundColor: 'rgba(239, 68, 68, 0.12)',
                    border: '1px solid rgba(239, 68, 68, 0.5)',
                    borderRadius: '12px',
                    padding: '10px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px'
                  }}
                >
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#f87171' }}>
                    💩 RALABOSTA (3º Colocado)
                  </span>
                  <span style={{ fontSize: '13px', fontWeight: 900, color: '#ffffff' }}>
                    {TEAM_META_MAP[classification.ralabosta].emoji} {TEAM_META_MAP[classification.ralabosta].name}
                  </span>
                </div>
              )}

              {effectiveThirdPlace && renderFixtureCard(effectiveThirdPlace, true)}
              {effectiveFinal && renderFixtureCard(effectiveFinal, true)}
            </div>
          )}
        </section>
      )}

      {/* ESTATÍSTICAS DA PARTIDA EM ANDAMENTO (FECHAMENTO COMPLETO NA ABA TABELA) */}
      <section
        data-testid="tabela-estatisticas-section"
        style={{
          backgroundColor: '#04070D',
          border: '1.5px solid rgba(255, 255, 255, 0.22)',
          borderRadius: '18px',
          padding: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          boxSizing: 'border-box',
          width: '100%'
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: '#ffffff', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Shield size={16} color="#00FF66" />
            ESTATÍSTICAS DA PARTIDA EM ANDAMENTO
          </h2>
          <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>
            Lance gols, assistências e cartões de todos os atletas e finalize as estatísticas oficiais do racha.
          </p>
        </div>

        {/* Resumo automático do Pódio */}
        {classification.isComplete && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: '8px'
            }}
          >
            {classification.champion && (
              <div style={{ backgroundColor: 'rgba(255,215,0,0.1)', border: '1px solid rgba(255,215,0,0.45)', borderRadius: '12px', padding: '10px', textAlign: 'center' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#FFD700' }}>👑 1º CAMPEÃO</div>
                <div style={{ fontSize: '13px', fontWeight: 900, color: '#fff', marginTop: '2px' }}>
                  {TEAM_META_MAP[classification.champion].emoji} {TEAM_META_MAP[classification.champion].name}
                </div>
              </div>
            )}
            {classification.runnerUp && (
              <div style={{ backgroundColor: 'rgba(203,213,225,0.08)', border: '1px solid rgba(203,213,225,0.35)', borderRadius: '12px', padding: '10px', textAlign: 'center' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#cbd5e1' }}>🥈 2º VICE</div>
                <div style={{ fontSize: '13px', fontWeight: 900, color: '#fff', marginTop: '2px' }}>
                  {TEAM_META_MAP[classification.runnerUp].emoji} {TEAM_META_MAP[classification.runnerUp].name}
                </div>
              </div>
            )}
            {classification.thirdPlace && classification.thirdPlace !== classification.ralabosta && (
              <div style={{ backgroundColor: 'rgba(251,146,60,0.1)', border: '1px solid rgba(251,146,60,0.4)', borderRadius: '12px', padding: '10px', textAlign: 'center' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#fb923c' }}>🥉 3º LUGAR</div>
                <div style={{ fontSize: '13px', fontWeight: 900, color: '#fff', marginTop: '2px' }}>
                  {TEAM_META_MAP[classification.thirdPlace].emoji} {TEAM_META_MAP[classification.thirdPlace].name}
                </div>
              </div>
            )}
            {classification.ralabosta && (
              <div style={{ backgroundColor: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.5)', borderRadius: '12px', padding: '10px', textAlign: 'center' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#f87171' }}>
                  💩 {activeTeams.length === 3 ? '3º' : '4º'} RALABOSTA
                </div>
                <div style={{ fontSize: '13px', fontWeight: 900, color: '#fff', marginTop: '2px' }}>
                  {TEAM_META_MAP[classification.ralabosta].emoji} {TEAM_META_MAP[classification.ralabosta].name}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Lista de TODOS os times em ACORDEÃO RECOLHIDO POR PADRÃO */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {activeTeams.map(teamCode => {
            const meta = TEAM_META_MAP[teamCode];
            const teamPlayers = (activeMatch.match_players || []).filter(mp => mp.team === teamCode);
            const placementBadge = getTeamPlacementBadge(teamCode);
            const isTeamOpen = expandedStatsTeam === teamCode;

            return (
              <div
                key={teamCode}
                data-testid={`team-stats-accordion-${teamCode}`}
                style={{
                  backgroundColor: '#0A0F1A',
                  border: `1.5px solid ${meta.border}`,
                  borderRadius: '14px',
                  overflow: 'hidden',
                  boxSizing: 'border-box',
                  width: '100%'
                }}
              >
                <button
                  type="button"
                  aria-expanded={isTeamOpen}
                  onClick={() => toggleTeamStatsAccordion(teamCode)}
                  style={{
                    width: '100%',
                    minHeight: '54px',
                    padding: '12px 14px',
                    backgroundColor: isTeamOpen ? meta.bg : 'transparent',
                    border: 'none',
                    display: 'grid',
                    gridTemplateColumns: '1fr auto auto',
                    alignItems: 'center',
                    gap: '10px',
                    cursor: 'pointer',
                    boxSizing: 'border-box',
                    transition: 'background-color 0.2s ease'
                  }}
                >
                  {/* Coluna 1: Apenas nome do time na cor temática */}
                  <div style={{ display: 'flex', alignItems: 'center', minWidth: 0, textAlign: 'left' }}>
                    <span
                      style={{
                        fontSize: '0.92rem',
                        fontWeight: 900,
                        color: meta.color,
                        letterSpacing: '0.04em',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {meta.name}
                    </span>
                  </div>

                  {/* Coluna 2 (Central alinhada verticalmente): Número + ícone User na cor temática */}
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      padding: '4px 10px',
                      borderRadius: '999px',
                      backgroundColor: meta.bg,
                      border: `1px solid ${meta.border}`,
                      color: meta.color,
                      fontSize: '12px',
                      fontWeight: 800,
                      fontVariantNumeric: 'tabular-nums',
                      minWidth: '50px',
                      boxSizing: 'border-box'
                    }}
                  >
                    <span>{teamPlayers.length}</span>
                    <User size={13} color={meta.color} strokeWidth={2.5} style={{ flexShrink: 0 }} />
                  </div>

                  {/* Coluna 3 (Direita): Selo limpo de colocação + Chevron */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      gap: '8px',
                      minWidth: '94px'
                    }}
                  >
                    {placementBadge && (
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 800,
                          padding: '3px 8px',
                          borderRadius: '8px',
                          color: placementBadge.color,
                          backgroundColor: placementBadge.bg,
                          border: placementBadge.border,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {placementBadge.label}
                      </span>
                    )}
                    <ChevronDown
                      size={16}
                      color={meta.color}
                      style={{
                        transform: isTeamOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.2s ease',
                        flexShrink: 0
                      }}
                    />
                  </div>
                </button>

                {isTeamOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px 12px 12px 12px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                  {teamPlayers.map(mp => {
                    const st = localStats[mp.player_id] || { goals: 0, assists: 0, yellow: 0, blue: 0, red: 0 };
                    const isDiarista = mp.category_at_match === 'Diarista';

                    return (
                      <div
                        key={mp.id}
                        style={{
                          backgroundColor: 'rgba(255,255,255,0.02)',
                          border: '1px solid rgba(255,255,255,0.05)',
                          borderRadius: '10px',
                          padding: '8px 10px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                            {mp.player?.photo_url ? (
                              <img src={mp.player.photo_url} alt={mp.player.name} loading="lazy" decoding="async" style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                            ) : (
                              <div style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#1e293b', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                <User size={12} color="#94a3b8" />
                              </div>
                            )}
                            {mp.shirt_number != null && (
                              <span
                                style={{
                                  backgroundColor: '#ffffff',
                                  color: '#000000',
                                  fontSize: '11px',
                                  fontWeight: 800,
                                  padding: '1px 5px',
                                  borderRadius: '4px',
                                  minWidth: '22px',
                                  textAlign: 'center',
                                  flexShrink: 0
                                }}
                              >
                                {String(mp.shirt_number).padStart(2, '0')}
                              </span>
                            )}
                            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#f8fafc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {mp.player?.name || 'Jogador'}
                            </span>
                            {isDiarista && (
                              <span style={{ fontSize: '10px', color: '#94a3b8', whiteSpace: 'nowrap' }}>(Diarista)</span>
                            )}
                          </div>
                        </div>

                        {/* Controles rápidos de Gols, Assistências e Cartões (Mensalistas) */}
                        {!isDiarista && (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '4px' }}>
                            {(
                              [
                                { key: 'goals', label: '⚽ G', color: '#ffffff' },
                                { key: 'assists', label: '👟 A', color: '#818cf8' },
                                { key: 'yellow', label: '🟨', color: '#facc15' },
                                { key: 'blue', label: '🟦', color: '#38bdf8' },
                                { key: 'red', label: '🟥', color: '#f87171' }
                              ] as const
                            ).map(col => (
                              <div
                                key={col.key}
                                style={{
                                  backgroundColor: 'rgba(255,255,255,0.03)',
                                  borderRadius: '8px',
                                  padding: '4px 2px',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  gap: '3px'
                                }}
                              >
                                <span style={{ fontSize: '10px', fontWeight: 700, color: col.color }}>{col.label}</span>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                                  {!isReadOnly && (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdatePlayerStat(mp.player_id, col.key, -1)}
                                      style={{
                                        width: '20px',
                                        height: '20px',
                                        borderRadius: '5px',
                                        border: 'none',
                                        backgroundColor: 'rgba(255,255,255,0.08)',
                                        color: '#fff',
                                        fontSize: '12px',
                                        fontWeight: 800,
                                        cursor: 'pointer',
                                        padding: 0
                                      }}
                                    >
                                      -
                                    </button>
                                  )}
                                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#fff', minWidth: '14px', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>
                                    {st[col.key]}
                                  </span>
                                  {!isReadOnly && (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdatePlayerStat(mp.player_id, col.key, 1)}
                                      style={{
                                        width: '20px',
                                        height: '20px',
                                        borderRadius: '5px',
                                        border: 'none',
                                        backgroundColor: 'rgba(0, 255, 102, 0.16)',
                                        color: '#00FF66',
                                        fontSize: '12px',
                                        fontWeight: 800,
                                        cursor: 'pointer',
                                        padding: 0
                                      }}
                                    >
                                      +
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Fluxo Sequencial Obrigatório de Salvamento: Etapa 1 (Salvar Parcial) -> Etapa 2 (Finalizar Partida) */}
        {!isReadOnly && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px', paddingTop: '10px' }}>
            {/* ETAPA 1: SALVAR PARCIAL */}
            <button
              type="button"
              data-testid="btn-salvar-parcial"
              disabled={savingStats || matchFinalized}
              onClick={() => handleSaveStatsToSupabase(false)}
              style={{
                position: 'relative',
                height: '50px',
                borderRadius: '14px',
                backgroundColor: matchFinalized
                  ? 'rgba(6, 78, 59, 0.35)'
                  : partialSaved
                    ? 'rgba(6, 78, 59, 0.65)'
                    : 'rgba(56, 189, 248, 0.16)',
                border: matchFinalized
                  ? '1.5px solid rgba(0, 230, 118, 0.35)'
                  : partialSaved
                    ? '1.5px solid #00E676'
                    : '1.5px solid #38bdf8',
                boxShadow: matchFinalized
                  ? 'none'
                  : partialSaved
                    ? '0 0 14px rgba(0, 230, 118, 0.28)'
                    : '0 0 16px rgba(56, 189, 248, 0.28)',
                color: matchFinalized
                  ? '#4ade80'
                  : partialSaved
                    ? '#00E676'
                    : '#ffffff',
                fontSize: '12px',
                fontWeight: 800,
                cursor: savingStats || matchFinalized ? 'not-allowed' : 'pointer',
                opacity: matchFinalized ? 0.7 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                boxSizing: 'border-box',
                transition: 'all 0.2s ease'
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: '-9px',
                  left: '-6px',
                  width: '22px',
                  height: '22px',
                  borderRadius: '50%',
                  backgroundColor: partialSaved || matchFinalized ? '#00E676' : '#38bdf8',
                  color: '#04070D',
                  fontSize: '11px',
                  fontWeight: 900,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.6)',
                  border: '2px solid #04070D'
                }}
              >
                1
              </span>
              {partialSaved || matchFinalized ? (
                <CheckCircle2 size={15} color="#00E676" />
              ) : (
                <Save size={15} color="#38bdf8" />
              )}
              <span>
                {savingStats
                  ? 'Salvando...'
                  : matchFinalized
                    ? 'Parcial Salvo'
                    : partialSaved
                      ? 'Parcial Salvo'
                      : 'Salvar Parcial'}
              </span>
            </button>

            {/* ETAPA 2: FINALIZAR PARTIDA (BLOQUEADO ATÉ CONCLUIR ETAPA 1) */}
            <button
              type="button"
              data-testid="btn-finalizar-partida"
              disabled={!partialSaved || savingStats || matchFinalized}
              onClick={() => {
                if (!partialSaved || savingStats || matchFinalized) return;
                if (!classification.isComplete) {
                  showToast('Encerre os jogos decisivos para definir a classificação final antes de finalizar.', 'error');
                  return;
                }
                setShowFinalizeModal(true);
              }}
              style={{
                position: 'relative',
                height: '50px',
                borderRadius: '14px',
                backgroundColor: matchFinalized
                  ? 'rgba(6, 78, 59, 0.35)'
                  : partialSaved
                    ? '#00E676'
                    : 'rgba(255, 255, 255, 0.04)',
                border: matchFinalized
                  ? '1.5px solid rgba(0, 230, 118, 0.35)'
                  : partialSaved
                    ? '1.5px solid #00E676'
                    : '1px solid rgba(255, 255, 255, 0.1)',
                boxShadow: partialSaved && !matchFinalized ? '0 0 18px rgba(0, 230, 118, 0.45)' : 'none',
                color: matchFinalized
                  ? '#4ade80'
                  : partialSaved
                    ? '#04070D'
                    : '#64748b',
                fontSize: '12px',
                fontWeight: 900,
                cursor: partialSaved && !savingStats && !matchFinalized ? 'pointer' : 'not-allowed',
                opacity: !partialSaved && !matchFinalized ? 0.4 : matchFinalized ? 0.7 : 1,
                pointerEvents: !partialSaved && !matchFinalized ? 'none' : 'auto',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                boxSizing: 'border-box',
                transition: 'all 0.2s ease'
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: '-9px',
                  left: '-6px',
                  width: '22px',
                  height: '22px',
                  borderRadius: '50%',
                  backgroundColor: matchFinalized
                    ? '#00E676'
                    : partialSaved
                      ? '#04070D'
                      : '#334155',
                  color: matchFinalized
                    ? '#04070D'
                    : partialSaved
                      ? '#00E676'
                      : '#94a3b8',
                  fontSize: '11px',
                  fontWeight: 900,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.6)',
                  border: '2px solid #04070D'
                }}
              >
                2
              </span>
              <Trophy size={15} />
              <span>{matchFinalized ? 'Partida Finalizada' : 'Finalizar Partida'}</span>
            </button>
          </div>
        )}
      </section>

      {/* BOTÃO COMPLETO DE COMPARTILHAMENTO WHATSAPP NO RODAPÉ */}
      <button
        type="button"
        data-testid="btn-copy-tabela-whatsapp"
        onClick={handleCopyWhatsApp}
        style={{
          width: '100%',
          minHeight: '62px',
          padding: '16px 20px',
          borderRadius: '18px',
          background: copiedWhatsApp
            ? 'linear-gradient(135deg, rgba(22, 101, 52, 0.96) 0%, rgba(5, 46, 22, 0.98) 100%)'
            : 'linear-gradient(135deg, rgba(6, 46, 25, 0.95) 0%, rgba(4, 22, 14, 0.98) 100%)',
          border: copiedWhatsApp ? '2px solid #4ade80' : '1.5px solid #00E676',
          boxShadow: copiedWhatsApp
            ? '0 0 24px rgba(74, 222, 128, 0.5), inset 0 0 14px rgba(74, 222, 128, 0.2)'
            : '0 0 18px rgba(0, 230, 118, 0.35), inset 0 0 12px rgba(0, 230, 118, 0.12)',
          color: '#ffffff',
          fontSize: '0.88rem',
          fontWeight: 800,
          letterSpacing: '0.05em',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '12px',
          cursor: 'pointer',
          boxSizing: 'border-box',
          transition: 'all 0.2s ease'
        }}
      >
        {!copiedWhatsApp && (
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="#25D366"
            aria-hidden="true"
            style={{
              flexShrink: 0,
              filter: 'drop-shadow(0 0 6px rgba(37, 211, 102, 0.65))'
            }}
          >
            <path d="M20.52 3.48A11.86 11.86 0 0 0 12.05 0C5.5 0 .16 5.33.16 11.89c0 2.1.55 4.14 1.59 5.95L0 24l6.33-1.66a11.86 11.86 0 0 0 5.72 1.46h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.16-3.43-8.42ZM12.06 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.86 9.86 0 0 1-1.51-5.27c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.89 7c0 5.46-4.44 9.9-9.88 9.9Zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z" />
          </svg>
        )}
        <span style={{ textAlign: 'center', lineHeight: 1.2 }}>
          {copiedWhatsApp ? '✅ TABELA E ESTATÍSTICAS COPIADAS!' : 'COPIAR TABELA E ESTATÍSTICAS WHATSAPP'}
        </span>
      </button>

      {/* MODAL DE CONFIRMAÇÃO DE FINALIZAÇÃO */}
      {showFinalizeModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.82)',
            zIndex: 120,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '400px',
              maxHeight: '90dvh',
              overflowY: 'auto',
              backgroundColor: '#0A0F1A',
              border: '1.5px solid rgba(0, 255, 102, 0.5)',
              borderRadius: '18px',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              boxSizing: 'border-box'
            }}
          >
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900, color: '#ffffff' }}>
              🏆 Finalizar Partida Oficial?
            </h3>
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#cbd5e1', lineHeight: 1.5 }}>
              Isso salvará todas as estatísticas (gols, assistências, cartões), gravará o pódio oficial (
              <strong>{classification.champion ? TEAM_META_MAP[classification.champion].name : '—'}</strong> Campeão
              {classification.ralabosta ? ` e ${TEAM_META_MAP[classification.ralabosta].name} Ralabosta` : ''}
              ) e moverá a partida para o <strong>Histórico</strong>.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setShowFinalizeModal(false)}
                style={{
                  height: '44px',
                  borderRadius: '12px',
                  border: '1px solid rgba(255,255,255,0.14)',
                  backgroundColor: 'rgba(255,255,255,0.06)',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingStats}
                onClick={() => handleSaveStatsToSupabase(true)}
                style={{
                  height: '44px',
                  borderRadius: '12px',
                  border: 'none',
                  backgroundColor: '#00FF66',
                  color: '#04070D',
                  fontWeight: 900,
                  cursor: savingStats ? 'wait' : 'pointer'
                }}
              >
                {savingStats ? 'Finalizando...' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST ACIMA DE QUALQUER MODAL (z-140) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="tabela-toast"
          style={{
            position: 'fixed',
            bottom: '86px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 140,
            width: 'calc(100% - 32px)',
            maxWidth: '420px',
            boxSizing: 'border-box',
            backgroundColor: toast.type === 'success' ? '#052e16' : '#450a0a',
            border: toast.type === 'success' ? '1.5px solid #00FF66' : '1.5px solid #ef4444',
            boxShadow: '0 8px 28px rgba(0, 0, 0, 0.7)',
            color: '#ffffff',
            padding: '12px 16px',
            borderRadius: '14px',
            fontSize: '0.82rem',
            fontWeight: 700,
            lineHeight: 1.35,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            gap: '8px',
            whiteSpace: 'normal',
            overflowWrap: 'break-word',
            wordBreak: 'break-word',
            overflow: 'hidden'
          }}
        >
          <CheckCircle2 size={16} color={toast.type === 'success' ? '#00FF66' : '#f87171'} style={{ flexShrink: 0 }} />
          <span style={{ minWidth: 0 }}>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
