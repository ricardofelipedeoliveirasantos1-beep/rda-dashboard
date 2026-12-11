import { useState, useEffect, useMemo } from 'react';
import {
  Trophy,
  Crown,
  Flame,
  Award,
  Calendar,
  ChevronDown,
  CheckCircle2,
  Clock,
  Edit3,
  Plus,
  Lock,
  Unlock,
  User,
  Loader2,
  Shield,
  Sparkles,
  FileText
} from 'lucide-react';
import {
  fetchPublicSeasonsList,
  fetchSeasonRankingRPC,
  createNewSeasonRPC,
  finalizeSeasonRPC,
  reopenSeasonRPC,
  type PublicSeasonItem,
  type SeasonRankingPlayer,
  type SeasonStatus
} from '../services/seasonService';
import { getSelectedSeason, setSelectedSeason } from '../utils/seasonUtils';
import Partidas from './Partidas';

interface HistoricoTemporadasProps {
  userRole: 'admin' | 'assistant' | 'visitor' | 'treasurer';
  can: (action: any) => boolean;
  selectedSeason?: string;
  onSelectSeason?: (season: string) => void;
}

export default function HistoricoTemporadas({
  userRole,
  can,
  selectedSeason: propSeason,
  onSelectSeason
}: HistoricoTemporadasProps) {
  // Navegação de visão: 'temporadas' (padrão) ou 'partidas' (fichas das partidas finalizadas)
  const [subView, setSubView] = useState<'temporadas' | 'partidas'>('temporadas');

  // Estados de dados de temporadas
  const [loadingSeasons, setLoadingSeasons] = useState(true);
  const [loadingRanking, setLoadingRanking] = useState(true);
  const [seasonsList, setSeasonsList] = useState<PublicSeasonItem[]>([]);
  const [currentYear, setCurrentYear] = useState<string>(() => propSeason || getSelectedSeason());
  const [ranking, setRanking] = useState<SeasonRankingPlayer[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<SeasonRankingPlayer | null>(null);

  // Modais de ação administrativa
  const [showFinalizeModal, setShowFinalizeModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showReopenModal, setShowReopenModal] = useState(false);
  const [actionReason, setActionReason] = useState('');
  const [newSeasonYear, setNewSeasonYear] = useState('');
  const [newSeasonStartDate, setNewSeasonStartDate] = useState('');
  const [newSeasonEndDate, setNewSeasonEndDate] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Permissões granulares de temporadas
  const canViewSeasons = userRole === 'admin' || userRole === 'visitor' || can('view_seasons');
  const canFinalizeSeason = userRole === 'admin' || can('finalize_season');
  const canReopenSeason = userRole === 'admin' || can('reopen_season');
  const canCreateSeason = userRole === 'admin' || can('finalize_season');

  // Carrega a lista de temporadas via v_public_seasons
  const loadSeasons = async () => {
    try {
      setLoadingSeasons(true);
      const list = await fetchPublicSeasonsList();
      setSeasonsList(list);

      // Se o ano atual não estiver na lista ou se não foi definido, seleciona a primeira temporada
      if (list.length > 0) {
        const found = list.find(s => s.year === currentYear);
        if (!found) {
          const defaultYear = list[0].year;
          setCurrentYear(defaultYear);
          if (onSelectSeason) onSelectSeason(defaultYear);
        }
      }
    } catch (err) {
      console.error('Erro ao carregar lista de temporadas:', err);
    } finally {
      setLoadingSeasons(false);
    }
  };

  // Carrega o ranking da temporada selecionada via rpc_get_season_ranking
  const loadRanking = async (year: string) => {
    try {
      setLoadingRanking(true);
      const data = await fetchSeasonRankingRPC(year);
      setRanking(data);
    } catch (err) {
      console.error(`Erro ao carregar ranking da temporada ${year}:`, err);
      setRanking([]);
    } finally {
      setLoadingRanking(false);
    }
  };

  useEffect(() => {
    loadSeasons();
  }, []);

  useEffect(() => {
    if (propSeason && propSeason !== currentYear) {
      setCurrentYear(propSeason);
    }
  }, [propSeason]);

  useEffect(() => {
    if (currentYear) {
      loadRanking(currentYear);
    }
  }, [currentYear]);

  // Listener para atualizações externas de status de temporada
  useEffect(() => {
    const handleStatusChanged = () => {
      loadSeasons();
      if (currentYear) {
        loadRanking(currentYear);
      }
    };
    window.addEventListener('rda_season_status_changed', handleStatusChanged);
    return () => window.removeEventListener('rda_season_status_changed', handleStatusChanged);
  }, [currentYear]);

  // Temporada atual selecionada
  const activeSeasonData = useMemo(() => {
    return seasonsList.find(s => s.year === currentYear) || {
      id: currentYear,
      year: currentYear,
      status: 'in_progress' as SeasonStatus,
      start_date: `${currentYear}-01-01`,
      end_date: null
    };
  }, [seasonsList, currentYear]);

  // Ações administrativas condicionadas por permissão e status
  const showFinalizeBtn = activeSeasonData.status !== 'finalized' && canFinalizeSeason;
  const showReopenBtn = activeSeasonData.status === 'finalized' && canReopenSeason;
  const showActionLeftBtn = showFinalizeBtn || showReopenBtn;
  const showActionRightBtn = canCreateSeason;
  const hasAnyAdminAction = showActionLeftBtn || showActionRightBtn;

  // 4 Cards de Destaque da Temporada Selecionada
  const topScorer = useMemo(() => {
    if (ranking.length === 0) return null;
    return [...ranking].sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.player_name.localeCompare(b.player_name))[0];
  }, [ranking]);

  const topAssist = useMemo(() => {
    if (ranking.length === 0) return null;
    return [...ranking].sort((a, b) => b.assists - a.assists || b.goals - a.goals || a.player_name.localeCompare(b.player_name))[0];
  }, [ranking]);

  const topChampion = useMemo(() => {
    if (ranking.length === 0) return null;
    return [...ranking].sort((a, b) => b.champion - a.champion || b.points - a.points || a.player_name.localeCompare(b.player_name))[0];
  }, [ranking]);

  const topRalabosta = useMemo(() => {
    if (ranking.length === 0) return null;
    return [...ranking].sort((a, b) => b.ralabosta - a.ralabosta || a.games - b.games || a.player_name.localeCompare(b.player_name))[0];
  }, [ranking]);

  // Configuração visual do Badge de Status
  const getStatusBadgeConfig = (status: SeasonStatus) => {
    switch (status) {
      case 'finalized':
        return {
          label: 'FINALIZADA',
          color: '#00e5ff',
          bg: 'rgba(0, 229, 255, 0.12)',
          border: '1px solid #00e5ff',
          glow: '0 0 10px rgba(0, 229, 255, 0.3)',
          icon: <CheckCircle2 size={13} color="#00e5ff" strokeWidth={2.5} />
        };
      case 'in_edition':
        return {
          label: 'EM EDIÇÃO',
          color: '#c084fc',
          bg: 'rgba(168, 85, 247, 0.12)',
          border: '1px solid #a855f7',
          glow: '0 0 10px rgba(168, 85, 247, 0.3)',
          icon: <Edit3 size={13} color="#c084fc" strokeWidth={2.5} />
        };
      case 'in_progress':
        return {
          label: 'EM ANDAMENTO',
          color: '#00e676',
          bg: 'rgba(0, 230, 118, 0.12)',
          border: '1px solid #00e676',
          glow: '0 0 10px rgba(0, 230, 118, 0.3)',
          icon: <Sparkles size={13} color="#00e676" strokeWidth={2.5} />
        };
      case 'awaiting_closure':
      default:
        return {
          label: 'AGUARDANDO ENCERRAMENTO',
          color: '#fbbf24',
          bg: 'rgba(251, 191, 36, 0.12)',
          border: '1px solid #fbbf24',
          glow: '0 0 10px rgba(251, 191, 36, 0.3)',
          icon: <Clock size={13} color="#fbbf24" strokeWidth={2.5} />
        };
    }
  };

  const statusBadge = getStatusBadgeConfig(activeSeasonData.status);

  // Handler de troca de ano
  const handleYearChange = (year: string) => {
    setCurrentYear(year);
    setSelectedSeason(year);
    if (onSelectSeason) onSelectSeason(year);
    setActionFeedback(null);
  };

  // Handler para finalizar temporada
  const handleConfirmFinalize = async () => {
    if (!currentYear) return;
    setSubmittingAction(true);
    setActionFeedback(null);
    try {
      const res = await finalizeSeasonRPC(currentYear, actionReason.trim());
      if (res.success) {
        setActionFeedback({
          type: 'success',
          message: `Temporada ${currentYear} finalizada com sucesso! O ranking oficial foi consolidado e as alterações estão travadas.`
        });
        setShowFinalizeModal(false);
        setActionReason('');
        await loadSeasons();
        await loadRanking(currentYear);
      } else {
        setActionFeedback({
          type: 'error',
          message: res.error || 'Erro ao finalizar temporada.'
        });
      }
    } catch (e: any) {
      setActionFeedback({
        type: 'error',
        message: e.message || 'Falha na finalização.'
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  // Handler para criar nova temporada
  const handleConfirmCreate = async () => {
    const yr = newSeasonYear.trim();
    if (!/^\d{4}$/.test(yr)) {
      setActionFeedback({
        type: 'error',
        message: 'Por favor, insira um ano válido com 4 dígitos (ex: 2027).'
      });
      return;
    }
    setSubmittingAction(true);
    setActionFeedback(null);
    try {
      const res = await createNewSeasonRPC(yr, newSeasonStartDate || undefined, newSeasonEndDate || undefined);
      if (res.success) {
        setActionFeedback({
          type: 'success',
          message: `Temporada ${yr} criada com sucesso e iniciada do zero!`
        });
        setShowCreateModal(false);
        setNewSeasonYear('');
        setNewSeasonStartDate('');
        setNewSeasonEndDate('');
        await loadSeasons();
        handleYearChange(yr);
      } else {
        setActionFeedback({
          type: 'error',
          message: res.error || 'Erro ao criar temporada.'
        });
      }
    } catch (e: any) {
      setActionFeedback({
        type: 'error',
        message: e.message || 'Falha ao criar nova temporada.'
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  // Handler para reabrir temporada
  const handleConfirmReopen = async () => {
    if (!currentYear) return;
    setSubmittingAction(true);
    setActionFeedback(null);
    try {
      const res = await reopenSeasonRPC(currentYear, actionReason.trim());
      if (res.success) {
        setActionFeedback({
          type: 'success',
          message: `Temporada ${currentYear} reaberta formalmente com status 'Em Andamento'.`
        });
        setShowReopenModal(false);
        setActionReason('');
        await loadSeasons();
        await loadRanking(currentYear);
      } else {
        setActionFeedback({
          type: 'error',
          message: res.error || 'Erro ao reabrir temporada.'
        });
      }
    } catch (e: any) {
      setActionFeedback({
        type: 'error',
        message: e.message || 'Falha na reabertura.'
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  if (!canViewSeasons) {
    return (
      <div className="tab-pane active fade-in" style={{ paddingBottom: '90px', backgroundColor: '#070708', minHeight: '100vh', color: '#fff' }}>
        <div style={{ padding: '24px 20px 16px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Trophy size={26} color="#7c3aed" fill="#7c3aed" />
            <h1 style={{ fontSize: '1.6rem', fontWeight: 900, margin: 0, letterSpacing: '-0.02em', background: 'linear-gradient(135deg, #ffffff, #c4b5fd)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Histórico & Temporadas
            </h1>
          </div>
        </div>
        <div style={{ padding: '40px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
          <div style={{
            width: '64px', height: '64px', borderRadius: '50%',
            backgroundColor: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px'
          }}>
            <Lock size={28} style={{ color: '#ef4444' }} />
          </div>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#fff', marginBottom: '8px' }}>
            Acesso Restrito
          </h3>
          <p style={{ fontSize: '0.85rem', color: '#94a3b8', maxWidth: '420px', lineHeight: 1.5, margin: 0 }}>
            Você não possui permissão para visualizar o histórico de temporadas e relatórios oficiais. Solicite a liberação da permissão <strong>Visualizar Temporadas e Histórico</strong> ao Administrador.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="tab-pane active fade-in" style={{ paddingBottom: '90px', backgroundColor: '#070708', minHeight: '100vh', color: '#fff' }}>
      
      {/* HEADER PRINCIPAL */}
      <div style={{ padding: '24px 20px 16px 20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Trophy size={26} color="#7c3aed" fill="#7c3aed" />
            <h1 style={{ fontSize: '1.6rem', fontWeight: 900, margin: 0, letterSpacing: '-0.02em', background: 'linear-gradient(135deg, #ffffff, #c4b5fd)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Histórico & Temporadas
            </h1>
          </div>
          <p style={{ color: '#94a3b8', fontSize: '0.85rem', margin: '4px 0 0 0' }}>
            Consulta oficial de rankings anuais consolidados, viradas de temporada e salvamento definitivo.
          </p>
        </div>

        {/* 1. ABAS "TEMPORADAS" E "PARTIDAS FINALIZADAS": GRID 2 COLUNAS 100% LARGURA */}
        <div
          className="w-full grid grid-cols-2 gap-3"
          style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}
        >
          <button
            type="button"
            onClick={() => setSubView('temporadas')}
            className="w-full h-11 sm:h-12 rounded-xl flex items-center justify-center gap-2 font-extrabold transition-all text-xs sm:text-sm cursor-pointer"
            style={{
              width: '100%',
              height: '46px',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              fontSize: '0.82rem',
              fontWeight: 800,
              cursor: 'pointer',
              border: subView === 'temporadas' ? '1.5px solid #7c3aed' : '1px solid rgba(255,255,255,0.08)',
              backgroundColor: subView === 'temporadas' ? '#7c3aed' : '#111114',
              color: subView === 'temporadas' ? '#ffffff' : '#94a3b8',
              boxShadow: subView === 'temporadas' ? '0 0 16px rgba(124, 58, 237, 0.4)' : 'none',
              transition: 'all 0.2s',
              boxSizing: 'border-box'
            }}
          >
            <Trophy size={16} />
            <span>Temporadas</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('partidas')}
            className="w-full h-11 sm:h-12 rounded-xl flex items-center justify-center gap-2 font-extrabold transition-all text-xs sm:text-sm cursor-pointer"
            style={{
              width: '100%',
              height: '46px',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              fontSize: '0.82rem',
              fontWeight: 800,
              cursor: 'pointer',
              border: subView === 'partidas' ? '1.5px solid #7c3aed' : '1px solid rgba(255,255,255,0.08)',
              backgroundColor: subView === 'partidas' ? '#7c3aed' : '#111114',
              color: subView === 'partidas' ? '#ffffff' : '#94a3b8',
              boxShadow: subView === 'partidas' ? '0 0 16px rgba(124, 58, 237, 0.4)' : 'none',
              transition: 'all 0.2s',
              boxSizing: 'border-box'
            }}
          >
            <FileText size={16} />
            <span>Partidas Finalizadas</span>
          </button>
        </div>

        {/* FEEDBACK DE AÇÃO */}
        {actionFeedback && (
          <div
            style={{
              padding: '12px 16px',
              borderRadius: '12px',
              backgroundColor: actionFeedback.type === 'success' ? 'rgba(0, 230, 118, 0.12)' : 'rgba(239, 68, 68, 0.12)',
              border: `1px solid ${actionFeedback.type === 'success' ? '#00e676' : '#ef4444'}`,
              color: actionFeedback.type === 'success' ? '#00e676' : '#ef4444',
              fontSize: '0.85rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px'
            }}
          >
            <span>{actionFeedback.message}</span>
            <button
              type="button"
              onClick={() => setActionFeedback(null)}
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 800 }}
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* SE FOR VISÃO DE PARTIDAS, RENDERIZA PARTIDAS HISTÓRICO */}
      {subView === 'partidas' ? (
        <div style={{ padding: '0 16px' }}>
          <Partidas mode="historico" userRole={userRole} can={can} selectedSeason={currentYear} />
        </div>
      ) : (
        /* VISÃO PRINCIPAL DE TEMPORADAS */
        <div style={{ padding: '0 20px', display: 'flex', flexDirection: 'column', gap: '22px' }}>
          
          {/* BARRA SUPERIOR DE CONTROLE: GRID 2x2 SIMÉTRICO */}
          <div
            className="w-full overflow-hidden p-3"
            style={{
              backgroundColor: '#111114',
              borderRadius: '16px',
              padding: '12px',
              border: '1px solid rgba(255,255,255,0.08)',
              boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
              width: '100%',
              overflow: 'hidden',
              boxSizing: 'border-box'
            }}
          >
            <div
              className="grid grid-cols-2 gap-2.5 w-full"
              style={{
                width: '100%',
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: '10px',
                boxSizing: 'border-box'
              }}
            >
              {/* 1. BLOCO SUPERIOR ESQUERDO: SELETOR DE TEMPORADA */}
              <div
                className="h-12 w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 flex items-center justify-center gap-1.5"
                style={{
                  height: '48px',
                  width: '100%',
                  borderRadius: '12px',
                  backgroundColor: '#18181b',
                  border: '1px solid #27272a',
                  padding: '0 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  boxSizing: 'border-box',
                  overflow: 'hidden'
                }}
              >
                <Calendar size={15} color="#a78bfa" style={{ flexShrink: 0 }} />
                <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', maxWidth: '100%' }}>
                  <select
                    value={currentYear}
                    onChange={(e) => handleYearChange(e.target.value)}
                    disabled={loadingSeasons}
                    aria-label="Selecionar ano da temporada"
                    style={{
                      appearance: 'none',
                      WebkitAppearance: 'none',
                      backgroundColor: 'transparent',
                      color: '#ffffff',
                      fontSize: '12px',
                      fontWeight: 800,
                      padding: '0 16px 0 2px',
                      border: 'none',
                      outline: 'none',
                      cursor: 'pointer',
                      lineHeight: 1.2
                    }}
                  >
                    {seasonsList.map(s => (
                      <option key={s.year} value={s.year} style={{ backgroundColor: '#18181b', color: '#fff' }}>
                        Temp {s.year}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={13}
                    color="#a78bfa"
                    style={{ position: 'absolute', right: '0px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                  />
                </div>
              </div>

              {/* 2. BLOCO SUPERIOR DIREITO: STATUS DA TEMPORADA */}
              <div
                className="h-12 w-full rounded-xl bg-emerald-950/40 border border-emerald-500/60 px-3 flex items-center justify-center gap-1.5"
                style={{
                  height: '48px',
                  width: '100%',
                  borderRadius: '12px',
                  padding: '0 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  backgroundColor: activeSeasonData.status === 'in_progress' ? 'rgba(6, 78, 59, 0.45)' : statusBadge.bg,
                  border: activeSeasonData.status === 'in_progress' ? '1px solid rgba(16, 185, 129, 0.6)' : statusBadge.border,
                  boxShadow: activeSeasonData.status === 'in_progress' ? '0 0 12px rgba(16, 185, 129, 0.25)' : statusBadge.glow,
                  boxSizing: 'border-box',
                  overflow: 'hidden'
                }}
              >
                <span
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    backgroundColor: activeSeasonData.status === 'in_progress' ? '#34d399' : statusBadge.color,
                    boxShadow: `0 0 6px ${activeSeasonData.status === 'in_progress' ? '#34d399' : statusBadge.color}`,
                    flexShrink: 0
                  }}
                />
                <span
                  className="text-[11px] sm:text-xs font-bold tracking-wide text-emerald-400 whitespace-nowrap"
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    color: activeSeasonData.status === 'in_progress' ? '#34d399' : statusBadge.color,
                    whiteSpace: 'nowrap'
                  }}
                >
                  {statusBadge.label}
                </span>
              </div>

              {/* 3. BLOCO INFERIOR ESQUERDO: FINALIZAR / REABRIR TEMPORADA */}
              {hasAnyAdminAction && showActionLeftBtn && (
                activeSeasonData.status !== 'finalized' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActionReason(`Encerramento oficial da temporada ${currentYear}`);
                      setShowFinalizeModal(true);
                    }}
                    className="h-12 w-full rounded-xl bg-amber-950/30 border border-amber-500/60 px-3 flex items-center justify-center gap-2 text-amber-400 cursor-pointer transition-all"
                    style={{
                      height: '48px',
                      width: '100%',
                      borderRadius: '12px',
                      backgroundColor: 'rgba(69, 26, 3, 0.4)',
                      border: '1px solid rgba(245, 158, 11, 0.6)',
                      padding: '0 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      color: '#fbbf24',
                      fontSize: '12px',
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                      boxShadow: '0 0 12px rgba(245, 158, 11, 0.18)',
                      transition: 'all 0.2s',
                      boxSizing: 'border-box',
                      overflow: 'hidden',
                      gridColumn: !showActionRightBtn ? 'span 2' : undefined
                    }}
                  >
                    <Lock size={16} className="w-4 h-4 shrink-0" style={{ flexShrink: 0 }} />
                    <span className="text-xs font-bold whitespace-nowrap" style={{ fontSize: '12px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      Finalizar
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActionReason(`Reabertura da temporada ${currentYear} para conferência`);
                      setShowReopenModal(true);
                    }}
                    className="h-12 w-full rounded-xl px-3 flex items-center justify-center gap-2 cursor-pointer transition-all"
                    style={{
                      height: '48px',
                      width: '100%',
                      borderRadius: '12px',
                      backgroundColor: 'rgba(0, 229, 255, 0.12)',
                      border: '1px solid rgba(0, 229, 255, 0.6)',
                      padding: '0 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      color: '#00e5ff',
                      fontSize: '12px',
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                      boxShadow: '0 0 12px rgba(0, 229, 255, 0.2)',
                      transition: 'all 0.2s',
                      boxSizing: 'border-box',
                      overflow: 'hidden',
                      gridColumn: !showActionRightBtn ? 'span 2' : undefined
                    }}
                  >
                    <Unlock size={16} className="w-4 h-4 shrink-0" style={{ flexShrink: 0 }} />
                    <span className="text-xs font-bold whitespace-nowrap" style={{ fontSize: '12px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      Reabrir
                    </span>
                  </button>
                )
              )}

              {/* 4. BLOCO INFERIOR DIREITO: + NOVA TEMPORADA */}
              {hasAnyAdminAction && showActionRightBtn && (
                <button
                  type="button"
                  onClick={() => {
                    const nextYr = (Number(currentYear) + 1).toString();
                    setNewSeasonYear(nextYr);
                    setNewSeasonStartDate(`${nextYr}-01-01`);
                    setShowCreateModal(true);
                  }}
                  className="h-12 w-full rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3 flex items-center justify-center gap-2 text-white cursor-pointer transition-all"
                  style={{
                    height: '48px',
                    width: '100%',
                    borderRadius: '12px',
                    backgroundColor: '#4f46e5',
                    border: '1px solid rgba(129, 140, 248, 0.5)',
                    padding: '0 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                    boxShadow: '0 4px 16px rgba(79, 70, 229, 0.4)',
                    transition: 'all 0.2s',
                    boxSizing: 'border-box',
                    overflow: 'hidden',
                    gridColumn: !showActionLeftBtn ? 'span 2' : undefined
                  }}
                >
                  <Plus size={16} strokeWidth={3} className="w-4 h-4 shrink-0" style={{ flexShrink: 0 }} />
                  <span className="text-xs font-bold whitespace-nowrap" style={{ fontSize: '12px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                    Nova Temp
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* 4 CARDS DE DESTAQUE DO ANO */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '16px' }}>
            
            {/* CARD 1: ARTILHEIRO */}
            <div
              style={{
                backgroundColor: '#111114',
                borderRadius: '16px',
                padding: '20px',
                border: '1px solid rgba(34, 197, 94, 0.25)',
                boxShadow: '0 6px 20px rgba(0,0,0,0.4)',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#22c55e', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Flame size={15} color="#22c55e" /> Artilheiro do Ano
                </span>
                <span style={{ fontSize: '0.72rem', backgroundColor: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', padding: '3px 8px', borderRadius: '8px', fontWeight: 800 }}>
                  GOLS
                </span>
              </div>
              {topScorer && topScorer.goals > 0 ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  {topScorer.player_photo ? (
                    <img src={topScorer.player_photo} alt={topScorer.player_name} style={{ width: 54, height: 54, borderRadius: '50%', objectFit: 'cover', border: '2.5px solid #22c55e' }} />
                  ) : (
                    <div style={{ width: 54, height: 54, borderRadius: '50%', backgroundColor: '#1c1c22', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2.5px solid #22c55e' }}>
                      <User size={26} color="#22c55e" />
                    </div>
                  )}
                  <div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 900, color: '#fff', margin: 0 }}>{topScorer.player_name}</h3>
                    <p style={{ margin: '2px 0 0 0', fontSize: '1.25rem', fontWeight: 900, color: '#22c55e' }}>
                      {topScorer.goals} <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#86efac' }}>gols</span>
                    </p>
                  </div>
                </div>
              ) : (
                <div style={{ color: '#64748b', fontSize: '0.85rem', fontStyle: 'italic', padding: '10px 0' }}>
                  Sem gols registrados nesta temporada.
                </div>
              )}
            </div>

            {/* CARD 2: LÍDER DE ASSISTÊNCIAS */}
            <div
              style={{
                backgroundColor: '#111114',
                borderRadius: '16px',
                padding: '20px',
                border: '1px solid rgba(59, 130, 246, 0.25)',
                boxShadow: '0 6px 20px rgba(0,0,0,0.4)',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#3b82f6', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Award size={15} color="#3b82f6" /> Líder de Assistências
                </span>
                <span style={{ fontSize: '0.72rem', backgroundColor: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', padding: '3px 8px', borderRadius: '8px', fontWeight: 800 }}>
                  PASSE
                </span>
              </div>
              {topAssist && topAssist.assists > 0 ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  {topAssist.player_photo ? (
                    <img src={topAssist.player_photo} alt={topAssist.player_name} style={{ width: 54, height: 54, borderRadius: '50%', objectFit: 'cover', border: '2.5px solid #3b82f6' }} />
                  ) : (
                    <div style={{ width: 54, height: 54, borderRadius: '50%', backgroundColor: '#1c1c22', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2.5px solid #3b82f6' }}>
                      <User size={26} color="#3b82f6" />
                    </div>
                  )}
                  <div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 900, color: '#fff', margin: 0 }}>{topAssist.player_name}</h3>
                    <p style={{ margin: '2px 0 0 0', fontSize: '1.25rem', fontWeight: 900, color: '#3b82f6' }}>
                      {topAssist.assists} <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#93c5fd' }}>passes</span>
                    </p>
                  </div>
                </div>
              ) : (
                <div style={{ color: '#64748b', fontSize: '0.85rem', fontStyle: 'italic', padding: '10px 0' }}>
                  Sem assistências registradas nesta temporada.
                </div>
              )}
            </div>

            {/* CARD 3: MAIOR CAMPEÃO */}
            <div
              style={{
                backgroundColor: '#111114',
                borderRadius: '16px',
                padding: '20px',
                border: '1px solid rgba(234, 179, 8, 0.25)',
                boxShadow: '0 6px 20px rgba(0,0,0,0.4)',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#eab308', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Crown size={15} color="#eab308" /> Maior Campeão
                </span>
                <span style={{ fontSize: '0.72rem', backgroundColor: 'rgba(234, 179, 8, 0.15)', color: '#eab308', padding: '3px 8px', borderRadius: '8px', fontWeight: 800 }}>
                  TÍTULOS
                </span>
              </div>
              {topChampion && topChampion.champion > 0 ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  {topChampion.player_photo ? (
                    <img src={topChampion.player_photo} alt={topChampion.player_name} style={{ width: 54, height: 54, borderRadius: '50%', objectFit: 'cover', border: '2.5px solid #eab308' }} />
                  ) : (
                    <div style={{ width: 54, height: 54, borderRadius: '50%', backgroundColor: '#1c1c22', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2.5px solid #eab308' }}>
                      <User size={26} color="#eab308" />
                    </div>
                  )}
                  <div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 900, color: '#fff', margin: 0 }}>{topChampion.player_name}</h3>
                    <p style={{ margin: '2px 0 0 0', fontSize: '1.25rem', fontWeight: 900, color: '#eab308' }}>
                      {topChampion.champion} <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fef08a' }}>títulos</span>
                    </p>
                  </div>
                </div>
              ) : (
                <div style={{ color: '#64748b', fontSize: '0.85rem', fontStyle: 'italic', padding: '10px 0' }}>
                  Sem títulos registrados nesta temporada.
                </div>
              )}
            </div>

            {/* CARD 4: RALABOSTA */}
            <div
              style={{
                backgroundColor: '#111114',
                borderRadius: '16px',
                padding: '20px',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                boxShadow: '0 6px 20px rgba(0,0,0,0.4)',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#ef4444', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Shield size={15} color="#ef4444" /> Ralabosta do Ano
                </span>
                <span style={{ fontSize: '0.72rem', backgroundColor: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', padding: '3px 8px', borderRadius: '8px', fontWeight: 800 }}>
                  LANTERNA
                </span>
              </div>
              {topRalabosta && topRalabosta.ralabosta > 0 ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  {topRalabosta.player_photo ? (
                    <img src={topRalabosta.player_photo} alt={topRalabosta.player_name} style={{ width: 54, height: 54, borderRadius: '50%', objectFit: 'cover', border: '2.5px solid #ef4444' }} />
                  ) : (
                    <div style={{ width: 54, height: 54, borderRadius: '50%', backgroundColor: '#1c1c22', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2.5px solid #ef4444' }}>
                      <User size={26} color="#ef4444" />
                    </div>
                  )}
                  <div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 900, color: '#fff', margin: 0 }}>{topRalabosta.player_name}</h3>
                    <p style={{ margin: '2px 0 0 0', fontSize: '1.25rem', fontWeight: 900, color: '#ef4444' }}>
                      {topRalabosta.ralabosta} <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fca5a5' }}>vezes</span>
                    </p>
                  </div>
                </div>
              ) : (
                <div style={{ color: '#64748b', fontSize: '0.85rem', fontStyle: 'italic', padding: '10px 0' }}>
                  Sem ralabostas nesta temporada.
                </div>
              )}
            </div>

          </div>

          {/* TABELA COMPLETA DO RANKING OFICIAL */}
          <div
            style={{
              backgroundColor: '#111114',
              borderRadius: '16px',
              border: '1px solid rgba(255,255,255,0.08)',
              overflow: 'hidden',
              boxShadow: '0 8px 30px rgba(0,0,0,0.5)'
            }}
          >
            {/* CABEÇALHO DA TABELA */}
            <div
              style={{
                padding: '18px 24px',
                borderBottom: '1px solid rgba(255,255,255,0.06)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px'
              }}
            >
              <div>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 900, margin: 0, color: '#fff', letterSpacing: '-0.01em' }}>
                  Classificação Oficial da Temporada {currentYear}
                </h2>
                <p style={{ fontSize: '0.78rem', color: '#94a3b8', margin: '2px 0 0 0' }}>
                  Pontuação consolidada: 3 pts por título, 1 pt por vice, 1 pt por gol e 1 pt por assistência.
                </p>
              </div>
              <span style={{ fontSize: '0.75rem', color: '#a78bfa', fontWeight: 700 }}>
                {ranking.length} jogadores cadastrados
              </span>
            </div>

            {/* CONTEÚDO DA TABELA */}
            {loadingRanking ? (
              <div style={{ padding: '60px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', color: '#94a3b8' }}>
                <Loader2 size={30} className="spinner" />
                <p style={{ fontSize: '0.85rem' }}>Carregando dados da temporada {currentYear}...</p>
              </div>
            ) : ranking.length === 0 ? (
              <div style={{ padding: '60px 20px', textAlign: 'center', color: '#64748b' }}>
                <Trophy size={40} color="#334155" style={{ margin: '0 auto 12px auto' }} />
                <p style={{ fontSize: '0.95rem', fontWeight: 700, color: '#94a3b8', margin: 0 }}>
                  Nenhuma partida finalizada na temporada {currentYear}.
                </p>
                <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '4px 0 0 0' }}>
                  As estatísticas e pontuações deste ano iniciarão zeradas quando as primeiras partidas forem realizadas.
                </p>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '700px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', backgroundColor: 'rgba(255,255,255,0.02)' }}>
                      <th style={{ padding: '12px 16px', fontSize: '0.72rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', width: '60px', textAlign: 'center' }}>#</th>
                      <th style={{ padding: '12px 16px', fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>Jogador</th>
                      <th style={{ padding: '12px 16px', fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', textAlign: 'center', width: '70px' }}>Jogos</th>
                      <th style={{ padding: '12px 16px', fontSize: '0.72rem', fontWeight: 800, color: '#22c55e', textTransform: 'uppercase', textAlign: 'center', width: '70px' }}>Gols</th>
                      <th style={{ padding: '12px 16px', fontSize: '0.72rem', fontWeight: 800, color: '#3b82f6', textTransform: 'uppercase', textAlign: 'center', width: '70px' }}>Assist.</th>
                      <th style={{ padding: '12px 16px', fontSize: '0.72rem', fontWeight: 800, color: '#eab308', textTransform: 'uppercase', textAlign: 'center', width: '70px' }}>Títulos</th>
                      <th style={{ padding: '12px 16px', fontSize: '0.72rem', fontWeight: 800, color: '#9ca3af', textTransform: 'uppercase', textAlign: 'center', width: '70px' }}>Vices</th>
                      <th style={{ padding: '12px 16px', fontSize: '0.72rem', fontWeight: 800, color: '#ef4444', textTransform: 'uppercase', textAlign: 'center', width: '70px' }}>Ralabosta</th>
                      <th style={{ padding: '12px 20px', fontSize: '0.75rem', fontWeight: 900, color: '#facc15', textTransform: 'uppercase', textAlign: 'center', width: '80px' }}>Pontos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranking.map((player, idx) => {
                      const pos = idx + 1;
                      const isPodium = pos <= 3;
                      const podiumColor = pos === 1 ? '#fbbf24' : pos === 2 ? '#9ca3af' : pos === 3 ? '#fb923c' : 'transparent';
                      
                      return (
                        <tr
                          key={player.player_id}
                          onClick={() => setSelectedPlayer(player)}
                          style={{
                            borderBottom: '1px solid rgba(255,255,255,0.04)',
                            backgroundColor: idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)',
                            cursor: 'pointer',
                            transition: 'background-color 0.2s'
                          }}
                        >
                          {/* POSIÇÃO */}
                          <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 900, fontSize: '0.9rem' }}>
                            {isPodium ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: '28px',
                                  height: '28px',
                                  borderRadius: '50%',
                                  backgroundColor: `rgba(${pos === 1 ? '251,191,36' : pos === 2 ? '156,163,175' : '251,146,60'}, 0.18)`,
                                  color: podiumColor,
                                  border: `1.5px solid ${podiumColor}`
                                }}
                              >
                                {pos}º
                              </span>
                            ) : (
                              <span style={{ color: '#64748b' }}>{pos}º</span>
                            )}
                          </td>

                          {/* JOGADOR */}
                          <td style={{ padding: '14px 16px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                              {player.player_photo ? (
                                <img
                                  src={player.player_photo}
                                  alt={player.player_name}
                                  style={{
                                    width: 38,
                                    height: 38,
                                    borderRadius: '50%',
                                    objectFit: 'cover',
                                    border: isPodium ? `2px solid ${podiumColor}` : '2px solid rgba(255,255,255,0.1)'
                                  }}
                                />
                              ) : (
                                <div
                                  style={{
                                    width: 38,
                                    height: 38,
                                    borderRadius: '50%',
                                    backgroundColor: '#1e1e24',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    border: isPodium ? `2px solid ${podiumColor}` : '2px solid rgba(255,255,255,0.1)'
                                  }}
                                >
                                  <User size={18} color="#94a3b8" />
                                </div>
                              )}
                              <span style={{ fontWeight: 800, fontSize: '0.92rem', color: '#fff' }}>
                                {player.player_name}
                              </span>
                            </div>
                          </td>

                          {/* JOGOS */}
                          <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 700, color: '#94a3b8' }}>
                            {player.games}
                          </td>

                          {/* GOLS */}
                          <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 800, color: '#22c55e' }}>
                            {player.goals}
                          </td>

                          {/* ASSISTÊNCIAS */}
                          <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 800, color: '#3b82f6' }}>
                            {player.assists}
                          </td>

                          {/* TÍTULOS */}
                          <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 800, color: '#eab308' }}>
                            {player.champion}
                          </td>

                          {/* VICES */}
                          <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 700, color: '#9ca3af' }}>
                            {player.vice}
                          </td>

                          {/* RALABOSTA */}
                          <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: 700, color: '#ef4444' }}>
                            {player.ralabosta}
                          </td>

                          {/* PONTOS */}
                          <td style={{ padding: '14px 20px', textAlign: 'center', fontWeight: 900, fontSize: '1.05rem', color: '#facc15' }}>
                            {player.points}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: FINALIZAR TEMPORADA */}
      {/* ===================================================================== */}
      {showFinalizeModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.85)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px'
          }}
          onClick={() => setShowFinalizeModal(false)}
        >
          <div
            style={{
              backgroundColor: '#121216',
              borderRadius: '18px',
              maxWidth: '480px',
              width: '100%',
              border: '1px solid rgba(234, 179, 8, 0.3)',
              boxShadow: '0 20px 40px rgba(0,0,0,0.8), 0 0 30px rgba(234, 179, 8, 0.15)',
              overflow: 'hidden'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: 44, height: 44, borderRadius: '50%', backgroundColor: 'rgba(234, 179, 8, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Lock size={22} color="#facc15" />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 900, margin: 0, color: '#fff' }}>
                    Finalizar Temporada {currentYear}
                  </h3>
                  <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: '#94a3b8' }}>
                    Encerramento oficial e travamento definitivo do ano.
                  </p>
                </div>
              </div>

              <div style={{ backgroundColor: 'rgba(234, 179, 8, 0.08)', borderRadius: '12px', padding: '14px', border: '1px solid rgba(234, 179, 8, 0.2)' }}>
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#fef08a', lineHeight: 1.4 }}>
                  ⚠️ <strong>Atenção:</strong> Ao finalizar a temporada, o ranking oficial de {currentYear} será selado. Nenhuma partida poderá ser adicionada ou alterada nesta temporada sem uma reabertura formal pelo administrador.
                </p>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#cbd5e1', marginBottom: '6px' }}>
                  Justificativa / Motivo do Encerramento:
                </label>
                <textarea
                  value={actionReason}
                  onChange={e => setActionReason(e.target.value)}
                  placeholder="Ex: Encerramento oficial da temporada 2026 do RDA após a última rodada."
                  rows={3}
                  style={{
                    width: '100%',
                    backgroundColor: '#18181f',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '10px',
                    padding: '10px',
                    color: '#fff',
                    fontSize: '0.85rem',
                    outline: 'none',
                    resize: 'none'
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
                <button
                  type="button"
                  onClick={() => setShowFinalizeModal(false)}
                  disabled={submittingAction}
                  style={{
                    padding: '10px 18px',
                    borderRadius: '10px',
                    backgroundColor: 'rgba(255,255,255,0.06)',
                    color: '#cbd5e1',
                    border: 'none',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmFinalize}
                  disabled={submittingAction}
                  style={{
                    padding: '10px 20px',
                    borderRadius: '10px',
                    background: 'linear-gradient(135deg, #eab308, #ca8a04)',
                    color: '#000',
                    border: 'none',
                    fontSize: '0.85rem',
                    fontWeight: 900,
                    cursor: submittingAction ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  {submittingAction && <Loader2 size={16} className="spinner" />}
                  Confirmar Encerramento
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: NOVA TEMPORADA */}
      {/* ===================================================================== */}
      {showCreateModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.85)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px'
          }}
          onClick={() => setShowCreateModal(false)}
        >
          <div
            style={{
              backgroundColor: '#121216',
              borderRadius: '18px',
              maxWidth: '460px',
              width: '100%',
              border: '1px solid rgba(124, 58, 237, 0.4)',
              boxShadow: '0 20px 40px rgba(0,0,0,0.8), 0 0 30px rgba(124, 58, 237, 0.2)',
              overflow: 'hidden'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: 44, height: 44, borderRadius: '50%', backgroundColor: 'rgba(124, 58, 237, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Plus size={24} color="#a78bfa" />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 900, margin: 0, color: '#fff' }}>
                    Iniciar Nova Temporada
                  </h3>
                  <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: '#94a3b8' }}>
                    Criação de um novo ano esportivo com dados zerados.
                  </p>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#cbd5e1', marginBottom: '6px' }}>
                  Ano da Nova Temporada:
                </label>
                <input
                  type="text"
                  maxLength={4}
                  value={newSeasonYear}
                  onChange={e => setNewSeasonYear(e.target.value.replace(/\D/g, ''))}
                  placeholder="Ex: 2027"
                  style={{
                    width: '100%',
                    backgroundColor: '#18181f',
                    border: '1.5px solid rgba(124, 58, 237, 0.3)',
                    borderRadius: '10px',
                    padding: '12px 14px',
                    color: '#fff',
                    fontSize: '1.1rem',
                    fontWeight: 800,
                    outline: 'none'
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', marginBottom: '4px' }}>
                    Início (Opcional):
                  </label>
                  <input
                    type="date"
                    value={newSeasonStartDate}
                    onChange={e => setNewSeasonStartDate(e.target.value)}
                    style={{
                      width: '100%',
                      backgroundColor: '#18181f',
                      border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: '8px',
                      padding: '8px 10px',
                      color: '#fff',
                      fontSize: '0.8rem'
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', marginBottom: '4px' }}>
                    Término (Opcional):
                  </label>
                  <input
                    type="date"
                    value={newSeasonEndDate}
                    onChange={e => setNewSeasonEndDate(e.target.value)}
                    style={{
                      width: '100%',
                      backgroundColor: '#18181f',
                      border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: '8px',
                      padding: '8px 10px',
                      color: '#fff',
                      fontSize: '0.8rem'
                    }}
                  />
                </div>
              </div>

              <div style={{ backgroundColor: 'rgba(124, 58, 237, 0.08)', borderRadius: '12px', padding: '12px', border: '1px solid rgba(124, 58, 237, 0.2)' }}>
                <p style={{ margin: 0, fontSize: '0.8rem', color: '#c4b5fd', lineHeight: 1.4 }}>
                  ✨ A nova temporada iniciará com status <strong>"Em Andamento"</strong> e as pontuações dos jogadores começarão totalmente zeradas, enquanto os anos anteriores permanecem intactos.
                </p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  disabled={submittingAction}
                  style={{
                    padding: '10px 18px',
                    borderRadius: '10px',
                    backgroundColor: 'rgba(255,255,255,0.06)',
                    color: '#cbd5e1',
                    border: 'none',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmCreate}
                  disabled={submittingAction || !newSeasonYear}
                  style={{
                    padding: '10px 20px',
                    borderRadius: '10px',
                    background: 'linear-gradient(135deg, #7c3aed, #4f46e5)',
                    color: '#fff',
                    border: 'none',
                    fontSize: '0.85rem',
                    fontWeight: 900,
                    cursor: submittingAction || !newSeasonYear ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 14px rgba(124, 58, 237, 0.4)'
                  }}
                >
                  {submittingAction && <Loader2 size={16} className="spinner" />}
                  Criar Temporada
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: REABRIR TEMPORADA */}
      {/* ===================================================================== */}
      {showReopenModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.85)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px'
          }}
          onClick={() => setShowReopenModal(false)}
        >
          <div
            style={{
              backgroundColor: '#121216',
              borderRadius: '18px',
              maxWidth: '460px',
              width: '100%',
              border: '1px solid rgba(0, 229, 255, 0.4)',
              boxShadow: '0 20px 40px rgba(0,0,0,0.8), 0 0 30px rgba(0, 229, 255, 0.15)',
              overflow: 'hidden'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: 44, height: 44, borderRadius: '50%', backgroundColor: 'rgba(0, 229, 255, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Unlock size={22} color="#00e5ff" />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 900, margin: 0, color: '#fff' }}>
                    Reabrir Temporada {currentYear}
                  </h3>
                  <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: '#94a3b8' }}>
                    Reabertura formal para ajustes pelo administrador.
                  </p>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#cbd5e1', marginBottom: '6px' }}>
                  Justificativa da Reabertura:
                </label>
                <textarea
                  value={actionReason}
                  onChange={e => setActionReason(e.target.value)}
                  placeholder="Ex: Correção de lançamento de súmula pelo administrador."
                  rows={3}
                  style={{
                    width: '100%',
                    backgroundColor: '#18181f',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '10px',
                    padding: '10px',
                    color: '#fff',
                    fontSize: '0.85rem',
                    outline: 'none',
                    resize: 'none'
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowReopenModal(false)}
                  disabled={submittingAction}
                  style={{
                    padding: '10px 18px',
                    borderRadius: '10px',
                    backgroundColor: 'rgba(255,255,255,0.06)',
                    color: '#cbd5e1',
                    border: 'none',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReopen}
                  disabled={submittingAction}
                  style={{
                    padding: '10px 20px',
                    borderRadius: '10px',
                    background: 'linear-gradient(135deg, #00e5ff, #0284c7)',
                    color: '#000',
                    border: 'none',
                    fontSize: '0.85rem',
                    fontWeight: 900,
                    cursor: submittingAction ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  {submittingAction && <Loader2 size={16} className="spinner" />}
                  Confirmar Reabertura
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: DETALHES DO JOGADOR NO ANO */}
      {/* ===================================================================== */}
      {selectedPlayer && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.85)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px'
          }}
          onClick={() => setSelectedPlayer(null)}
        >
          <div
            style={{
              backgroundColor: '#121216',
              borderRadius: '20px',
              maxWidth: '460px',
              width: '100%',
              border: '1px solid rgba(255,255,255,0.1)',
              boxShadow: '0 20px 40px rgba(0,0,0,0.8)',
              overflow: 'hidden'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                {selectedPlayer.player_photo ? (
                  <img
                    src={selectedPlayer.player_photo}
                    alt={selectedPlayer.player_name}
                    style={{ width: 68, height: 68, borderRadius: '50%', objectFit: 'cover', border: '3px solid #7c3aed' }}
                  />
                ) : (
                  <div style={{ width: 68, height: 68, borderRadius: '50%', backgroundColor: '#1c1c22', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '3px solid #7c3aed' }}>
                    <User size={34} color="#a78bfa" />
                  </div>
                )}
                <div>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 900, color: '#fff', margin: 0 }}>
                    {selectedPlayer.player_name}
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: '#a78bfa', fontWeight: 700 }}>
                    Temporada {currentYear}
                  </span>
                </div>
              </div>

              {/* GRID DE ESTATÍSTICAS */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                <div style={{ backgroundColor: '#18181f', padding: '12px', borderRadius: '12px', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>Jogos</span>
                  <p style={{ margin: '4px 0 0 0', fontSize: '1.2rem', fontWeight: 900, color: '#fff' }}>{selectedPlayer.games}</p>
                </div>
                <div style={{ backgroundColor: '#18181f', padding: '12px', borderRadius: '12px', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#22c55e', textTransform: 'uppercase' }}>Gols</span>
                  <p style={{ margin: '4px 0 0 0', fontSize: '1.2rem', fontWeight: 900, color: '#22c55e' }}>{selectedPlayer.goals}</p>
                </div>
                <div style={{ backgroundColor: '#18181f', padding: '12px', borderRadius: '12px', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#3b82f6', textTransform: 'uppercase' }}>Assistências</span>
                  <p style={{ margin: '4px 0 0 0', fontSize: '1.2rem', fontWeight: 900, color: '#3b82f6' }}>{selectedPlayer.assists}</p>
                </div>
                <div style={{ backgroundColor: '#18181f', padding: '12px', borderRadius: '12px', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#eab308', textTransform: 'uppercase' }}>Títulos</span>
                  <p style={{ margin: '4px 0 0 0', fontSize: '1.2rem', fontWeight: 900, color: '#eab308' }}>{selectedPlayer.champion}</p>
                </div>
                <div style={{ backgroundColor: '#18181f', padding: '12px', borderRadius: '12px', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase' }}>Vices</span>
                  <p style={{ margin: '4px 0 0 0', fontSize: '1.2rem', fontWeight: 900, color: '#9ca3af' }}>{selectedPlayer.vice}</p>
                </div>
                <div style={{ backgroundColor: '#18181f', padding: '12px', borderRadius: '12px', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#ef4444', textTransform: 'uppercase' }}>Ralabosta</span>
                  <p style={{ margin: '4px 0 0 0', fontSize: '1.2rem', fontWeight: 900, color: '#ef4444' }}>{selectedPlayer.ralabosta}</p>
                </div>
              </div>

              {/* TOTAL DE PONTOS */}
              <div style={{ backgroundColor: 'rgba(250, 204, 21, 0.1)', border: '1px solid rgba(250, 204, 21, 0.3)', borderRadius: '12px', padding: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#facc15' }}>Pontuação Total Oficial</span>
                <span style={{ fontSize: '1.5rem', fontWeight: 900, color: '#facc15' }}>{selectedPlayer.points} pts</span>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPlayer(null)}
                style={{
                  width: '100%',
                  padding: '12px',
                  borderRadius: '12px',
                  backgroundColor: 'rgba(255,255,255,0.06)',
                  color: '#fff',
                  border: 'none',
                  fontSize: '0.85rem',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
