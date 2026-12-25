import { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { invalidateCache } from '../services/dataCache';
import { solveDraw, validateAllTeamsTactical, evaluateTeamTacticalFormation } from '../services/sorteioService';
import { AvisoJogadoresJuntos, TeamShield } from './AvisoJogadoresJuntos';
import { CampinhoTatico } from './CampinhoTatico';
import { getMatchYear, getAvailableSeasons } from '../utils/seasonUtils';
import { fetchActiveSeason } from '../services/seasonService';
import { subscribeRealtimeSync } from '../services/realtimeSync';
import { 
  Calendar, 
  MapPin, 
  Search, 
  User, 
  Check, 
  Users, 
  AlertCircle, 
  AlertTriangle,
  ChevronRight,
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  TrendingUp,
  Shuffle,
  RotateCcw,
  MoreVertical,
  Plus,
  CheckCircle2,
  Trophy,
  Shield,
  Trash2
} from 'lucide-react';

interface Player {
  id: string;
  name: string;
  birth_date: string | null;
  position: string | null;
  category: 'Mensalista' | 'Diarista';
  fee: number | null;
  photo_url: string | null;
  is_active: boolean;
  shirt_number?: number | null;
}

interface MatchPlayer {
  id: string;
  match_id: string;
  player_id: string;
  team: 'brasil' | 'portugal' | 'japao' | 'uruguai' | null;
  category_at_match: 'Mensalista' | 'Diarista';
  daily_fee_at_match: number;
  payment_status?: "paid" | "pending" | "unknown" | null;
  paid_at?: string | null;
  shirt_number?: number | null;
  player: {
    name: string;
    photo_url: string | null;
    position: string | null;
  };
}

interface PlayerStat {
  id: string;
  match_id: string;
  player_id: string;
  goals: number;
  assists: number;
  yellow_cards: number;
  blue_cards: number;
  red_cards: number;
  is_ralabosta: boolean;
}

interface Match {
  id: string;
  match_date: string;
  match_time: string;
  location: string;
  status: 'in_progress' | 'finished';
  source?: string | null;
  daily_total: number;
  champion_team?: string | null;
  runner_up_team?: string | null;
  third_place_team?: string | null;
  fourth_place_team?: string | null;
  team_count?: number;
  players_per_team?: number;
  finished_at?: string | null;
  created_at: string;
  match_players?: MatchPlayer[];
  match_player_stats?: PlayerStat[];
}

interface PartidasProps {
  mode?: 'partidas' | 'historico';
  userRole: 'admin' | 'assistant' | 'visitor' | 'treasurer';
  can: (action: any) => boolean;
  selectedSeason?: string;
  onOpenTabela?: () => void;
  onOpenTemporadas?: () => void;
}

const WHATSAPP_TEAMS: Array<{
  code: 'brasil' | 'portugal' | 'japao' | 'uruguai';
  name: string;
  emoji: string;
  defaultShirts: number[];
}> = [
  { code: 'brasil', name: 'BRASIL', emoji: '🇧🇷', defaultShirts: [22, 23, 25, 26, 27, 28] },
  { code: 'portugal', name: 'PORTUGAL', emoji: '🇵🇹', defaultShirts: [15, 16, 17, 18, 19, 20] },
  { code: 'japao', name: 'JAPÃO', emoji: '🇯🇵', defaultShirts: [8, 9, 10, 11, 13, 14] },
  { code: 'uruguai', name: 'URUGUAI', emoji: '🇺🇾', defaultShirts: [31, 32, 33, 34, 35, 36] }
];

export function formatMatchLineupForWhatsApp(match: Match, organizationName = 'RDA'): string {
  const formatLabel = match.players_per_team
    ? (match.players_per_team === 6 ? 'FUT 7' : `FUT ${match.players_per_team}`)
    : 'FUT 7';
  const seasonYear = getMatchYear(match.match_date) || String(new Date().getFullYear());
  const formattedDate = match.match_date ? match.match_date.split('-').reverse().join('/') : '';
  const formattedTime = match.match_time ? match.match_time.slice(0, 5) : '';
  const locationName = (match.location || '').split('|')[0].trim() || 'Local a definir';

  const allMatchPlayers = match.match_players || [];
  const totalAthletes = allMatchPlayers.length;
  const totalMensalistas = allMatchPlayers.filter(mp => mp.category_at_match === 'Mensalista').length;
  const totalDiaristas = allMatchPlayers.filter(mp => mp.category_at_match === 'Diarista').length;
  const totalGoleiros = allMatchPlayers.filter(
    mp => (mp.player?.position || '').trim().toLowerCase() === 'goleiro'
  ).length;

  const countParts = [`${totalMensalistas} Mensalistas`, `${totalDiaristas} Diaristas`];
  if (totalGoleiros > 0) {
    countParts.push(`${totalGoleiros} Goleiros`);
  }

  const headerLines = [
    `⚽ *ESCALAÇÃO OFICIAL — ${organizationName}*`,
    `🏆 ${formatLabel} • Temporada ${seasonYear}`,
    `📅 ${formattedDate} às ${formattedTime}`,
    `📍 ${locationName}`,
    `👥 ${totalAthletes} atletas (${countParts.join(' • ')})`
  ];

  const teamBlocks: string[] = [];

  for (const team of WHATSAPP_TEAMS) {
    const teamPlayers = allMatchPlayers.filter(mp => mp.team === team.code);
    if (teamPlayers.length === 0) continue;

    const usedShirts = new Set<number>();
    teamPlayers.forEach(mp => {
      if (mp.shirt_number != null) usedShirts.add(mp.shirt_number);
    });
    const fallbackShirts = team.defaultShirts.filter(n => !usedShirts.has(n));
    let fallbackIdx = 0;

    const playerLines = teamPlayers.map(mp => {
      const resolvedShirt =
        mp.shirt_number != null
          ? mp.shirt_number
          : (fallbackIdx < fallbackShirts.length ? fallbackShirts[fallbackIdx++] : null);
      const shirtStr = resolvedShirt != null ? String(resolvedShirt).padStart(2, '0') : '--';
      const playerName = mp.player?.name || 'Jogador';
      const diaristaSuffix = mp.category_at_match === 'Diarista' ? ' (Diarista)' : '';
      return `👕 *${shirtStr}* - ${playerName}${diaristaSuffix}`;
    });

    teamBlocks.push(`${team.emoji} *${team.name}*\n${playerLines.join('\n')}`);
  }

  return [headerLines.join('\n'), ...teamBlocks].join('\n\n');
}

export default function Partidas({ mode = 'partidas', userRole, can, selectedSeason, onOpenTabela, onOpenTemporadas }: PartidasProps) {
  const [seasonFilter, setSeasonFilter] = useState<string>(() => selectedSeason || 'all');
  const [hasActiveSeason, setHasActiveSeason] = useState<boolean>(true);
  const [checkingActiveSeason, setCheckingActiveSeason] = useState<boolean>(true);

  useEffect(() => {
    if (selectedSeason) {
      setSeasonFilter(selectedSeason);
    }
  }, [selectedSeason]);

  const getTodayDateString = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  // View state: 'list' (History) | 'create' (Wizard) | 'edit' (Editing details) | 'stats' (Launching stats)
  const [view, setView] = useState<'list' | 'create' | 'edit' | 'stats'>('list');
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);

  // Wizard Step state: 'config' (Setup & Selection) | 'teams' (Teams Distribution)
  const [step, setStep] = useState<'config' | 'teams'>('config');

  // New State: Number of teams for the draw
  const [numberOfTeams, setNumberOfTeams] = useState<2 | 3 | 4>(4);

  // Database lists
  const [players, setPlayers] = useState<Player[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [lastChampionInfo, setLastChampionInfo] = useState<{ team: string, playerIds: Set<string>, playerShirts: Map<string, number> } | null>(null);
  const [defaultDailyFee, setDefaultDailyFee] = useState(20);

  const availableSeasons = useMemo(() => {
    return getAvailableSeasons(matches);
  }, [matches]);

  const displayedMatches = useMemo(() => {
    if (seasonFilter === 'all') return matches;
    return matches.filter(m => getMatchYear(m.match_date) === seasonFilter);
  }, [matches, seasonFilter]);
  
  // Loading & feedback states
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showSuccessMessage, setShowSuccessMessage] = useState(false);

  // WhatsApp copy feedback states
  const [copiedMatchId, setCopiedMatchId] = useState<string | null>(null);
  const [whatsappToast, setWhatsappToast] = useState<string | null>(null);
  const copyFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Mensagem temporária pós-escalação (4 segundos)
  const [showDrawRepeatNotice, setShowDrawRepeatNotice] = useState(false);
  const drawRepeatNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hideDrawRepeatNotice = () => {
    if (drawRepeatNoticeTimerRef.current) {
      clearTimeout(drawRepeatNoticeTimerRef.current);
      drawRepeatNoticeTimerRef.current = null;
    }
    setShowDrawRepeatNotice(false);
  };

  const triggerDrawRepeatNotice = () => {
    setShowDrawRepeatNotice(true);
    if (drawRepeatNoticeTimerRef.current) {
      clearTimeout(drawRepeatNoticeTimerRef.current);
    }
    drawRepeatNoticeTimerRef.current = setTimeout(() => {
      setShowDrawRepeatNotice(false);
      drawRepeatNoticeTimerRef.current = null;
    }, 4000);
  };

  useEffect(() => {
    return () => {
      if (copyFeedbackTimerRef.current) {
        clearTimeout(copyFeedbackTimerRef.current);
      }
      if (drawRepeatNoticeTimerRef.current) {
        clearTimeout(drawRepeatNoticeTimerRef.current);
      }
    };
  }, []);

  const handleCopyMatchForWhatsApp = async (match: Match) => {
    const formattedText = formatMatchLineupForWhatsApp(match, 'RDA');
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(formattedText);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = formattedText;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }

      setCopiedMatchId(match.id);
      setWhatsappToast('Escalação copiada! Cole no grupo do WhatsApp.');

      if (copyFeedbackTimerRef.current) {
        clearTimeout(copyFeedbackTimerRef.current);
      }
      copyFeedbackTimerRef.current = setTimeout(() => {
        setCopiedMatchId(null);
        setWhatsappToast(null);
      }, 3000);
    } catch (err) {
      console.error('Erro ao copiar escalação para WhatsApp:', err);
      setWhatsappToast('Não foi possível copiar automaticamente. Tente novamente.');
      if (copyFeedbackTimerRef.current) {
        clearTimeout(copyFeedbackTimerRef.current);
      }
      copyFeedbackTimerRef.current = setTimeout(() => {
        setWhatsappToast(null);
      }, 3000);
    }
  };

  // Expanded match IDs in history list
  const [expandedMatchIds, setExpandedMatchIds] = useState<Set<string>>(new Set());

  // Form fields (defaults: current date, 10:30, empty until loaded)
  const [matchDate, setMatchDate] = useState(getTodayDateString());
  const [matchTime, setMatchTime] = useState('10:30');
  const [matchLocation, setMatchLocation] = useState('');
  
  // Selection & Search states
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');

  // Teams States
  const [availablePlayers, setAvailablePlayers] = useState<Player[]>([]);
  const [teamBrasil, setTeamBrasil] = useState<Player[]>([]);
  const [teamPortugal, setTeamPortugal] = useState<Player[]>([]);
  const [teamJapao, setTeamJapao] = useState<Player[]>([]);
  const [teamUruguai, setTeamUruguai] = useState<Player[]>([]);
  const [unlockedChampionPlayerIds, setUnlockedChampionPlayerIds] = useState<Set<string>>(new Set());

  const teamsWithShirts = useMemo(() => {
    const SHIRT_NUMBERS: Record<string, number[]> = {
      brasil: [22, 23, 25, 26, 27, 28],
      uruguai: [31, 32, 33, 34, 35, 36],
      portugal: [15, 16, 17, 18, 19, 20],
      japao: [8, 9, 10, 11, 13, 14],
    };

    const getTeamWithShirts = (teamStr: string, list: Player[]) => {
      // 1. DEDUPLICAÇÃO ESTRITA POR ID: Impede que qualquer jogador apareça duas vezes no mesmo time
      const uniqueList: Player[] = [];
      const seenIds = new Set<string>();
      for (const p of list) {
        if (!seenIds.has(p.id)) {
          seenIds.add(p.id);
          uniqueList.push(p);
        }
      }

      const shirts = SHIRT_NUMBERS[teamStr] || [];
      const champTeamStr = lastChampionInfo?.team;
      const champPlayerShirts = lastChampionInfo?.playerShirts || new Map<string, number>();

      const usedShirts = new Set<number>();
      const mapped = uniqueList.map(p => {
        if (champTeamStr === teamStr && champPlayerShirts.has(p.id) && !unlockedChampionPlayerIds.has(p.id)) {
          const shirt = champPlayerShirts.get(p.id)!;
          usedShirts.add(shirt);
          return { ...p, shirt_number: shirt };
        }
        if (p.shirt_number != null && shirts.includes(p.shirt_number) && !usedShirts.has(p.shirt_number)) {
          usedShirts.add(p.shirt_number);
          return { ...p, shirt_number: p.shirt_number };
        }
        return { ...p, shirt_number: null };
      });

      const availableShirts = shirts.filter(s => !usedShirts.has(s)).sort((a, b) => a - b);
      let shirtIdx = 0;
      
      return mapped.map(p => {
        if (p.shirt_number !== null) return p;
        if (shirtIdx < availableShirts.length) {
          return { ...p, shirt_number: availableShirts[shirtIdx++] };
        }
        return p;
      });
    };

    return {
      brasil: getTeamWithShirts('brasil', teamBrasil),
      portugal: getTeamWithShirts('portugal', teamPortugal),
      japao: getTeamWithShirts('japao', teamJapao),
      uruguai: getTeamWithShirts('uruguai', teamUruguai),
    };
  }, [teamBrasil, teamPortugal, teamJapao, teamUruguai, lastChampionInfo, unlockedChampionPlayerIds]);

  // Manual Draw selection state
  const [selectedPlayerForDraw, setSelectedPlayerForDraw] = useState<Player | null>(null);
  
  // Team menu active popover state
  const [activeTeamMenu, setActiveTeamMenu] = useState<{ playerId: string; teamName: string } | null>(null);
  const [teamViewModes, setTeamViewModes] = useState<Record<string, 'campinho' | 'lista'>>({});
  const [failedListPhotoKeys, setFailedListPhotoKeys] = useState<Set<string>>(() => new Set());
  const [drawHistoryMap, setDrawHistoryMap] = useState<Map<string, string[]>>(new Map());
  const [lastTeamMap, setLastTeamMap] = useState<Map<string, string>>(new Map());
  const [lastDrawQueryTimeMs, setLastDrawQueryTimeMs] = useState<number>(0);
  const [paymentUpdatingId, setPaymentUpdatingId] = useState<string | null>(null);

  // Stats view states
  const [activeMatchForStats, setActiveMatchForStats] = useState<Match | null>(null);
  const [localStats, setLocalStats] = useState<{ [playerId: string]: { goals: number; assists: number; yellow: number; blue: number; red: number } }>({});
  const [championTeam, setChampionTeam] = useState<string>('');
  const [runnerUpTeam, setRunnerUpTeam] = useState<string>('');
  const [thirdPlaceTeam, setThirdPlaceTeam] = useState<string>('');
  const [fourthPlaceTeam, setFourthPlaceTeam] = useState<string>('');
  const [expandedTeamsStats, setExpandedTeamsStats] = useState<{ [teamCode: string]: boolean }>({
    brasil: false,
    portugal: false,
    japao: false,
    uruguai: false
  });
  
  // Custom Dropdown states
  const [activeClassSelect, setActiveClassSelect] = useState<'champion' | 'runnerUp' | 'third' | 'fourth' | null>(null);

  // Confirmation state for finalization
  const [showFinalizeConfirm, setShowFinalizeConfirm] = useState(false);

  // Verificar se existe temporada ativa no banco
  const verifyActiveSeason = async (): Promise<boolean> => {
    try {
      const activeSeason = await fetchActiveSeason();
      const isActive = Boolean(activeSeason);
      setHasActiveSeason(isActive);
      return isActive;
    } catch (err) {
      console.warn('Erro ao verificar temporada ativa:', err);
      setHasActiveSeason(false);
      return false;
    } finally {
      setCheckingActiveSeason(false);
    }
  };

  useEffect(() => {
    const handleSeasonStatusChanged = () => {
      verifyActiveSeason();
    };
    window.addEventListener('rda_season_status_changed', handleSeasonStatusChanged);
    const unsubscribeSync = subscribeRealtimeSync(
      ['matches', 'match_players', 'match_player_stats', 'players', 'seasons', 'settings'],
      (event) => {
        if (event.table === 'seasons' || event.table === '*') {
          verifyActiveSeason();
        }
        if (view === 'list') {
          fetchMatchesList().catch((err) => {
            console.warn('Erro ao sincronizar partidas em tempo real:', err);
          });
        }
      }
    );
    return () => {
      window.removeEventListener('rda_season_status_changed', handleSeasonStatusChanged);
      unsubscribeSync();
    };
  }, [view, mode]);

  // Fetch players, settings, and matches from Supabase
  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      try {
        setLoading(true);
        // 0. Verificar temporada ativa
        await verifyActiveSeason();
        if (!isMounted) return;

        // 1. Load players
        const { data: playersData, error: fetchError } = await supabase
          .from('players')
          .select('*')
          .eq('is_active', true)
          .order('name', { ascending: true });

        if (!isMounted) return;
        if (fetchError) throw fetchError;

        const mappedPlayers = (playersData || []).map((p: Player) => ({
          ...p,
          category: ((p.category as string) === 'mensalista' || p.category === 'Mensalista') ? 'Mensalista' as const : 'Diarista' as const
        }));
        setPlayers(mappedPlayers);

        // 2. Load settings
        const { data: settingsData, error: settingsError } = await supabase
          .from('settings')
          .select('daily_fee, default_location')
          .eq('id', 'default')
          .single();

        if (!isMounted) return;
        if (settingsError) {
          console.warn('Erro ao carregar configurações, usando padrões:', settingsError.message);
          setDefaultDailyFee(20);
          setMatchLocation('Arena Ouro Preto');
        } else if (settingsData) {
          setDefaultDailyFee(Number(settingsData.daily_fee));
          setMatchLocation(settingsData.default_location || 'Arena Ouro Preto');
        }

        // 3. Load matches with players
        await fetchMatchesList();

      } catch (err: any) {
        if (!isMounted) return;
        console.error('Erro ao carregar dados iniciais:', err);
        setError('Não foi possível carregar as partidas.');
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, [mode]);

  // Fetch matches helper
  const fetchMatchesList = async () => {
    let query = supabase
      .from('matches')
      .select(`
        *,
        match_players (
          *,
          player:players (
            name,
            photo_url,
            position
          )
        ),
        match_player_stats (
          *
        )
      `);

    if (mode === 'partidas') {
      query = query.eq('status', 'in_progress');
    } else {
      query = query.eq('status', 'finished');
    }

    const { data: matchesData, error: matchesError } = await query
      .order('match_date', { ascending: false })
      .order('match_time', { ascending: false });

    if (matchesError) {
      if (matchesError.code === 'PGRST116' || matchesError.message.includes('matches')) {
        console.warn('Tabela matches não encontrada.');
        setMatches([]);
      } else {
        throw matchesError;
      }
    } else {
      setMatches(matchesData || []);
    }
  };

  // Toggle Diarista Payment Status (History)
  const handleToggleDiaristaPayment = async (playerId: string, matchId: string, _currentStatus: string, newStatus: string) => {
    if (!can('edit_match')) {
      alert('Você não tem permissão para alterar o financeiro.');
      return;
    }
    setPaymentUpdatingId(playerId);
    try {
      const isPaid = newStatus === 'paid';
      const paidAt = isPaid ? new Date().toISOString() : null;

      const { error: updateError } = await supabase
        .from('match_players')
        .update({
          payment_status: newStatus,
          paid_at: paidAt
        })
        .eq('match_id', matchId)
        .eq('player_id', playerId);

      if (updateError) throw updateError;

      const updatedMatches = [...matches];
      const matchIndex = updatedMatches.findIndex(m => m.id === matchId);
      if (matchIndex >= 0) {
        const mpIndex = updatedMatches[matchIndex].match_players?.findIndex(mp => mp.player_id === playerId);
        if (mpIndex !== undefined && mpIndex >= 0) {
          updatedMatches[matchIndex].match_players![mpIndex].payment_status = newStatus as 'paid' | 'pending' | 'unknown';
          updatedMatches[matchIndex].match_players![mpIndex].paid_at = paidAt;
        }
      }
      setMatches(updatedMatches);
      
      if (activeMatchForStats && activeMatchForStats.id === matchId) {
        const newStats = { ...activeMatchForStats };
        const mpIndex = newStats.match_players?.findIndex(mp => mp.player_id === playerId);
        if (mpIndex !== undefined && mpIndex >= 0) {
           newStats.match_players![mpIndex].payment_status = newStatus as 'paid' | 'pending' | 'unknown';
           newStats.match_players![mpIndex].paid_at = paidAt;
        }
        setActiveMatchForStats(newStats);
      }
    } catch (err: any) {
      console.error('Erro ao atualizar pagamento:', err);
      alert('Erro ao atualizar pagamento.');
    } finally {
      setPaymentUpdatingId(null);
    }
  };

  // Delete match
  const handleDeleteMatch = async (matchId: string) => {
    if (!can('edit_match')) {
      alert('Você não tem permissão para excluir partidas.');
      return;
    }
    if (!confirm('Tem certeza que deseja excluir esta partida? Isso também removerá as estatísticas associadas a ela.')) return;
    try {
      setLoading(true);
      // Delete child records first
      await supabase.from('match_player_stats').delete().eq('match_id', matchId);
      await supabase.from('match_players').delete().eq('match_id', matchId);
      
      const { error } = await supabase.from('matches').delete().eq('id', matchId);
      if (error) throw error;
      
      invalidateCache('matches');
      await fetchMatchesList(); // Reload list
    } catch (err: any) {
      console.error('Erro ao excluir partida:', err);
      alert(`Erro ao excluir partida: ${err.message || JSON.stringify(err)}`);
    } finally {
      setLoading(false);
    }
  };

  // Close menus on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (activeTeamMenu) {
        if (!target.closest('.team-menu-trigger') && !target.closest('.team-dropdown-menu')) {
          setActiveTeamMenu(null);
        }
      }
      if (activeClassSelect) {
        if (!target.closest('.class-dropdown-trigger') && !target.closest('.class-dropdown-menu')) {
          setActiveClassSelect(null);
        }
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [activeTeamMenu, activeClassSelect]);

  // Filter players based on search query
  const filteredPlayers = players.filter(player => 
    player.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Toggle single player selection
  const togglePlayerSelection = (playerId: string) => {
    setSelectedPlayerIds(prev => {
      const next = new Set(prev);
      if (next.has(playerId)) {
        next.delete(playerId);
      } else {
        next.add(playerId);
      }
      return next;
    });
    setValidationError(null);
  };

  // Toggle select all
  const isAllSelected = filteredPlayers.length > 0 && filteredPlayers.every(p => selectedPlayerIds.has(p.id));
  const isSomeSelected = filteredPlayers.length > 0 && filteredPlayers.some(p => selectedPlayerIds.has(p.id)) && !isAllSelected;

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedPlayerIds(prev => {
        const next = new Set(prev);
        filteredPlayers.forEach(p => next.delete(p.id));
        return next;
      });
    } else {
      setSelectedPlayerIds(prev => {
        const next = new Set(prev);
        filteredPlayers.forEach(p => next.add(p.id));
        return next;
      });
    }
  };

  // Calculations
  const selectedPlayers = players.filter(p => selectedPlayerIds.has(p.id));
  const totalSelected = selectedPlayers.length;
  const totalMensalistas = selectedPlayers.filter(p => p.category === 'Mensalista').length;
  const totalDiaristas = selectedPlayers.filter(p => p.category === 'Diarista').length;

  // Sum only diaristas' fees using EXCLUSIVELY defaultDailyFee in cents
  const defaultDailyFeeInCents = Math.round(defaultDailyFee * 100);
  const totalEstimatedFees = (totalDiaristas * defaultDailyFeeInCents) / 100;

  // Active Teams Logic
  const getActiveTeams = () => {
    const champTeamStr = lastChampionInfo?.team || null;
    const defaultOrder = ['brasil', 'portugal', 'japao', 'uruguai'];
    const active = defaultOrder.slice(0, numberOfTeams);
    if (champTeamStr && !active.includes(champTeamStr)) {
      active[active.length - 1] = champTeamStr;
    }
    return active;
  };

  // Consulta desacoplada e robusta exclusivamente da última partida finalizada e campeão
  const fetchDrawHistoryAndChampion = async (excludeMatchId?: string) => {
    const startTime = performance.now();
    const drawHistory = new Map<string, string[]>();
    const lastTeamMap = new Map<string, string>();
    let champTeamStr: string | null = null;
    let champPlayerIds = new Set<string>();
    let champPlayerShirts = new Map<string, number>();

    try {
      let query = supabase
        .from('matches')
        .select(`
          id, match_date, match_time, champion_team,
          match_players ( player_id, team, shirt_number )
        `)
        .eq('status', 'finished')
        .order('match_date', { ascending: false })
        .order('match_time', { ascending: false })
        .order('id', { ascending: false })
        .limit(1);

      if (excludeMatchId) {
        query = query.neq('id', excludeMatchId);
      }

      const { data: recentMatchesData, error: matchesError } = await query;

      if (!matchesError && recentMatchesData && recentMatchesData.length > 0) {
        const lastMatch = recentMatchesData[0];
        if (lastMatch.champion_team) {
          champTeamStr = lastMatch.champion_team;
          const champPlayers = (lastMatch.match_players || []).filter(mp => mp.team === champTeamStr);
          champPlayerIds = new Set(champPlayers.map(p => p.player_id));
          champPlayers.forEach(p => {
            if (p.shirt_number) {
              champPlayerShirts.set(p.player_id, p.shirt_number);
            }
          });
        }

        // Mapeia os times exclusivamente da última partida finalizada
        (lastMatch.match_players || []).forEach(mp => {
          if (mp.player_id && mp.team) {
            lastTeamMap.set(mp.player_id, mp.team);
            const currentHist = drawHistory.get(mp.player_id) || [];
            currentHist.push(mp.team);
            drawHistory.set(mp.player_id, currentHist);
          }
        });
      }
    } catch (err) {
      console.error("Erro ao buscar histórico de sorteios da última partida:", err);
    }

    const queryTimeMs = Math.round((performance.now() - startTime) * 100) / 100;
    const championInfo = champTeamStr ? { team: champTeamStr, playerIds: champPlayerIds, playerShirts: champPlayerShirts } : null;
    return { drawHistory, lastTeamMap, championInfo, queryTimeMs };
  };

  // Transition from Selection (config) to Teams
  const handleContinueToTeams = async () => {
    if (!matchDate) {
      setValidationError('Por favor, informe a data da partida.');
      return;
    }
    if (!matchTime) {
      setValidationError('Por favor, informe o horário da partida.');
      return;
    }
    if (!matchLocation.trim()) {
      setValidationError('Por favor, informe o local da partida.');
      return;
    }
    if (totalSelected === 0) {
      setValidationError('Por favor, selecione pelo menos 1 jogador para participar.');
      return;
    }

    setValidationError(null);
    setSaving(true);
    
    const { drawHistory, lastTeamMap: fetchedLastTeamMap, championInfo, queryTimeMs } = await fetchDrawHistoryAndChampion(editingMatchId || undefined);

    setDrawHistoryMap(drawHistory);
    setLastTeamMap(fetchedLastTeamMap);
    setLastChampionInfo(championInfo);
    setLastDrawQueryTimeMs(queryTimeMs);

    const champTeamStr = championInfo?.team || null;
    const champPlayerIds = championInfo?.playerIds || new Set<string>();

    const defaultOrder = ['brasil', 'portugal', 'japao', 'uruguai'];
    const active = defaultOrder.slice(0, numberOfTeams);
    if (champTeamStr && !active.includes(champTeamStr)) {
      active[active.length - 1] = champTeamStr;
    }

    const selectedSet = new Set(selectedPlayers.map(p => p.id));
    const teamsAreEmpty = teamBrasil.length === 0 && teamPortugal.length === 0 && teamJapao.length === 0 && teamUruguai.length === 0;

    if (teamsAreEmpty) {
      const shouldFixChampions = champTeamStr && active.includes(champTeamStr);
      const fixedChampions = selectedPlayers.filter(p => shouldFixChampions && champPlayerIds.has(p.id));
      const remainingPlayers = selectedPlayers.filter(p => !(shouldFixChampions && champPlayerIds.has(p.id)));

      setAvailablePlayers(remainingPlayers);
      setTeamBrasil(shouldFixChampions && champTeamStr === 'brasil' ? fixedChampions : []);
      setTeamPortugal(shouldFixChampions && champTeamStr === 'portugal' ? fixedChampions : []);
      setTeamJapao(shouldFixChampions && champTeamStr === 'japao' ? fixedChampions : []);
      setTeamUruguai(shouldFixChampions && champTeamStr === 'uruguai' ? fixedChampions : []);
    } else {
      // Preservar a escalação existente, removendo atletas que foram desmarcados em config
      const filterSelected = (list: Player[]) => list.filter(p => selectedSet.has(p.id));
      const newBrasil = filterSelected(teamBrasil);
      const newPortugal = filterSelected(teamPortugal);
      const newJapao = filterSelected(teamJapao);
      const newUruguai = filterSelected(teamUruguai);

      setTeamBrasil(newBrasil);
      setTeamPortugal(newPortugal);
      setTeamJapao(newJapao);
      setTeamUruguai(newUruguai);

      const allocatedIds = new Set([
        ...newBrasil.map(p => p.id),
        ...newPortugal.map(p => p.id),
        ...newJapao.map(p => p.id),
        ...newUruguai.map(p => p.id)
      ]);
      const newAvailable = selectedPlayers.filter(p => !allocatedIds.has(p.id));
      setAvailablePlayers(newAvailable);
    }

    setSelectedPlayerForDraw(null);
    setSaving(false);
    setStep('teams');
  };

  // Move Player manual draw helper com persistência atômica no banco quando editando partida existente
  const movePlayer = async (player: Player, from: string, to: string) => {
    if (!player || !player.id) return;
    setActiveTeamMenu(null);
    setSelectedPlayerForDraw(null);

    if (to !== 'disponiveis') {
      const active = getActiveTeams();
      if (!active.includes(to)) {
        alert('Time de destino inválido ou inativo.');
        return;
      }
      let destTeamLength = 0;
      if (to === 'brasil') destTeamLength = teamBrasil.filter(p => p.id !== player.id).length;
      if (to === 'portugal') destTeamLength = teamPortugal.filter(p => p.id !== player.id).length;
      if (to === 'japao') destTeamLength = teamJapao.filter(p => p.id !== player.id).length;
      if (to === 'uruguai') destTeamLength = teamUruguai.filter(p => p.id !== player.id).length;
      if (destTeamLength >= 6) {
        alert('Este time já atingiu o limite de 6 vagas!');
        return;
      }
    }

    // Se estivermos editando uma partida já salva, persistir na tabela oficial match_players
    if (editingMatchId) {
      const newTeamValue: MatchPlayer['team'] =
        to === 'disponiveis' ? null : (to as Exclude<MatchPlayer['team'], null>);
      const newShirtValue = to === 'disponiveis' ? null : player.shirt_number;
      try {
        const { error: updateError } = await supabase
          .from('match_players')
          .update({ 
            team: newTeamValue,
            shirt_number: newShirtValue 
          })
          .eq('match_id', editingMatchId)
          .eq('player_id', player.id);

        if (updateError) {
          console.error('Erro ao persistir movimentação no banco:', updateError);
          alert(`Não foi possível persistir a movimentação: ${updateError.message || 'Erro no banco'}`);
          return;
        }

        // Manter o cache local de matches sincronizado
        setMatches(prevMatches => prevMatches.map(m => {
          if (m.id !== editingMatchId) return m;
          return {
            ...m,
            match_players: (m.match_players || []).map(mp => {
              if (mp.player_id === player.id) {
                return { ...mp, team: newTeamValue, shirt_number: newShirtValue };
              }
              return mp;
            })
          };
        }));

        setActiveMatchForStats(prev => {
          if (!prev || prev.id !== editingMatchId) return prev;
          return {
            ...prev,
            match_players: (prev.match_players || []).map(mp => {
              if (mp.player_id === player.id) {
                return { ...mp, team: newTeamValue, shirt_number: newShirtValue };
              }
              return mp;
            })
          };
        });
      } catch (err: any) {
        console.error('Erro de conexão ao persistir movimentação:', err);
        alert('Erro de conexão ao salvar movimentação.');
        return;
      }
    }

    // Se o jogador estiver sendo movido/removido do time campeão, registra para não ser forçado de volta no sorteio automático
    const champTeam = lastChampionInfo?.team ? lastChampionInfo.team.toLowerCase() : null;
    const fromTeam = from ? from.toLowerCase() : '';
    const toTeam = to ? to.toLowerCase() : '';
    if (champTeam && fromTeam === champTeam && toTeam !== champTeam) {
      setUnlockedChampionPlayerIds(prev => new Set(prev).add(player.id));
    }

    // Atualização funcional atômica: remove de TODOS os times e adiciona ao destino com ID único garantido
    const sanitizedPlayer: Player = {
      ...player,
      shirt_number: to === 'disponiveis' ? null : player.shirt_number
    };

    setTeamBrasil(prev => prev.filter(p => p.id !== player.id));
    setTeamPortugal(prev => prev.filter(p => p.id !== player.id));
    setTeamJapao(prev => prev.filter(p => p.id !== player.id));
    setTeamUruguai(prev => prev.filter(p => p.id !== player.id));
    setAvailablePlayers(prev => prev.filter(p => p.id !== player.id));

    if (to === 'brasil') {
      setTeamBrasil(prev => [...prev.filter(p => p.id !== player.id), sanitizedPlayer]);
    } else if (to === 'portugal') {
      setTeamPortugal(prev => [...prev.filter(p => p.id !== player.id), sanitizedPlayer]);
    } else if (to === 'japao') {
      setTeamJapao(prev => [...prev.filter(p => p.id !== player.id), sanitizedPlayer]);
    } else if (to === 'uruguai') {
      setTeamUruguai(prev => [...prev.filter(p => p.id !== player.id), sanitizedPlayer]);
    } else if (to === 'disponiveis') {
      setAvailablePlayers(prev => [...prev.filter(p => p.id !== player.id), sanitizedPlayer].sort((a, b) => a.name.localeCompare(b.name)));
    }
  };

  // Clear teams
  const clearTeams = () => {
    setAvailablePlayers(selectedPlayers);
    setTeamBrasil([]);
    setTeamPortugal([]);
    setTeamJapao([]);
    setTeamUruguai([]);
    setUnlockedChampionPlayerIds(new Set());
    setSelectedPlayerForDraw(null);
    setActiveTeamMenu(null);
    setValidationError(null);
    hideDrawRepeatNotice();
  };

  // Sorteio Flash com alternância baseado em histórico de sorteios anteriores
  const runFlashSorteio = async () => {
    const active = getActiveTeams();
    let history = drawHistoryMap;
    let lTeamMap = lastTeamMap;
    let champInfo = lastChampionInfo;
    let qTime = lastDrawQueryTimeMs;

    // Se o histórico não estiver carregado, busca sob demanda
    if (lTeamMap.size === 0 && history.size === 0) {
      const fetched = await fetchDrawHistoryAndChampion(editingMatchId || undefined);
      history = fetched.drawHistory;
      lTeamMap = fetched.lastTeamMap;
      champInfo = fetched.championInfo;
      qTime = fetched.queryTimeMs;
      setDrawHistoryMap(history);
      setLastTeamMap(lTeamMap);
      setLastChampionInfo(champInfo);
      setLastDrawQueryTimeMs(qTime);
    }

    const champTeamStr = champInfo?.team || null;
    const champPlayerIds = champInfo?.playerIds || new Set<string>();

    const existingTeamsMap = {
      brasil: teamBrasil,
      portugal: teamPortugal,
      japao: teamJapao,
      uruguai: teamUruguai
    };

    const result = solveDraw({
      selectedPlayers,
      activeTeams: active,
      champTeamStr,
      champPlayerIds,
      lastTeamMap: lTeamMap,
      historyMap: history,
      maxPlayersPerTeam: 6,
      existingTeams: existingTeamsMap,
      unlockedPlayerIds: unlockedChampionPlayerIds,
      queryTimeMs: qTime
    });

    setTeamBrasil(active.includes('brasil') ? (result.teamMap['brasil'] as Player[]) || [] : []);
    setTeamPortugal(active.includes('portugal') ? (result.teamMap['portugal'] as Player[]) || [] : []);
    setTeamJapao(active.includes('japao') ? (result.teamMap['japao'] as Player[]) || [] : []);
    setTeamUruguai(active.includes('uruguai') ? (result.teamMap['uruguai'] as Player[]) || [] : []);
    setAvailablePlayers((result.unassigned as Player[]).sort((a, b) => a.name.localeCompare(b.name)));
    setSelectedPlayerForDraw(null);
    setActiveTeamMenu(null);
    setValidationError(null);
    triggerDrawRepeatNotice();
  };

  // Scroll to team helper
  const scrollToTeam = (teamId: string) => {
    document.getElementById(teamId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // Expand/collapse match details helper
  const toggleMatchExpansion = (matchId: string) => {
    setExpandedMatchIds(prev => {
      const next = new Set(prev);
      if (next.has(matchId)) {
        next.delete(matchId);
      } else {
        next.add(matchId);
      }
      return next;
    });
  };

  // SAVE OR UPDATE MATCH IN SUPABASE
  const saveMatch = async () => {
    if (editingMatchId ? !can('edit_match') : !can('create_match')) {
      alert('Você não tem permissão para realizar esta ação.');
      return;
    }
    if (!matchDate) {
      setValidationError('Por favor, informe a data da partida.');
      return;
    }
    if (!matchTime) {
      setValidationError('Por favor, informe o horário da partida.');
      return;
    }
    if (!matchLocation.trim()) {
      setValidationError('Por favor, informe o local da partida.');
      return;
    }
    const allAssigned = [...teamsWithShirts.brasil, ...teamsWithShirts.portugal, ...teamsWithShirts.japao, ...teamsWithShirts.uruguai];
    const uniqueIds = new Set(allAssigned.map(p => p.id));
    if (uniqueIds.size !== allAssigned.length) {
      setValidationError('Erro de integridade: Existem jogadores duplicados nos times.');
      return;
    }

    // Validação Tática Obrigatória das Equipes (Regras Invioláveis do RDA)
    const activeWithFullTeam = getActiveTeams().filter(t => (teamsWithShirts[t as keyof typeof teamsWithShirts] || []).length === 6);
    if (activeWithFullTeam.length > 0) {
      const tacticalValidation = validateAllTeamsTactical(teamsWithShirts, activeWithFullTeam, 6);
      if (!tacticalValidation.isValid) {
        setValidationError(`Formação tática inválida: ${tacticalValidation.globalErrors.join(' | ')}`);
        return;
      }
    }
    // We no longer require all players to be assigned
    // if (uniqueIds.size !== totalSelected) {
    //   setValidationError('Erro de integridade: A quantidade de jogadores nos times difere da seleção.');
    //   return;
    // }

    setValidationError(null);
    setSaving(true);

    try {
      if (view === 'create') {
        const activeSeasonExists = await verifyActiveSeason();
        if (!activeSeasonExists) {
          setValidationError('Não há temporada ativa. Inicie uma nova temporada para salvar a partida.');
          return;
        }
        // --- NEW MATCH FLOW ---
        const { data: matchData, error: matchInsertError } = await supabase
          .from('matches')
          .insert({
            match_date: matchDate,
            match_time: matchTime,
            location: matchLocation.trim(),
            status: 'in_progress',
            daily_total: totalEstimatedFees,
            team_count: numberOfTeams,
            players_per_team: 6
          })
          .select()
          .single();

        if (matchInsertError) throw matchInsertError;
        const newMatchId = matchData.id;

        const matchPlayersRows = [
          ...teamsWithShirts.brasil.map(p => ({
            match_id: newMatchId,
            player_id: p.id,
            team: 'brasil',
            category_at_match: p.category,
            daily_fee_at_match: p.category === 'Diarista' ? (p.fee && p.fee > 0 ? p.fee : defaultDailyFee) : 0,
            payment_status: p.category === 'Diarista' ? 'paid' : 'unknown',
            paid_at: p.category === 'Diarista' ? new Date().toISOString() : null,
            shirt_number: p.shirt_number
          })),
          ...teamsWithShirts.portugal.map(p => ({
            match_id: newMatchId,
            player_id: p.id,
            team: 'portugal',
            category_at_match: p.category,
            daily_fee_at_match: p.category === 'Diarista' ? (p.fee && p.fee > 0 ? p.fee : defaultDailyFee) : 0,
            payment_status: p.category === 'Diarista' ? 'paid' : 'unknown',
            paid_at: p.category === 'Diarista' ? new Date().toISOString() : null,
            shirt_number: p.shirt_number
          })),
          ...teamsWithShirts.japao.map(p => ({
            match_id: newMatchId,
            player_id: p.id,
            team: 'japao',
            category_at_match: p.category,
            daily_fee_at_match: p.category === 'Diarista' ? (p.fee && p.fee > 0 ? p.fee : defaultDailyFee) : 0,
            payment_status: p.category === 'Diarista' ? 'paid' : 'unknown',
            paid_at: p.category === 'Diarista' ? new Date().toISOString() : null,
            shirt_number: p.shirt_number
          })),
          ...teamsWithShirts.uruguai.map(p => ({
            match_id: newMatchId,
            player_id: p.id,
            team: 'uruguai',
            category_at_match: p.category,
            daily_fee_at_match: p.category === 'Diarista' ? (p.fee && p.fee > 0 ? p.fee : defaultDailyFee) : 0,
            payment_status: p.category === 'Diarista' ? 'paid' : 'unknown',
            paid_at: p.category === 'Diarista' ? new Date().toISOString() : null,
            shirt_number: p.shirt_number
          })),
          ...availablePlayers.map(p => ({
            match_id: newMatchId,
            player_id: p.id,
            team: null,
            category_at_match: p.category,
            daily_fee_at_match: p.category === 'Diarista' ? (p.fee && p.fee > 0 ? p.fee : defaultDailyFee) : 0,
            payment_status: p.category === 'Diarista' ? 'paid' : 'unknown',
            paid_at: p.category === 'Diarista' ? new Date().toISOString() : null
          }))
        ];

        // Deduplicação estrita: garante que cada player_id apareça no máximo uma vez
        const seenPids = new Set<string>();
        const uniqueMatchPlayersRows = matchPlayersRows.filter(row => {
          if (seenPids.has(row.player_id)) return false;
          seenPids.add(row.player_id);
          return true;
        });

        const { error: mpInsertError } = await supabase
          .from('match_players')
          .insert(uniqueMatchPlayersRows);

        if (mpInsertError) {
          await supabase.from('matches').delete().eq('id', newMatchId);
          throw mpInsertError;
        }

      } else if (view === 'edit' && editingMatchId) {
        // --- EDIT MATCH FLOW ---
        const matchBeingEdited = matches.find(m => m.id === editingMatchId);
        const isEditingFinishedMatch = matchBeingEdited?.status === 'finished';
        const dailyTotalToSave = isEditingFinishedMatch ? matchBeingEdited.daily_total : totalEstimatedFees;

        const { error: matchUpdateError } = await supabase
          .from('matches')
          .update({
            match_date: matchDate,
            match_time: matchTime,
            location: matchLocation.trim(),
            daily_total: dailyTotalToSave,
            team_count: numberOfTeams,
            players_per_team: 6
          })
          .eq('id', editingMatchId);

        if (matchUpdateError) throw matchUpdateError;

        const { error: deleteMpError } = await supabase
          .from('match_players')
          .delete()
          .eq('match_id', editingMatchId);

        if (deleteMpError) throw deleteMpError;

        const getPlayerFee = (p: Player) => {
          if (isEditingFinishedMatch) {
            const existingPlayer = matchBeingEdited.match_players?.find(mp => mp.player_id === p.id);
            if (existingPlayer) {
              return existingPlayer.daily_fee_at_match;
            }
          }
          return p.category === 'Diarista' ? (p.fee && p.fee > 0 ? p.fee : defaultDailyFee) : 0;
        };

        const getPlayerPaymentStatus = (p: Player) => {
            if (isEditingFinishedMatch) {
              const existingPlayer = matchBeingEdited.match_players?.find(mp => mp.player_id === p.id);
              if (existingPlayer && existingPlayer.payment_status) return existingPlayer.payment_status;
            }
            if (p.category === 'Diarista') return 'paid';
            return 'unknown';
          };

        const getPlayerPaidAt = (p: Player) => {
            if (isEditingFinishedMatch) {
              const existingPlayer = matchBeingEdited.match_players?.find(mp => mp.player_id === p.id);
              if (existingPlayer) return existingPlayer.paid_at || null;
            }
            if (p.category === 'Diarista') return new Date().toISOString();
            return null;
          };

        const matchPlayersRows = [
          ...teamsWithShirts.brasil.map(p => ({
            match_id: editingMatchId,
            player_id: p.id,
            team: 'brasil',
            category_at_match: p.category,
            daily_fee_at_match: getPlayerFee(p),
            payment_status: getPlayerPaymentStatus(p),
            paid_at: getPlayerPaidAt(p),
            shirt_number: p.shirt_number
          })),
          ...teamsWithShirts.portugal.map(p => ({
            match_id: editingMatchId,
            player_id: p.id,
            team: 'portugal',
            category_at_match: p.category,
            daily_fee_at_match: getPlayerFee(p),
            payment_status: getPlayerPaymentStatus(p),
            paid_at: getPlayerPaidAt(p),
            shirt_number: p.shirt_number
          })),
          ...teamsWithShirts.japao.map(p => ({
            match_id: editingMatchId,
            player_id: p.id,
            team: 'japao',
            category_at_match: p.category,
            daily_fee_at_match: getPlayerFee(p),
            payment_status: getPlayerPaymentStatus(p),
            paid_at: getPlayerPaidAt(p),
            shirt_number: p.shirt_number
          })),
          ...teamsWithShirts.uruguai.map(p => ({
            match_id: editingMatchId,
            player_id: p.id,
            team: 'uruguai',
            category_at_match: p.category,
            daily_fee_at_match: getPlayerFee(p),
            payment_status: getPlayerPaymentStatus(p),
            paid_at: getPlayerPaidAt(p),
            shirt_number: p.shirt_number
          })),
          ...availablePlayers.map(p => ({
            match_id: editingMatchId,
            player_id: p.id,
            team: null,
            category_at_match: p.category,
            daily_fee_at_match: getPlayerFee(p),
            payment_status: getPlayerPaymentStatus(p),
            paid_at: getPlayerPaidAt(p)
          }))
        ];

        // Deduplicação estrita: garante que cada player_id apareça no máximo uma vez
        const seenPidsEdit = new Set<string>();
        const uniqueMatchPlayersRowsEdit = matchPlayersRows.filter(row => {
          if (seenPidsEdit.has(row.player_id)) return false;
          seenPidsEdit.add(row.player_id);
          return true;
        });

        const { error: mpInsertError } = await supabase
          .from('match_players')
          .insert(uniqueMatchPlayersRowsEdit);

        if (mpInsertError) throw mpInsertError;

        if (isEditingFinishedMatch) {
          const { data: updatedMatchData } = await supabase
            .from('matches')
            .select(`
              *,
              match_players (
                *,
                player:players (
                  name,
                  photo_url,
                  position
                )
              ),
              match_player_stats (
                *
              )
            `)
            .eq('id', editingMatchId)
            .single();

          setShowSuccessMessage(true);
          setTimeout(() => {
            setShowSuccessMessage(false);
            if (updatedMatchData) {
              handleOpenStats(updatedMatchData);
            } else {
              setView('list');
              resetWizardStates();
            }
          }, 1000);
          return;
        }
      }

      invalidateCache('matches');
      await fetchMatchesList();

      setShowSuccessMessage(true);
      setTimeout(() => {
        setView('list');
        resetWizardStates();
      }, 1000);

    } catch (err: any) {
      console.error('Erro técnico ao salvar partida no Supabase:', {
        code: err?.code,
        message: err?.message,
        details: err?.details,
        hint: err?.hint
      });
      const realErrorMessage =
        typeof err?.message === 'string' && err.message.trim().length > 0
          ? err.message.trim()
          : 'Não foi possível salvar a partida.';
      setValidationError(realErrorMessage);
    } finally {
      setSaving(false);
    }
  };

  // Reset wizard states helper
  const resetWizardStates = () => {
    setStep('config');
    setMatchDate(getTodayDateString());
    setMatchTime('10:30');
    setValidationError(null);
    setShowSuccessMessage(false);
    setSelectedPlayerIds(new Set());
    setSearchQuery('');
    setAvailablePlayers([]);
    setTeamBrasil([]);
    setTeamPortugal([]);
    setTeamJapao([]);
    setTeamUruguai([]);
    setUnlockedChampionPlayerIds(new Set());
    setSelectedPlayerForDraw(null);
    setActiveTeamMenu(null);
    setTeamViewModes({});
    hideDrawRepeatNotice();
    setEditingMatchId(null);
    setActiveMatchForStats(null);
    setLocalStats({});
    setChampionTeam('');
    setRunnerUpTeam('');
    setThirdPlaceTeam('');
    setFourthPlaceTeam('');
    setActiveClassSelect(null);
    setShowFinalizeConfirm(false);
    setExpandedTeamsStats({
      brasil: false,
      portugal: false,
      japao: false,
      uruguai: false
    });
  };

  // Trigger editing existing match
  const handleEditMatch = async (match: Match) => {
    if (!can('edit_match')) {
      alert('Você não tem permissão para editar partidas.');
      return;
    }
    const { drawHistory, lastTeamMap: fetchedLastTeamMap, championInfo, queryTimeMs } = await fetchDrawHistoryAndChampion(match.id);
    setDrawHistoryMap(drawHistory);
    setLastTeamMap(fetchedLastTeamMap);
    setLastChampionInfo(championInfo);
    setLastDrawQueryTimeMs(queryTimeMs);
    setUnlockedChampionPlayerIds(new Set());
    setEditingMatchId(match.id);
    setMatchDate(match.match_date);
    setMatchTime(match.match_time.slice(0, 5));
    setMatchLocation((match.location || '').split('|')[0]);
    
    if (match.team_count === 2 || match.team_count === 3 || match.team_count === 4) {
      setNumberOfTeams(match.team_count as 2 | 3 | 4);
    } else {
      setNumberOfTeams(4);
    }

    const participantIds = new Set((match.match_players || []).map(mp => mp.player_id));
    setSelectedPlayerIds(participantIds);

    const brasilList: Player[] = [];
    const portugalList: Player[] = [];
    const japaoList: Player[] = [];
    const uruguaiList: Player[] = [];

    (match.match_players || []).forEach(mp => {
      const originalPlayer = players.find(pl => pl.id === mp.player_id);
      const mappedPlayer: Player = originalPlayer ? {
        ...originalPlayer,
        category: mp.category_at_match,
        shirt_number: mp.shirt_number
      } : {
        id: mp.player_id,
        name: mp.player?.name || 'Jogador Excluído',
        birth_date: null,
        position: mp.player?.position || null,
        category: mp.category_at_match,
        fee: mp.daily_fee_at_match,
        photo_url: mp.player?.photo_url || null,
        is_active: true,
        shirt_number: mp.shirt_number
      };

      if (mp.team === 'brasil') brasilList.push(mappedPlayer);
      if (mp.team === 'portugal') portugalList.push(mappedPlayer);
      if (mp.team === 'japao') japaoList.push(mappedPlayer);
      if (mp.team === 'uruguai') uruguaiList.push(mappedPlayer);
    });

    setTeamBrasil(brasilList);
    setTeamPortugal(portugalList);
    setTeamJapao(japaoList);
    setTeamUruguai(uruguaiList);
    
    const distributedIds = new Set([
      ...brasilList.map(p => p.id),
      ...portugalList.map(p => p.id),
      ...japaoList.map(p => p.id),
      ...uruguaiList.map(p => p.id)
    ]);
    const selectedPlayersFiltered = players.filter(p => participantIds.has(p.id));
    const undeliveredPlayers = selectedPlayersFiltered.filter(p => !distributedIds.has(p.id));
    setAvailablePlayers(undeliveredPlayers); 

    setStep('config');
    setView('edit');
    setValidationError(null);
    setShowSuccessMessage(false);
  };

  // Trigger Stats editor view
  const handleOpenStats = (match: Match) => {
    setActiveMatchForStats(match);
    
    // Set classification fields if exist
    setChampionTeam(match.champion_team || '');
    setRunnerUpTeam(match.runner_up_team || '');
    setThirdPlaceTeam(match.third_place_team || '');
    setFourthPlaceTeam(match.fourth_place_team || '');

    // Map existing stats to localState
    const initialStats: { [playerId: string]: { goals: number; assists: number; yellow: number; blue: number; red: number } } = {};

    (match.match_players || []).forEach(mp => {
      if (mp.category_at_match === 'Mensalista') {
        const foundStat = (match.match_player_stats || []).find(st => st.player_id === mp.player_id);
        
        initialStats[mp.player_id] = {
          goals: foundStat?.goals || 0,
          assists: foundStat?.assists || 0,
          yellow: foundStat?.yellow_cards || 0,
          blue: foundStat?.blue_cards || 0,
          red: foundStat?.red_cards || 0
        };
      }
    });

    setLocalStats(initialStats);

    setView('stats');
    setValidationError(null);
    setShowSuccessMessage(false);
  };

  // Stats increment/decrement helper
  const handleUpdateStat = (playerId: string, field: 'goals' | 'assists' | 'yellow' | 'blue' | 'red', delta: number) => {
    setLocalStats(prev => {
      const current = prev[playerId] || { goals: 0, assists: 0, yellow: 0, blue: 0, red: 0 };
      const nextValue = Math.max(0, current[field] + delta);
      return {
        ...prev,
        [playerId]: {
          ...current,
          [field]: nextValue
        }
      };
    });
    setValidationError(null);
  };


  // Save Stats in Supabase
  const handleSaveStats = async (isFinalizingFlow = false) => {
    if (userRole === 'visitor') {
      alert('Você não tem permissão para salvar estatísticas.');
      return false;
    }
    if (!activeMatchForStats) return false;

    const teamCount = activeMatchForStats.team_count || 4;

    // Check classification uniqueness if any is filled
    const filledTeams = [
      championTeam,
      runnerUpTeam,
      teamCount >= 3 ? thirdPlaceTeam : '',
      teamCount >= 4 ? fourthPlaceTeam : ''
    ].filter(t => t !== '');
    const uniqueFilledTeams = new Set(filledTeams);
    if (filledTeams.length !== uniqueFilledTeams.size) {
      setValidationError('Cada time deve ocupar apenas uma posição na classificação.');
      return false;
    }

    setValidationError(null);
    setSaving(true);

    try {
      // 1. Update matches classification teams
      const { error: matchUpdateError } = await supabase
        .from('matches')
        .update({
          champion_team: championTeam || null,
          runner_up_team: runnerUpTeam || null,
          third_place_team: teamCount >= 3 ? (thirdPlaceTeam || null) : null,
          fourth_place_team: teamCount >= 4 ? (fourthPlaceTeam || null) : null
        })
        .eq('id', activeMatchForStats.id);

      if (matchUpdateError) throw matchUpdateError;

      // Determinar time Ralabosta automático
      let ralabostaTeamCode: string | null = null;
      if (teamCount === 3) {
        ralabostaTeamCode = thirdPlaceTeam;
      } else if (teamCount === 4) {
        ralabostaTeamCode = fourthPlaceTeam;
      }

      // 2. Prepare match_player_stats upsert rows (Only for Mensalistas)
      const statsRows = Object.entries(localStats).map(([playerId, stats]) => {
        const mp = (activeMatchForStats.match_players || []).find(p => p.player_id === playerId);
        const isRalabosta = ralabostaTeamCode ? (mp?.team === ralabostaTeamCode) : false;
        const isChampion = championTeam ? (mp?.team === championTeam) : false;
        const isRunnerUp = runnerUpTeam ? (mp?.team === runnerUpTeam) : false;

        return {
          match_id: activeMatchForStats.id,
          player_id: playerId,
          goals: stats.goals,
          assists: stats.assists,
          yellow_cards: stats.yellow,
          blue_cards: stats.blue,
          red_cards: stats.red,
          is_champion: isChampion,
          is_runner_up: isRunnerUp,
          is_ralabosta: isRalabosta,
          updated_at: new Date().toISOString()
        };
      });

      if (statsRows.length > 0) {
        // PostgREST upsert works with unique constraint unique_match_player_stats
        const { error: upsertError } = await supabase
          .from('match_player_stats')
          .upsert(statsRows, { onConflict: 'match_id, player_id' });

        if (upsertError) throw upsertError;
      }

      // Invalida os caches de partidas
      invalidateCache('matches');

      // Re-fetch matches from database
      await fetchMatchesList();

      if (!isFinalizingFlow) {
        setShowSuccessMessage(true);
        setTimeout(() => {
          setShowSuccessMessage(false);
          setView('list');
          resetWizardStates();
        }, 1000);
      }
      return true;
    } catch (err: any) {
      console.error('Erro técnico ao salvar estatísticas no Supabase:', {
        code: err?.code,
        message: err?.message,
        details: err?.details,
        hint: err?.hint
      });
      setValidationError('Não foi possível salvar as estatísticas.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  // Finalize Match Flow
  const handleFinalizeMatch = async () => {
    if (userRole === 'visitor') {
      alert('Você não tem permissão para finalizar partidas.');
      return;
    }
    if (!activeMatchForStats) return;

    const teamCount = activeMatchForStats.team_count || 4;

    // Must have complete classification required for the team count
    if (!championTeam || !runnerUpTeam) {
      setValidationError('Por favor, defina o Campeão e Vice antes de finalizar.');
      return;
    }
    if (teamCount >= 3 && !thirdPlaceTeam) {
      setValidationError('Por favor, defina o 3º colocado antes de finalizar.');
      return;
    }
    if (teamCount >= 4 && !fourthPlaceTeam) {
      setValidationError('Por favor, defina o 4º colocado antes de finalizar.');
      return;
    }

    // First save the stats and classification
    const saveSucceeded = await handleSaveStats(true);
    if (!saveSucceeded) return;

    setSaving(true);
    try {
      // Update status to finished
      const { error: finalizeError } = await supabase
        .from('matches')
        .update({
          status: 'finished',
          finished_at: activeMatchForStats.status === 'finished' ? (activeMatchForStats.finished_at || new Date().toISOString()) : new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', activeMatchForStats.id);

      if (finalizeError) throw finalizeError;

      // Invalida os caches de partidas
      invalidateCache('matches');

      await fetchMatchesList();
      
      setShowSuccessMessage(true);
      setShowFinalizeConfirm(false);
      setTimeout(() => {
        setView('list');
        resetWizardStates();
      }, 1000);

    } catch (err: any) {
      console.error('Erro técnico ao finalizar partida no Supabase:', {
        code: err?.code,
        message: err?.message,
        details: err?.details,
        hint: err?.hint
      });
      setValidationError('Não foi possível finalizar a partida.');
    } finally {
      setSaving(false);
    }
  };

  // Custom Dropdown Helper for Classification Positions
  const getAvailableTeamsForPosition = (pos: 'champion' | 'runnerUp' | 'third' | 'fourth') => {
    const selected = new Set<string>();
    if (pos !== 'champion' && championTeam) selected.add(championTeam);
    if (pos !== 'runnerUp' && runnerUpTeam) selected.add(runnerUpTeam);
    if (pos !== 'third' && thirdPlaceTeam) selected.add(thirdPlaceTeam);
    if (pos !== 'fourth' && fourthPlaceTeam) selected.add(fourthPlaceTeam);
    
    const allTeams = [
      { id: 'brasil', label: 'BRASIL', color: '#22c55e' },
      { id: 'portugal', label: 'PORTUGAL', color: '#ef4444' },
      { id: 'japao', label: 'JAPÃO', color: '#ffffff' },
      { id: 'uruguai', label: 'URUGUAI', color: '#38bdf8' }
    ];
    
    return allTeams.filter(t => !selected.has(t.id));
  };

  // Calculations for Step 2

  if (loading) {
    return (
      <div className="dashboard-card" style={{ padding: '60px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '300px' }}>
        <div className="loader-spinner" style={{ width: '40px', height: '40px', borderRadius: '50%', border: '3px solid rgba(255,255,255,0.1)', borderTopColor: '#6366f1', animation: 'spin 1s linear infinite' }} />
        <span style={{ color: 'var(--text-secondary)', marginTop: '16px', fontSize: '0.9rem' }}>Carregando dados...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="dashboard-card" style={{ padding: '32px', textAlign: 'center', borderColor: 'var(--danger)' }}>
        <AlertCircle size={40} style={{ color: 'var(--danger)', margin: '0 auto 12px' }} />
        <span className="card-title" style={{ justifyContent: 'center', color: 'var(--danger)' }}>Erro ao carregar dados</span>
        <p style={{ color: 'var(--text-secondary)', marginTop: '8px', fontSize: '0.9rem' }}>{error}</p>
      </div>
    );
  }

  // VISITOR/READ-ONLY GUARD: Block administrative views for visitors and non-privileged assistants
  const isReadOnlyUser = userRole === 'visitor' || (userRole === 'assistant' && !can('edit_match'));
  if (isReadOnlyUser && (view === 'create' || view === 'edit')) {
    setView('list');
    resetWizardStates();
    return null;
  }

  // Banner preventivo quando não há temporada ativa
  const noActiveSeasonBanner = mode === 'partidas' && !checkingActiveSeason && !hasActiveSeason ? (
    <div
      role="alert"
      data-testid="no-active-season-banner"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        padding: '14px 16px',
        borderRadius: '14px',
        backgroundColor: '#0A0F1A',
        border: '1px solid rgba(255, 215, 0, 0.45)',
        boxShadow: '0 0 18px rgba(255, 215, 0, 0.12)',
        width: '100%',
        minWidth: 0,
        boxSizing: 'border-box'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: '1 1 220px', minWidth: 0 }}>
        <AlertTriangle size={20} style={{ color: '#FFD700', flexShrink: 0, marginTop: '2px' }} />
        <p style={{ margin: 0, fontSize: '0.86rem', lineHeight: 1.45, color: '#fef3c7', fontWeight: 600 }}>
          Nenhuma temporada ativa no momento. Inicie uma nova temporada nas Configurações antes de registrar partidas.
        </p>
      </div>
      {userRole !== 'visitor' && (
        <button
          type="button"
          onClick={() => onOpenTemporadas?.()}
          style={{
            padding: '9px 14px',
            borderRadius: '10px',
            border: '1px solid rgba(255, 215, 0, 0.6)',
            backgroundColor: 'rgba(255, 215, 0, 0.14)',
            color: '#FFD700',
            fontWeight: 700,
            fontSize: '0.82rem',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            flexShrink: 0,
            transition: 'all 0.2s ease'
          }}
        >
          <Calendar size={15} />
          <span>Iniciar Nova Temporada</span>
        </button>
      )}
    </div>
  ) : null;

  // ==========================================
  // VIEW: LIST (HISTÓRICO)
  // ==========================================
  if (view === 'list') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
        {noActiveSeasonBanner}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px' }}>
          <div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, background: 'linear-gradient(135deg, #ffffff, #a3a3a3)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              {mode === 'partidas' ? 'Partidas' : 'Histórico'}
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '4px' }}>
              {mode === 'partidas' ? 'Partidas e sorteio de times em andamento.' : 'Histórico de partidas finalizadas.'}
            </p>
          </div>
          
          {mode === 'partidas' && can('edit_match') && (
            <button
              onClick={() => {
                resetWizardStates();
                setView('create');
              }}
              style={{
                padding: '10px 16px',
                backgroundColor: '#6366f1',
                border: 'none',
                borderRadius: '12px',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.88rem',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(99, 102, 241, 0.2)',
                transition: 'var(--transition)'
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#4f46e5'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#6366f1'}
            >
              <Plus size={16} />
              <span>Nova Partida</span>
            </button>
          )}
        </div>

        {/* SELETOR DE TEMPORADAS NO HISTÓRICO */}
        {availableSeasons.length > 0 && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            overflowX: 'auto',
            padding: '4px 2px',
            marginBottom: '6px',
            scrollbarWidth: 'none'
          }}>
            <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
              <Calendar size={14} color="#00e5ff" /> Temporada:
            </span>
            <button
              type="button"
              onClick={() => setSeasonFilter('all')}
              style={{
                padding: '5px 12px',
                borderRadius: '8px',
                fontSize: '0.75rem',
                fontWeight: seasonFilter === 'all' ? 800 : 600,
                cursor: 'pointer',
                transition: 'all 0.2s',
                border: seasonFilter === 'all' ? '1.5px solid #00e5ff' : '1px solid rgba(255,255,255,0.08)',
                backgroundColor: seasonFilter === 'all' ? 'rgba(0, 229, 255, 0.2)' : 'rgba(255,255,255,0.03)',
                color: seasonFilter === 'all' ? '#00e5ff' : '#94a3b8',
                boxShadow: seasonFilter === 'all' ? '0 0 10px rgba(0, 229, 255, 0.3)' : 'none',
                flexShrink: 0
              }}
            >
              Todas ({matches.length})
            </button>
            {availableSeasons.map((s) => {
              const isSelected = seasonFilter === s.year;
              return (
                <button
                  key={s.year}
                  type="button"
                  onClick={() => setSeasonFilter(s.year)}
                  style={{
                    padding: '5px 12px',
                    borderRadius: '8px',
                    fontSize: '0.75rem',
                    fontWeight: isSelected ? 800 : 600,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    border: isSelected ? '1.5px solid #00e5ff' : '1px solid rgba(255,255,255,0.08)',
                    backgroundColor: isSelected ? 'rgba(0, 229, 255, 0.2)' : 'rgba(255,255,255,0.03)',
                    color: isSelected ? '#00e5ff' : '#94a3b8',
                    boxShadow: isSelected ? '0 0 10px rgba(0, 229, 255, 0.3)' : 'none',
                    flexShrink: 0
                  }}
                >
                  {s.year} {s.isCurrent ? '• Atual' : ''} ({s.matchCount})
                </button>
              );
            })}
          </div>
        )}

        {displayedMatches.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {displayedMatches.map((match) => {
              const isExpanded = expandedMatchIds.has(match.id);
              const formattedDate = match.match_date.split('-').reverse().join('/');
              const totalPlayers = match.match_players?.length || 0;
              const diaristasList = match.match_players?.filter(mp => mp.category_at_match === 'Diarista') || [];
              const totalDiaristas = diaristasList.length;
              
              const cBrasil = match.match_players?.filter(mp => mp.team === 'brasil').length || 0;
              const cPortugal = match.match_players?.filter(mp => mp.team === 'portugal').length || 0;
              const cJapao = match.match_players?.filter(mp => mp.team === 'japao').length || 0;
              const cUruguai = match.match_players?.filter(mp => mp.team === 'uruguai').length || 0;

              // Total stats summary for history
              const totalGoals = (match.match_player_stats || []).reduce((sum, s) => sum + s.goals, 0);
              const totalAssists = (match.match_player_stats || []).reduce((sum, s) => sum + s.assists, 0);
              const totalYellow = (match.match_player_stats || []).reduce((sum, s) => sum + s.yellow_cards, 0);
              const totalBlue = (match.match_player_stats || []).reduce((sum, s) => sum + s.blue_cards, 0);
              const totalRed = (match.match_player_stats || []).reduce((sum, s) => sum + s.red_cards, 0);

              const isCopied = copiedMatchId === match.id;

              return (
                <div key={match.id} style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%' }}>
                <article 
                  className="dashboard-card"
                  style={{ 
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    gap: '12px',
                    borderColor: isExpanded ? 'rgba(255,255,255,0.08)' : undefined
                  }}
                  onClick={() => toggleMatchExpansion(match.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <span style={{ 
                        display: 'inline-flex', 
                        alignItems: 'center', 
                        gap: '6px', 
                        fontSize: '0.75rem', 
                        fontWeight: 700, 
                        color: match.status === 'in_progress' ? '#eab308' : '#22c55e',
                        backgroundColor: match.status === 'in_progress' ? 'rgba(234,179,8,0.1)' : 'rgba(34,197,94,0.1)',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        width: 'fit-content'
                      }}>
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: match.status === 'in_progress' ? '#eab308' : '#22c55e' }} />
                        {match.status === 'in_progress' ? 'Em andamento' : 'Finalizada'}
                      </span>
                      
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '4px' }}>
                        <span style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>{formattedDate}</span>
                        <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}> às {match.match_time.slice(0, 5)}</span>
                      </div>

                      <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                        <MapPin size={12} /> {(match.location || '').split('|')[0]}
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', textAlign: 'right' }}>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>ARRECADAÇÃO (DIÁRIAS)</span>
                      <strong style={{ fontSize: '1.1rem', color: '#818cf8', marginTop: '2px' }}>
                        R$ {match.daily_total.toFixed(2)}
                      </strong>
                    </div>
                  </div>

                  <div style={{ 
                    display: 'grid', 
                    gridTemplateColumns: 'repeat(2, 1fr)', 
                    gap: '8px', 
                    fontSize: '0.8rem', 
                    backgroundColor: 'rgba(255,255,255,0.01)', 
                    padding: '8px 12px', 
                    borderRadius: '10px',
                    border: '1px solid rgba(255,255,255,0.03)'
                  }}>
                    <div>
                      <span style={{ color: 'var(--text-secondary)' }}>Jogadores: </span>
                      <strong style={{ color: 'var(--text-primary)' }}>{totalPlayers}</strong> 
                      <span style={{ color: 'var(--text-muted)' }}> ({totalDiaristas} Diaristas)</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', fontWeight: 600 }}>
                      <span style={{ color: '#22c55e' }}>B {cBrasil}</span>
                      <span style={{ color: '#ef4444' }}>P {cPortugal}</span>
                      <span style={{ color: '#ffffff' }}>J {cJapao}</span>
                      <span style={{ color: '#38bdf8' }}>U {cUruguai}</span>
                    </div>
                  </div>

                  {/* EXPANDED AREA FOR HISTORY */}
                  {isExpanded && (
                    <div 
                      style={{ 
                        marginTop: '10px', 
                        paddingTop: '12px', 
                        borderTop: '1px solid rgba(255,255,255,0.05)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '14px',
                        cursor: 'default'
                      }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {/* BOTÕES DE AÇÃO - APENAS SE EM ANDAMENTO (SÚMULA CONCENTRADA NA ABA TABELA) */}
                      {match.status === 'in_progress' ? (
                        !can('edit_match') ? (
                          onOpenTabela ? (
                            <div style={{ display: 'flex', gap: '8px', marginBottom: '4px' }}>
                              <button 
                                onClick={onOpenTabela}
                                style={{
                                  flex: 1,
                                  padding: '10px',
                                  backgroundColor: 'rgba(255, 215, 0, 0.08)',
                                  border: '1px solid rgba(255, 215, 0, 0.35)',
                                  borderRadius: '10px',
                                  color: '#FFD700',
                                  fontSize: '0.8rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '6px',
                                  transition: 'var(--transition)'
                                }}
                              >
                                <Trophy size={13} />
                                Abrir Tabela
                              </button>
                            </div>
                          ) : null
                        ) : (
                          <div style={{ display: 'flex', gap: '8px', marginBottom: '4px' }}>
                            <button 
                              onClick={() => handleEditMatch(match)}
                              style={{
                                flex: 1,
                                padding: '10px',
                                backgroundColor: 'rgba(255,255,255,0.03)',
                                border: '1px solid rgba(255,255,255,0.08)',
                                borderRadius: '10px',
                                color: 'var(--text-primary)',
                                fontSize: '0.8rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '6px',
                                transition: 'var(--transition)'
                              }}
                            >
                              Editar Partida
                            </button>

                            <button 
                              onClick={() => handleDeleteMatch(match.id)}
                              style={{
                                flex: 0,
                                padding: '10px 14px',
                                backgroundColor: 'rgba(239, 68, 68, 0.05)',
                                border: '1px solid rgba(239, 68, 68, 0.2)',
                                borderRadius: '10px',
                                color: '#ef4444',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                transition: 'var(--transition)'
                              }}
                              title="Excluir Partida"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        )
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '4px' }}>
                          {!can('edit_match') ? (
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <button 
                                onClick={() => handleOpenStats(match)}
                                style={{
                                  flex: 1,
                                  padding: '10px',
                                  backgroundColor: 'rgba(255,255,255,0.03)',
                                  border: '1px solid rgba(255,255,255,0.08)',
                                  borderRadius: '10px',
                                  color: 'var(--text-primary)',
                                  fontSize: '0.8rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '6px',
                                  transition: 'var(--transition)'
                                }}
                              >
                                Visualizar Partida
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <button 
                                onClick={() => handleOpenStats(match)}
                                style={{
                                  flex: 1,
                                  padding: '10px',
                                  backgroundColor: 'rgba(255,255,255,0.03)',
                                  border: '1px solid rgba(255,255,255,0.08)',
                                  borderRadius: '10px',
                                  color: 'var(--text-primary)',
                                  fontSize: '0.8rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '6px',
                                  transition: 'var(--transition)'
                                }}
                              >
                                Editar Partida
                              </button>

                              <button 
                                onClick={() => handleDeleteMatch(match.id)}
                                style={{
                                  flex: 0,
                                  padding: '10px 14px',
                                  backgroundColor: 'rgba(239, 68, 68, 0.05)',
                                  border: '1px solid rgba(239, 68, 68, 0.2)',
                                  borderRadius: '10px',
                                  color: '#ef4444',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  transition: 'var(--transition)'
                                }}
                                title="Excluir Partida"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          )}

                          <div style={{ 
                            display: 'flex', 
                            flexDirection: 'column', 
                            gap: '12px',
                            padding: '12px',
                            borderRadius: '12px',
                            backgroundColor: 'rgba(34,197,94,0.02)',
                            border: '1px solid rgba(34,197,94,0.1)'
                          }}>
                             {/* CLASSIFICAÇÃO FINAL */}
                             <div className="classification-container">
                               <div className="classification-grid" style={{
                                 gridTemplateColumns: `repeat(${match.team_count || 4}, minmax(0, 1fr))`
                               }}>
                                 <div className="classification-item" style={{ backgroundColor: 'rgba(251,191,36,0.08)', borderColor: 'rgba(251,191,36,0.3)' }}>
                                   <span className="classification-pos" style={{ color: '#fbbf24' }}>1º</span>
                                   <span className="classification-title" style={{ color: '#fbbf24' }}>CAMPEÃO</span>
                                   <strong className="classification-team">{match.champion_team ? match.champion_team.toUpperCase() : '—'}</strong>
                                 </div>
                                 <div className="classification-item" style={{ backgroundColor: 'rgba(255,255,255,0.03)', borderColor: 'rgba(148,163,184,0.2)' }}>
                                   <span className="classification-pos" style={{ color: '#94a3b8' }}>2º</span>
                                   <span className="classification-title" style={{ color: '#94a3b8' }}>VICE</span>
                                   <strong className="classification-team">{match.runner_up_team ? match.runner_up_team.toUpperCase() : '—'}</strong>
                                 </div>
                                 {(match.team_count || 4) >= 3 && (
                                   <div className="classification-item" style={{ 
                                     backgroundColor: match.team_count === 3 ? 'rgba(239,68,68,0.08)' : 'rgba(255,255,255,0.03)', 
                                     borderColor: match.team_count === 3 ? 'rgba(239,68,68,0.3)' : 'rgba(180,83,9,0.2)' 
                                   }}>
                                     <span className="classification-pos" style={{ color: match.team_count === 3 ? '#ef4444' : '#b45309' }}>3º</span>
                                     <span className={`classification-title ${match.team_count === 3 ? 'ralabosta' : ''}`} style={{ color: match.team_count === 3 ? '#ef4444' : '#b45309' }}>
                                       {match.team_count === 3 ? 'RALABOSTA' : 'LUGAR'}
                                     </span>
                                     <strong className="classification-team">{match.third_place_team ? match.third_place_team.toUpperCase() : '—'}</strong>
                                   </div>
                                 )}
                                 {(match.team_count || 4) >= 4 && (
                                   <div className="classification-item" style={{ 
                                     backgroundColor: 'rgba(239,68,68,0.08)', 
                                     borderColor: 'rgba(239,68,68,0.3)' 
                                   }}>
                                     <span className="classification-pos" style={{ color: '#ef4444' }}>4º</span>
                                     <span className="classification-title ralabosta" style={{ color: '#ef4444' }}>RALABOSTA</span>
                                     <strong className="classification-team">{match.fourth_place_team ? match.fourth_place_team.toUpperCase() : '—'}</strong>
                                   </div>
                                 )}
                               </div>
                             </div>

                            {/* RESUMO DE NÚMEROS */}
                            <div style={{ 
                              display: 'flex', 
                              justifyContent: 'space-around', 
                              flexWrap: 'wrap', 
                              gap: '10px', 
                              borderTop: '1px solid rgba(255,255,255,0.04)', 
                              paddingTop: '8px',
                              fontSize: '0.75rem',
                              color: 'var(--text-secondary)'
                            }}>
                              <span>Gols: <strong style={{ color: 'var(--text-primary)' }}>{totalGoals}</strong></span>
                              <span>Assist.: <strong style={{ color: 'var(--text-primary)' }}>{totalAssists}</strong></span>
                              <span>Amarelos: <strong style={{ color: '#eab308' }}>{totalYellow}</strong></span>
                              <span>Azuis: <strong style={{ color: '#38bdf8' }}>{totalBlue}</strong></span>
                              <span>Vermelhos: <strong style={{ color: '#ef4444' }}>{totalRed}</strong></span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* LISTA DOS QUATRO TIMES OU LISTA HISTÓRICA */}
                      {match.source === 'historical_manual' || match.source === 'historical_import' ? (
                        /* ── PARTIDA HISTÓRICA: lista plana de jogadores ── */
                        <div style={{ marginTop: '4px' }}>
                          <div style={{
                            display: 'flex', alignItems: 'center', gap: '8px',
                            marginBottom: '10px', padding: '8px 12px',
                            backgroundColor: 'rgba(99,102,241,0.08)',
                            border: '1px solid rgba(99,102,241,0.2)',
                            borderRadius: '10px',
                          }}>
                            <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#818cf8', letterSpacing: '0.05em' }}>📋 PARTIDA HISTÓRICA</span>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>— sem escalação por times</span>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                            {(match.match_players || []).map(mp => {
                              const stats = (match.match_player_stats || []).find(st => st.player_id === mp.player_id);
                              const isChamp = (stats as any)?.is_champion;
                              const isVice  = (stats as any)?.is_runner_up;
                              const isRala  = stats?.is_ralabosta;
                              return (
                                <div key={mp.id} style={{
                                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                  padding: '7px 10px', borderRadius: '9px',
                                  backgroundColor: 'rgba(255,255,255,0.02)',
                                  border: '1px solid rgba(255,255,255,0.04)',
                                  fontSize: '0.8rem',
                                }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                                    {mp.player?.photo_url ? (
                                      <img src={mp.player.photo_url} alt={mp.player.name} loading="lazy" decoding="async" style={{ width: 26, height: 26, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                                    ) : (
                                      <div style={{ width: 26, height: 26, borderRadius: '50%', backgroundColor: '#1c1c1c', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                        <User size={13} style={{ color: 'var(--text-muted)' }} />
                                      </div>
                                    )}
                                    {mp.shirt_number != null && (
                                      <div style={{
                                        backgroundColor: '#fff',
                                        color: '#000',
                                        fontSize: '0.75rem',
                                        fontWeight: 800,
                                        padding: '2px 6px',
                                        borderRadius: '4px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        minWidth: '24px'
                                      }}>
                                        {String(mp.shirt_number).padStart(2, '0')}
                                      </div>
                                    )}
                                    <span style={{ fontWeight: 600, color: 'var(--text-primary)', flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                      {mp.player?.name || 'Jogador'}
                                    </span>
                                    <div style={{ width: '75px', flexShrink: 0 }}>
                                      {isChamp && <span style={{ fontSize: '0.65rem', color: '#fbbf24', backgroundColor: 'rgba(251,191,36,0.1)', padding: '2px 6px', borderRadius: '4px', fontWeight: 800 }}>🏆 CAMPEÃO</span>}
                                      {isVice  && <span style={{ fontSize: '0.65rem', color: '#94a3b8', backgroundColor: 'rgba(148,163,184,0.1)', padding: '2px 6px', borderRadius: '4px', fontWeight: 800 }}>🥈 VICE</span>}
                                      {isRala  && <span style={{ fontSize: '0.65rem', color: '#f59e0b', backgroundColor: 'rgba(245,158,11,0.1)', padding: '2px 6px', borderRadius: '4px', fontWeight: 800 }}>💩 RALA</span>}
                                    </div>
                                  </div>
                                  <div style={{ minWidth: '55px', display: 'flex', gap: '4px', fontSize: '0.68rem', fontWeight: 700, justifyContent: 'flex-end', flexShrink: 0 }}>
                                    {stats && (
                                      <>
                                        {(stats.goals > 0) && <span style={{ color: '#fff', backgroundColor: 'rgba(255,255,255,0.08)', padding: '2px 6px', borderRadius: '4px' }}>G{stats.goals}</span>}
                                        {(stats.assists > 0) && <span style={{ color: '#818cf8', backgroundColor: 'rgba(99,102,241,0.08)', padding: '2px 6px', borderRadius: '4px' }}>A{stats.assists}</span>}
                                      </>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                            {(match.match_players || []).length === 0 && (
                              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontStyle: 'italic', padding: '8px' }}>Sem jogadores registrados.</span>
                            )}
                          </div>
                        </div>
                      ) : (
                        /* ── PARTIDA NORMAL: 4 times ── */
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                        {[
                          { name: 'BRASIL', code: 'brasil', color: '#22c55e', list: match.match_players?.filter(mp => mp.team === 'brasil') || [] },
                          { name: 'PORTUGAL', code: 'portugal', color: '#ef4444', list: match.match_players?.filter(mp => mp.team === 'portugal') || [] },
                          { name: 'JAPÃO', code: 'japao', color: '#ffffff', list: match.match_players?.filter(mp => mp.team === 'japao') || [] },
                          { name: 'URUGUAI', code: 'uruguai', color: '#38bdf8', list: match.match_players?.filter(mp => mp.team === 'uruguai') || [] }
                        ].map(t => {
                          const isTeamChampion = match.champion_team === t.code;
                          const isTeamRunnerUp = match.runner_up_team === t.code;
                          const isTeamRalabosta = (() => {
                            if (match.team_count === 4) return match.fourth_place_team === t.code;
                            if (match.team_count === 3) return match.third_place_team === t.code;
                            return false;
                          })();

                          return (
                            <div key={t.name} style={{ backgroundColor: 'rgba(255,255,255,0.01)', border: '1px solid rgba(255,255,255,0.02)', borderRadius: '10px', padding: '10px' }}>
                              <div style={{ color: t.color, fontSize: '0.8rem', fontWeight: 800, borderBottom: '1px solid rgba(255,255,255,0.04)', paddingBottom: '4px', marginBottom: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span>{t.name}</span>
                                  {isTeamChampion && (
                                    <span style={{ fontSize: '0.65rem', color: '#fbbf24', backgroundColor: 'rgba(251,191,38,0.1)', padding: '1px 4px', borderRadius: '4px', fontWeight: 800 }}>
                                      🏆 CAMPEÃO
                                    </span>
                                  )}
                                  {isTeamRunnerUp && (
                                    <span style={{ fontSize: '0.65rem', color: '#94a3b8', backgroundColor: 'rgba(148,163,184,0.1)', padding: '1px 4px', borderRadius: '4px', fontWeight: 800 }}>
                                      🥈 VICE
                                    </span>
                                  )}
                                </div>
                                <span style={{ color: 'var(--text-muted)' }}>{t.list.length}</span>
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                {t.list.length > 0 ? (
                                  t.list.map(mp => {
                                    const stats = (match.match_player_stats || []).find(st => st.player_id === mp.player_id);
                                    return (
                                      <div key={mp.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                          {mp.player?.photo_url ? (
                                            <img src={mp.player.photo_url} alt={mp.player.name} loading="lazy" decoding="async" style={{ width: '20px', height: '20px', borderRadius: '50%', objectFit: 'cover' }} />
                                          ) : (
                                            <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: '#262626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                              <User size={10} style={{ color: 'var(--text-muted)' }} />
                                            </div>
                                          )}
                                          {mp.shirt_number != null && (
                                            <div style={{
                                              backgroundColor: '#fff',
                                              color: '#000',
                                              fontSize: '0.7rem',
                                              fontWeight: 800,
                                              padding: '2px 5px',
                                              borderRadius: '4px',
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'center',
                                              minWidth: '22px'
                                            }}>
                                              {String(mp.shirt_number).padStart(2, '0')}
                                            </div>
                                          )}
                                          <span style={{ fontWeight: 500, color: 'var(--text-primary)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                            {mp.player?.name || 'Jogador Excluído'}
                                            {isTeamChampion ? (
                                              <span style={{ fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center' }} title="Campeão">🏆</span>
                                            ) : isTeamRalabosta ? (
                                              <span style={{ fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center' }} title="Ralabosta">💩</span>
                                            ) : null}
                                            {mp.category_at_match === 'Diarista' && (
                                              <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>(Diarista)</span>
                                            )}
                                          </span>
                                        </div>
                                        {mp.category_at_match === 'Mensalista' && stats && (
                                          <div style={{ display: 'flex', gap: '4px', fontSize: '0.65rem', fontWeight: 700 }}>
                                            {stats.goals > 0 && <span style={{ color: '#ffffff', backgroundColor: 'rgba(255,255,255,0.08)', padding: '1px 5px', borderRadius: '4px' }}>G {stats.goals}</span>}
                                            {stats.assists > 0 && <span style={{ color: '#818cf8', backgroundColor: 'rgba(99,102,241,0.08)', padding: '1px 5px', borderRadius: '4px' }}>A {stats.assists}</span>}
                                            {stats.yellow_cards > 0 && <span style={{ color: '#eab308', backgroundColor: 'rgba(234,179,8,0.1)', padding: '1px 5px', borderRadius: '4px' }}>🟨 {stats.yellow_cards}</span>}
                                            {stats.blue_cards > 0 && <span style={{ color: '#38bdf8', backgroundColor: 'rgba(56,189,248,0.1)', padding: '1px 5px', borderRadius: '4px' }}>🟦 {stats.blue_cards}</span>}
                                            {stats.red_cards > 0 && <span style={{ color: '#ef4444', backgroundColor: 'rgba(239,68,68,0.1)', padding: '1px 5px', borderRadius: '4px' }}>🟥 {stats.red_cards}</span>}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })
                                ) : (
                                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>Sem escalação</span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                        </div>
                      )}
                    </div>
                  )}
                </article>

                {match.status === 'in_progress' && onOpenTabela && (
                  <button
                    type="button"
                    data-testid={`btn-open-tabela-${match.id}`}
                    onClick={onOpenTabela}
                    style={{
                      width: '100%',
                      minHeight: '52px',
                      padding: '12px 18px',
                      borderRadius: '16px',
                      background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.96) 0%, rgba(10, 15, 26, 0.98) 100%)',
                      border: '1.5px solid rgba(255, 215, 0, 0.55)',
                      boxShadow: '0 0 14px rgba(255, 215, 0, 0.2)',
                      color: '#FFD700',
                      fontSize: '0.9rem',
                      fontWeight: 800,
                      letterSpacing: '0.05em',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '10px',
                      cursor: 'pointer',
                      boxSizing: 'border-box'
                    }}
                  >
                    <Trophy size={18} />
                    <span>ABRIR TABELA DE JOGOS</span>
                  </button>
                )}

                {match.status === 'in_progress' && (
                  <button
                    type="button"
                    data-testid={`btn-copy-whatsapp-${match.id}`}
                    onClick={() => handleCopyMatchForWhatsApp(match)}
                    style={{
                      width: '100%',
                      minHeight: '64px',
                      padding: '16px 20px',
                      borderRadius: '18px',
                      background: isCopied
                        ? 'linear-gradient(135deg, rgba(22, 101, 52, 0.96) 0%, rgba(5, 46, 22, 0.98) 100%)'
                        : 'linear-gradient(135deg, rgba(6, 46, 25, 0.95) 0%, rgba(4, 22, 14, 0.98) 100%)',
                      border: isCopied ? '2px solid #4ade80' : '1.5px solid #25D366',
                      boxShadow: isCopied
                        ? '0 0 24px rgba(74, 222, 128, 0.5), inset 0 0 14px rgba(74, 222, 128, 0.2)'
                        : '0 0 18px rgba(37, 211, 102, 0.35), inset 0 0 12px rgba(37, 211, 102, 0.12)',
                      color: '#ffffff',
                      fontSize: '0.95rem',
                      fontWeight: 800,
                      letterSpacing: '0.06em',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '12px',
                      cursor: 'pointer',
                      boxSizing: 'border-box',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    {!isCopied && (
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
                    <span
                      style={{
                        textShadow: isCopied
                          ? '0 0 10px rgba(74, 222, 128, 0.7)'
                          : '0 0 10px rgba(37, 211, 102, 0.45)'
                      }}
                    >
                      {isCopied ? '✅ ESCALAÇÃO COPIADA!' : 'COPIAR PARA WHATSAPP'}
                    </span>
                  </button>
                )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="dashboard-card dashboard-card--neon" style={{ padding: '48px 16px', textAlign: 'center', color: 'var(--text-secondary)' }}>
            Nenhuma partida registrada{seasonFilter !== 'all' ? ` para a temporada ${seasonFilter}.` : '.'}
          </div>
        )}

        {whatsappToast && (
          <div
            role="status"
            aria-live="polite"
            data-testid="whatsapp-copy-toast"
            style={{
              position: 'fixed',
              bottom: '86px',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 1200,
              background: 'linear-gradient(135deg, rgba(6, 78, 59, 0.96) 0%, rgba(5, 46, 22, 0.98) 100%)',
              border: '1.5px solid #25D366',
              boxShadow: '0 8px 28px rgba(0, 0, 0, 0.65), 0 0 18px rgba(37, 211, 102, 0.45)',
              color: '#ffffff',
              padding: '12px 18px',
              borderRadius: '14px',
              fontSize: '0.84rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              whiteSpace: 'nowrap',
              maxWidth: 'calc(100vw - 32px)',
              boxSizing: 'border-box'
            }}
          >
            <CheckCircle2 size={18} style={{ color: '#4ade80', flexShrink: 0 }} />
            <span>{whatsappToast}</span>
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // VIEW: CREATE (WIZARD STEP 1: CONFIG)
  // ==========================================
  if ((view === 'create' || view === 'edit') && step === 'config') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
        {view === 'create' && noActiveSeasonBanner}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button 
            onClick={() => { setView('list'); resetWizardStates(); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              backgroundColor: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.08)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              transition: 'var(--transition)'
            }}
          >
            <ChevronLeft size={20} />
          </button>
          <div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, background: 'linear-gradient(135deg, #ffffff, #a3a3a3)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              {view === 'edit' ? 'Editar Partida' : 'Nova Partida'}
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '4px' }}>
              {view === 'edit' ? 'Edite as informações da partida e os jogadores.' : 'Configure a partida e selecione os jogadores.'}
            </p>
          </div>
        </div>

        <section className="dashboard-card dashboard-card--neon">
          <div className="card-header">
            <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Calendar size={18} style={{ color: '#818cf8' }} /> Dados da Partida
            </span>
          </div>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label htmlFor="match-date" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>DATA</label>
              <input 
                id="match-date"
                type="date" 
                value={matchDate} 
                onChange={(e) => { setMatchDate(e.target.value); setValidationError(null); }}
                required
                style={{
                  width: '100%',
                  padding: '12px',
                  backgroundColor: 'rgba(255,255,255,0.02)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '12px',
                  color: 'var(--text-primary)',
                  fontFamily: 'inherit',
                  fontSize: '0.95rem'
                }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '12px' }}>
              <div>
                <label htmlFor="match-time" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>HORÁRIO</label>
                <input 
                  id="match-time"
                  type="time" 
                  value={matchTime} 
                  onChange={(e) => { setMatchTime(e.target.value); setValidationError(null); }}
                  required
                  style={{
                    width: '100%',
                    padding: '12px',
                    backgroundColor: 'rgba(255,255,255,0.02)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '12px',
                    color: 'var(--text-primary)',
                    fontFamily: 'inherit',
                    fontSize: '0.95rem'
                  }}
                />
              </div>
              
              <div>
                <label htmlFor="match-location" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>LOCAL</label>
                <div style={{ position: 'relative' }}>
                  <MapPin size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input 
                    id="match-location"
                    type="text" 
                    placeholder="Arena Gol de Ouro • Campo A"
                    value={matchLocation} 
                    onChange={(e) => { setMatchLocation(e.target.value); setValidationError(null); }}
                    required
                    style={{
                      width: '100%',
                      padding: '12px 12px 12px 36px',
                      backgroundColor: 'rgba(255,255,255,0.02)',
                      border: '1px solid rgba(255,255,255,0.08)',
                      borderRadius: '12px',
                      color: 'var(--text-primary)',
                      fontFamily: 'inherit',
                      fontSize: '0.95rem'
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>QUANTIDADE DE TIMES</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {[2, 3, 4].map(num => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        if (teamBrasil.length > 0 || teamPortugal.length > 0 || teamJapao.length > 0 || teamUruguai.length > 0) {
                          if (!confirm('Alterar o número de times limpará a distribuição atual. Continuar?')) return;
                          clearTeams();
                        }
                        setNumberOfTeams(num as 2 | 3 | 4);
                      }}
                      disabled={saving}
                      style={{
                        flex: 1,
                        padding: '10px 0',
                        backgroundColor: numberOfTeams === num ? '#6366f1' : 'rgba(255,255,255,0.03)',
                        border: `1px solid ${numberOfTeams === num ? '#6366f1' : 'rgba(255,255,255,0.08)'}`,
                        borderRadius: '8px',
                        color: numberOfTeams === num ? '#ffffff' : 'var(--text-secondary)',
                        fontWeight: 700,
                        fontSize: '0.85rem',
                        cursor: saving ? 'not-allowed' : 'pointer',
                        transition: 'var(--transition)'
                      }}
                    >
                      {num} Times
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="dashboard-card dashboard-card--neon" style={{ gap: '12px' }}>
          <div className="card-header" style={{ marginBottom: '4px' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Users size={18} style={{ color: '#818cf8' }} /> Jogadores
              </span>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                Selecione quem participará desta partida.
              </span>
            </div>
          </div>

          <div style={{ position: 'relative', width: '100%' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input 
              type="text" 
              placeholder="Buscar jogador..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 10px 10px 36px',
                backgroundColor: 'rgba(255,255,255,0.02)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '10px',
                color: 'var(--text-primary)',
                fontFamily: 'inherit',
                fontSize: '0.9rem'
              }}
            />
          </div>

          <div style={{ 
            display: 'flex', 
            flexDirection: 'row', 
            alignItems: 'center', 
            justifyContent: 'space-between', 
            flexWrap: 'wrap', 
            gap: '8px', 
            padding: '6px 0', 
            borderBottom: '1px solid rgba(255,255,255,0.04)', 
            marginBottom: '4px' 
          }}>
            <button 
              onClick={toggleSelectAll}
              disabled={filteredPlayers.length === 0}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background: 'none',
                border: 'none',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                fontSize: '0.85rem',
                fontWeight: 600,
                padding: '4px 0',
                flexShrink: 0
              }}
            >
              <div style={{
                width: '18px',
                height: '18px',
                borderRadius: '4px',
                border: '1.5px solid rgba(255,255,255,0.3)',
                backgroundColor: isAllSelected ? '#6366f1' : isSomeSelected ? 'rgba(99,102,241,0.3)' : 'transparent',
                borderColor: (isAllSelected || isSomeSelected) ? '#6366f1' : 'rgba(255,255,255,0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'var(--transition)'
              }}>
                {isAllSelected && <Check size={12} style={{ color: '#ffffff' }} />}
                {isSomeSelected && <div style={{ width: '8px', height: '2px', backgroundColor: '#ffffff' }} />}
              </div>
              Selecionar todos
            </button>
            
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '12px', 
              fontSize: '0.8rem', 
              color: 'var(--text-secondary)',
              flexWrap: 'wrap'
            }}>
              <span>
                Exibindo <strong style={{ color: 'var(--text-primary)' }}>{filteredPlayers.length}</strong> de <strong style={{ color: 'var(--text-primary)' }}>{players.length}</strong>
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                Selecionados: <strong style={{ 
                  color: '#818cf8', 
                  backgroundColor: 'rgba(99, 102, 241, 0.15)', 
                  padding: '2px 8px', 
                  borderRadius: '6px',
                  border: '1px solid rgba(99, 102, 241, 0.25)',
                  fontWeight: 700
                }}>{selectedPlayerIds.size}</strong>
              </span>
            </div>
          </div>

          {filteredPlayers.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '350px', overflowY: 'auto', paddingRight: '4px' }}>
              {filteredPlayers.map((player) => {
                const isSelected = selectedPlayerIds.has(player.id);
                return (
                  <div 
                    key={player.id}
                    onClick={() => togglePlayerSelection(player.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      backgroundColor: isSelected ? 'rgba(99,102,241,0.06)' : 'rgba(255,255,255,0.01)',
                      border: '1.5px solid',
                      borderColor: isSelected ? '#6366f1' : 'rgba(255,255,255,0.04)',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease-in-out'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      {player.photo_url ? (
                        <img 
                          src={player.photo_url} 
                          alt={player.name} 
                          style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', border: '1px solid #3f3f46' }}
                        />
                      ) : (
                        <div style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: '#262626', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #3f3f46' }}>
                          <User size={20} style={{ color: 'var(--text-muted)' }} />
                        </div>
                      )}
                      
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>{player.name}</span>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '1px' }}>
                          {player.position || 'Sem posição'}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                        <span style={{ 
                          fontSize: '0.65rem', 
                          fontWeight: 700, 
                          color: player.category === 'Mensalista' ? 'var(--success)' : 'var(--danger)',
                          textTransform: 'uppercase'
                        }}>
                          {player.category}
                        </span>
                        {player.category === 'Diarista' && (
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                            {`R$ ${defaultDailyFee.toFixed(2)}`}
                          </span>
                        )}
                      </div>

                      <div style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '50%',
                        border: '2px solid',
                        borderColor: isSelected ? '#6366f1' : 'rgba(255,255,255,0.15)',
                        backgroundColor: isSelected ? '#6366f1' : 'transparent',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        transition: 'all 0.2s ease-in-out'
                      }}>
                        {isSelected && <Check size={12} style={{ color: '#ffffff', strokeWidth: 3 }} />}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              Nenhum jogador cadastrado.
            </div>
          )}
        </section>

        <section className="dashboard-card dashboard-card--neon">
          <div className="card-header">
            <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <TrendingUp size={18} style={{ color: '#818cf8' }} /> Resumo
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '6px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Jogadores selecionados</span>
              <strong style={{ color: 'var(--text-primary)' }}>{totalSelected}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '6px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Mensalistas</span>
              <strong style={{ color: 'var(--success)' }}>{totalMensalistas}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '6px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Diaristas</span>
              <strong style={{ color: 'var(--danger)' }}>{totalDiaristas}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '4px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Total previsto das diárias</span>
              <strong style={{ fontSize: '1.05rem', color: '#818cf8' }}>R$ {totalEstimatedFees.toFixed(2)}</strong>
            </div>
          </div>
        </section>

        {validationError && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px', borderRadius: '12px', backgroundColor: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.25)', color: 'var(--danger)', fontSize: '0.85rem' }}>
            <AlertCircle size={16} />
            <span>{validationError}</span>
          </div>
        )}

        <button 
          onClick={handleContinueToTeams}
          style={{
            width: '100%',
            padding: '14px',
            backgroundColor: '#6366f1',
            border: 'none',
            borderRadius: '14px',
            color: '#ffffff',
            fontWeight: 700,
            fontSize: '1rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            transition: 'var(--transition)',
            boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)'
          }}
          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#4f46e5'}
          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#6366f1'}
        >
          <span>Continuar</span>
          <ChevronRight size={18} />
        </button>
      </div>
    );
  }

  // ==========================================
  // VIEW: STATS (LAUNCHING STATS FOR MATCH)
  // ==========================================
  if (view === 'stats' && activeMatchForStats) {
    const formattedDate = activeMatchForStats.match_date.split('-').reverse().join('/');
    const matchPlayers = activeMatchForStats.match_players || [];
    
    // Group match participants by team
    const teamBrasilStats = matchPlayers.filter(mp => mp.team === 'brasil');
    const teamPortugalStats = matchPlayers.filter(mp => mp.team === 'portugal');
    const teamJapaoStats = matchPlayers.filter(mp => mp.team === 'japao');
    const teamUruguaiStats = matchPlayers.filter(mp => mp.team === 'uruguai');

    // Validate if classification is complete and clean based on team_count
    const teamCount = activeMatchForStats.team_count || 4;
    const isClassificationValid = (() => {
      if (!championTeam || !runnerUpTeam) return false;
      if (teamCount === 2) {
        return championTeam !== runnerUpTeam;
      }
      if (teamCount === 3) {
        if (!thirdPlaceTeam) return false;
        return new Set([championTeam, runnerUpTeam, thirdPlaceTeam]).size === 3;
      }
      if (teamCount === 4) {
        if (!thirdPlaceTeam || !fourthPlaceTeam) return false;
        return new Set([championTeam, runnerUpTeam, thirdPlaceTeam, fourthPlaceTeam]).size === 4;
      }
      return false;
    })();

    // Sum summary stats for the top banner dynamically (Mensalistas only)
    const sumGoals = Object.values(localStats).reduce((sum, s) => sum + s.goals, 0);
    const sumAssists = Object.values(localStats).reduce((sum, s) => sum + s.assists, 0);
    const sumYellow = Object.values(localStats).reduce((sum, s) => sum + s.yellow, 0);
    const sumBlue = Object.values(localStats).reduce((sum, s) => sum + s.blue, 0);
    const sumRed = Object.values(localStats).reduce((sum, s) => sum + s.red, 0);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
        {/* HEADER */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button 
            onClick={() => { setView('list'); resetWizardStates(); }}
            disabled={saving}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              backgroundColor: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.08)',
              color: 'var(--text-primary)',
              cursor: saving ? 'not-allowed' : 'pointer',
              transition: 'var(--transition)'
            }}
          >
            <ChevronLeft size={20} />
          </button>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, background: 'linear-gradient(135deg, #ffffff, #a3a3a3)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              {activeMatchForStats.status === 'finished' ? 'Corrigir Histórico' : 'Estatísticas da Partida'}
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '2px' }}>
              {activeMatchForStats.status === 'finished' ? 'Ajuste as estatísticas e classificação final da partida finalizada.' : 'Lançamento de estatísticas e classificação final.'}
            </p>
          </div>
        </div>

        {activeMatchForStats.status === 'finished' && can('edit_match') && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px', borderRadius: '12px', backgroundColor: 'rgba(234,179,8,0.15)', border: '1px solid rgba(234,179,8,0.25)', color: '#f59e0b', fontSize: '0.85rem', fontWeight: 600 }}>
              ⚠️ Editando partida finalizada (Correção de Histórico)
            </div>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <button
                onClick={async () => {
                  const { drawHistory, lastTeamMap: fetchedLastTeamMap, championInfo, queryTimeMs } = await fetchDrawHistoryAndChampion(activeMatchForStats.id);
                  setDrawHistoryMap(drawHistory);
                  setLastTeamMap(fetchedLastTeamMap);
                  setLastChampionInfo(championInfo);
                  setLastDrawQueryTimeMs(queryTimeMs);
                  setUnlockedChampionPlayerIds(new Set());
                  setEditingMatchId(activeMatchForStats.id);
                  setMatchDate(activeMatchForStats.match_date);
                  setMatchTime(activeMatchForStats.match_time.slice(0, 5));
                  setMatchLocation((activeMatchForStats.location || '').split('|')[0]);
                  
                  const participantIds = new Set((activeMatchForStats.match_players || []).map(mp => mp.player_id));
                  setSelectedPlayerIds(participantIds);
                  
                  const brasilList: Player[] = [];
                  const portugalList: Player[] = [];
                  const japaoList: Player[] = [];
                  const uruguaiList: Player[] = [];
                  (activeMatchForStats.match_players || []).forEach(mp => {
                    const originalPlayer = players.find(pl => pl.id === mp.player_id);
                    const mappedPlayer: Player = originalPlayer ? { ...originalPlayer, category: mp.category_at_match, shirt_number: mp.shirt_number } : {
                      id: mp.player_id,
                      name: mp.player?.name || 'Jogador Excluído',
                      birth_date: null,
                      position: mp.player?.position || null,
                      category: mp.category_at_match,
                      fee: mp.daily_fee_at_match,
                      photo_url: mp.player?.photo_url || null,
                      is_active: true,
                      shirt_number: mp.shirt_number
                    };
                    if (mp.team === 'brasil') brasilList.push(mappedPlayer);
                    if (mp.team === 'portugal') portugalList.push(mappedPlayer);
                    if (mp.team === 'japao') japaoList.push(mappedPlayer);
                    if (mp.team === 'uruguai') uruguaiList.push(mappedPlayer);
                  });
                  setTeamBrasil(brasilList);
                  setTeamPortugal(portugalList);
                  setTeamJapao(japaoList);
                  setTeamUruguai(uruguaiList);
                  
                  const distributedIds = new Set([...brasilList.map(p => p.id), ...portugalList.map(p => p.id), ...japaoList.map(p => p.id), ...uruguaiList.map(p => p.id)]);
                  const undelivered = players.filter(p => participantIds.has(p.id) && !distributedIds.has(p.id));
                  setAvailablePlayers(undelivered);
                  
                  setStep('config');
                  setView('edit');
                }}
                style={{
                  padding: '10px',
                  backgroundColor: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '10px',
                  color: 'var(--text-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 650,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                  transition: 'var(--transition)'
                }}
              >
                ✏️ Editar Dados (Data/Local)
              </button>
              
              <button
                onClick={async () => {
                  const { drawHistory, lastTeamMap: fetchedLastTeamMap, championInfo, queryTimeMs } = await fetchDrawHistoryAndChampion(activeMatchForStats.id);
                  setDrawHistoryMap(drawHistory);
                  setLastTeamMap(fetchedLastTeamMap);
                  setLastChampionInfo(championInfo);
                  setLastDrawQueryTimeMs(queryTimeMs);
                  setUnlockedChampionPlayerIds(new Set());
                  setEditingMatchId(activeMatchForStats.id);
                  setMatchDate(activeMatchForStats.match_date);
                  setMatchTime(activeMatchForStats.match_time.slice(0, 5));
                  setMatchLocation((activeMatchForStats.location || '').split('|')[0]);
                  
                  const participantIds = new Set((activeMatchForStats.match_players || []).map(mp => mp.player_id));
                  setSelectedPlayerIds(participantIds);
                  
                  const brasilList: Player[] = [];
                  const portugalList: Player[] = [];
                  const japaoList: Player[] = [];
                  const uruguaiList: Player[] = [];
                  (activeMatchForStats.match_players || []).forEach(mp => {
                    const originalPlayer = players.find(pl => pl.id === mp.player_id);
                    const mappedPlayer: Player = originalPlayer ? { ...originalPlayer, category: mp.category_at_match, shirt_number: mp.shirt_number } : {
                      id: mp.player_id,
                      name: mp.player?.name || 'Jogador Excluído',
                      birth_date: null,
                      position: mp.player?.position || null,
                      category: mp.category_at_match,
                      fee: mp.daily_fee_at_match,
                      photo_url: mp.player?.photo_url || null,
                      is_active: true,
                      shirt_number: mp.shirt_number
                    };
                    if (mp.team === 'brasil') brasilList.push(mappedPlayer);
                    if (mp.team === 'portugal') portugalList.push(mappedPlayer);
                    if (mp.team === 'japao') japaoList.push(mappedPlayer);
                    if (mp.team === 'uruguai') uruguaiList.push(mappedPlayer);
                  });
                  setTeamBrasil(brasilList);
                  setTeamPortugal(portugalList);
                  setTeamJapao(japaoList);
                  setTeamUruguai(uruguaiList);
                  
                  const distributedIds = new Set([...brasilList.map(p => p.id), ...portugalList.map(p => p.id), ...japaoList.map(p => p.id), ...uruguaiList.map(p => p.id)]);
                  const undelivered = players.filter(p => participantIds.has(p.id) && !distributedIds.has(p.id));
                  setAvailablePlayers(undelivered);
                  
                  setStep('teams');
                  setView('edit');
                }}
                style={{
                  padding: '10px',
                  backgroundColor: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '10px',
                  color: 'var(--text-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 650,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                  transition: 'var(--transition)'
                }}
              >
                🏃‍♂️ Editar Escalação (Times)
              </button>
            </div>
          </div>
        )}

        {/* MATCH DETAILS & STATS SUMMARY BANNER */}
        <section className="dashboard-card dashboard-card--neon" style={{ gap: '12px', backgroundColor: 'rgba(99,102,241,0.01)', border: '1px solid rgba(99,102,241,0.1)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '10px', textAlign: 'center', fontSize: '0.78rem', borderBottom: '1px solid rgba(255,255,255,0.04)', paddingBottom: '8px' }}>
            <div>
              <span style={{ display: 'block', color: 'var(--text-secondary)', marginBottom: '2px' }}>Data</span>
              <strong style={{ color: 'var(--text-primary)' }}>{formattedDate}</strong>
            </div>
            <div>
              <span style={{ display: 'block', color: 'var(--text-secondary)', marginBottom: '2px' }}>Horário</span>
              <strong style={{ color: 'var(--text-primary)' }}>{activeMatchForStats.match_time.slice(0, 5)}</strong>
            </div>
            <div>
              <span style={{ display: 'block', color: 'var(--text-secondary)', marginBottom: '2px' }}>Local</span>
              <strong style={{ color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>{(activeMatchForStats.location || '').split('|')[0]}</strong>
            </div>
            <div>
              <span style={{ display: 'block', color: 'var(--text-secondary)', marginBottom: '2px' }}>Jogadores</span>
              <strong style={{ color: 'var(--text-primary)' }}>{matchPlayers.length}</strong>
            </div>
          </div>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '6px', textAlign: 'center' }}>
            <div style={{ backgroundColor: 'rgba(255,255,255,0.02)', padding: '6px 4px', borderRadius: '8px' }}>
              <span style={{ display: 'block', fontSize: '0.62rem', fontWeight: 600, color: 'var(--text-secondary)' }}>GOLS</span>
              <strong style={{ fontSize: '0.95rem', color: '#ffffff' }}>{sumGoals}</strong>
            </div>
            <div style={{ backgroundColor: 'rgba(255,255,255,0.02)', padding: '6px 4px', borderRadius: '8px' }}>
              <span style={{ display: 'block', fontSize: '0.62rem', fontWeight: 600, color: 'var(--text-secondary)' }}>ASSIST.</span>
              <strong style={{ fontSize: '0.95rem', color: '#818cf8' }}>{sumAssists}</strong>
            </div>
            <div style={{ backgroundColor: 'rgba(255,255,255,0.02)', padding: '6px 4px', borderRadius: '8px' }}>
              <span style={{ display: 'block', fontSize: '0.62rem', fontWeight: 600, color: 'var(--text-secondary)' }}>AMAR.</span>
              <strong style={{ fontSize: '0.95rem', color: '#eab308' }}>{sumYellow}</strong>
            </div>
            <div style={{ backgroundColor: 'rgba(255,255,255,0.02)', padding: '6px 4px', borderRadius: '8px' }}>
              <span style={{ display: 'block', fontSize: '0.62rem', fontWeight: 600, color: 'var(--text-secondary)' }}>AZUIS</span>
              <strong style={{ fontSize: '0.95rem', color: '#38bdf8' }}>{sumBlue}</strong>
            </div>
            <div style={{ backgroundColor: 'rgba(255,255,255,0.02)', padding: '6px 4px', borderRadius: '8px' }}>
              <span style={{ display: 'block', fontSize: '0.62rem', fontWeight: 600, color: 'var(--text-secondary)' }}>VERM.</span>
              <strong style={{ fontSize: '0.95rem', color: '#ef4444' }}>{sumRed}</strong>
            </div>
          </div>
        </section>

        {/* STATS POR TIME CARD */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {[
            { label: 'BRASIL', code: 'brasil', color: '#22c55e', bg: 'rgba(34,197,94,0.01)', list: teamBrasilStats },
            { label: 'PORTUGAL', code: 'portugal', color: '#ef4444', bg: 'rgba(239,68,68,0.01)', list: teamPortugalStats },
            { label: 'JAPÃO', code: 'japao', color: '#ffffff', bg: 'rgba(255,255,255,0.01)', list: teamJapaoStats },
            { label: 'URUGUAI', code: 'uruguai', color: '#38bdf8', bg: 'rgba(56,189,248,0.01)', list: teamUruguaiStats }
          ].map((team) => {
            const teamMensalistas = team.list.filter(mp => mp.category_at_match === 'Mensalista').length;
            const teamDiaristas = team.list.filter(mp => mp.category_at_match === 'Diarista').length;
            
            const isChampion = championTeam === team.code;
            const isRunnerUp = runnerUpTeam === team.code;
            const isExpanded = expandedTeamsStats[team.code];
            const toggleExpansion = () => {
              setExpandedTeamsStats(prev => ({
                ...prev,
                [team.code]: !prev[team.code]
              }));
            };

            return (
              <div key={team.label} className="dashboard-card" style={{ borderLeft: `4px solid ${team.color}`, backgroundColor: team.bg, gap: isExpanded ? '12px' : '0px' }}>
                <div 
                  onClick={toggleExpansion}
                  style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center', 
                    cursor: 'pointer',
                    userSelect: 'none'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800, fontSize: '0.95rem', color: team.color }}>{team.label}</span>
                    {isChampion && (
                      <span style={{ fontSize: '0.72rem', color: '#fbbf24', backgroundColor: 'rgba(251,191,38,0.1)', padding: '2px 6px', borderRadius: '4px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        🏆 CAMPEÃO
                      </span>
                    )}
                    {isRunnerUp && (
                      <span style={{ fontSize: '0.72rem', color: '#94a3b8', backgroundColor: 'rgba(148,163,184,0.1)', padding: '2px 6px', borderRadius: '4px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        🥈 VICE
                      </span>
                    )}
                  </div>
                  
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      {team.list.length} jog. ({teamMensalistas} M • {teamDiaristas} D)
                    </span>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); toggleExpansion(); }}
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '50%',
                        backgroundColor: 'rgba(255,255,255,0.03)',
                        border: '1px solid rgba(255,255,255,0.08)',
                        color: 'var(--text-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        padding: 0,
                        transition: 'var(--transition)'
                      }}
                    >
                      {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </button>
                  </div>
                </div>
                
                {isExpanded && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '4px', borderTop: '1px solid rgba(255,255,255,0.04)', paddingTop: '10px' }}>
                    {team.list.length > 0 ? (
                      team.list.map((mp) => {
                        const isDiarista = mp.category_at_match === 'Diarista';
                        const stats = localStats[mp.player_id] || { goals: 0, assists: 0, yellow: 0, blue: 0, red: 0 };
                        
                        return (
                          <div key={mp.id} style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px', borderRadius: '12px', backgroundColor: 'rgba(255,255,255,0.015)', border: '1px solid rgba(255,255,255,0.03)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                {mp.player?.photo_url ? (
                                  <img src={mp.player.photo_url} alt={mp.player.name} loading="lazy" decoding="async" style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover' }} />
                                ) : (
                                  <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: '#262626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <User size={16} style={{ color: 'var(--text-muted)' }} />
                                  </div>
                                )}

                                {mp.shirt_number != null && (
                                  <div style={{ 
                                    backgroundColor: '#fff', 
                                    color: '#000', 
                                    fontSize: '0.75rem', 
                                    fontWeight: 800, 
                                    padding: '2px 6px', 
                                    borderRadius: '4px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    minWidth: '24px'
                                  }}>
                                    {String(mp.shirt_number).padStart(2, '0')}
                                  </div>
                                )}

                                <div style={{ display: 'flex', flexDirection: 'column' }}>
                                  <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                    {mp.player?.name}
                                    {isDiarista && (
                                      <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 500 }}>(Diarista)</span>
                                    )}
                                    {isChampion && !isDiarista && (
                                      <Trophy size={12} style={{ color: '#fbbf24' }} />
                                    )}
                                  </span>
                                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{mp.player?.position || 'Sem posição'}</span>
                                </div>
                              </div>

                              {isDiarista ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-end' }}>
                                  <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontStyle: 'italic', fontWeight: 500, backgroundColor: 'rgba(255,255,255,0.03)', padding: '2px 8px', borderRadius: '6px' }}>
                                    Diarista — não contabiliza estatísticas
                                  </span>
                                  {mp.payment_status === 'paid' ? (
                                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', fontWeight: 700, color: '#22c55e', backgroundColor: 'rgba(34,197,94,0.15)', padding: '4px 10px', borderRadius: '6px', border: '1px solid rgba(34,197,94,0.3)' }}>
                                      <CheckCircle2 size={12} /> PAGO
                                    </span>
                                  ) : (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      {mp.payment_status === 'pending' ? (
                                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#ef4444', backgroundColor: 'rgba(239,68,68,0.15)', padding: '4px 10px', borderRadius: '6px', border: '1px solid rgba(239,68,68,0.3)' }}>
                                          PENDENTE
                                        </span>
                                      ) : (
                                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#f59e0b', backgroundColor: 'rgba(245,158,11,0.15)', padding: '4px 10px', borderRadius: '6px', border: '1px solid rgba(245,158,11,0.3)' }}>
                                          ? DESCONHECIDO
                                        </span>
                                      )}
                                      
                                      <div style={{ display: 'flex', gap: '4px' }}>
                                        <button
                                          onClick={(e) => { e.stopPropagation(); handleToggleDiaristaPayment(mp.player_id, mp.match_id, mp.payment_status || 'unknown', 'paid'); }}
                                          disabled={paymentUpdatingId === mp.player_id}
                                          style={{ padding: '4px 10px', borderRadius: '6px', backgroundColor: '#22c55e', border: 'none', color: '#ffffff', fontSize: '0.7rem', fontWeight: 700, cursor: paymentUpdatingId === mp.player_id ? 'not-allowed' : 'pointer', opacity: paymentUpdatingId === mp.player_id ? 0.5 : 1 }}
                                        >
                                          {paymentUpdatingId === mp.player_id ? '...' : 'MARCAR PAGO'}
                                        </button>
                                        
                                        {mp.payment_status !== 'pending' && (
                                          <button
                                            onClick={(e) => { e.stopPropagation(); handleToggleDiaristaPayment(mp.player_id, mp.match_id, mp.payment_status || 'unknown', 'pending'); }}
                                            disabled={paymentUpdatingId === mp.player_id}
                                            style={{ padding: '4px 10px', borderRadius: '6px', backgroundColor: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-primary)', fontSize: '0.7rem', fontWeight: 700, cursor: paymentUpdatingId === mp.player_id ? 'not-allowed' : 'pointer', opacity: paymentUpdatingId === mp.player_id ? 0.5 : 1 }}
                                          >
                                            PENDENTE
                                        </button>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                (() => {
                                  const tCount = activeMatchForStats.team_count || 4;
                                  const isRala = (tCount === 3 && thirdPlaceTeam && mp.team === thirdPlaceTeam) ||
                                                 (tCount === 4 && fourthPlaceTeam && mp.team === fourthPlaceTeam);
                                  if (isRala) {
                                    return (
                                      <span style={{ fontSize: '0.72rem', color: '#f59e0b', backgroundColor: 'rgba(245,158,11,0.1)', padding: '2px 8px', borderRadius: '6px', fontWeight: 700 }}>
                                        💩 RALABOSTA
                                      </span>
                                    );
                                  }
                                  return null;
                                })()
                              )}
                            </div>

                            {/* CONTROLES ESTATÍSTICOS (APENAS MENSALISTA) */}
                            {!isDiarista && (
                              <div style={{ 
                                display: 'grid', 
                                gridTemplateColumns: 'repeat(5, 1fr)', 
                                gap: '4px', 
                                borderTop: '1px solid rgba(255,255,255,0.04)', 
                                paddingTop: '8px', 
                                marginTop: '4px',
                                textAlign: 'center'
                              }}>
                                {[
                                  { label: 'Gols', field: 'goals' as const, color: '#ffffff' },
                                  { label: 'Assist.', field: 'assists' as const, color: '#818cf8' },
                                  { label: 'Amarelo', field: 'yellow' as const, color: '#eab308' },
                                  { label: 'Azul', field: 'blue' as const, color: '#38bdf8' },
                                  { label: 'Vermelho', field: 'red' as const, color: '#ef4444' }
                                ].map((stat) => (
                                  <div key={stat.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.65rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.2px' }}>{stat.label}</span>
                                    <span style={{ fontSize: '1.15rem', fontWeight: 800, color: stat.color, margin: '2px 0' }}>{stats[stat.field]}</span>
                                    {can('edit_match') && (
                                      <div style={{ display: 'flex', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                                        <button 
                                          onClick={() => handleUpdateStat(mp.player_id, stat.field, -1)}
                                          disabled={saving}
                                          style={{ border: 'none', background: 'none', color: 'var(--text-primary)', padding: '4px 6px', fontSize: '0.75rem', fontWeight: 900, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '22px', height: '22px' }}
                                        >
                                          -
                                        </button>
                                        <div style={{ width: '1px', height: '12px', backgroundColor: 'rgba(255,255,255,0.08)' }} />
                                        <button 
                                          onClick={() => handleUpdateStat(mp.player_id, stat.field, 1)}
                                          disabled={saving}
                                          style={{ border: 'none', background: 'none', color: 'var(--text-primary)', padding: '4px 6px', fontSize: '0.75rem', fontWeight: 900, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '22px', height: '22px' }}
                                        >
                                          +
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div style={{ padding: '10px', textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-muted)' }}>Sem jogadores escalados.</div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* CLASSIFICAÇÃO DA PARTIDA CARD */}
        <section className="dashboard-card dashboard-card--neon" style={{ gap: '12px', zIndex: 10 }}>
          <div className="card-header">
            <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Trophy size={18} style={{ color: '#fbbf24' }} /> Classificação da Partida
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            {[
              { id: 'champion' as const, label: '🥇 1º Lugar (Campeão)', color: '#fbbf24', value: championTeam, setter: setChampionTeam, visible: true },
              { id: 'runnerUp' as const, label: '🥈 2º Lugar (Vice)', color: '#94a3b8', value: runnerUpTeam, setter: setRunnerUpTeam, visible: true },
              { 
                id: 'third' as const, 
                label: (activeMatchForStats.team_count === 3) ? '🥉 3º Lugar (Ralabosta)' : '🥉 3º Lugar', 
                color: '#b45309', 
                value: thirdPlaceTeam, 
                setter: setThirdPlaceTeam,
                visible: (activeMatchForStats.team_count || 4) >= 3
              },
              { 
                id: 'fourth' as const, 
                label: (activeMatchForStats.team_count === 4) ? '🏅 4º Lugar (Ralabosta)' : '🏅 4º Lugar', 
                color: '#52525b', 
                value: fourthPlaceTeam, 
                setter: setFourthPlaceTeam,
                visible: (activeMatchForStats.team_count || 4) >= 4
              }
            ].filter(pos => pos.visible).map((pos) => {
              const isMenuOpen = activeClassSelect === pos.id;
              const availableOptions = getAvailableTeamsForPosition(pos.id);

              return (
                <div key={pos.id} style={{ display: 'flex', flexDirection: 'column', gap: '4px', position: 'relative' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{pos.label}</span>
                  
                  {!can('edit_match') ? (
                    <div style={{
                      width: '100%',
                      padding: '10px 12px',
                      backgroundColor: 'rgba(255,255,255,0.02)',
                      border: '1.5px solid',
                      borderColor: pos.value ? pos.color : 'rgba(255,255,255,0.08)',
                      borderRadius: '10px',
                      color: pos.value ? '#ffffff' : 'var(--text-secondary)',
                      fontSize: '0.85rem',
                      fontWeight: 700,
                      textAlign: 'left',
                      minHeight: '40px',
                      display: 'flex',
                      alignItems: 'center'
                    }}>
                      <span>{pos.value ? pos.value.toUpperCase() : '—'}</span>
                    </div>
                  ) : (
                    <>
                      {/* CUSTOM DARK TRIGGER BUTTON */}
                      <button
                        type="button"
                        className="class-dropdown-trigger"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!saving) setActiveClassSelect(isMenuOpen ? null : pos.id);
                        }}
                        style={{
                          width: '100%',
                          padding: '10px 12px',
                          backgroundColor: 'rgba(255,255,255,0.02)',
                          border: '1.5px solid',
                          borderColor: pos.value ? pos.color : 'rgba(255,255,255,0.08)',
                          borderRadius: '10px',
                          color: pos.value ? '#ffffff' : 'var(--text-secondary)',
                          fontSize: '0.85rem',
                          fontWeight: 700,
                          textAlign: 'left',
                          cursor: saving ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center'
                        }}
                      >
                        <span>{pos.value ? pos.value.toUpperCase() : 'Selecionar time...'}</span>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>▼</span>
                      </button>

                      {/* CUSTOM DARK DROPDOWN POPUP */}
                      {isMenuOpen && (
                        <div 
                          className="class-dropdown-menu"
                          style={{
                            position: 'absolute',
                            left: 0,
                            top: '65px',
                            width: '100%',
                            backgroundColor: '#171717',
                            border: '1.5px solid rgba(255,255,255,0.08)',
                            borderRadius: '10px',
                            boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
                            zIndex: 150,
                            padding: '6px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                            animation: 'slideDown 0.15s ease-out'
                          }}
                        >
                          <button
                            onClick={() => { pos.setter(''); setActiveClassSelect(null); setValidationError(null); }}
                            style={{ textAlign: 'left', padding: '8px 10px', fontSize: '0.8rem', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', borderRadius: '6px', fontWeight: 600 }}
                          >
                            Nenhum (Limpar)
                          </button>
                          {availableOptions.map((teamOption) => (
                            <button
                              key={teamOption.id}
                              onClick={() => {
                                pos.setter(teamOption.id);
                                setActiveClassSelect(null);
                                setValidationError(null);
                              }}
                              style={{
                                textAlign: 'left',
                                padding: '8px 10px',
                                fontSize: '0.8rem',
                                background: 'none',
                                border: 'none',
                                color: teamOption.color,
                                cursor: 'pointer',
                                borderRadius: '6px',
                                fontWeight: 700,
                                backgroundColor: 'rgba(255,255,255,0.015)'
                              }}
                              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.04)'}
                              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.015)'}
                            >
                              {teamOption.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* VALIDATION & FEEDBACK */}
        {validationError && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px', borderRadius: '12px', backgroundColor: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.25)', color: 'var(--danger)', fontSize: '0.85rem' }}>
            <AlertCircle size={16} />
            <span>{validationError}</span>
          </div>
        )}

        {showSuccessMessage && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px', borderRadius: '12px', backgroundColor: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.25)', color: 'var(--success)', fontSize: '0.85rem' }}>
            <CheckCircle2 size={16} />
            <span>Operação realizada com sucesso!</span>
          </div>
        )}

        {/* BOTÕES DE CONTROLE DE ESTATÍSTICA */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '4px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: can('edit_match') ? '1fr 1fr' : '1fr', gap: '12px' }}>
            <button 
              onClick={() => { setView('list'); resetWizardStates(); }}
              disabled={saving}
              style={{
                padding: '14px',
                backgroundColor: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '12px',
                color: 'var(--text-primary)',
                fontWeight: 600,
                fontSize: '0.92rem',
                cursor: saving ? 'not-allowed' : 'pointer'
              }}
            >
              Voltar
            </button>

            {can('edit_match') && (
              <button 
                onClick={() => handleSaveStats(false)}
                disabled={saving}
                style={{
                  padding: '14px',
                  backgroundColor: '#6366f1',
                  border: 'none',
                  borderRadius: '12px',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.92rem',
                  cursor: saving ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 12px rgba(99, 102, 241, 0.2)'
                }}
              >
                {saving ? 'Salvando...' : activeMatchForStats.status === 'finished' ? 'Salvar Correções' : 'Salvar Estatísticas'}
              </button>
            )}
          </div>

          {/* FINALIZAR PARTIDA BOTÃO DE AÇÃO */}
          {can('edit_match') && isClassificationValid && activeMatchForStats.status !== 'finished' && (
            <button 
              onClick={() => setShowFinalizeConfirm(true)}
              disabled={saving}
              style={{
                width: '100%',
                padding: '14px',
                backgroundColor: 'rgba(34,197,94,0.15)',
                border: '1.5px solid rgba(34,197,94,0.3)',
                borderRadius: '12px',
                color: '#22c55e',
                fontWeight: 800,
                fontSize: '0.95rem',
                cursor: saving ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                transition: 'var(--transition)'
              }}
            >
              <CheckCircle2 size={18} />
              <span>Finalizar Partida</span>
            </button>
          )}
        </div>

        {/* CONFIRMAÇÃO DE FINALIZAÇÃO MODAL/DIALOG */}
        {showFinalizeConfirm && can('edit_match') && (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100vw',
            height: '100vh',
            backgroundColor: 'rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '16px'
          }}>
            <div className="dashboard-card" style={{ maxWidth: '320px', gap: '16px', border: '1px solid rgba(255,255,255,0.08)', boxShadow: '0 12px 36px rgba(0,0,0,0.6)' }}>
              <div style={{ textAlign: 'center' }}>
                <Shield size={36} style={{ color: '#22c55e', margin: '0 auto 10px' }} />
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>Finalizar Partida?</h3>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '8px' }}>
                  Uma partida finalizada não poderá mais ser editada. Confirma o encerramento?
                </p>
              </div>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <button 
                  onClick={() => setShowFinalizeConfirm(false)}
                  disabled={saving}
                  style={{ padding: '10px', borderRadius: '10px', backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer' }}
                >
                  Cancelar
                </button>
                <button 
                  onClick={handleFinalizeMatch}
                  disabled={saving}
                  style={{ padding: '10px', borderRadius: '10px', backgroundColor: '#22c55e', border: 'none', color: '#ffffff', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer' }}
                >
                  {saving ? 'Finalizando...' : 'Finalizar'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // VIEW: CREATE (WIZARD STEP 2) OR EDIT (TEAMS ESCALATION)
  // ==========================================
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
      {view === 'create' && noActiveSeasonBanner}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <button 
          onClick={() => {
            if (view === 'edit') {
              setView('list');
              resetWizardStates();
            } else {
              setStep('config');
              setShowSuccessMessage(false);
            }
          }}
          disabled={saving}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            backgroundColor: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.08)',
            color: 'var(--text-primary)',
            cursor: saving ? 'not-allowed' : 'pointer',
            transition: 'var(--transition)'
          }}
        >
          <ChevronLeft size={20} />
        </button>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, background: 'linear-gradient(135deg, #ffffff, #a3a3a3)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            {view === 'edit' ? 'Editar Partida' : 'Montagem dos Times'}
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '2px' }}>
            {view === 'edit' ? 'Ajuste os jogadores da partida salva.' : 'Distribua os jogadores entre os quatro times.'}
          </p>
        </div>
      </div>

      <section className="dashboard-card dashboard-card--neon" style={{ gap: '12px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', textAlign: 'center' }}>
          <div>
            <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>Jogadores disponíveis</span>
            <strong style={{ fontSize: '1.25rem', color: '#818cf8' }}>{availablePlayers.length}</strong>
          </div>
          <div>
            <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>Times</span>
            <strong style={{ fontSize: '1.25rem', color: 'var(--text-primary)' }}>{numberOfTeams}</strong>
          </div>
          <div>
            <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>Média por time</span>
            <strong style={{ fontSize: '1.25rem', color: 'var(--text-primary)' }}>6</strong>
          </div>
        </div>

        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-around', 
          alignItems: 'center', 
          flexWrap: 'wrap', 
          gap: '8px', 
          paddingTop: '10px', 
          borderTop: '1px solid rgba(255,255,255,0.04)',
          fontSize: '0.78rem',
          fontWeight: 700
        }}>
          {getActiveTeams().includes('brasil') && (
            <button onClick={() => scrollToTeam('team-brasil')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#22c55e', display: 'flex', gap: '4px' }}>
              BRA <span style={{ backgroundColor: 'rgba(34,197,94,0.15)', padding: '1px 6px', borderRadius: '4px' }}>{teamBrasil.length}/6</span>
            </button>
          )}
          {getActiveTeams().includes('portugal') && (
            <button onClick={() => scrollToTeam('team-portugal')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', display: 'flex', gap: '4px' }}>
              POR <span style={{ backgroundColor: 'rgba(239,68,68,0.15)', padding: '1px 6px', borderRadius: '4px' }}>{teamPortugal.length}/6</span>
            </button>
          )}
          {getActiveTeams().includes('japao') && (
            <button onClick={() => scrollToTeam('team-japao')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ffffff', display: 'flex', gap: '4px' }}>
              JAP <span style={{ backgroundColor: 'rgba(255,255,255,0.15)', padding: '1px 6px', borderRadius: '4px' }}>{teamJapao.length}/6</span>
            </button>
          )}
          {getActiveTeams().includes('uruguai') && (
            <button onClick={() => scrollToTeam('team-uruguai')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#38bdf8', display: 'flex', gap: '4px' }}>
              URU <span style={{ backgroundColor: 'rgba(56,189,248,0.15)', padding: '1px 6px', borderRadius: '4px' }}>{teamUruguai.length}/6</span>
            </button>
          )}
        </div>
      </section>


      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
        <button 
          onClick={runFlashSorteio}
          disabled={saving}
          style={{
            padding: '12px',
            backgroundColor: saving ? 'rgba(255,255,255,0.02)' : '#6366f1',
            border: 'none',
            borderRadius: '12px',
            color: saving ? 'var(--text-muted)' : '#ffffff',
            fontWeight: 700,
            fontSize: '0.9rem',
            cursor: saving ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            transition: 'var(--transition)'
          }}
          onMouseEnter={(e) => { if (!saving) e.currentTarget.style.backgroundColor = '#4f46e5'; }}
          onMouseLeave={(e) => { if (!saving) e.currentTarget.style.backgroundColor = '#6366f1'; }}
        >
          <Shuffle size={16} />
          <span>Sorteio Flash</span>
        </button>

        <button 
          onClick={clearTeams}
          disabled={saving}
          style={{
            padding: '12px',
            backgroundColor: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '12px',
            color: saving ? 'var(--text-muted)' : 'var(--text-primary)',
            fontWeight: 600,
            fontSize: '0.9rem',
            cursor: saving ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            transition: 'var(--transition)'
          }}
        >
          <RotateCcw size={16} />
          <span>Limpar Times</span>
        </button>
      </div>

      {/* Relatório de Jogadores que voltaram a jogar juntos em relação à última partida (temporário: 4s) */}
      <AvisoJogadoresJuntos
        teamMap={teamsWithShirts}
        activeTeams={getActiveTeams()}
        lastTeamMap={lastTeamMap}
        champTeamStr={lastChampionInfo?.team || null}
        hasFinishedMatchHistory={lastTeamMap.size > 0 || lastChampionInfo !== null}
        isDrawnOrPopulated={
          showDrawRepeatNotice && (
            teamsWithShirts.brasil.length > 0 ||
            teamsWithShirts.portugal.length > 0 ||
            teamsWithShirts.japao.length > 0 ||
            teamsWithShirts.uruguai.length > 0
          )
        }
      />

      {availablePlayers.length > 0 ? (
        <section className="dashboard-card dashboard-card--neon" style={{ gap: '12px' }}>
          <div className="card-header">
            <span className="card-title" style={{ fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Users size={16} style={{ color: 'var(--text-secondary)' }} /> Jogadores Disponíveis ({availablePlayers.length})
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '8px', maxHeight: '240px', overflowY: 'auto', paddingRight: '4px' }}>
            {availablePlayers.map((player) => {
              const isSelected = selectedPlayerForDraw?.id === player.id;
              return (
                <div 
                  key={player.id}
                  onClick={() => { if (!saving) setSelectedPlayerForDraw(isSelected ? null : player); }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '10px 8px',
                    borderRadius: '12px',
                    backgroundColor: isSelected ? 'rgba(99,102,241,0.1)' : 'rgba(255,255,255,0.01)',
                    border: '1.5px solid',
                    borderColor: isSelected ? '#6366f1' : 'rgba(255,255,255,0.04)',
                    cursor: saving ? 'not-allowed' : 'pointer',
                    transition: 'all 0.2s ease',
                    textAlign: 'center'
                  }}
                >
                  {player.photo_url ? (
                    <img 
                      src={player.photo_url} 
                      alt={player.name}
                      loading="lazy"
                      decoding="async"
                      style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', marginBottom: '6px' }}
                    />
                  ) : (
                    <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: '#262626', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '6px' }}>
                      <User size={16} style={{ color: 'var(--text-muted)' }} />
                    </div>
                  )}
                  <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', display: 'block', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {player.name}
                  </span>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    {player.position || 'Sem posição'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <div style={{ padding: '16px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 600 }}>
          🎉 Todos os jogadores foram distribuídos nos times!
        </div>
      )}

      {selectedPlayerForDraw && (
        <section className="dashboard-card dashboard-card--neon" style={{ gap: '12px', borderColor: '#6366f1', boxShadow: '0 4px 20px rgba(99, 102, 241, 0.15)', animation: 'slideDown 0.2s ease-out' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Selecionado: <strong style={{ color: 'var(--text-primary)' }}>{selectedPlayerForDraw.name}</strong>
            </span>
            <button 
              onClick={() => setSelectedPlayerForDraw(null)}
              style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: '0.75rem', cursor: 'pointer' }}
            >
              Cancelar
            </button>
          </div>
          <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>Escolha o time:</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            {getActiveTeams().includes('brasil') && (
              <button 
                onClick={() => movePlayer(selectedPlayerForDraw, 'disponiveis', 'brasil')}
                style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.3)', color: '#22c55e', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', transition: 'var(--transition)' }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(34,197,94,0.15)'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(34,197,94,0.08)'}
              >
                BRASIL
              </button>
            )}
            {getActiveTeams().includes('portugal') && (
              <button 
                onClick={() => movePlayer(selectedPlayerForDraw, 'disponiveis', 'portugal')}
                style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', transition: 'var(--transition)' }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(239,68,68,0.15)'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(239,68,68,0.08)'}
              >
                PORTUGAL
              </button>
            )}
            {getActiveTeams().includes('japao') && (
              <button 
                onClick={() => movePlayer(selectedPlayerForDraw, 'disponiveis', 'japao')}
                style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.2)', color: '#ffffff', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', transition: 'var(--transition)' }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.04)'}
              >
                JAPÃO
              </button>
            )}
            {getActiveTeams().includes('uruguai') && (
              <button 
                onClick={() => movePlayer(selectedPlayerForDraw, 'disponiveis', 'uruguai')}
                style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'rgba(56,189,248,0.08)', border: '1px solid rgba(56,189,248,0.3)', color: '#38bdf8', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', transition: 'var(--transition)' }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(56,189,248,0.15)'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(56,189,248,0.08)'}
              >
                URUGUAI
              </button>
            )}
          </div>
        </section>
      )}

      {/* RDA — Redesign Premium dos Cards das Equipes (Grid 2x2 no desktop, 1 col no mobile) */}
      <div 
        className="teams-neon-grid"
        style={{ 
          display: 'grid', 
          gap: '32px 20px',
          marginTop: '32px'
        }}
      >
        {[
          { 
            id: 'team-brasil', 
            name: 'brasil', 
            label: 'BRASIL', 
            neonColor: '#facc15', // Amarelo-neon obrigatório
            glowShadow: '0 0 16px rgba(250, 204, 21, 0.45), 0 0 32px rgba(250, 204, 21, 0.2), inset 0 0 12px rgba(250, 204, 21, 0.04)',
            players: teamsWithShirts.brasil 
          },
          { 
            id: 'team-portugal', 
            name: 'portugal', 
            label: 'PORTUGAL', 
            neonColor: '#ef4444', // Vermelho-neon
            glowShadow: '0 0 16px rgba(239, 68, 68, 0.45), 0 0 32px rgba(239, 68, 68, 0.2), inset 0 0 12px rgba(239, 68, 68, 0.04)',
            players: teamsWithShirts.portugal 
          },
          { 
            id: 'team-japao', 
            name: 'japao', 
            label: 'JAPÃO', 
            neonColor: '#ffffff', // Branco/prata-neon
            glowShadow: '0 0 16px rgba(255, 255, 255, 0.5), 0 0 32px rgba(255, 255, 255, 0.25), inset 0 0 12px rgba(255, 255, 255, 0.04)',
            players: teamsWithShirts.japao 
          },
          { 
            id: 'team-uruguai', 
            name: 'uruguai', 
            label: 'URUGUAI', 
            neonColor: '#38bdf8', // Azul-neon
            glowShadow: '0 0 16px rgba(56, 189, 248, 0.45), 0 0 32px rgba(56, 189, 248, 0.2), inset 0 0 12px rgba(56, 189, 248, 0.04)',
            players: teamsWithShirts.uruguai 
          }
        ].filter(team => getActiveTeams().includes(team.name)).map((team) => {
          const isCardActive = activeTeamMenu?.teamName === team.name;
          const tacticalEval = evaluateTeamTacticalFormation(team.players, 6);
          const teamViewMode = teamViewModes[team.name] || 'lista';
          return (
            <div 
              key={team.id}
              id={team.id}
              style={{ 
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                borderRadius: '20px',
                backgroundColor: '#040812',
                border: `2px solid ${team.neonColor}`,
                boxShadow: team.glowShadow,
                padding: '28px 14px 14px 14px',
                gap: '10px',
                zIndex: isCardActive ? 60 : 1,
                boxSizing: 'border-box'
              }}
            >
              {/* Linhas superiores neon brilhantes nos dois lados do escudo */}
              <div 
                style={{
                  position: 'absolute',
                  top: '-2px',
                  left: '20px',
                  right: 'calc(50% + 28px)',
                  height: '2px',
                  background: `linear-gradient(to right, transparent, ${team.neonColor} 80%, #ffffff 100%)`,
                  boxShadow: `0 0 10px ${team.neonColor}`,
                  pointerEvents: 'none'
                }} 
              />
              <div 
                style={{
                  position: 'absolute',
                  top: '-2px',
                  left: 'calc(50% + 28px)',
                  right: '20px',
                  height: '2px',
                  background: `linear-gradient(to left, transparent, ${team.neonColor} 80%, #ffffff 100%)`,
                  boxShadow: `0 0 10px ${team.neonColor}`,
                  pointerEvents: 'none'
                }} 
              />

              {/* Escudo oficial centralizado no topo e sobreposto à borda superior */}
              <div 
                style={{
                  position: 'absolute',
                  top: '-26px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 10,
                  backgroundColor: '#040812',
                  padding: '0 6px',
                  borderRadius: '10px'
                }}
              >
                <TeamShield team={team.name} />
              </div>

              {/* Indicador de capacidade (ex: 6/6) e Formação Tática */}
              <div 
                style={{ 
                  position: 'absolute',
                  top: '12px',
                  right: '16px',
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '8px',
                  zIndex: 5
                }}
              >
                {team.players.length === 6 && (
                  <span 
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color: tacticalEval.isValid ? 'rgba(255, 255, 255, 0.75)' : '#ef4444',
                      backgroundColor: tacticalEval.isValid ? 'rgba(255, 255, 255, 0.06)' : 'rgba(239, 68, 68, 0.15)',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      border: `1px solid ${tacticalEval.isValid ? 'rgba(255, 255, 255, 0.1)' : 'rgba(239, 68, 68, 0.3)'}`
                    }}
                    title={tacticalEval.errors.join(' | ') || `Formação ${tacticalEval.formation}`}
                  >
                    {tacticalEval.atacantesCount > 2 ? '⚠️ 3 Atacantes' : (tacticalEval.atacantesCount === 0 ? '⚠️ 0 Atacantes' : tacticalEval.formation)}
                  </span>
                )}
                <span 
                  style={{ 
                    fontSize: '0.85rem', 
                    fontWeight: 800, 
                    color: '#ffffff',
                    letterSpacing: '0.5px' 
                  }}
                >
                  {team.players.length}/6
                </span>
                {team.players.length < 6 && (
                  <span 
                    style={{ 
                      fontSize: '0.72rem', 
                      color: 'var(--text-muted)',
                      display: 'none' // Mantido para compatibilidade sem poluir visual
                    }}
                  >
                    Falta {6 - team.players.length}
                  </span>
                )}
              </div>

              {/* Alternador segmentado (pill) Campinho / Lista */}
              <div
                role="tablist"
                aria-label={`Modo de visualização do time ${team.label}`}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '4px',
                  padding: '3px',
                  borderRadius: '9999px',
                  backgroundColor: '#0A0F1A',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  marginTop: '10px',
                  width: '100%',
                  boxSizing: 'border-box',
                }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={teamViewMode === 'campinho'}
                  data-testid={`toggle-campinho-${team.name}`}
                  onClick={() => {
                    setActiveTeamMenu(null);
                    setTeamViewModes((prev) => ({ ...prev, [team.name]: 'campinho' }));
                  }}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '9999px',
                    border: teamViewMode === 'campinho' ? '1px solid rgba(0, 255, 102, 0.45)' : '1px solid transparent',
                    background:
                      teamViewMode === 'campinho'
                        ? 'linear-gradient(135deg, rgba(0, 255, 102, 0.16), rgba(255, 215, 0, 0.14))'
                        : 'transparent',
                    color: teamViewMode === 'campinho' ? '#FFD700' : '#94a3b8',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    letterSpacing: '0.2px',
                    cursor: 'pointer',
                    boxShadow: teamViewMode === 'campinho' ? '0 0 10px rgba(0, 255, 102, 0.16)' : 'none',
                    transition: 'all 0.2s ease',
                  }}
                >
                  Campinho
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={teamViewMode === 'lista'}
                  data-testid={`toggle-lista-${team.name}`}
                  onClick={() => {
                    setTeamViewModes((prev) => ({ ...prev, [team.name]: 'lista' }));
                  }}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '9999px',
                    border: teamViewMode === 'lista' ? '1px solid rgba(255, 255, 255, 0.18)' : '1px solid transparent',
                    backgroundColor: teamViewMode === 'lista' ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
                    color: teamViewMode === 'lista' ? '#ffffff' : '#94a3b8',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    letterSpacing: '0.2px',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                  }}
                >
                  Lista
                </button>
              </div>

              {teamViewMode === 'campinho' ? (
                <CampinhoTatico
                  teamName={team.name}
                  players={team.players}
                  adaptedPlayers={tacticalEval.adaptedPlayers}
                />
              ) : (
              /* Lista de jogadores em linhas compactas com fundo escuro */
              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', minHeight: '60px' }}>
                {team.players.length > 0 ? (
                  team.players.map((p, pIndex) => {
                    const isMenuOpen = activeTeamMenu?.playerId === p.id && activeTeamMenu?.teamName === team.name;
                    const isAdaptedToDefense = tacticalEval.adaptedPlayers.some(ap => ap.playerId === p.id);
                    return (
                      <div 
                        key={p.id} 
                        style={{ 
                          position: 'relative',
                          display: 'flex', 
                          alignItems: 'center', 
                          justifyContent: 'space-between', 
                          padding: '7px 10px', 
                          borderRadius: '12px', 
                          backgroundColor: 'rgba(255,255,255,0.025)',
                          border: '1px solid rgba(255,255,255,0.04)',
                          zIndex: isMenuOpen ? 70 : 1
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
                          {p.photo_url && !failedListPhotoKeys.has(`${p.id}::${p.photo_url}`) ? (
                            <img 
                              src={p.photo_url} 
                              alt={p.name} 
                              onError={() => {
                                const key = `${p.id}::${p.photo_url}`;
                                setFailedListPhotoKeys((prev) => {
                                  if (prev.has(key)) return prev;
                                  const next = new Set(prev);
                                  next.add(key);
                                  return next;
                                });
                              }}
                              style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                            />
                          ) : (
                            <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: '#1e293b', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              <User size={16} style={{ color: 'var(--text-muted)' }} />
                            </div>
                          )}

                          {p.shirt_number && (
                            <div style={{ 
                              backgroundColor: '#ffffff', 
                              color: '#000000', 
                              fontSize: '0.72rem', 
                              fontWeight: 900, 
                              padding: '2px 5px', 
                              borderRadius: '4px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              minWidth: '24px',
                              height: '22px',
                              flexShrink: 0
                            }}>
                              {String(p.shirt_number).padStart(2, '0')}
                            </div>
                          )}

                          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', overflow: 'hidden' }}>
                              <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {p.name}
                              </span>
                              {p.category === 'Diarista' && (
                                <span style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 500, flexShrink: 0 }}>(Diarista)</span>
                              )}
                            </div>
                            <span style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: '1px' }}>
                              {p.position || 'Sem posição'}
                              {isAdaptedToDefense && (
                                <span style={{ color: '#38bdf8', fontWeight: 600, marginLeft: '5px' }}>
                                  • Zaga
                                </span>
                              )}
                            </span>
                          </div>
                        </div>

                        <div style={{ position: 'relative', flexShrink: 0 }}>
                          <button 
                            className="team-menu-trigger"
                            title="Opções do jogador"
                            aria-label="Opções do jogador"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!saving) setActiveTeamMenu(isMenuOpen ? null : { playerId: p.id, teamName: team.name });
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: 'var(--text-secondary)',
                              cursor: saving ? 'not-allowed' : 'pointer',
                              padding: '6px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderRadius: '50%',
                              transition: 'var(--transition)'
                            }}
                            onMouseEnter={(e) => { if (!saving) e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)'; }}
                            onMouseLeave={(e) => { if (!saving) e.currentTarget.style.backgroundColor = 'transparent'; }}
                          >
                            <MoreVertical size={16} />
                          </button>

                          {isMenuOpen && (
                            <div 
                              className="team-dropdown-menu"
                              style={{
                                position: 'absolute',
                                right: 0,
                                ...(pIndex >= 3 ? { bottom: '32px', top: 'auto' } : { top: '30px', bottom: 'auto' }),
                                width: '180px',
                                backgroundColor: '#171717',
                                border: '1px solid rgba(255,255,255,0.08)',
                                borderRadius: '10px',
                                boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
                                zIndex: 100,
                                padding: '6px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '2px',
                                animation: 'fadeIn 0.15s ease-out'
                              }}
                            >
                              {getActiveTeams().includes('brasil') && team.name !== 'brasil' && (
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    movePlayer(p, team.name, 'brasil');
                                  }} 
                                  style={{ textAlign: 'left', padding: '8px 10px', fontSize: '0.78rem', background: 'none', border: 'none', color: '#facc15', fontWeight: 600, cursor: 'pointer', borderRadius: '6px' }}
                                >
                                  Mover para Brasil
                                </button>
                              )}
                              {getActiveTeams().includes('portugal') && team.name !== 'portugal' && (
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    movePlayer(p, team.name, 'portugal');
                                  }} 
                                  style={{ textAlign: 'left', padding: '8px 10px', fontSize: '0.78rem', background: 'none', border: 'none', color: '#ef4444', fontWeight: 600, cursor: 'pointer', borderRadius: '6px' }}
                                >
                                  Mover para Portugal
                                </button>
                              )}
                              {getActiveTeams().includes('japao') && team.name !== 'japao' && (
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    movePlayer(p, team.name, 'japao');
                                  }} 
                                  style={{ textAlign: 'left', padding: '8px 10px', fontSize: '0.78rem', background: 'none', border: 'none', color: '#ffffff', fontWeight: 600, cursor: 'pointer', borderRadius: '6px' }}
                                >
                                  Mover para Japão
                                </button>
                              )}
                              {getActiveTeams().includes('uruguai') && team.name !== 'uruguai' && (
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    movePlayer(p, team.name, 'uruguai');
                                  }} 
                                  style={{ textAlign: 'left', padding: '8px 10px', fontSize: '0.78rem', background: 'none', border: 'none', color: '#38bdf8', fontWeight: 600, cursor: 'pointer', borderRadius: '6px' }}
                                >
                                  Mover para Uruguai
                                </button>
                              )}
                              <div style={{ height: '1px', backgroundColor: 'rgba(255,255,255,0.04)', margin: '4px 0' }} />
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  movePlayer(p, team.name, 'disponiveis');
                                }} 
                                style={{ 
                                  textAlign: 'left', 
                                  padding: '8px 10px', 
                                  fontSize: '0.78rem', 
                                  background: 'none', 
                                  border: 'none', 
                                  color: 'var(--text-secondary)', 
                                  cursor: 'pointer', 
                                  borderRadius: '6px' 
                                }}
                              >
                                Remover do time
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem', border: '1px dashed rgba(255,255,255,0.04)', borderRadius: '10px' }}>
                    Nenhum jogador escalado
                  </div>
                )}
              </div>
              )}
            </div>
          );
        })}
      </div>

      {view === 'create' && !checkingActiveSeason && !hasActiveSeason && !validationError && (
        <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px', borderRadius: '12px', backgroundColor: 'rgba(255,215,0,0.12)', border: '1px solid rgba(255,215,0,0.4)', color: '#FFD700', fontSize: '0.85rem', fontWeight: 600 }}>
          <AlertTriangle size={16} style={{ flexShrink: 0 }} />
          <span>Não há temporada ativa. Inicie uma nova temporada para salvar a partida.</span>
        </div>
      )}

      {validationError && (
        <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px', borderRadius: '12px', backgroundColor: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.25)', color: 'var(--danger)', fontSize: '0.85rem' }}>
          <AlertCircle size={16} />
          <span>{validationError}</span>
        </div>
      )}

      {showSuccessMessage && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px', borderRadius: '12px', backgroundColor: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.25)', color: 'var(--success)', fontSize: '0.85rem' }}>
          <CheckCircle2 size={16} />
          <span>Partida salva com sucesso. Redirecionando...</span>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr', gap: '12px', marginTop: '8px' }}>
        <button 
          onClick={() => {
            if (view === 'edit') {
              setView('list');
              resetWizardStates();
            } else {
              setStep('config');
              setShowSuccessMessage(false);
            }
          }}
          disabled={saving}
          style={{
            padding: '14px',
            backgroundColor: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '14px',
            color: 'var(--text-primary)',
            fontWeight: 600,
            fontSize: '0.95rem',
            cursor: saving ? 'not-allowed' : 'pointer',
            transition: 'var(--transition)'
          }}
        >
          Voltar
        </button>

        <button 
          onClick={saveMatch}
          disabled={saving || (view === 'create' && !hasActiveSeason)}
          style={{
            padding: '14px',
            backgroundColor: (saving || (view === 'create' && !hasActiveSeason)) ? 'rgba(255,255,255,0.05)' : '#6366f1',
            border: 'none',
            borderRadius: '14px',
            color: (saving || (view === 'create' && !hasActiveSeason)) ? 'var(--text-muted)' : '#ffffff',
            fontWeight: 700,
            fontSize: '1rem',
            cursor: (saving || (view === 'create' && !hasActiveSeason)) ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            transition: 'var(--transition)',
            boxShadow: (saving || (view === 'create' && !hasActiveSeason)) ? 'none' : '0 4px 12px rgba(99, 102, 241, 0.3)'
          }}
          onMouseEnter={(e) => { if (!saving && !(view === 'create' && !hasActiveSeason)) e.currentTarget.style.backgroundColor = '#4f46e5'; }}
          onMouseLeave={(e) => { if (!saving && !(view === 'create' && !hasActiveSeason)) e.currentTarget.style.backgroundColor = '#6366f1'; }}
        >
          <span>{saving ? 'Salvando...' : view === 'edit' ? 'Salvar Alterações' : 'Salvar Partida'}</span>
          {!saving && <ChevronRight size={18} />}
        </button>
      </div>
    </div>
  );
}
