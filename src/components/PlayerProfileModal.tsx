import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { calculateAge } from '../utils/playerUtils';
import { getMatchYear, getSelectedSeason } from '../utils/seasonUtils';
import {
  X,
  User,
  Trophy,
  Award,
  Calendar,
  DollarSign,
  ChevronLeft,
  ChevronRight,
  Loader2,
  BarChart3,
  History
} from 'lucide-react';

export interface ProfilePlayerData {
  id: string;
  name: string;
  birth_date: string | null;
  position: string;
  category: 'Mensalista' | 'Diarista';
  fee: number;
  notes: string | null;
  photo_url: string | null;
  is_active: boolean;
}

interface PlayerProfileModalProps {
  player: ProfilePlayerData;
  userRole: 'admin' | 'assistant' | 'visitor' | 'treasurer';
  can: (action: any) => boolean;
  onClose: () => void;
}

interface PlayerMatchRecord {
  matchId: string;
  matchDate: string; // YYYY-MM-DD
  teamCode: string | null;
  teamName: string;
  placement: 1 | 2 | 3 | 4 | null;
  isRalabosta: boolean;
  goals: number;
  assists: number;
  yellowCards: number;
  blueCards: number;
  redCards: number;
}

const MONTH_SHORT_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MONTH_FULL_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro'
];

const TEAM_NAMES: Record<string, string> = {
  brasil: 'Time Brasil',
  portugal: 'Time Portugal',
  japao: 'Time Japão',
  uruguai: 'Time Uruguai'
};

const PLACEMENT_COLORS: Record<1 | 2 | 3 | 4, string> = {
  1: '#FACC15',
  2: '#CBD5E1',
  3: '#D97706',
  4: '#F87171'
};

function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0);
}

function formatDateDDMM(dateStr: string): string {
  if (!dateStr) return '--/--';
  const parts = dateStr.split('-');
  if (parts.length < 3) return dateStr;
  return `${parts[2]}/${parts[1]}`;
}

function formatDateDDMMAA(dateStr: string): string {
  if (!dateStr) return '--/--/--';
  const parts = dateStr.split('-');
  if (parts.length < 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0].slice(-2)}`;
}

export default function PlayerProfileModal({
  player,
  userRole,
  can,
  onClose
}: PlayerProfileModalProps) {
  const now = useMemo(() => new Date(), []);
  const currentSeasonYear = useMemo(() => {
    const selected = getSelectedSeason();
    return selected && selected !== 'all' ? selected : String(now.getFullYear());
  }, [now]);

  // Controle exclusivo mensal do Gráfico 1 (inicia sempre no mês/ano atual do calendário)
  const [chartYear, setChartYear] = useState<number>(() => now.getFullYear());
  const [chartMonth, setChartMonth] = useState<number>(() => now.getMonth()); // 0..11

  const [loading, setLoading] = useState(true);
  const [allRecords, setAllRecords] = useState<PlayerMatchRecord[]>([]);
  const [monthlyPaymentStatus, setMonthlyPaymentStatus] = useState<'paid' | 'pending' | null>(null);
  const [monthlyPaymentAmount, setMonthlyPaymentAmount] = useState<number>(player.fee || 0);

  // Regra de privacidade: financeiro somente para Admin ou perfis com permissão financeira (nunca Visitante)
  const canViewFinance =
    userRole === 'admin' ||
    (userRole !== 'visitor' &&
      (can('view_finance') || can('manage_finance') || can('manage_monthly_payments')));

  useEffect(() => {
    let active = true;

    async function loadProfileData() {
      try {
        setLoading(true);

        // 1. Buscar participações em partidas (match_players + matches)
        const { data: mpData, error: mpError } = await supabase
          .from('match_players')
          .select(`
            match_id,
            team,
            match:matches (
              id,
              match_date,
              status,
              champion_team,
              runner_up_team,
              third_place_team,
              fourth_place_team,
              team_count
            )
          `)
          .eq('player_id', player.id);

        if (mpError) throw mpError;

        // 2. Buscar estatísticas individuais (match_player_stats)
        const { data: statsData, error: statsError } = await supabase
          .from('match_player_stats')
          .select('match_id, goals, assists, yellow_cards, blue_cards, red_cards, is_champion, is_runner_up, is_ralabosta')
          .eq('player_id', player.id);

        if (statsError) throw statsError;

        const statsByMatch = new Map<string, any>();
        (statsData || []).forEach((s: any) => {
          statsByMatch.set(s.match_id, s);
        });

        const parsedRecords: PlayerMatchRecord[] = [];
        const seenMatchIds = new Set<string>();

        (mpData || []).forEach((row: any) => {
          const m = Array.isArray(row.match) ? row.match[0] : row.match;
          if (!m || m.status !== 'finished') return;
          if (seenMatchIds.has(m.id)) return;
          seenMatchIds.add(m.id);

          const st = statsByMatch.get(m.id);
          const teamCode: string | null = row.team || null;

          let placement: 1 | 2 | 3 | 4 | null = null;
          if (st?.is_champion || (teamCode && m.champion_team === teamCode)) {
            placement = 1;
          } else if (st?.is_runner_up || (teamCode && m.runner_up_team === teamCode)) {
            placement = 2;
          } else if (teamCode && m.third_place_team === teamCode) {
            placement = 3;
          } else if (teamCode && m.fourth_place_team === teamCode) {
            placement = 4;
          } else if (st?.is_ralabosta) {
            placement = (m.team_count === 3 ? 3 : 4) as 3 | 4;
          }

          const isRalabosta =
            Boolean(st?.is_ralabosta) ||
            (teamCode !== null &&
              ((m.team_count === 3 && m.third_place_team === teamCode) ||
                ((m.team_count ?? 4) >= 4 && m.fourth_place_team === teamCode)));

          parsedRecords.push({
            matchId: m.id,
            matchDate: m.match_date || '',
            teamCode,
            teamName: teamCode ? (TEAM_NAMES[teamCode] || teamCode.toUpperCase()) : 'Sem time',
            placement,
            isRalabosta,
            goals: Number(st?.goals || 0),
            assists: Number(st?.assists || 0),
            yellowCards: Number(st?.yellow_cards || 0),
            blueCards: Number(st?.blue_cards || 0),
            redCards: Number(st?.red_cards || 0)
          });
        });

        // Ordenar da mais recente para a mais antiga
        parsedRecords.sort((a, b) => b.matchDate.localeCompare(a.matchDate));

        if (active) {
          setAllRecords(parsedRecords);
        }

        // 3. Buscar mensalidade do mês corrente (somente se tiver permissão financeira)
        if (canViewFinance) {
          const yyyy = now.getFullYear();
          const mm = String(now.getMonth() + 1).padStart(2, '0');
          const currentMonthKey = `${yyyy}-${mm}`;

          const { data: payData } = await supabase
            .from('monthly_payments')
            .select('status, amount')
            .eq('player_id', player.id)
            .eq('payment_month', currentMonthKey)
            .maybeSingle();

          if (active) {
            if (payData) {
              setMonthlyPaymentStatus(payData.status === 'paid' ? 'paid' : 'pending');
              setMonthlyPaymentAmount(Number(payData.amount ?? player.fee ?? 0));
            } else {
              setMonthlyPaymentStatus('pending');
              setMonthlyPaymentAmount(Number(player.fee || 0));
            }
          }
        }
      } catch (err) {
        console.error('Erro ao carregar ficha completa do atleta:', err);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadProfileData();
    return () => {
      active = false;
    };
  }, [player.id, player.fee, canViewFinance, now]);

  // Registros da temporada atual para os KPIs e Gráfico 2
  const seasonRecords = useMemo(() => {
    return allRecords.filter(r => getMatchYear(r.matchDate) === currentSeasonYear);
  }, [allRecords, currentSeasonYear]);

  // KPIs consolidados da temporada
  const seasonKPIs = useMemo(() => {
    let goals = 0;
    let assists = 0;
    let titles = 0;
    let ralabostas = 0;
    let yellow = 0;
    let blue = 0;
    let red = 0;

    for (const r of seasonRecords) {
      goals += r.goals;
      assists += r.assists;
      yellow += r.yellowCards;
      blue += r.blueCards;
      red += r.redCards;
      if (r.placement === 1) {
        titles += 1;
      }
      if (r.isRalabosta) {
        ralabostas += 1;
      }
    }

    return {
      games: seasonRecords.length,
      goals,
      assists,
      ralabostas,
      titles,
      yellow,
      blue,
      red
    };
  }, [seasonRecords]);

  // Dados do Gráfico 1: Colocações & Títulos no mês selecionado (cronológico crescente)
  const monthlyPlacements = useMemo(() => {
    const mm = String(chartMonth + 1).padStart(2, '0');
    const prefix = `${chartYear}-${mm}`;
    return allRecords
      .filter(r => r.matchDate.startsWith(prefix) && r.placement !== null)
      .sort((a, b) => a.matchDate.localeCompare(b.matchDate));
  }, [allRecords, chartYear, chartMonth]);

  // Dados do Gráfico 2: Evolução Mensal (Gols & Assistências) nos meses da temporada atual
  const monthlyEvolution = useMemo(() => {
    const buckets = Array.from({ length: 12 }, (_, idx) => ({
      monthIdx: idx,
      label: MONTH_SHORT_PT[idx],
      goals: 0,
      assists: 0
    }));

    for (const r of seasonRecords) {
      const parts = r.matchDate.split('-');
      if (parts.length >= 2) {
        const mIdx = Number(parts[1]) - 1;
        if (mIdx >= 0 && mIdx < 12) {
          buckets[mIdx].goals += r.goals;
          buckets[mIdx].assists += r.assists;
        }
      }
    }

    return buckets;
  }, [seasonRecords]);

  const maxBarValue = useMemo(() => {
    return Math.max(1, ...monthlyEvolution.map(b => Math.max(b.goals, b.assists)));
  }, [monthlyEvolution]);

  const handlePrevMonth = () => {
    if (chartMonth === 0) {
      setChartMonth(11);
      setChartYear(y => y - 1);
    } else {
      setChartMonth(m => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (chartMonth === 11) {
      setChartMonth(0);
      setChartYear(y => y + 1);
    } else {
      setChartMonth(m => m + 1);
    }
  };

  const age = calculateAge(player.birth_date);
  const formattedBirth = player.birth_date
    ? new Date(player.birth_date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
    : null;

  return (
    <div
      data-testid="player-profile-modal"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.85)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        paddingTop: 'max(20px, env(safe-area-inset-top))',
        paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
        paddingLeft: '14px',
        paddingRight: '14px',
        boxSizing: 'border-box'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: '#04070D',
          border: '1.5px solid rgba(255, 255, 255, 0.22)',
          boxShadow: '0 0 28px rgba(0, 0, 0, 0.85), 0 0 18px rgba(255, 255, 255, 0.08)',
          borderRadius: '20px',
          maxWidth: '460px',
          width: '100%',
          maxHeight: 'calc(100dvh - 40px)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          position: 'relative',
          boxSizing: 'border-box'
        }}
      >
        {/* Botão Fechar (X) no canto superior direito */}
        <button
          type="button"
          aria-label="Fechar perfil"
          onClick={onClose}
          style={{
            position: 'absolute',
            top: '14px',
            right: '14px',
            zIndex: 10,
            width: '34px',
            height: '34px',
            borderRadius: '10px',
            backgroundColor: 'rgba(255, 255, 255, 0.06)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            color: '#e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer'
          }}
        >
          <X size={18} />
        </button>

        {/* CORPO ROLÁVEL DO MODAL */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '22px 16px 16px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            boxSizing: 'border-box'
          }}
        >
          {/* 1. CABEÇALHO DO PERFIL */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '8px' }}>
            {player.photo_url ? (
              <img
                src={player.photo_url}
                alt={player.name}
                loading="lazy"
                decoding="async"
                style={{
                  width: '88px',
                  height: '88px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '2.5px solid #38bdf8',
                  boxShadow: '0 0 18px rgba(56, 189, 248, 0.45)'
                }}
              />
            ) : (
              <div
                style={{
                  width: '88px',
                  height: '88px',
                  borderRadius: '50%',
                  backgroundColor: '#0A0F1A',
                  border: '2.5px solid #38bdf8',
                  boxShadow: '0 0 18px rgba(56, 189, 248, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <User size={40} color="#38bdf8" />
              </div>
            )}

            <h3 style={{ margin: '2px 0 0', fontSize: '1.25rem', fontWeight: 900, color: '#ffffff', letterSpacing: '-0.01em' }}>
              {player.name}
            </h3>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                  padding: '3px 9px',
                  borderRadius: '8px',
                  color: player.category === 'Mensalista' ? '#00E676' : '#f87171',
                  backgroundColor: player.category === 'Mensalista' ? 'rgba(0, 230, 118, 0.12)' : 'rgba(248, 113, 113, 0.12)',
                  border: player.category === 'Mensalista' ? '1px solid rgba(0, 230, 118, 0.4)' : '1px solid rgba(248, 113, 113, 0.4)'
                }}
              >
                {player.category}
              </span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                  padding: '3px 9px',
                  borderRadius: '8px',
                  color: player.is_active ? '#38bdf8' : '#94a3b8',
                  backgroundColor: player.is_active ? 'rgba(56, 189, 248, 0.12)' : 'rgba(148, 163, 184, 0.12)',
                  border: player.is_active ? '1px solid rgba(56, 189, 248, 0.4)' : '1px solid rgba(148, 163, 184, 0.35)'
                }}
              >
                {player.is_active ? 'ATIVO' : 'INATIVO'}
              </span>
            </div>
          </div>

          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '32px 0', gap: '10px', color: '#94a3b8' }}>
              <Loader2 size={24} className="spinner" />
              <span style={{ fontSize: '0.82rem' }}>Carregando ficha do atleta...</span>
            </div>
          ) : (
            <>
              {/* 2. BLOCO "DESEMPENHO NA TEMPORADA" (GRID 3x2 DE MINI-CARDS) */}
              <section
                style={{
                  backgroundColor: '#0A0F1A',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                  borderRadius: '16px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: '#cbd5e1', letterSpacing: '0.06em' }}>
                    DESEMPENHO NA TEMPORADA
                  </span>
                  <span style={{ fontSize: '10px', fontWeight: 700, color: '#38bdf8' }}>
                    {currentSeasonYear}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
                  {/* Card 1 — JOGOS */}
                  <div style={{ backgroundColor: '#04070D', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', padding: '10px 6px', textAlign: 'center' }}>
                    <div style={{ fontSize: '9px', fontWeight: 800, color: '#94a3b8', letterSpacing: '0.05em' }}>JOGOS</div>
                    <div style={{ fontSize: '20px', fontWeight: 900, color: '#ffffff', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                      {seasonKPIs.games}
                    </div>
                  </div>

                  {/* Card 2 — GOLS */}
                  <div style={{ backgroundColor: '#04070D', border: '1px solid rgba(0, 230, 118, 0.35)', borderRadius: '12px', padding: '10px 6px', textAlign: 'center' }}>
                    <div style={{ fontSize: '9px', fontWeight: 800, color: '#94a3b8', letterSpacing: '0.05em' }}>GOLS</div>
                    <div style={{ fontSize: '20px', fontWeight: 900, color: '#00E676', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                      {seasonKPIs.goals}
                    </div>
                  </div>

                  {/* Card 3 — ASSIST. */}
                  <div style={{ backgroundColor: '#04070D', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', padding: '10px 6px', textAlign: 'center' }}>
                    <div style={{ fontSize: '9px', fontWeight: 800, color: '#94a3b8', letterSpacing: '0.05em' }}>ASSIST.</div>
                    <div style={{ fontSize: '20px', fontWeight: 900, color: '#38bdf8', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                      {seasonKPIs.assists}
                    </div>
                  </div>

                  {/* Card 4 — RALABOSTA */}
                  <div style={{ backgroundColor: '#04070D', border: '1px solid rgba(248, 113, 113, 0.35)', borderRadius: '12px', padding: '10px 6px', textAlign: 'center' }}>
                    <div style={{ fontSize: '9px', fontWeight: 800, color: '#F87171', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3px' }}>
                      <span>💩</span> RALABOSTA
                    </div>
                    <div style={{ fontSize: '20px', fontWeight: 900, color: '#F87171', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                      {seasonKPIs.ralabostas}
                    </div>
                  </div>

                  {/* Card 5 — TÍTULOS */}
                  <div style={{ backgroundColor: '#04070D', border: '1px solid rgba(250, 204, 21, 0.35)', borderRadius: '12px', padding: '10px 6px', textAlign: 'center' }}>
                    <div style={{ fontSize: '9px', fontWeight: 800, color: '#FACC15', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3px' }}>
                      <Trophy size={10} color="#FACC15" /> TÍTULOS
                    </div>
                    <div style={{ fontSize: '20px', fontWeight: 900, color: '#FACC15', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                      {seasonKPIs.titles}
                    </div>
                  </div>

                  {/* Card 6 — CARTÕES (Amarelo, Azul e Vermelho) */}
                  <div style={{ backgroundColor: '#04070D', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', padding: '10px 4px', textAlign: 'center', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div style={{ fontSize: '9px', fontWeight: 800, color: '#94a3b8', letterSpacing: '0.05em' }}>CARTÕES</div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', marginTop: '6px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', fontSize: '12px', fontWeight: 800, color: '#FACC15', fontVariantNumeric: 'tabular-nums' }}>
                        <span style={{ width: '8px', height: '11px', borderRadius: '2px', backgroundColor: '#FACC15', display: 'inline-block' }} />
                        {seasonKPIs.yellow}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', fontSize: '12px', fontWeight: 800, color: '#3B82F6', fontVariantNumeric: 'tabular-nums' }}>
                        <span style={{ width: '8px', height: '11px', borderRadius: '2px', backgroundColor: '#3B82F6', display: 'inline-block' }} />
                        {seasonKPIs.blue}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', fontSize: '12px', fontWeight: 800, color: '#EF4444', fontVariantNumeric: 'tabular-nums' }}>
                        <span style={{ width: '8px', height: '11px', borderRadius: '2px', backgroundColor: '#EF4444', display: 'inline-block' }} />
                        {seasonKPIs.red}
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              {/* 3. BLOCO "FICHA TÉCNICA & FINANCEIRO" */}
              <section
                style={{
                  backgroundColor: '#0A0F1A',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                  borderRadius: '16px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#cbd5e1', letterSpacing: '0.06em' }}>
                  {canViewFinance ? 'FICHA TÉCNICA & FINANCEIRO' : 'FICHA TÉCNICA'}
                </span>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.82rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                    <span style={{ color: '#94a3b8', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Award size={14} color="#38bdf8" /> Posição
                    </span>
                    <strong style={{ color: '#ffffff' }}>{player.position || '—'}</strong>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: canViewFinance ? '8px' : '0', borderBottom: canViewFinance ? '1px solid rgba(255,255,255,0.06)' : 'none' }}>
                    <span style={{ color: '#94a3b8', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Calendar size={14} color="#38bdf8" /> Idade / Nasc.
                    </span>
                    <strong style={{ color: '#ffffff' }}>
                      {age !== null && formattedBirth ? `${age} anos (${formattedBirth})` : '—'}
                    </strong>
                  </div>

                  {canViewFinance && (
                    <div data-testid="profile-finance-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <span style={{ color: '#94a3b8', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <DollarSign size={14} color="#00E676" /> Mensalidade ({MONTH_SHORT_PT[now.getMonth()]}/{now.getFullYear()})
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <strong style={{ color: '#ffffff', fontVariantNumeric: 'tabular-nums' }}>
                          {formatCurrencyBRL(monthlyPaymentAmount)}
                        </strong>
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: '6px',
                            color: monthlyPaymentStatus === 'paid' ? '#00E676' : '#F59E0B',
                            backgroundColor: monthlyPaymentStatus === 'paid' ? 'rgba(0, 230, 118, 0.14)' : 'rgba(245, 158, 11, 0.14)',
                            border: monthlyPaymentStatus === 'paid' ? '1px solid rgba(0, 230, 118, 0.45)' : '1px solid rgba(245, 158, 11, 0.45)',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {monthlyPaymentStatus === 'paid' ? 'PAGO ✓' : 'PENDENTE'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* 4. BLOCO "ANÁLISE DE DESEMPENHO" (DOIS GRÁFICOS RESPONSIVOS) */}
              <section
                style={{
                  backgroundColor: '#0A0F1A',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                  borderRadius: '16px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px'
                }}
              >
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#cbd5e1', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <BarChart3 size={14} color="#38bdf8" /> ANÁLISE DE DESEMPENHO
                </span>

                {/* GRÁFICO 1 — COLOCAÇÕES & TÍTULOS POR DATA (EXCLUSIVAMENTE MENSAL) */}
                <div style={{ backgroundColor: '#04070D', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', padding: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '10px', fontWeight: 800, color: '#e2e8f0', letterSpacing: '0.04em' }}>
                      COLOCAÇÕES & TÍTULOS POR DATA
                    </span>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        backgroundColor: '#0A0F1A',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: '8px',
                        padding: '3px 6px'
                      }}
                    >
                      <button
                        type="button"
                        aria-label="Mês anterior"
                        onClick={handlePrevMonth}
                        style={{ background: 'none', border: 'none', color: '#cbd5e1', cursor: 'pointer', display: 'flex', padding: '2px' }}
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <span style={{ fontSize: '11px', fontWeight: 800, color: '#ffffff', minWidth: '88px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        {MONTH_FULL_PT[chartMonth]} {chartYear}
                      </span>
                      <button
                        type="button"
                        aria-label="Próximo mês"
                        onClick={handleNextMonth}
                        style={{ background: 'none', border: 'none', color: '#cbd5e1', cursor: 'pointer', display: 'flex', padding: '2px' }}
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>

                  {monthlyPlacements.length === 0 ? (
                    <div style={{ padding: '22px 10px', textAlign: 'center', fontSize: '11px', color: '#94a3b8' }}>
                      Nenhum registro de partida em {MONTH_FULL_PT[chartMonth]} {chartYear}.
                    </div>
                  ) : (
                    <div style={{ width: '100%', overflowX: 'auto' }}>
                      {(() => {
                        const width = Math.max(280, monthlyPlacements.length * 56 + 44);
                        const height = 148;
                        const padLeft = 32;
                        const padRight = 20;
                        const padTop = 26;
                        const padBottom = 26;
                        const plotW = width - padLeft - padRight;
                        const plotH = height - padTop - padBottom;
                        const getY = (pos: number) => padTop + ((pos - 1) / 3) * plotH;
                        const getX = (idx: number) =>
                          monthlyPlacements.length === 1
                            ? padLeft + plotW / 2
                            : padLeft + (idx / (monthlyPlacements.length - 1)) * plotW;

                        const linePoints = monthlyPlacements
                          .map((r, i) => `${getX(i)},${getY(r.placement!)}`)
                          .join(' ');

                        return (
                          <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: '148px', display: 'block' }}>
                            {/* Linhas horizontais e eixo Y (1º..4º) */}
                            {[1, 2, 3, 4].map(pos => {
                              const y = getY(pos);
                              return (
                                <g key={pos}>
                                  <line
                                    x1={padLeft}
                                    y1={y}
                                    x2={width - padRight}
                                    y2={y}
                                    stroke="rgba(255,255,255,0.07)"
                                    strokeDasharray="3 3"
                                  />
                                  <text
                                    x={padLeft - 8}
                                    y={y + 4}
                                    textAnchor="end"
                                    fill={PLACEMENT_COLORS[pos as 1 | 2 | 3 | 4]}
                                    fontSize="10"
                                    fontWeight="800"
                                  >
                                    {pos}º
                                  </text>
                                </g>
                              );
                            })}

                            {/* Linha de evolução conectando os pontos */}
                            {monthlyPlacements.length > 1 && (
                              <polyline
                                fill="none"
                                stroke="rgba(148, 163, 184, 0.45)"
                                strokeWidth="2"
                                points={linePoints}
                              />
                            )}

                            {/* Pontos das datas */}
                            {monthlyPlacements.map((r, idx) => {
                              const cx = getX(idx);
                              const cy = getY(r.placement!);
                              const color = PLACEMENT_COLORS[r.placement!];
                              return (
                                <g key={r.matchId}>
                                  {r.placement === 1 && (
                                    <text x={cx} y={cy - 10} textAnchor="middle" fontSize="11">
                                      👑
                                    </text>
                                  )}
                                  <circle
                                    cx={cx}
                                    cy={cy}
                                    r={5.5}
                                    fill={color}
                                    stroke="#04070D"
                                    strokeWidth="2"
                                  />
                                  <text
                                    x={cx}
                                    y={height - 6}
                                    textAnchor="middle"
                                    fill="#94a3b8"
                                    fontSize="9.5"
                                    fontWeight="700"
                                  >
                                    {formatDateDDMM(r.matchDate)}
                                  </text>
                                </g>
                              );
                            })}
                          </svg>
                        );
                      })()}
                    </div>
                  )}

                  <div style={{ marginTop: '8px', textAlign: 'center', fontSize: '10px', color: '#94a3b8', fontWeight: 600 }}>
                    <span style={{ color: '#FACC15' }}>1º Ouro</span> •{' '}
                    <span style={{ color: '#CBD5E1' }}>2º Prata</span> •{' '}
                    <span style={{ color: '#D97706' }}>3º Bronze</span> •{' '}
                    <span style={{ color: '#F87171' }}>4º Vermelho</span>
                  </div>
                </div>

                {/* GRÁFICO 2 — EVOLUÇÃO MENSAL (GOLS & ASSISTÊNCIAS) */}
                <div style={{ backgroundColor: '#04070D', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', padding: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '6px' }}>
                    <span style={{ fontSize: '10px', fontWeight: 800, color: '#e2e8f0', letterSpacing: '0.04em' }}>
                      EVOLUÇÃO MENSAL (GOLS & ASSISTÊNCIAS)
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '10px', fontWeight: 700 }}>
                      <span style={{ color: '#00E676' }}>● Gols</span>
                      <span style={{ color: '#38BDF8' }}>● Assist.</span>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
                      gap: '2px',
                      alignItems: 'end',
                      height: '116px',
                      paddingTop: '14px',
                      width: '100%',
                      boxSizing: 'border-box'
                    }}
                  >
                    {monthlyEvolution.map(b => {
                      const gPct = Math.round((b.goals / maxBarValue) * 100);
                      const aPct = Math.round((b.assists / maxBarValue) * 100);
                      const isCurrentMonth =
                        b.monthIdx === now.getMonth() && currentSeasonYear === String(now.getFullYear());
                      return (
                        <div key={b.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: '4px', minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height: '80px', width: '100%', justifyContent: 'center' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                              {b.goals > 0 && (
                                <span style={{ fontSize: '8.5px', fontWeight: 800, color: '#00E676', marginBottom: '2px', lineHeight: 1 }}>
                                  {b.goals}
                                </span>
                              )}
                              <div
                                style={{
                                  width: '6px',
                                  height: `${Math.max(b.goals > 0 ? 10 : 3, Math.round((gPct / 100) * 62))}px`,
                                  backgroundColor: '#00E676',
                                  borderRadius: '3px 3px 1px 1px',
                                  opacity: b.goals > 0 ? 1 : 0.2
                                }}
                              />
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                              {b.assists > 0 && (
                                <span style={{ fontSize: '8.5px', fontWeight: 800, color: '#38BDF8', marginBottom: '2px', lineHeight: 1 }}>
                                  {b.assists}
                                </span>
                              )}
                              <div
                                style={{
                                  width: '6px',
                                  height: `${Math.max(b.assists > 0 ? 10 : 3, Math.round((aPct / 100) * 62))}px`,
                                  backgroundColor: '#38BDF8',
                                  borderRadius: '3px 3px 1px 1px',
                                  opacity: b.assists > 0 ? 1 : 0.2
                                }}
                              />
                            </div>
                          </div>
                          <span
                            style={{
                              fontSize: '8.5px',
                              fontWeight: isCurrentMonth ? 900 : 600,
                              color: isCurrentMonth ? '#ffffff' : '#94a3b8',
                              lineHeight: 1,
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {b.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* 5. BLOCO "HISTÓRICO COMPLETO DE PARTIDAS (X)" */}
              <section
                style={{
                  backgroundColor: '#0A0F1A',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                  borderRadius: '16px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#cbd5e1', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <History size={14} color="#00E676" /> HISTÓRICO COMPLETO DE PARTIDAS ({allRecords.length})
                </span>

                {allRecords.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8', textAlign: 'center', padding: '14px 0' }}>
                    Nenhuma partida finalizada registrada para este atleta.
                  </p>
                ) : (
                  <div
                    data-testid="profile-full-history-list"
                    style={{
                      maxHeight: '240px',
                      overflowY: 'auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      paddingRight: '2px'
                    }}
                  >
                    {allRecords.map(r => {
                      const posText =
                        r.placement === 1
                          ? '(Campeão 🏆)'
                          : r.placement === 2
                            ? '(2º Lugar)'
                            : r.placement === 3
                              ? '(3º Lugar)'
                              : r.placement === 4
                                ? '(4º Lugar)'
                                : '';
                      const posColor = r.placement ? PLACEMENT_COLORS[r.placement] : '#94a3b8';

                      return (
                        <div
                          key={r.matchId}
                          style={{
                            backgroundColor: '#04070D',
                            border: '1px solid rgba(255,255,255,0.06)',
                            borderRadius: '10px',
                            padding: '9px 10px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px'
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                            <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {formatDateDDMMAA(r.matchDate)} • {r.teamName}
                            </span>
                            {posText && (
                              <span style={{ fontSize: '10.5px', fontWeight: 700, color: posColor }}>
                                {posText}
                              </span>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, fontSize: '11px', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                            <span style={{ color: '#00E676' }}>⚽ {r.goals}</span>
                            <span style={{ color: '#38BDF8' }}>👟 {r.assists}</span>
                            {r.yellowCards > 0 && <span style={{ color: '#FACC15' }}>🟨 {r.yellowCards}</span>}
                            {r.blueCards > 0 && <span style={{ color: '#3B82F6' }}>🟦 {r.blueCards}</span>}
                            {r.redCards > 0 && <span style={{ color: '#EF4444' }}>🟥 {r.redCards}</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        {/* 6. RODAPÉ FIXO DO MODAL */}
        <div
          style={{
            padding: '12px 16px',
            borderTop: '1px solid rgba(255, 255, 255, 0.1)',
            backgroundColor: '#04070D'
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              width: '100%',
              height: '46px',
              borderRadius: '12px',
              backgroundColor: '#0A0F1A',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              color: '#ffffff',
              fontSize: '0.9rem',
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            Fechar Perfil
          </button>
        </div>
      </div>
    </div>
  );
}
