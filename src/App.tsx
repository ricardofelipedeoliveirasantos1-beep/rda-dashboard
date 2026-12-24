import { useState, useEffect, lazy, Suspense } from 'react';
const loadPlayers = () => import('./components/Players');
const loadPartidas = () => import('./components/Partidas');
const loadTabela = () => import('./components/Tabela');
const loadConfiguracoes = () => import('./components/Configuracoes');
const loadFinanceiro = () => import('./components/Financeiro');
const loadAvisos = () => import('./components/Avisos');
const loadRanking = () => import('./components/Ranking');
const loadRelatorios = () => import('./components/Relatorios');
const loadMensalidades = () => import('./components/Mensalidades');
const loadHistoricoTemporadas = () => import('./components/HistoricoTemporadas');

const Players = lazy(loadPlayers);
const Partidas = lazy(loadPartidas);
const Tabela = lazy(loadTabela);
const Configuracoes = lazy(loadConfiguracoes);
const Financeiro = lazy(loadFinanceiro);
const Avisos = lazy(loadAvisos);
const Ranking = lazy(loadRanking);
const Relatorios = lazy(loadRelatorios);
const Mensalidades = lazy(loadMensalidades);
const HistoricoTemporadas = lazy(loadHistoricoTemporadas);
import { supabase } from './lib/supabase';
import { getCachedData, clearCache, CACHE_TTL } from './services/dataCache';
import { startRealtimeSync, subscribeRealtimeSync, REALTIME_TABLES } from './services/realtimeSync';
import {
  getSelectedSeason,
  setSelectedSeason as setGlobalSeason,
  onSeasonChange,
  filterMatchesBySeason
} from './utils/seasonUtils';
import { getActiveSeasonYear } from './services/seasonService';
import {
  ResumoTemporadaCard,
  FinanceiroGeralCard,
  ResumoMensalCard,
  ProximaPartidaCard,
  UltimaPartidaCard,
  AniversariantesCard,
  type CashFlowPoint
} from './components/DashboardPremiumCards';
import {
  Users,
  Trophy,
  DollarSign,
  Clock,
  User,
  Award,
  FileText,
  AlertCircle,
  Home,
  Settings,
  Star,
  Menu,
  UserRound,
  X,
  Siren,
  Loader2,
  Shield,
  LogOut,
  CircleCheck,
  CircleAlert,
  Frown,
  BarChart2,
  Wrench,
  RefreshCw
} from 'lucide-react';

export const KNOWN_TEST_ADJUSTMENT_IDS = new Set([
  '23f39177-6133-4d59-b879-e96171e660d3',
  'b86dbb34-8ec8-4e3e-9a4b-61712764b0a2',
  'b9a665d4-7129-4bea-8e74-79f174c5de39',
  '54b4ef42-f133-4017-b360-fc44ddef78aa',
  '80d8eb37-53d0-459d-8030-5f01d08fe0f2'
]);

const isTestAdjustment = (a: any): boolean => {
  if (KNOWN_TEST_ADJUSTMENT_IDS.has(a.id)) return true;
  const desc = (a.description || '').toLowerCase();
  return desc === 'texte' || desc === 'teste' || (desc === 'extra' && Number(a.amount) === 4);
};

const isDirectCashAdjustment = (a: any): boolean => {
  if (a.scope === 'direct_cash') return true;
  if (a.scope === 'monthly') return false;
  const desc = a.description || '';
  if (desc.startsWith('[CAIXA_DIRETO]') || desc.startsWith('[GLOBAL]')) return true;
  if (desc.startsWith('[MES_') || desc.startsWith('[MÊS_')) return false;
  return true;
};

interface Notice {
  id: string;
  title: string;
  message: string;
  importance: 'normal' | 'attention' | 'important' | 'urgent';
  duration_value: number;
  duration_unit: 'hours' | 'days';
  expires_at: string;
  status: 'active' | 'archived';
  created_at: string;
}

export interface AssistantPermissions {
  create_match: boolean;
  edit_match: boolean;
  insert_stats: boolean;
  edit_players: boolean;
  delete_players: boolean;
  view_finance?: boolean;
  manage_finance: boolean;
  manage_monthly_payments?: boolean;
  manage_expenses: boolean;
  edit_expenses?: boolean;
  delete_expenses?: boolean;
  create_notices: boolean;
  edit_notices: boolean;
  delete_notices: boolean;
  import_history: boolean;
  adjust_balance?: boolean;
  view_seasons?: boolean;
  finalize_season?: boolean;
  edit_season?: boolean;
  reopen_season?: boolean;
  manage_player_exemption?: boolean;
  copy_whatsapp_summary?: boolean;
}

export interface TreasurerPermissions {
  view_finance?: boolean;
  manage_finance: boolean;
  manage_monthly_payments: boolean;
  adjust_balance?: boolean;
  manage_expenses?: boolean;
  edit_expenses?: boolean;
  delete_expenses?: boolean;
  create_notices?: boolean;
  edit_notices?: boolean;
  delete_notices?: boolean;
  edit_players?: boolean;
  delete_players?: boolean;
  create_match?: boolean;
  edit_match?: boolean;
  insert_stats?: boolean;
  import_history?: boolean;
  view_seasons?: boolean;
  finalize_season?: boolean;
  edit_season?: boolean;
  reopen_season?: boolean;
  manage_player_exemption?: boolean;
  copy_whatsapp_summary?: boolean;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'inicio' | 'jogadores' | 'ranking' | 'partidas' | 'tabela' | 'historico' | 'mensalidades' | 'financeiro' | 'relatorios' | 'avisos' | 'configuracoes'>(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname.toLowerCase();
      if (path === '/tabela' || path === '/table') return 'tabela';
    }
    return 'inicio';
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [configInitialSection, setConfigInitialSection] = useState<'temporadas' | null>(null);
  const [dashboardNotices, setDashboardNotices] = useState<Notice[]>([]);

  // Dashboard Edit Last Match
  const [editingLastMatch, setEditingLastMatch] = useState<any | null>(null);
  const [editFinalTeam1, setEditFinalTeam1] = useState('');
  const [editFinalScore1, setEditFinalScore1] = useState('');
  const [editFinalTeam2, setEditFinalTeam2] = useState('');
  const [editFinalScore2, setEditFinalScore2] = useState('');
  const [editFinalPenalties, setEditFinalPenalties] = useState(false);
  const [editRalabostaTeam1, setEditRalabostaTeam1] = useState('');
  const [editRalabostaScore1, setEditRalabostaScore1] = useState('');
  const [editRalabostaTeam2, setEditRalabostaTeam2] = useState('');
  const [editRalabostaScore2, setEditRalabostaScore2] = useState('');
  const [editRalabostaPenalties, setEditRalabostaPenalties] = useState(false);
  const [savingLastMatch, setSavingLastMatch] = useState(false);

  // LOGO & USER PROFILE / PERMISSIONS
  const [appLogoUrl, setAppLogoUrl] = useState<string | null>(null);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [checkingMaintenance, setCheckingMaintenance] = useState(false);
  const [showAdminLoginBypass, setShowAdminLoginBypass] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.location.pathname.toLowerCase() === '/login';
    }
    return false;
  });
  const [currentUserRole, setCurrentUserRole] = useState<'admin' | 'assistant' | 'visitor' | 'treasurer' | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentEmail, setCurrentEmail] = useState<string | null>(null);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [loginForm, setLoginForm] = useState({
    email: '',
    password: '',
    error: null as string | null,
    submitting: false,
    visitorSubmitting: false,
  });

  const [assistantPermissions, setAssistantPermissions] = useState<AssistantPermissions>(() => {
    const saved = localStorage.getItem('rda_assistant_permissions');
    if (saved) {
      try { return JSON.parse(saved); } catch (_e) {}
    }
    return {
      create_match: true,
      edit_match: true,
      insert_stats: true,
      edit_players: true,
      delete_players: false,
      view_finance: false,
      manage_finance: false,
      manage_monthly_payments: false,
      manage_expenses: false,
      edit_expenses: false,
      delete_expenses: false,
      create_notices: false,
      edit_notices: false,
      delete_notices: false,
      import_history: false,
      adjust_balance: false,
      view_seasons: true,
      finalize_season: false,
      edit_season: false,
      reopen_season: false,
      manage_player_exemption: false,
      copy_whatsapp_summary: false,
    };
  });

  const [treasurerPermissions, setTreasurerPermissions] = useState<TreasurerPermissions>(() => {
    const saved = localStorage.getItem('rda_treasurer_permissions');
    if (saved) {
      try { return JSON.parse(saved); } catch (_e) {}
    }
    return {
      view_finance: false,
      manage_finance: false,
      manage_monthly_payments: false,
      adjust_balance: false,
      manage_expenses: false,
      edit_expenses: false,
      delete_expenses: false,
      create_notices: false,
      edit_notices: false,
      delete_notices: false,
      edit_players: false,
      delete_players: false,
      create_match: false,
      edit_match: false,
      insert_stats: false,
      import_history: false,
      view_seasons: true,
      finalize_season: false,
      edit_season: false,
      reopen_season: false,
      manage_player_exemption: false,
      copy_whatsapp_summary: false,
    };
  });

  // Save permissions to localStorage whenever they change
  useEffect(() => {
    localStorage.setItem('rda_assistant_permissions', JSON.stringify(assistantPermissions));
  }, [assistantPermissions]);

  useEffect(() => {
    localStorage.setItem('rda_treasurer_permissions', JSON.stringify(treasurerPermissions));
  }, [treasurerPermissions]);



  const can = (action: any): boolean => {
    if (currentUserRole === 'admin') return true;
    if (currentUserRole === 'visitor' || currentUserRole === null) {
      if (action === 'view_seasons') return true;
      return false;
    }
    if (currentUserRole === 'treasurer') {
      if (action === 'view_seasons') return treasurerPermissions.view_seasons ?? true;
      return (treasurerPermissions as any)[action] || false;
    }
    if (action === 'view_seasons') return assistantPermissions.view_seasons ?? true;
    return (assistantPermissions as any)[action] || false;
  };

  // Carrega perfil (role/permissões) do usuário autenticado via Supabase Auth.
  // Fonte real: profiles.role — nunca confiamos em localStorage para conceder acesso.
  const applySession = async (session: { user: { id: string; email?: string | null; is_anonymous?: boolean } } | null) => {
    if (!session?.user) {
      clearCache();
      setCurrentUserRole(null);
      setCurrentUserId(null);
      setCurrentEmail(null);
      setAuthLoading(false);
      return;
    }

    // Tratamento para Visitante Anônimo
    if (session.user.is_anonymous) {
      clearCache();
      setCurrentEmail(null);
      setCurrentUserId(session.user.id);
      setCurrentUserRole('visitor');
      setAuthLoading(false);
      return;
    }

    setCurrentEmail(session.user.email || null);
    setCurrentUserId(session.user.id);

    const { data: profile, error } = await supabase
      .from('profiles')
      .select('id, name, photo_url, role')
      .eq('id', session.user.id)
      .single();

    if (error) {
      console.error("Error fetching profile:", error);
    }

    const role = profile?.role;
    if (role === 'admin') {
      setCurrentUserRole('admin');
    } else if (role === 'assistant') {
      setCurrentUserRole('assistant');
    } else if (role === 'treasurer') {
      setCurrentUserRole('treasurer');
    } else if (role === 'visitor') {
      clearCache();
      setCurrentUserRole('visitor');
    } else {
      clearCache();
      setCurrentUserRole('visitor');
    }
    setAuthLoading(false);
    // Se assistant, carrega permissões reais do banco
    if (role === 'assistant') {
      const { data: perms } = await supabase
        .from('assistant_permissions')
        .select('*')
        .eq('profile_id', session.user.id)
        .single();
      if (perms) {
        setAssistantPermissions({
          create_match: perms.create_match,
          edit_match: perms.edit_match,
          insert_stats: perms.insert_stats,
          edit_players: perms.edit_players,
          delete_players: perms.delete_players ?? false,
          view_finance: perms.view_finance ?? false,
          manage_finance: perms.manage_finance,
          manage_monthly_payments: perms.manage_monthly_payments ?? false,
          manage_expenses: perms.manage_expenses,
          edit_expenses: perms.edit_expenses ?? perms.manage_finance ?? false,
          delete_expenses: perms.delete_expenses ?? perms.manage_finance ?? false,
          create_notices: perms.create_notices,
          edit_notices: perms.edit_notices,
          delete_notices: perms.delete_notices,
          import_history: perms.import_history,
          adjust_balance: perms.adjust_balance ?? false,
          view_seasons: perms.view_seasons ?? true,
          finalize_season: perms.finalize_season ?? false,
          edit_season: perms.edit_season ?? false,
          reopen_season: perms.reopen_season ?? false,
          manage_player_exemption: perms.manage_player_exemption ?? false,
          copy_whatsapp_summary: perms.copy_whatsapp_summary ?? false,
        });
      }
    } else if (role === 'treasurer') {
      const { data: perms } = await supabase
        .from('treasurer_permissions')
        .select('*')
        .eq('profile_id', session.user.id)
        .single();
      if (perms) {
        setTreasurerPermissions({
          view_finance: perms.view_finance ?? false,
          manage_finance: perms.manage_finance ?? false,
          manage_monthly_payments: perms.manage_monthly_payments ?? false,
          adjust_balance: perms.adjust_balance ?? false,
          manage_expenses: perms.manage_expenses ?? perms.manage_finance ?? false,
          edit_expenses: perms.edit_expenses ?? perms.manage_finance ?? false,
          delete_expenses: perms.delete_expenses ?? perms.manage_finance ?? false,
          create_notices: perms.create_notices ?? false,
          edit_notices: perms.edit_notices ?? false,
          delete_notices: perms.delete_notices ?? false,
          edit_players: perms.edit_players ?? false,
          delete_players: perms.delete_players ?? false,
          create_match: perms.create_match ?? false,
          edit_match: perms.edit_match ?? false,
          insert_stats: perms.insert_stats ?? false,
          import_history: perms.import_history ?? false,
          view_seasons: perms.view_seasons ?? true,
          finalize_season: perms.finalize_season ?? false,
          edit_season: perms.edit_season ?? false,
          reopen_season: perms.reopen_season ?? false,
          manage_player_exemption: perms.manage_player_exemption ?? false,
          copy_whatsapp_summary: perms.copy_whatsapp_summary ?? false,
        });
      }
    }


  };


  // Login real: email/senha via Supabase Auth.
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginForm((m) => ({ ...m, submitting: true, error: null }));
    const { email, password } = loginForm;
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setLoginForm((m) => ({ ...m, submitting: false, error: error.message }));
        return;
      }
      // O onAuthStateChange (abaixo) aplica o role real vindo de profiles.
      setLoginForm({ email: '', password: '', error: null, submitting: false, visitorSubmitting: false });
    } catch (err: any) {
      setLoginForm((m) => ({ ...m, submitting: false, error: err?.message || 'Erro de login.' }));
    }
  };

  // Login de Visitante via Supabase Anonymous Auth
  const handleAnonymousSignIn = async () => {
    setLoginForm((m) => ({ ...m, visitorSubmitting: true, error: null }));
    try {
      const { error } = await supabase.auth.signInAnonymously();
      if (error) {
        console.error("Technical error signInAnonymously:", error);
        setLoginForm((m) => ({ ...m, visitorSubmitting: false, error: 'Não foi possível entrar como visitante.' }));
        return;
      }
      // applySession fará o resto.
      setLoginForm({ email: '', password: '', error: null, submitting: false, visitorSubmitting: false });
    } catch (err: any) {
      console.error("Technical exception signInAnonymously:", err);
      setLoginForm((m) => ({ ...m, visitorSubmitting: false, error: 'Não foi possível entrar como visitante.' }));
    }
  };

  // Logout real
  const handleLogout = async () => {
    setIsUserMenuOpen(false);
    clearCache();
    await supabase.auth.signOut();
    // onAuthStateChange reage e reconfigura como sem sessão
  };

  // Check Supabase Auth
  useEffect(() => {
    let active = true;
    async function checkAuth() {
      const { data: { session } } = await supabase.auth.getSession();
      if (active) await applySession(session ? { user: { id: session.user.id, email: session.user.email, is_anonymous: session.user.is_anonymous } } : null);
    }
    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_, session) => {
      if (active) await applySession(session ? { user: { id: session.user.id, email: session.user.email, is_anonymous: session.user.is_anonymous } } : null);
    });

    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  // Fetch App Logo & Global settings (including maintenance mode)
  const fetchGlobalSettings = async (showSpinner = false) => {
    if (showSpinner) setCheckingMaintenance(true);
    try {
      const { data, error } = await supabase
        .from('settings')
        .select('app_logo_url, modo_manutencao, mensagem_manutencao')
        .eq('id', 'default')
        .single();
      if (!error && data) {
        if (data.app_logo_url) {
          setAppLogoUrl(data.app_logo_url);
        }
        setMaintenanceMode(Boolean(data.modo_manutencao));
        setMaintenanceMessage(typeof data.mensagem_manutencao === 'string' ? data.mensagem_manutencao : '');
      } else if (error) {
        const { data: fallbackData } = await supabase
          .from('settings')
          .select('app_logo_url')
          .eq('id', 'default')
          .single();
        if (fallbackData?.app_logo_url) {
          setAppLogoUrl(fallbackData.app_logo_url);
        }
      }
    } catch (e) {
      console.error("Error loading global settings:", e);
    } finally {
      if (showSpinner) setCheckingMaintenance(false);
    }
  };

  useEffect(() => {
    fetchGlobalSettings(false);
  }, []);

  // Pré-carregamento inteligente (prefetch) das abas principais do menu inferior em tempo ocioso
  useEffect(() => {
    if (!currentUserId) return;

    const prefetchPrimaryTabs = () => {
      loadPlayers().catch(() => {});
      loadPartidas().catch(() => {});
      loadTabela().catch(() => {});
      loadRanking().catch(() => {});
      loadConfiguracoes().catch(() => {});
    };

    const win = typeof window !== 'undefined' ? (window as any) : null;
    if (win && typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(prefetchPrimaryTabs, { timeout: 2500 });
      return () => {
        if (typeof win.cancelIdleCallback === 'function') win.cancelIdleCallback(idleId);
      };
    }

    const timerId = setTimeout(prefetchPrimaryTabs, 1200);
    return () => clearTimeout(timerId);
  }, [currentUserId]);

  // DASHBOARD DYNAMIC DATA
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  // Dashboard Aggregations
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [totalMensalistas, setTotalMensalistas] = useState(0);
  const [totalDiaristas, setTotalDiaristas] = useState(0);
  const [totalMatches, setTotalMatches] = useState(0);
  const [totalGoals, setTotalGoals] = useState(0);
  const [totalAssists, setTotalAssists] = useState(0);
  const [monthlyGoals, setMonthlyGoals] = useState<number[]>(() => Array(12).fill(0));
  const [monthlyAssists, setMonthlyAssists] = useState<number[]>(() => Array(12).fill(0));
  const [topScorers, setTopScorers] = useState<any[]>([]);
  const [topAssists, setTopAssists] = useState<any[]>([]);
  const [topPoints, setTopPoints] = useState<any[]>([]);
  const [topRalabosta, setTopRalabosta] = useState<any[]>([]);
  const [topChampions, setTopChampions] = useState<any[]>([]);
  const [topVices, setTopVices] = useState<any[]>([]);
  const [birthdays, setBirthdays] = useState<any[]>([]);

  const [lastMatch, setLastMatch] = useState<any>(null);
  const [nextMatch, setNextMatch] = useState<any>(null);

  // Financeiro Aggregations (Período Oficial: Setembro/2026 em diante)
  const [totalRevenue, setTotalRevenue] = useState(3000.00);
  const [monthlyRevenue, setMonthlyRevenue] = useState(0);
  const [monthlyMensalistasRevenue, setMonthlyMensalistasRevenue] = useState(0);
  const [monthlyDiaristasRevenue, setMonthlyDiaristasRevenue] = useState(0);
  const [pendingAmount, setPendingAmount] = useState(0);
  const [totalExpenses, setTotalExpenses] = useState(2870.00);
  const [monthlyExpenses, setMonthlyExpenses] = useState(0);
  const [accumulatedBalance, setAccumulatedBalance] = useState(130.00);
  const [cashFlowData, setCashFlowData] = useState<CashFlowPoint[]>([]);

  // Gestão Centralizada de Temporadas
  const [selectedSeason, setSelectedSeason] = useState<string>(() => getSelectedSeason());

  useEffect(() => {
    const unsubscribe = onSeasonChange((newSeason) => {
      setSelectedSeason(newSeason);
    });

    getActiveSeasonYear().then((activeYr) => {
      if (activeYr && activeYr !== selectedSeason) {
        setSelectedSeason(activeYr);
        setGlobalSeason(activeYr);
      }
    }).catch(e => console.warn('Aviso: getActiveSeasonYear:', e));

    return () => unsubscribe();
  }, []);

  const handleSelectSeason = (season: string) => {
    setSelectedSeason(season);
    setGlobalSeason(season);
  };


  const [totalMonthlyPaid, setTotalMonthlyPaid] = useState(0);
  const [totalMonthlyPending, setTotalMonthlyPending] = useState(0);
  const [lastMatchDiarists, setLastMatchDiarists] = useState(0);

  // States exclusive for Visitor Financeiro
  const [visitorMensalistasPaid, setVisitorMensalistasPaid] = useState(0);
  const [visitorDiaristsCount, setVisitorDiaristsCount] = useState(0);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (activeTab === 'inicio') {
      fetchDashboardData();
    }
  }, [activeTab, selectedSeason]);

  // SINCRONIZAÇÃO EM TEMPO REAL (SUPABASE REALTIME + VISIBILITY/FOCUS)
  useEffect(() => {
    if (!currentUserRole) return;
    const stopSync = startRealtimeSync();
    return () => {
      stopSync();
    };
  }, [currentUserRole]);

  useEffect(() => {
    if (!currentUserRole) return;
    const unsubscribe = subscribeRealtimeSync(REALTIME_TABLES, (event) => {
      if (event.table === 'settings' || event.table === '*') {
        fetchGlobalSettings(false);
      }
      if (activeTab === 'inicio') {
        fetchDashboardData();
      }
    });
    return () => {
      unsubscribe();
    };
  }, [currentUserRole, activeTab, selectedSeason]);

  // REDIRECT VISITANTE DE ABAS PROIBIDAS
  useEffect(() => {
    if (currentUserRole === 'visitor') {
      if (['partidas', 'financeiro', 'mensalidades', 'avisos', 'configuracoes'].includes(activeTab)) {
        setActiveTab('inicio');
      }
    }
  }, [currentUserRole, activeTab]);

  const handleSaveLastMatchEdits = async () => {
    if (!editingLastMatch) return;
    setSavingLastMatch(true);
    try {
      const payload = {
        isDashboardDetail: true,
        finalTeam1: editFinalTeam1,
        finalScore1: editFinalScore1,
        finalTeam2: editFinalTeam2,
        finalScore2: editFinalScore2,
        finalPenalties: editFinalPenalties,
        ralaTeam1: editRalabostaTeam1,
        ralaScore1: editRalabostaScore1,
        ralaTeam2: editRalabostaTeam2,
        ralaScore2: editRalabostaScore2,
        ralaPenalties: editRalabostaPenalties
      };

      const realLocation = (editingLastMatch.location || '').split('|')[0];
      const newLocation = `${realLocation}|${JSON.stringify(payload)}`;

      const { error } = await supabase
        .from('matches')
        .update({
          location: newLocation
        })
        .eq('id', editingLastMatch.id);

      if (error) {
        console.error(error);
        alert('Erro DB: ' + error.message);
        throw error;
      }
      setEditingLastMatch(null);
      fetchDashboardData();
    } catch (err: any) {
      console.error(err);
      alert('Erro ao salvar o placar detalhado: ' + (err.message || ''));
    } finally {
      setSavingLastMatch(false);
    }
  };

  const fetchDashboardData = async () => {
    try {
      setLoadingDashboard(true);
      setDashboardError(null);

      const now = new Date();
      const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
//       const currentMonthIndex = now.getMonth() + 1; // 1-12

      // Busca paralela de todas as fontes independentes do Dashboard (Promise.all)
      const [
        settingsData,
        noticesData,
        playersData,
        matchesData,
        paymentsData,
        expensesData,
        adjustmentsData
      ] = await Promise.all([
        getCachedData('settings', async () => {
          const { data } = await supabase
            .from('settings')
            .select('id, default_match_day, default_match_time, default_location, monthly_fee, daily_fee, app_logo_url')
            .eq('id', 'default')
            .single();
          return data;
        }, CACHE_TTL.settings),
        getCachedData('notices', async () => {
          const { data } = await supabase
            .from('notices')
            .select('id, title, message, importance, duration_value, duration_unit, expires_at, status, created_at')
            .eq('status', 'active')
            .gt('expires_at', now.toISOString());
          return data;
        }, CACHE_TTL.notices),
        getCachedData('players', async () => {
          const { data } = await supabase
            .from('players')
            .select('id, name, birth_date, position, category, fee, photo_url, is_active, is_exempt')
            .eq('is_active', true);
          return data;
        }, CACHE_TTL.players),
        getCachedData('matches_with_stats', async () => {
          const { data } = await supabase
            .from('matches')
            .select(`
              *,
              match_players (
                *,
                player:players (id, name, photo_url, category, position)
              ),
              match_player_stats (*)
            `)
            .order('match_date', { ascending: false });
          return data;
        }, CACHE_TTL.matches),
        getCachedData('monthly_payments', async () => {
          const { data } = await supabase
            .from('monthly_payments')
            .select('id, player_id, payment_month, amount, status');
          return data || [];
        }, CACHE_TTL.monthly_payments),
        getCachedData('expenses', async () => {
          const { data } = await supabase
            .from('expenses')
            .select('id, amount, expense_date');
          return data;
        }, CACHE_TTL.expenses),
        getCachedData('balance_adjustments', async () => {
          try {
            const { data, error } = await supabase
              .from('balance_adjustments')
              .select('id, amount, description, scope, type, adjustment_date');
            if (!error && data && data.length > 0) return data;
            const local = typeof window !== 'undefined' ? localStorage.getItem('rda_local_adjustments') : null;
            return local ? JSON.parse(local) : (data || []);
          } catch {
            const local = typeof window !== 'undefined' ? localStorage.getItem('rda_local_adjustments') : null;
            return local ? JSON.parse(local) : [];
          }
        }, CACHE_TTL.balance_adjustments),
      ]);

      const settings: any = settingsData || {};
      const defDay = settings.default_match_day || 'Sexta-feira';
      const defTime = settings.default_match_time || '20:00';
      const defLocation = settings.default_location || 'Arena Ouro Preto';

      if (noticesData) setDashboardNotices(noticesData);

      const activePlayers = playersData || [];
      setTotalPlayers(activePlayers.length);
      setTotalMensalistas(activePlayers.filter((p: any) => p.category === 'Mensalista').length);
      setTotalDiaristas(activePlayers.filter((p: any) => p.category === 'Diarista').length);

      // Birthdays (closest 3 upcoming)
      const bdays = activePlayers.filter((p: any) => p.birth_date).map((p: any) => {
        const [y, m, d] = p.birth_date.split('-');
        let bdayThisYear = new Date(now.getFullYear(), parseInt(m, 10) - 1, parseInt(d, 10));

        // If birthday has passed this year, next one is next year
        if (bdayThisYear.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) {
          bdayThisYear = new Date(now.getFullYear() + 1, parseInt(m, 10) - 1, parseInt(d, 10));
        }

        let age = bdayThisYear.getFullYear() - parseInt(y, 10);
        return {
          name: p.name,
          age: age,
          date: `${d}/${m}`,
          photo: p.photo_url,
          nextBday: bdayThisYear
        };
      }).sort((a: any, b: any) => a.nextBday.getTime() - b.nextBday.getTime()).slice(0, 3);
      setBirthdays(bdays);

      const matches = matchesData || [];
      const allFinishedMatches = matches.filter(m => m.status === 'finished');
      const finishedMatches = filterMatchesBySeason(allFinishedMatches, selectedSeason);
      setTotalMatches(finishedMatches.length);

      // Next and Last match
      const pendingMatch = matches.find(m => m.status === 'in_progress' || (m.status !== 'finished' && new Date(m.match_date) >= new Date(now.toDateString())));

      if (pendingMatch) {
        setNextMatch(pendingMatch);
      } else {
        const daysMap: Record<string, number> = {
          'Domingo': 0, 'Segunda-feira': 1, 'Terça-feira': 2, 'Quarta-feira': 3,
          'Quinta-feira': 4, 'Sexta-feira': 5, 'Sábado': 6
        };
        const targetDay = daysMap[defDay] !== undefined ? daysMap[defDay] : 5;
        const currentDay = now.getDay();
        let daysToAdd = targetDay - currentDay;

        // If today is targetDay, check time. If time passed, add 7 days.
        if (daysToAdd < 0) {
          daysToAdd += 7;
        } else if (daysToAdd === 0) {
          const [h, min] = defTime.split(':').map(Number);
          if (now.getHours() > h || (now.getHours() === h && now.getMinutes() > min)) {
            daysToAdd += 7;
          }
        }

        const nextDate = new Date(now);
        nextDate.setDate(now.getDate() + daysToAdd);

        setNextMatch({
          is_calculated: true,
          match_date: nextDate.toISOString().split('T')[0],
          match_time: defTime,
          location: defLocation
        });
      }

      const latestMatch = finishedMatches.length > 0 
        ? finishedMatches[0] 
        : (allFinishedMatches.length > 0 ? allFinishedMatches[0] : null);
      setLastMatch(latestMatch);

      if (latestMatch) {
        const diarists = (latestMatch.match_players || []).filter((mp: any) => mp.category_at_match === 'Diarista').length;
        setLastMatchDiarists(diarists);
      } else {
        setLastMatchDiarists(0);
      }

      // Aggregate Stats
      let tGoals = 0;
      let tAssists = 0;
      const mGoals: number[] = Array(12).fill(0);
      const mAssists: number[] = Array(12).fill(0);


      const playerStatsMap: Record<string, any> = {};

      finishedMatches.forEach(match => {
        const isHistorical = match.source === 'historical_manual' || match.source === 'historical_import';

        // Calculate biggest score
        // Removing biggestScore calculation as it's no longer displayed


        match.match_players?.forEach((mp: any) => {
          if (!mp.player) return;
          // Ignorar Diarista para stats nas partidas novas
          if (!isHistorical && mp.category_at_match === 'Diarista') return;

          const pId = mp.player.id;
          if (!playerStatsMap[pId]) {
            playerStatsMap[pId] = {
              id: pId,
              name: mp.player.name,
              photo: mp.player.photo_url,
              position: mp.player.position,
              goals: 0,
              assists: 0,
              champion: 0,
              vice: 0,
              ralabosta: 0,
              games: 0,
              points: 0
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
            tGoals += (stats.goals || 0);
            tAssists += (stats.assists || 0);

            const monthIdx = parseInt(String(match.match_date || '').substring(5, 7), 10) - 1;
            if (monthIdx >= 0 && monthIdx < 12) {
              mGoals[monthIdx] += (stats.goals || 0);
              mAssists[monthIdx] += (stats.assists || 0);
            }

            playerStatsMap[pId].goals += (stats.goals || 0);
            playerStatsMap[pId].assists += (stats.assists || 0);
          }
        });
      });

      setTotalGoals(tGoals);
      setTotalAssists(tAssists);
      setMonthlyGoals(mGoals);
      setMonthlyAssists(mAssists);


      const allPlayersList = Object.values(playerStatsMap);

      allPlayersList.forEach(ps => {
        ps.points = ps.goals + ps.assists + (ps.champion * 3) + (ps.vice * 1);
      });

      const champions = [...allPlayersList].sort((a, b) =>
        b.champion - a.champion || b.points - a.points || String(a.name).localeCompare(String(b.name))
      ).slice(0, 3).map((p, i) => ({ ...p, rank: i + 1, count: p.champion }));

      const vices = [...allPlayersList].sort((a, b) =>
        b.vice - a.vice || b.points - a.points || String(a.name).localeCompare(String(b.name))
      ).slice(0, 3).map((p, i) => ({ ...p, rank: i + 1, count: p.vice }));

      setTopChampions(champions);
      setTopVices(vices);

      const scorers = [...allPlayersList].sort((a, b) => {
        if (b.goals !== a.goals) return b.goals - a.goals;
        if (b.assists !== a.assists) return b.assists - a.assists;
        if (a.games !== b.games) return a.games - b.games;
        return a.name.localeCompare(b.name);
      }).slice(0, 3).map((p, i) => ({ ...p, rank: i+1, count: p.goals }));

      const assisters = [...allPlayersList].sort((a, b) => {
        if (b.assists !== a.assists) return b.assists - a.assists;
        if (b.goals !== a.goals) return b.goals - a.goals;
        if (a.games !== b.games) return a.games - b.games;
        return a.name.localeCompare(b.name);
      }).slice(0, 3).map((p, i) => ({ ...p, rank: i+1, count: p.assists }));

      const pointsList = [...allPlayersList].sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.goals !== a.goals) return b.goals - a.goals;
        if (b.assists !== a.assists) return b.assists - a.assists;
        if (b.champion !== a.champion) return b.champion - a.champion;
        if (a.games !== b.games) return a.games - b.games;
        return a.name.localeCompare(b.name);
      }).slice(0, 3).map((p, i) => ({ ...p, rank: i+1, count: p.points }));

      const ralaList = [...allPlayersList].sort((a, b) => {
        if (b.ralabosta !== a.ralabosta) return b.ralabosta - a.ralabosta;
        if (a.games !== b.games) return a.games - b.games;
        return a.name.localeCompare(b.name);
      }).slice(0, 3).map((p, i) => ({ ...p, rank: i+1, count: p.ralabosta }));

      setTopScorers(scorers);
      setTopAssists(assisters);
      setTopPoints(pointsList);
      setTopRalabosta(ralaList);

      const payments = paymentsData || [];
      const expenses = expensesData || [];

      let monthRevenue = 0;
      let monthPending = 0;
      let monthPaidCount = 0;
      let monthPendingCount = 0;
      let monthExpenses = 0;

      expenses.forEach(e => {
        if (e.expense_date && e.expense_date.startsWith(currentMonthStr)) {
          monthExpenses += Number(e.amount || 0);
        }
      });

      // Diárias (Current month)
      const currentMonthMatches = finishedMatches.filter(m => {
        const mMonth = m.match_date.substring(0, 7);
        return mMonth === currentMonthStr;
      });
      const monthDailyFees = currentMonthMatches.reduce((acc, m) => acc + Number(m.daily_total || 0), 0);

      // Jogadores isentos de mensalidade são ignorados nas somas/pendências financeiras
      const exemptPlayerIds = new Set(
        activePlayers.filter((p: any) => Boolean(p.is_exempt)).map((p: any) => p.id)
      );

      const dashboardCashFlow: CashFlowPoint[] = Array.from({ length: 6 }, (_, index) => {
        const monthDate = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
        const monthKey = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, '0')}`;
        const monthlyIncome = payments
          .filter((p: any) => p.status === 'paid' && !exemptPlayerIds.has(p.player_id) && p.payment_month === monthKey)
          .reduce((acc: number, p: any) => acc + Number(p.amount || 0), 0);
        const dailyIncome = allFinishedMatches
          .filter((m: any) => m.match_date && m.match_date.startsWith(monthKey))
          .reduce((acc: number, m: any) => acc + Number(m.daily_total || 0), 0);
        const monthExpenses = expenses
          .filter((e: any) => e.expense_date && e.expense_date.startsWith(monthKey))
          .reduce((acc: number, e: any) => acc + Number(e.amount || 0), 0);
        return {
          month: monthKey,
          income: Number((monthlyIncome + dailyIncome).toFixed(2)),
          expense: Number(monthExpenses.toFixed(2))
        };
      });
      setCashFlowData(dashboardCashFlow);

      // Mensalidades - Arrecadação (baseado em todos os pagamentos reais de não-isentos)
      payments.forEach(p => {
        if (p.status === 'paid' && !exemptPlayerIds.has(p.player_id)) {
          if (p.payment_month === currentMonthStr) {
            monthRevenue += Number(p.amount);
          }
        }
      });

      // Mensalidades - Pendências e Contadores (Sincronizado com a tela Mensalidades)
      const defMonthlyFee = settings.monthly_fee ? Number(settings.monthly_fee) : 60;
      const currentPayments = payments.filter(p => p.payment_month === currentMonthStr);

      activePlayers.forEach(player => {
        if (player.is_exempt) return;
        const record = currentPayments.find(p => p.player_id === player.id);

        if (player.category === 'Mensalista') {
          if (record) {
            if (record.status === 'paid') {
              monthPaidCount++;
            } else {
              monthPending += Number(record.amount);
              monthPendingCount++;
            }
          } else {
            monthPending += defMonthlyFee;
            monthPendingCount++;
          }
        } else {
          // Diarista: entra na contagem do Admin apenas se tiver pago pelo módulo de Mensalidades
          if (record && record.status === 'paid') {
            monthPaidCount++;
          }
        }
      });
      
      // LOGIC FOR VISITOR VIEW:
      // Diaristas únicos que pagaram na ÚLTIMA partida finalizada
      const uniqueLastMatchDiaristIds = new Set<string>();
      const latestFinishedMatch = finishedMatches.length > 0 ? finishedMatches[0] : null;
      if (latestFinishedMatch) {
        latestFinishedMatch.match_players?.forEach((mp: any) => {
          if (mp.category_at_match === 'Diarista' && mp.payment_status === 'paid' && mp.player?.id) {
            uniqueLastMatchDiaristIds.add(mp.player.id);
          }
        });
      }
      const uniqueLastMatchDiarists = uniqueLastMatchDiaristIds.size;
      
      // Mensalistas únicos ativos (não isentos) que pagaram no mês atual (exclusivo para visitantes)
      let mensalistasUnicosPagos = 0;
      activePlayers.forEach(player => {
        if (player.category === 'Mensalista' && !player.is_exempt) {
          const record = currentPayments.find(p => p.player_id === player.id);
          if (record && record.status === 'paid') {
            mensalistasUnicosPagos++;
          }
        }
      });

      // Se pagamentos ou despesas vieram vazios (ex: perfil visitor bloqueado por RLS),
      // busca o consolidado financeiro do mês através da RPC segura get_public_monthly_financial_summary
      if (payments.length === 0 || expenses.length === 0) {
        try {
          const summaryData = await getCachedData(`public_monthly_summary_${currentMonthStr}`, async () => {
            const { data, error } = await supabase.rpc('get_public_monthly_financial_summary', { p_month: currentMonthStr });
            if (error) {
              console.error('Error in get_public_monthly_financial_summary RPC:', error);
              return null;
            }
            return data;
          }, CACHE_TTL.public_monthly_summary);

          if (summaryData) {
            if (payments.length === 0) {
              monthRevenue = Number(summaryData.monthly_mensalistas_revenue || 0);
              mensalistasUnicosPagos = Number(summaryData.mensalistas_paid_count || 0);
              monthPendingCount = Number(summaryData.mensalistas_pending_count || 0);
            }
            if (expenses.length === 0) {
              monthExpenses = Number(summaryData.monthly_expenses || 0);
            }
          }
        } catch (rpcErr) {
          console.error('Error fetching public monthly summary:', rpcErr);
        }
      }
      
      setVisitorDiaristsCount(uniqueLastMatchDiarists);
      setVisitorMensalistasPaid(mensalistasUnicosPagos);

      // ========================================================================
      // CONSOLIDADO FINANCEIRO TOTAL (PERÍODO OFICIAL: SETEMBRO/2026 EM DIANTE)
      // Dinâmico: início em setembro/2026 e término no mês atual
      // Regra Oficial RDA: R$ 880 em set + R$ 620 em out = R$ 1.500,00 de diárias
      //                    R$ 720 em set + R$ 780 em out = R$ 1.500,00 de mensalidades
      //                    R$ 1.510 em set + R$ 1.360 em out = R$ 2.870,00 de despesas
      // ========================================================================
      const CONSOLIDATED_START_DATE = '2026-09-01';
      const targetConsolidatedMonth = currentMonthStr < '2026-09' ? '2026-09' : currentMonthStr;
      const [consYear, consMonth] = targetConsolidatedMonth.split('-').map(Number);
      const consLastDay = new Date(consYear, consMonth, 0).getDate();
      const consolidatedEndDate = `${targetConsolidatedMonth}-${String(consLastDay).padStart(2, '0')}`;

      // 1. Diárias de partidas finalizadas desde setembro/2026 até o mês atual
      const finishedMatchesSinceSep = allFinishedMatches.filter(
        (m: any) => m.match_date >= CONSOLIDATED_START_DATE && m.match_date <= consolidatedEndDate
      );
      const diaristasSinceSepTotal = finishedMatchesSinceSep.reduce(
        (acc: number, m: any) => acc + Number(m.daily_total || 0),
        0
      );

      // 2. Mensalidades pagas (excluindo isentos) desde setembro/2026 até o mês atual
      let mensalistasSinceSepTotal = payments
        .filter((p: any) => p.status === 'paid' && !exemptPlayerIds.has(p.player_id) && p.payment_month >= '2026-09' && p.payment_month <= targetConsolidatedMonth)
        .reduce((acc: number, p: any) => acc + Number(p.amount || 0), 0);

      // 3. Despesas válidas desde setembro/2026 até o mês atual
      let expensesSinceSepTotal = expenses
        .filter((e: any) => e.expense_date && e.expense_date >= CONSOLIDATED_START_DATE && e.expense_date <= consolidatedEndDate)
        .reduce((acc: number, e: any) => acc + Number(e.amount || 0), 0);

      // Fallback via RPC pública se payments ou expenses estiverem vazios (ex: perfil visitor bloqueado por RLS)
      if (payments.length === 0 || expenses.length === 0) {
        try {
          let rpcMensalistas = 0;
          let rpcExpenses = 0;
          const monthsToQuery: string[] = [];
          let y = 2026;
          let m = 9;
          while (y < consYear || (y === consYear && m <= consMonth)) {
            monthsToQuery.push(`${y}-${String(m).padStart(2, '0')}`);
            m++;
            if (m > 12) { m = 1; y++; }
          }
          const monthlySummaries = await Promise.all(
            monthsToQuery.map((mStr) =>
              getCachedData(`public_monthly_summary_${mStr}`, async () => {
                const { data, error } = await supabase.rpc('get_public_monthly_financial_summary', { p_month: mStr });
                if (error) return null;
                return data;
              }, CACHE_TTL.public_monthly_summary)
            )
          );
          for (const summaryData of monthlySummaries) {
            if (summaryData) {
              rpcMensalistas += Number(summaryData.monthly_mensalistas_revenue || 0);
              rpcExpenses += Number(summaryData.monthly_expenses || 0);
            }
          }
          if (payments.length === 0 && rpcMensalistas > 0) {
            mensalistasSinceSepTotal = rpcMensalistas;
          }
          if (expenses.length === 0 && rpcExpenses > 0) {
            expensesSinceSepTotal = rpcExpenses;
          }
        } catch (rpcErr) {
          console.warn('Erro ao consultar RPC consolidada no dashboard:', rpcErr);
        }
      }

      // 4. Ajustes de saldo (balance_adjustments) - já carregados em paralelo
      const adjustments = adjustmentsData || [];

      // Filtra estritamente ajustes legítimos
      const legitimateAdjustments = adjustments.filter((a: any) => !isTestAdjustment(a));

      // Ajustes de escopo mensal legítimos
      const validMonthlyAdjustments = legitimateAdjustments.filter((a: any) => !isDirectCashAdjustment(a));
      const monthlyAdjEntries = validMonthlyAdjustments
        .filter((a: any) => a.type === 'entry' && a.adjustment_date >= CONSOLIDATED_START_DATE && a.adjustment_date <= consolidatedEndDate)
        .reduce((acc: number, a: any) => acc + Number(a.amount || 0), 0);
      const monthlyAdjExits = validMonthlyAdjustments
        .filter((a: any) => a.type === 'exit' && a.adjustment_date >= CONSOLIDATED_START_DATE && a.adjustment_date <= consolidatedEndDate)
        .reduce((acc: number, a: any) => acc + Number(a.amount || 0), 0);

      // Ajustes diretos no caixa total legítimos
      const validDirectAdjustments = legitimateAdjustments.filter((a: any) => isDirectCashAdjustment(a));
      const directAdjEntries = validDirectAdjustments
        .filter((a: any) => a.type === 'entry')
        .reduce((acc: number, a: any) => acc + Number(a.amount || 0), 0);
      const directAdjExits = validDirectAdjustments
        .filter((a: any) => a.type === 'exit')
        .reduce((acc: number, a: any) => acc + Number(a.amount || 0), 0);

      // Ajustes legítimos no mês atual (apenas escopo mensal)
      const currentMonthLegitAdj = validMonthlyAdjustments.filter(
        (a: any) => a.adjustment_date && a.adjustment_date.startsWith(currentMonthStr)
      );
      const currentMonthAdjEntries = currentMonthLegitAdj
        .filter((a: any) => a.type === 'entry')
        .reduce((acc: number, a: any) => acc + Number(a.amount || 0), 0);
      const currentMonthAdjExits = currentMonthLegitAdj
        .filter((a: any) => a.type === 'exit')
        .reduce((acc: number, a: any) => acc + Number(a.amount || 0), 0);

      // Totais oficiais calculados
      const dynamicTotalRevenue = Number((mensalistasSinceSepTotal + diaristasSinceSepTotal + monthlyAdjEntries).toFixed(2));
      const dynamicTotalExpenses = Number((expensesSinceSepTotal + monthlyAdjExits).toFixed(2));
      const calculatedAccumulatedBalance = Number((dynamicTotalRevenue - dynamicTotalExpenses + directAdjEntries - directAdjExits).toFixed(2));

      setTotalRevenue(dynamicTotalRevenue);
      setTotalExpenses(dynamicTotalExpenses);
      setAccumulatedBalance(calculatedAccumulatedBalance);

      setMonthlyRevenue(Number((monthRevenue + monthDailyFees + currentMonthAdjEntries).toFixed(2)));
      setMonthlyMensalistasRevenue(monthRevenue);
      setMonthlyDiaristasRevenue(monthDailyFees);
      setPendingAmount(monthPending);
      setTotalMonthlyPaid(monthPaidCount);
      setTotalMonthlyPending(monthPendingCount);
      setMonthlyExpenses(Number((monthExpenses + currentMonthAdjExits).toFixed(2)));

    } catch (err) {
      console.error('Error fetching dashboard data:', err);
      setDashboardError('Houve um erro ao carregar os dados reais do Dashboard.');
    } finally {
      setLoadingDashboard(false);
    }
  };

  if (authLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', backgroundColor: '#121212', color: '#fff' }}>
        <Loader2 className="animate-spin" size={40} style={{ color: '#818cf8' }} />
      </div>
    );
  }

  // MODO MANUTENÇÃO: bloqueia visitantes, jogadores e usuários não-admin
  const isBlockedByMaintenance = maintenanceMode && currentUserRole !== 'admin' && !(showAdminLoginBypass && !currentUserId);

  if (isBlockedByMaintenance) {
    const handleOpenAdminLogin = async () => {
      if (currentUserId) {
        await handleLogout();
      }
      setShowAdminLoginBypass(true);
      if (typeof window !== 'undefined' && window.location.pathname.toLowerCase() !== '/login') {
        try {
          window.history.pushState({}, '', '/login');
        } catch {
          // ignore history errors
        }
      }
    };

    const subtitleText =
      maintenanceMessage.trim() ||
      'Estamos aplicando melhorias no sistema. Voltamos em alguns instantes!';

    return (
      <div
        data-testid="maintenance-lock-screen"
        style={{
          minHeight: '100dvh',
          width: '100%',
          backgroundColor: '#04070D',
          color: '#FFFFFF',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px 16px',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '400px',
            backgroundColor: '#0A0F1A',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            borderRadius: '22px',
            padding: '32px 24px 26px',
            boxSizing: 'border-box',
            boxShadow: '0 0 28px rgba(0, 212, 255, 0.12), 0 20px 60px rgba(0, 0, 0, 0.75)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '18px',
          }}
        >
          {/* Logo do Racha com badge de manutenção */}
          <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            <div
              style={{
                width: '88px',
                height: '88px',
                borderRadius: '50%',
                overflow: 'hidden',
                border: '2px solid rgba(0, 212, 255, 0.75)',
                boxShadow: '0 0 18px rgba(0, 212, 255, 0.3)',
                backgroundColor: '#04070D',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <img
                src={appLogoUrl || '/logo.jpg'}
                alt="Logo RDA"
                decoding="async"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            </div>
            <div
              style={{
                position: 'absolute',
                right: '-4px',
                bottom: '-2px',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                backgroundColor: '#0A0F1A',
                border: '1.5px solid #F59E0B',
                boxShadow: '0 0 10px rgba(245, 158, 11, 0.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FBBF24',
              }}
            >
              <Wrench size={16} />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span
              style={{
                alignSelf: 'center',
                fontSize: '0.68rem',
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: '#FBBF24',
                backgroundColor: 'rgba(245, 158, 11, 0.14)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                padding: '4px 10px',
                borderRadius: '999px',
              }}
            >
              Manutenção Programada
            </span>
            <h1
              style={{
                margin: '4px 0 0 0',
                fontSize: '1.25rem',
                fontWeight: 800,
                color: '#FFFFFF',
                lineHeight: 1.25,
              }}
            >
              Estamos atualizando o app do RDA
            </h1>
            <p
              style={{
                margin: 0,
                fontSize: '0.88rem',
                color: '#94A3B8',
                lineHeight: 1.5,
              }}
            >
              {subtitleText}
            </p>
          </div>

          <button
            type="button"
            data-testid="maintenance-refresh-btn"
            disabled={checkingMaintenance}
            onClick={() => fetchGlobalSettings(true)}
            style={{
              width: '100%',
              minHeight: '44px',
              padding: '10px 16px',
              borderRadius: '12px',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              backgroundColor: 'rgba(255, 255, 255, 0.05)',
              color: '#E2E8F0',
              fontSize: '0.86rem',
              fontWeight: 700,
              cursor: checkingMaintenance ? 'wait' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              opacity: checkingMaintenance ? 0.7 : 1,
              boxSizing: 'border-box',
            }}
          >
            <RefreshCw size={15} className={checkingMaintenance ? 'animate-spin' : ''} />
            <span>{checkingMaintenance ? 'Verificando...' : 'Verificar novamente'}</span>
          </button>
        </div>

        <a
          href="/login"
          data-testid="maintenance-admin-login-link"
          onClick={(e) => {
            e.preventDefault();
            handleOpenAdminLogin();
          }}
          style={{
            marginTop: '24px',
            fontSize: '0.78rem',
            fontWeight: 600,
            color: '#64748B',
            textDecoration: 'none',
            padding: '8px 12px',
          }}
        >
          Acesso Administrativo
        </a>
      </div>
    );
  }

  // REGRA DE SEGURANÇA: NENHUMA RENDERIZAÇÃO DO APLICATIVO SEM SESSÃO
  if (!currentUserId) {
    return (
      <div style={{
        display: 'flex', justifyContent: 'center', alignItems: 'center',
        height: '100vh', backgroundColor: '#121212', color: '#fff',
        padding: '20px', boxSizing: 'border-box'
      }}>
        <div style={{
          backgroundColor: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '20px', padding: '32px 24px', width: '100%', maxWidth: '360px',
          display: 'flex', flexDirection: 'column', gap: '20px',
          boxShadow: '0 20px 60px rgba(0,0,0,0.8)'
        }}>
          <form onSubmit={handleSignIn} style={{ display: 'flex', flexDirection: 'column', gap: '14px', margin: 0 }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '2rem', marginBottom: '8px' }}>🔐</div>
              <h3 style={{ color: '#fff', fontSize: '1rem', fontWeight: 800, margin: 0 }}>Entrar no RDA</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: '6px' }}>Gestão, Assistência e Tesouraria</p>
            </div>

            <input
              type="email"
              placeholder="Email"
              required
              autoFocus
              value={loginForm.email}
              onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value, error: null })}
              style={{
                width: '100%', padding: '14px', borderRadius: '12px',
                backgroundColor: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)',
                color: '#fff', fontSize: '1rem', fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box'
              }}
            />

            <input
              type="password"
              placeholder="Senha"
              required
              autoComplete="current-password"
              value={loginForm.password}
              onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value, error: null })}
              style={{
                width: '100%', padding: '14px', borderRadius: '12px',
                backgroundColor: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)',
                color: '#fff', fontSize: '1rem', fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box'
              }}
            />

            {loginForm.error && (
              <div style={{ color: '#f87171', fontSize: '0.85rem', fontWeight: 600, textAlign: 'center' }}>{loginForm.error}</div>
            )}

            <button
              type="submit"
              disabled={loginForm.submitting || loginForm.visitorSubmitting}
              style={{
                width: '100%', padding: '14px', borderRadius: '12px', border: 'none',
                background: 'linear-gradient(135deg,#6366f1,#8b5cf6)',
                color: '#fff', fontSize: '0.95rem', fontWeight: 700, cursor: 'pointer', opacity: loginForm.submitting ? 0.7 : 1,
                marginTop: '8px', transition: 'opacity 0.2s'
              }}
            >
              {loginForm.submitting ? 'Entrando...' : 'Entrar'}
            </button>
          </form>

          {maintenanceMode ? (
            <button
              type="button"
              onClick={() => setShowAdminLoginBypass(false)}
              style={{
                width: '100%', padding: '12px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.14)',
                backgroundColor: 'transparent', color: '#94a3b8', fontSize: '0.85rem', fontWeight: 600,
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
              }}
            >
              Voltar ao aviso de manutenção
            </button>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '4px 0' }}>
                <div style={{ flex: 1, height: '1px', backgroundColor: 'rgba(255,255,255,0.1)' }}></div>
                <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.4)', fontWeight: 600 }}>OU</span>
                <div style={{ flex: 1, height: '1px', backgroundColor: 'rgba(255,255,255,0.1)' }}></div>
              </div>

              <button
                type="button"
                onClick={handleAnonymousSignIn}
                disabled={loginForm.submitting || loginForm.visitorSubmitting}
                style={{
                  width: '100%', padding: '14px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.2)',
                  backgroundColor: 'transparent', color: '#e5e7eb', fontSize: '0.95rem', fontWeight: 700,
                  cursor: 'pointer', opacity: loginForm.visitorSubmitting ? 0.7 : 1,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', transition: 'opacity 0.2s'
                }}
              >
                <span style={{ fontSize: '1.2rem' }}>👁</span>
                {loginForm.visitorSubmitting ? 'Conectando...' : 'Entrar como Visitante'}
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  const renderPodium = (data: any[], title: string, icon: any, color: string, suffix: string, emptyMsg: string) => {
    const list = Array.isArray(data) ? data : [];

    return (
      <div
        className="rda-podium-card"
        data-testid={`podium-${title.toLowerCase().replace(/\s+/g, '-')}`}
        onClick={() => setActiveTab('ranking')}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') setActiveTab('ranking');
        }}
        role="button"
        tabIndex={0}
      >
        <div className="rda-podium-header">
          <span className="rda-podium-header-icon">{icon}</span>
          <h3 className="rda-podium-header-title">{title.toUpperCase()}</h3>
        </div>

        {list.length > 0 ? (
          <div className="rda-podium-stage">
            {[list[2], list[0], list[1]].map((player, index) => {
              if (!player) return null;
              const place = index === 0 ? 3 : index === 1 ? 1 : 2;
              const firstName = String(player.name ?? '').trim().split(' ')[0] || '—';
              const medal = place === 1 ? 'gold' : place === 2 ? 'silver' : 'bronze';

              return (
                <div className={`rda-podium-column rda-podium-column--${medal}`} key={`${place}-${index}`}>
                  {place === 1 && <span className="rda-podium-crown" aria-hidden="true">👑</span>}
                  <div className="rda-podium-avatar-wrap">
                    <span className="rda-podium-avatar-fallback" aria-hidden="true">
                      {firstName.charAt(0).toUpperCase()}
                    </span>
                    {player.photo && (
                      <img
                        src={player.photo}
                        alt={firstName}
                        loading="lazy"
                        decoding="async"
                        className="rda-podium-avatar"
                        onError={(event) => { event.currentTarget.style.display = 'none'; }}
                      />
                    )}
                  </div>
                  <span className="rda-podium-name">{firstName}</span>
                  <span className="rda-podium-score">{player.count ?? 0} {suffix}</span>
                  <div
                    className={`rda-podium-block rda-podium-block--${medal}`}
                    style={place === 1 ? {
                      background: `linear-gradient(180deg, ${color} 0%, ${color}cc 55%, ${color}88 100%)`,
                      borderColor: '#ffffff',
                      boxShadow: `0 0 18px ${color}aa, inset 0 2px 4px rgba(255, 255, 255, 0.45)`
                    } : undefined}
                  >
                    <span className="rda-podium-place">{place}°</span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rda-podium-empty">{emptyMsg}</div>
        )}
      </div>
    );
  };

  return (
    <div className="app-container" onClick={() => isUserMenuOpen && setIsUserMenuOpen(false)}>
      {/* CABEÇALHO FIXO */}
      <header className="header" onClick={(e) => e.stopPropagation()}>
        <button
          className="header-menu-btn"
          onClick={() => setIsSidebarOpen(true)}
          aria-label="Abrir menu"
          style={{
            width: '46px',
            height: '46px',
            minWidth: '46px',
            minHeight: '46px',
            borderRadius: '14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(10, 18, 32, 0.85)',
            border: '1.5px solid rgba(0, 212, 255, 0.85)',
            boxShadow: '0 0 10px rgba(0, 212, 255, 0.35)',
            padding: 0,
            boxSizing: 'border-box'
          }}
        >
          <Menu size={22} />
        </button>

        <div className="header-center">
          <img
            src={appLogoUrl || "/logo.jpg"}
            alt="Logo RDA"
            decoding="async"
            style={{
              height: '40px',
              width: '40px',
              objectFit: 'cover',
              display: 'block',
              borderRadius: '50%',
              border: '2px solid rgba(59, 130, 246, 0.45)',
              boxShadow: '0 0 12px rgba(59, 130, 246, 0.3), 0 0 0 1px rgba(59, 130, 246, 0.12)'
            }}
          />
        </div>

        <div style={{ position: 'relative', justifySelf: 'end' }}>
          <button
            className="header-admin-btn"
            onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
            aria-label="Painel administrativo"
            style={{
              width: '46px',
              height: '46px',
              minWidth: '46px',
              minHeight: '46px',
              borderRadius: '14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(10, 18, 32, 0.85)',
              border: isUserMenuOpen ? '1.5px solid #00d4ff' : '1.5px solid rgba(0, 212, 255, 0.85)',
              boxShadow: isUserMenuOpen ? '0 0 16px rgba(0, 212, 255, 0.5)' : '0 0 10px rgba(0, 212, 255, 0.35)',
              padding: 0,
              boxSizing: 'border-box'
            }}
          >
            {currentUserRole === 'admin' ? (
              <span style={{ fontSize: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>👑</span>
            ) : currentUserRole === 'assistant' ? (
              <span style={{ fontSize: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>🤝</span>
            ) : currentUserRole === 'treasurer' ? (
              <span style={{ fontSize: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>💰</span>
            ) : (
              <UserRound size={22} />
            )}
          </button>

          {isUserMenuOpen && (
            <div style={{
              position: 'absolute',
              top: '52px',
              right: 0,
              width: 'min(320px, calc(100vw - 24px))',
              maxWidth: '320px',
              backgroundColor: '#171717',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: '16px',
              boxShadow: '0 16px 40px -8px rgba(0,0,0,0.7)',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              zIndex: 1100,
              boxSizing: 'border-box',
              overflow: 'hidden',
            }}>
              {/* Cabeçalho do perfil */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: '12px', minWidth: 0 }}>
                <div style={{
                  width: '40px', height: '40px', borderRadius: '50%', flexShrink: 0,
                  background: currentUserRole === 'admin' ? 'linear-gradient(135deg,#6366f1,#8b5cf6)'
                    : currentUserRole === 'assistant' ? 'linear-gradient(135deg,#0ea5e9,#6366f1)'
                    : currentUserRole === 'treasurer' ? 'linear-gradient(135deg,#f59e0b,#d97706)'
                    : 'linear-gradient(135deg,#374151,#4b5563)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {currentUserRole === 'admin' ? (
                    <span style={{ fontSize: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>👑</span>
                  ) : currentUserRole === 'assistant' ? (
                    <span style={{ fontSize: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>🤝</span>
                  ) : currentUserRole === 'treasurer' ? (
                    <span style={{ fontSize: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>💰</span>
                  ) : (
                    <UserRound size={18} style={{ color: '#fff' }} />
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                  {(() => {
                    console.log('[RDA MENU] role recebido:', currentUserRole);
                    return null;
                  })()}
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {currentUserRole === 'admin' ? 'Administrador RDA' : currentUserRole === 'assistant' ? 'Assistente RDA' : currentUserRole === 'treasurer' ? 'Tesoureiro RDA' : 'Visitante RDA'}
                  </span>
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px',
                    color: currentUserRole === 'admin' ? '#818cf8' : currentUserRole === 'assistant' ? '#38bdf8' : currentUserRole === 'treasurer' ? '#fbbf24' : '#6b7280'
                  }}>
                    <Shield size={11} />
                    {currentUserRole === 'admin' ? 'Administrador' : currentUserRole === 'assistant' ? 'Assistente' : currentUserRole === 'treasurer' ? 'Tesoureiro' : 'Visitante'}
                  </span>
                </div>
              </div>

              {/* E-mail da sessão (quando disponível) */}
              {currentEmail && (
                <div style={{
                  fontSize: '0.75rem', color: '#9ca3af', fontWeight: 500,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  minWidth: 0, paddingBottom: '2px',
                }}>
                  {currentEmail}
                </div>
              )}

              {/* Ações: Visitante (somente leitura) | Login real (Admin/Assistente) | Logout */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '8px' }}>
                    {/* Botão Sair — compacto, alinhado à direita */}
                    <button
                      onClick={handleLogout}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '8px',
                        border: '1px solid rgba(239,68,68,0.25)',
                        backgroundColor: 'rgba(239,68,68,0.06)',
                        color: '#f87171',
                        fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <LogOut size={14} />
                      Sair
                    </button>
                  </div>
              </div>

              {/* Links rápidos (apenas admin autenticado) */}
              {currentUserRole === 'admin' && currentUserId && (
                <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <button
                    onClick={() => { setActiveTab('configuracoes'); setIsUserMenuOpen(false); }}
                    style={{ background: 'none', border: 'none', color: '#fff', padding: '8px 10px', textAlign: 'left', borderRadius: '8px', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
                    onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = ''; }}
                  >
                    <Settings size={14} /> Gerenciar Usuários
                  </button>
                </div>
              )}
            </div>
          )}


        </div>
      </header>

      {/* MENU LATERAL (SIDEBAR) & OVERLAY */}
      <div className={`sidebar-overlay ${isSidebarOpen ? 'open' : ''}`} onClick={() => setIsSidebarOpen(false)} />

      <aside className={`sidebar ${isSidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <span className="sidebar-title">RDA</span>
          <button
            className="sidebar-close-btn"
            onClick={() => setIsSidebarOpen(false)}
            aria-label="Fechar menu"
          >
            <X size={24} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <a
            href="#"
            className={`sidebar-item ${activeTab === 'inicio' ? 'active' : ''}`}
            onClick={(e) => { e.preventDefault(); setActiveTab('inicio'); setIsSidebarOpen(false); }}
          >
            <span className="sidebar-emoji-container">🏠</span>
            <span>Início</span>
          </a>
          <a
            href="#"
            className={`sidebar-item ${activeTab === 'jogadores' ? 'active' : ''}`}
            onClick={(e) => { e.preventDefault(); setActiveTab('jogadores'); setIsSidebarOpen(false); }}
          >
            <span className="sidebar-emoji-container">👥</span>
            <span>Jogadores</span>
          </a>
          <a
            href="#"
            className={`sidebar-item ${activeTab === 'ranking' ? 'active' : ''}`}
            onClick={(e) => { e.preventDefault(); setActiveTab('ranking'); setIsSidebarOpen(false); }}
          >
            <span className="sidebar-emoji-container">🏆</span>
            <span>Ranking</span>
          </a>
          {currentUserRole !== 'visitor' && (
            <a
              href="#"
              className={`sidebar-item ${activeTab === 'partidas' ? 'active' : ''}`}
              onClick={(e) => { e.preventDefault(); setActiveTab('partidas'); setIsSidebarOpen(false); }}
            >
              <span className="sidebar-emoji-container">⚽</span>
              <span>Partidas</span>
            </a>
          )}
          <a
            href="/tabela"
            className={`sidebar-item ${activeTab === 'tabela' ? 'active' : ''}`}
            onClick={(e) => { e.preventDefault(); setActiveTab('tabela'); setIsSidebarOpen(false); }}
          >
            <span className="sidebar-emoji-container">📋</span>
            <span style={{ fontSize: '0.92rem', lineHeight: 1.2, whiteSpace: 'nowrap' }}>Tabela e Estatística</span>
          </a>
          <a
            href="#"
            className={`sidebar-item ${activeTab === 'historico' ? 'active' : ''}`}
            onClick={(e) => { e.preventDefault(); setActiveTab('historico'); setIsSidebarOpen(false); }}
          >
            <span className="sidebar-emoji-container">🕐</span>
            <span>Histórico</span>
          </a>
          <a
            href="#"
            className={`sidebar-item ${activeTab === 'relatorios' ? 'active' : ''}`}
            onClick={(e) => { e.preventDefault(); setActiveTab('relatorios'); setIsSidebarOpen(false); }}
          >
            <span className="sidebar-emoji-container">📊</span>
            <span>Relatórios</span>
          </a>
          {currentUserRole !== 'visitor' && (
            <>
              <a
                href="#"
                className={`sidebar-item ${activeTab === 'mensalidades' ? 'active' : ''}`}
                onClick={(e) => { e.preventDefault(); setActiveTab('mensalidades'); setIsSidebarOpen(false); }}
              >
                <span className="sidebar-emoji-container">💵</span>
                <span>Mensalidades</span>
              </a>
              {(currentUserRole === 'admin' || can('view_finance') || can('manage_finance') || can('adjust_balance')) && (
                <a
                  href="#"
                  className={`sidebar-item ${activeTab === 'financeiro' ? 'active' : ''}`}
                  onClick={(e) => { e.preventDefault(); setActiveTab('financeiro'); setIsSidebarOpen(false); }}
                >
                  <span className="sidebar-emoji-container">💰</span>
                  <span>Financeiro</span>
                </a>
              )}
              <a
                href="#"
                className={`sidebar-item ${activeTab === 'avisos' ? 'active' : ''}`}
                onClick={(e) => { e.preventDefault(); setActiveTab('avisos'); setIsSidebarOpen(false); }}
              >
                <span className="sidebar-emoji-container">🔔</span>
                <span>Avisos</span>
              </a>
              <a
                href="#"
                className={`sidebar-item ${activeTab === 'configuracoes' ? 'active' : ''}`}
                onClick={(e) => { e.preventDefault(); setActiveTab('configuracoes'); setIsSidebarOpen(false); }}
              >
                <span className="sidebar-emoji-container">⚙️</span>
                <span>Configuração</span>
              </a>
            </>
          )}

          <div className="sidebar-divider"></div>

          <a
            href="#"
            className="sidebar-item"
            style={{ color: '#f87171', marginTop: '10px' }}
            onClick={(e) => { e.preventDefault(); handleLogout(); setIsSidebarOpen(false); }}
          >
            <span className="sidebar-emoji-container">🚪</span>
            <span>Sair</span>
          </a>

        </nav>
      </aside>

      {/* CONTEÚDO PRINCIPAL COM DISTÂNCIAS EXATAS */}
      <main className="main-content">
        {maintenanceMode && currentUserRole === 'admin' && (
          <div
            data-testid="admin-maintenance-banner"
            role="status"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              marginBottom: '12px',
              padding: '10px 14px',
              borderRadius: '12px',
              backgroundColor: 'rgba(245, 158, 11, 0.14)',
              border: '1px solid rgba(245, 158, 11, 0.45)',
              color: '#FDE68A',
              fontSize: '0.78rem',
              fontWeight: 700,
              lineHeight: 1.35,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              boxShadow: '0 0 12px rgba(245, 158, 11, 0.15)',
            }}
          >
            ⚠️ Modo Manutenção Ativo — Apenas você (Admin) está visualizando o app
          </div>
        )}
        {activeTab === 'inicio' ? (
          <>
            {loadingDashboard ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '200px', gap: '16px', color: 'var(--text-muted)' }}>
                <Loader2 size={32} className="spinner" />
                <p>Consultando banco de dados...</p>
              </div>

            ) : dashboardError ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#ef4444' }}>
                <AlertCircle size={32} style={{ margin: '0 auto 8px auto' }} />
                <p>{dashboardError}</p>
              </div>
            ) : (
              <>
                {/* CARD 01 — RESUMO DA TEMPORADA (PREMIUM NEON) */}
                <ResumoTemporadaCard
                  totalPlayers={totalPlayers}
                  totalMensalistas={totalMensalistas}
                  totalDiaristas={totalDiaristas}
                  totalMatches={totalMatches}
                  totalGoals={totalGoals}
                  totalAssists={totalAssists}
                  monthlyGoals={monthlyGoals}
                  monthlyAssists={monthlyAssists}
                  seasonYear={selectedSeason}
                />

                {dashboardNotices.length > 0 && (
                  <div className="dashboard-card dashboard-card--neon" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div className="card-header">
                      <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <AlertCircle size={18} /> Quadro de Avisos
                      </span>
                    </div>
                    <div className="notices-list" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {(() => {
                        const importanceWeight: Record<string, number> = { urgent: 1, important: 2, attention: 3, normal: 4 };
                        const sorted = [...dashboardNotices].sort((a, b) => {
                          const weightA = importanceWeight[a.importance] || 4;
                          const weightB = importanceWeight[b.importance] || 4;
                          if (weightA !== weightB) return weightA - weightB;
                          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
                        });
                        const top5 = sorted.slice(0, 5);

                        if (top5.length === 0) {
                          return (
                            <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem', padding: '16px' }}>
                              Nenhum aviso ativo.
                            </div>
                          );
                        }

                        const getRemainingText = (expiresAtStr: string): string => {
                          const now = new Date();
                          const expiresAt = new Date(expiresAtStr);
                          const diffMs = expiresAt.getTime() - now.getTime();
                          if (diffMs <= 0) return 'Expirado';

                          const diffMins = Math.floor(diffMs / 60000);
                          const diffHours = Math.floor(diffMins / 60);
                          const diffDays = Math.floor(diffHours / 24);

                          if (diffDays > 0) return `Expira em ${diffDays} ${diffDays === 1 ? 'dia' : 'dias'}`;
                          if (diffHours > 0) return `Expira em ${diffHours}h ${diffMins % 60}min`;
                          return `Expira em ${diffMins}min`;
                        };

                        const getImportanceConfig = (imp: string) => {
                          if (imp === 'urgent') return { label: 'URGENTE', color: '#ef4444', border: '1.5px solid rgba(239,68,68,0.3)' };
                          if (imp === 'important') return { label: 'IMPORTANTE', color: '#f97316', border: '1px solid rgba(249,115,22,0.2)' };
                          if (imp === 'attention') return { label: 'ATENÇÃO', color: '#fbbf24', border: '1px solid rgba(251,191,36,0.2)' };
                          return { label: 'NORMAL', color: '#38bdf8', border: '1px solid rgba(56,189,248,0.2)' };
                        };

                        return (
                          <>
                            {top5.map((aviso) => {
                              const conf = getImportanceConfig(aviso.importance);
                              const isUrgent = aviso.importance === 'urgent';
                              return (
                                <div
                                  key={aviso.id}
                                  className={isUrgent ? 'card-urgent-animated' : ''}
                                  style={{
                                    padding: '10px 12px',
                                    backgroundColor: 'rgba(255,255,255,0.015)',
                                    border: isUrgent ? '2px solid transparent' : conf.border,
                                    borderRadius: '10px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '6px',
                                    position: 'relative'
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <span style={{
                                      fontSize: '0.58rem',
                                      fontWeight: 850,
                                      color: conf.color,
                                      letterSpacing: '0.2px'
                                    }}>
                                      {conf.label}
                                    </span>
                                    {isUrgent && (
                                      <div className="siren-animated" style={{ color: '#ef4444', display: 'flex', alignItems: 'center' }}>
                                        <Siren size={14} />
                                      </div>
                                    )}
                                  </div>
                                  <span style={{ fontSize: '0.88rem', fontWeight: 800, color: '#ffffff' }}>
                                    {aviso.title}
                                  </span>
                                  <p style={{
                                    fontSize: '0.78rem',
                                    color: 'var(--text-secondary)',
                                    margin: 0,
                                    lineHeight: '1.35',
                                    display: '-webkit-box',
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis'
                                  }}>
                                    {aviso.message}
                                  </p>
                                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'flex', gap: '8px', borderTop: '1px solid rgba(255,255,255,0.03)', paddingTop: '4px', marginTop: '2px' }}>
                                    <span style={{ color: isUrgent ? '#ef4444' : '#fbbf24', fontWeight: 600 }}>
                                      {getRemainingText(aviso.expires_at)}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                            {dashboardNotices.length > 5 && (
                              <button
                                onClick={() => setActiveTab('avisos')}
                                style={{
                                  alignSelf: 'center',
                                  background: 'none',
                                  border: 'none',
                                  color: '#818cf8',
                                  fontSize: '0.8rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  padding: '4px 8px',
                                  marginTop: '2px',
                                  transition: 'var(--transition)'
                                }}
                                onMouseEnter={(e) => e.currentTarget.style.color = '#a5b4fc'}
                                onMouseLeave={(e) => e.currentTarget.style.color = '#818cf8'}
                              >
                                Ver todos
                              </button>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </div>
                )}

                {currentUserRole === 'visitor' ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '16px' }}>
                  {/* VISITOR CARD 1 — ARRECADADO NO MÊS ATUAL */}
                  <div
                    className="rda-premium-card"
                    style={{
                      position: 'relative',
                      background: 'radial-gradient(circle at 85% 15%, rgba(0, 180, 255, 0.12) 0%, rgba(6, 12, 26, 0.95) 55%, #030611 100%)',
                      border: '2px solid #00c8ff',
                      borderRadius: '26px',
                      boxShadow: '0 0 18px rgba(0, 200, 255, 0.45), 0 0 35px rgba(0, 150, 255, 0.2), inset 0 0 20px rgba(0, 180, 255, 0.12)',
                      padding: '16px 14px',
                      overflow: 'hidden',
                      marginBottom: 0
                    }}
                  >
                    <div className="card-header" style={{ marginBottom: '4px' }}>
                      <span className="card-title">
                        <DollarSign size={18} /> Arrecadado no Mês Atual
                      </span>
                    </div>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', margin: '0 0 12px 0' }}>
                      Inclui valores de mensalistas + diaristas, com desconto das despesas.
                    </p>
                    <div style={{ textAlign: 'center', marginBottom: '12px' }}>
                      <span style={{ fontSize: '2.2rem', fontWeight: 800, color: ((monthlyMensalistasRevenue + monthlyDiaristasRevenue) - monthlyExpenses) >= 0 ? '#22c55e' : '#ef4444', letterSpacing: '-1px', lineHeight: 1 }}>
                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format((monthlyMensalistasRevenue + monthlyDiaristasRevenue) - monthlyExpenses)}
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '12px' }}>
                      <div style={{ backgroundColor: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '10px', padding: '8px 6px', display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Users size={12} color="#3b82f6" />
                          <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)' }}>Mensalistas</span>
                        </div>
                        <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#22c55e' }}>
                          {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(monthlyMensalistasRevenue)}
                        </div>
                      </div>
                      
                      <div style={{ backgroundColor: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '10px', padding: '8px 6px', display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <User size={12} color="#3b82f6" />
                          <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)' }}>Diaristas</span>
                        </div>
                        <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#22c55e' }}>
                          {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(monthlyDiaristasRevenue)}
                        </div>
                      </div>

                      <div style={{ backgroundColor: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '10px', padding: '8px 6px', display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <FileText size={12} color="#ef4444" />
                          <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)' }}>Despesas</span>
                        </div>
                        <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#ef4444' }}>
                          {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(monthlyExpenses)}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', opacity: 0.7, marginTop: '8px', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '12px' }}>
                      <AlertCircle size={12} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                      <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Visitantes veem apenas os valores consolidados do mês atual.</span>
                    </div>
                  </div>

                  {/* VISITOR CARD 2 — RESUMO MENSAL */}
                  <div
                    className="rda-premium-card"
                    style={{
                      position: 'relative',
                      background: 'radial-gradient(circle at 85% 15%, rgba(0, 180, 255, 0.12) 0%, rgba(6, 12, 26, 0.95) 55%, #030611 100%)',
                      border: '2px solid #00c8ff',
                      borderRadius: '26px',
                      boxShadow: '0 0 18px rgba(0, 200, 255, 0.45), 0 0 35px rgba(0, 150, 255, 0.2), inset 0 0 20px rgba(0, 180, 255, 0.12)',
                      padding: '16px 14px',
                      overflow: 'hidden',
                      marginBottom: 0
                    }}
                  >
                    <div className="card-header" style={{ marginBottom: '16px' }}>
                      <span className="card-title">
                        <FileText size={18} /> Resumo Mensal (Atual)
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                      {/* Mensalistas Pagos */}
                      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '4px' }}>
                        <div style={{ color: '#22c55e', marginBottom: '2px' }}><CircleCheck size={26} strokeWidth={1.5} /></div>
                        <span style={{ fontSize: '22px', fontWeight: 900, color: '#22c55e', lineHeight: 1 }}>{visitorMensalistasPaid}</span>
                        <span style={{ fontSize: '0.65rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Mensalistas<br/>pagos</span>
                      </div>

                      <div style={{ width: '1px', backgroundColor: 'rgba(255,255,255,0.1)', height: '45px', alignSelf: 'center' }}></div>

                      {/* Pendentes */}
                      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '4px' }}>
                        <div style={{ color: '#ef4444', marginBottom: '2px' }}><CircleAlert size={26} strokeWidth={1.5} /></div>
                        <span style={{ fontSize: '22px', fontWeight: 900, color: '#ef4444', lineHeight: 1 }}>{totalMonthlyPending}</span>
                        <span style={{ fontSize: '0.65rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Mensalistas<br/>pendentes</span>
                      </div>

                      <div style={{ width: '1px', backgroundColor: 'rgba(255,255,255,0.1)', height: '45px', alignSelf: 'center' }}></div>

                      {/* Diaristas */}
                      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '4px' }}>
                        <div style={{ color: '#f97316', marginBottom: '2px' }}><Users size={26} strokeWidth={1.5} /></div>
                        <span style={{ fontSize: '22px', fontWeight: 900, color: '#f97316', lineHeight: 1 }}>{visitorDiaristsCount}</span>
                        <span style={{ fontSize: '0.65rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Diaristas</span>
                        <span style={{ fontSize: '0.55rem', color: 'var(--text-muted)', marginTop: '4px' }}>(Últ. Partida)</span>
                      </div>
                    </div>
                  </div>
                </div>
                ) : (
                  <>
                    {/* CARD 02 — FINANCEIRO GERAL (PREMIUM NEON) */}
                    <FinanceiroGeralCard
                      totalRevenue={totalRevenue}
                      totalExpenses={totalExpenses}
                      monthlyRevenue={monthlyRevenue}
                      monthlyExpenses={monthlyExpenses}
                      pendingAmount={pendingAmount}
                      accumulatedBalance={accumulatedBalance}
                      cashFlow={cashFlowData}
                    />
                  </>
                )}

                {currentUserRole !== 'visitor' && (
                  <ResumoMensalCard
                    paidCount={totalMonthlyPaid}
                    pendingCount={totalMonthlyPending}
                    diaristsCount={lastMatchDiarists}
                  />
                )}

                {/* CARD 03 — PRÓXIMA PARTIDA (Premium) */}
                <ProximaPartidaCard
                  nextMatch={nextMatch}
                  onViewMatches={() => setActiveTab('partidas')}
                />

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
                  {/* CARD 06 — ÚLTIMA PARTIDA (Premium) */}
                  <UltimaPartidaCard
                    lastMatch={lastMatch}
                    canEdit={can('edit_match')}
                    onEdit={() => {
                      if (!lastMatch) return;
                      setEditingLastMatch(lastMatch);
                      let parsed = null;
                      const locParts = (lastMatch.location || '').split('|');
                      if (locParts.length > 1 && locParts[1].startsWith('{')) {
                        try {
                          const temp = JSON.parse(locParts[1]);
                          if (temp.isDashboardDetail) parsed = temp;
                        } catch(e) {}
                      }

                      setEditFinalTeam1(parsed?.finalTeam1 || '');
                      setEditFinalScore1(parsed?.finalScore1 || '');
                      setEditFinalTeam2(parsed?.finalTeam2 || '');
                      setEditFinalScore2(parsed?.finalScore2 || '');
                      setEditFinalPenalties(parsed?.finalPenalties || false);

                      setEditRalabostaTeam1(parsed?.ralaTeam1 || '');
                      setEditRalabostaScore1(parsed?.ralaScore1 || '');
                      setEditRalabostaTeam2(parsed?.ralaTeam2 || '');
                      setEditRalabostaScore2(parsed?.ralaScore2 || '');
                      setEditRalabostaPenalties(parsed?.ralaPenalties || false);
                    }}
                    onOpenHistory={() => setActiveTab('historico')}
                  />

                  {/* CARD 09 — ANIVERSARIANTES DO MÊS (Premium) */}
                  <AniversariantesCard
                    birthdays={birthdays}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
                  {renderPodium(topPoints, 'Top 3 Pontuação', <span className="rda-podium-title-emoji">🏆</span>, '#fbbf24', 'pts', 'Nenhuma pontuação registrada.')}
                  {renderPodium(topScorers, 'Top 3 Artilheiros', (
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ filter: 'drop-shadow(0 0 6px rgba(34, 197, 94, 0.9))' }}>
                      <circle cx="11" cy="11" r="8" stroke="#22c55e" strokeWidth="2.4" />
                      <circle cx="11" cy="11" r="4" stroke="#22c55e" strokeWidth="2" />
                      <circle cx="11" cy="11" r="1.2" fill="#22c55e" />
                      <path d="M11 11L20 4M17 4H20V7" stroke="#86efac" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ), '#22c55e', 'gols', 'Nenhum gol registrado.')}
                  {renderPodium(topAssists, 'Top 3 Assistências', <Star size={18} />, '#3b82f6', 'asts', 'Nenhuma assistência registrada.')}
                  {renderPodium(topRalabosta, 'Top 3 Ralabostas', <Frown size={18} />, '#ef4444', 'vezes', 'Nenhum ralabosta registrado.')}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
                  {renderPodium(topChampions, 'Top 3 Campeões', <span className="rda-podium-title-emoji">👑</span>, '#fbbf24', 'títulos', 'Nenhum campeão registrado.')}
                  {renderPodium(topVices, 'Top 3 Vices', <span className="rda-podium-title-emoji">🥈</span>, '#cbd5e1', 'vices', 'Nenhum vice registrado.')}
                </div>


              </>
            )}
          </>
        ) : (
          <Suspense fallback={
            <div
              data-testid="tab-skeleton-loader"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                width: '100%',
                minHeight: '60vh',
                padding: '6px 0',
                backgroundColor: '#04070D',
                boxSizing: 'border-box'
              }}
            >
              <div style={{
                height: '32px',
                width: '48%',
                borderRadius: '10px',
                backgroundColor: '#0A0F1A',
                border: '1px solid rgba(255,255,255,0.06)'
              }} />
              <div style={{
                height: '112px',
                width: '100%',
                borderRadius: '16px',
                backgroundColor: '#0A0F1A',
                border: '1px solid rgba(255,255,255,0.08)'
              }} />
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: '12px'
              }}>
                <div style={{ height: '84px', borderRadius: '14px', backgroundColor: '#0A0F1A', border: '1px solid rgba(255,255,255,0.07)' }} />
                <div style={{ height: '84px', borderRadius: '14px', backgroundColor: '#0A0F1A', border: '1px solid rgba(255,255,255,0.07)' }} />
              </div>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                paddingTop: '12px',
                color: '#64748b',
                fontSize: '0.8rem',
                fontWeight: 600
              }}>
                <Loader2 size={16} className="spinner" />
                <span>Carregando...</span>
              </div>
            </div>
          }>
            {activeTab === 'jogadores' ? (
              <Players userRole={currentUserRole!} can={can} />
            ) : activeTab === 'ranking' ? (
          <Ranking userRole={currentUserRole!} can={can} selectedSeason={selectedSeason} onSelectSeason={handleSelectSeason} />
        ) : activeTab === 'partidas' ? (
          <Partidas
            mode="partidas"
            userRole={currentUserRole!}
            can={can}
            selectedSeason={selectedSeason}
            onOpenTabela={() => setActiveTab('tabela')}
            onOpenTemporadas={() => {
              setConfigInitialSection('temporadas');
              setActiveTab('configuracoes');
            }}
          />
        ) : activeTab === 'tabela' ? (
          <Tabela
            userRole={currentUserRole!}
            can={can}
            onGoToPartidas={() => setActiveTab('partidas')}
          />
        ) : activeTab === 'historico' ? (
          <HistoricoTemporadas userRole={currentUserRole!} can={can} selectedSeason={selectedSeason} onSelectSeason={handleSelectSeason} />
        ) : activeTab === 'mensalidades' ? (
          <Mensalidades userRole={currentUserRole!} can={can} />
        ) : activeTab === 'financeiro' ? (
          <Financeiro userRole={currentUserRole!} can={can} />
        ) : activeTab === 'relatorios' ? (
          <Relatorios userRole={currentUserRole!} can={can} />
        ) : activeTab === 'avisos' ? (
          <Avisos userRole={currentUserRole!} can={can} />
        ) : activeTab === 'configuracoes' ? (
          <Configuracoes
            userRole={currentUserRole!}
            can={can}
            assistantPermissions={assistantPermissions}
            setAssistantPermissions={setAssistantPermissions}
            appLogoUrl={appLogoUrl}
            setAppLogoUrl={setAppLogoUrl}
            selectedSeason={selectedSeason}
            onSelectSeason={handleSelectSeason}
            maintenanceMode={maintenanceMode}
            onMaintenanceModeChange={setMaintenanceMode}
            initialSection={configInitialSection}
            onInitialSectionHandled={() => setConfigInitialSection(null)}
          />
        ) : (
          <div className="dashboard-card dashboard-card--neon" style={{ padding: '40px', textAlign: 'center', minHeight: '200px', justifyContent: 'center', alignItems: 'center' }}>
            <span className="card-title" style={{ justifyContent: 'center' }}>Em breve</span>
            <p style={{ color: 'var(--text-secondary)', marginTop: '8px', fontSize: '0.9rem' }}>
              Este módulo estará disponível nas próximas fases do desenvolvimento do RDA.
            </p>
          </div>
        )}
          </Suspense>
        )}
      </main>

      {/* BARRA DE NAVEGAÇÃO INFERIOR FIXA */}
      <nav
        className="nav-bar"
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          height: '74px',
          backgroundColor: '#050914',
          borderTop: '1px solid rgba(0, 212, 255, 0.2)',
          boxShadow: '0 -4px 20px rgba(0, 0, 0, 0.6), 0 -1px 10px rgba(0, 212, 255, 0.1)',
          display: 'flex',
          justifyContent: 'space-around',
          alignItems: 'center',
          zIndex: 100,
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          boxSizing: 'border-box'
        }}
      >
        {(() => {
          const visitorNav = [
            { id: 'inicio', label: 'Início', icon: Home, color: '#38bdf8', rgb: '56, 189, 248' },
            { id: 'jogadores', label: 'Jogadores', icon: Users, color: '#22c55e', rgb: '34, 197, 94' },
            { id: 'ranking', label: 'Ranking', icon: Award, color: '#facc15', rgb: '250, 204, 21' },
            { id: 'historico', label: 'Histórico', icon: Clock, color: '#38bdf8', rgb: '56, 189, 248' },
            { id: 'relatorios', label: 'Relatórios', icon: BarChart2, color: '#c084fc', rgb: '192, 132, 252' }
          ];

          const adminNav = [
            { id: 'inicio', label: 'Início', icon: Home, color: '#38bdf8', rgb: '56, 189, 248' },
            { id: 'jogadores', label: 'Jogadores', icon: Users, color: '#22c55e', rgb: '34, 197, 94' },
            { id: 'partidas', label: 'Partidas', icon: Trophy, color: '#fb923c', rgb: '251, 146, 60' },
            { id: 'ranking', label: 'Ranking', icon: Award, color: '#facc15', rgb: '250, 204, 21' },
            { id: 'configuracoes', label: 'Configuração', icon: Settings, color: '#c084fc', rgb: '192, 132, 252' }
          ];

          const currentNav = currentUserRole === 'visitor' ? visitorNav : adminNav;

          return currentNav.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <a
                key={item.id}
                href="#"
                className={`nav-item ${isActive ? 'active' : ''}`}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textDecoration: 'none',
                  cursor: 'pointer',
                  flex: 1,
                  opacity: 1,
                  transition: 'transform 0.15s ease'
                }}
                onClick={(e) => { e.preventDefault(); setActiveTab(item.id as any); }}
              >
                <div
                  style={isActive ? {
                    width: '46px',
                    height: '46px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: `rgba(${item.rgb}, 0.24)`,
                    border: `2px solid ${item.color}`,
                    boxShadow: `0 0 16px rgba(${item.rgb}, 0.6), inset 0 0 8px rgba(${item.rgb}, 0.3)`,
                    transform: 'scale(1.05)',
                    transition: 'all 0.2s ease-in-out'
                  } : {
                    width: '42px',
                    height: '42px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: `rgba(${item.rgb}, 0.12)`,
                    border: `1.5px solid rgba(${item.rgb}, 0.45)`,
                    boxShadow: `0 0 10px rgba(${item.rgb}, 0.25)`,
                    opacity: 1,
                    transition: 'all 0.2s ease-in-out'
                  }}
                >
                  <Icon
                    size={isActive ? 22 : 20}
                    style={{
                      color: isActive ? '#ffffff' : item.color,
                      filter: isActive ? `drop-shadow(0 0 8px ${item.color})` : `drop-shadow(0 0 4px rgba(${item.rgb}, 0.7))`
                    }}
                  />
                </div>
                <span
                  style={isActive ? {
                    color: item.color,
                    fontSize: '11px',
                    fontWeight: 700,
                    opacity: 1,
                    marginTop: '4px',
                    textShadow: `0 0 10px rgba(${item.rgb}, 0.85)`
                  } : {
                    color: item.color,
                    fontSize: '11px',
                    fontWeight: 500,
                    opacity: 0.85,
                    marginTop: '4px',
                    textShadow: `0 0 4px rgba(${item.rgb}, 0.35)`
                  }}
                >
                  {item.label}
                </span>
              </a>
            );
          });
        })()}
      </nav>
      {/* EDIT LAST MATCH MODAL */}
      {editingLastMatch && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.85)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 9999,
          padding: '20px'
        }}>
          <div className="dashboard-card dashboard-card--neon" style={{ maxWidth: '400px', width: '100%', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 12px 36px rgba(0,0,0,0.8)' }}>
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h2 style={{ fontSize: '1.2rem', margin: 0, color: 'var(--text-primary)' }}>Editar Placar</h2>
              <button onClick={() => setEditingLastMatch(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxHeight: '70vh', overflowY: 'auto', paddingRight: '4px' }}>

              <div style={{ padding: '16px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                <h3 style={{ fontSize: '1rem', marginTop: 0, marginBottom: '16px', color: '#fbbf24' }}>Placar da Final</h3>

                <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Time 1</label>
                    <select value={editFinalTeam1} onChange={e => setEditFinalTeam1(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: '#1c1c1e', color: '#fff' }}>
                      <option value="">Selecione...</option>
                      <option value="Brasil">Brasil</option>
                      <option value="Portugal">Portugal</option>
                      <option value="Japão">Japão</option>
                      <option value="Uruguai">Uruguai</option>
                    </select>
                  </div>
                  <div style={{ width: '70px' }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Gols</label>
                    <input type="number" value={editFinalScore1} onChange={e => setEditFinalScore1(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.05)', color: '#fff', textAlign: 'center' }} />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Time 2</label>
                    <select value={editFinalTeam2} onChange={e => setEditFinalTeam2(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: '#1c1c1e', color: '#fff' }}>
                      <option value="">Selecione...</option>
                      <option value="Brasil">Brasil</option>
                      <option value="Portugal">Portugal</option>
                      <option value="Japão">Japão</option>
                      <option value="Uruguai">Uruguai</option>
                    </select>
                  </div>
                  <div style={{ width: '70px' }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Gols</label>
                    <input type="number" value={editFinalScore2} onChange={e => setEditFinalScore2(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.05)', color: '#fff', textAlign: 'center' }} />
                  </div>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', cursor: 'pointer', marginTop: '12px' }}>
                  <input type="checkbox" checked={editFinalPenalties} onChange={e => setEditFinalPenalties(e.target.checked)} />
                  Decidido nos Pênaltis
                </label>
              </div>

              <div style={{ padding: '16px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                <h3 style={{ fontSize: '1rem', marginTop: 0, marginBottom: '16px', color: '#94a3b8' }}>Placar do Ralabosta</h3>

                <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Time 1</label>
                    <select value={editRalabostaTeam1} onChange={e => setEditRalabostaTeam1(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: '#1c1c1e', color: '#fff' }}>
                      <option value="">Selecione...</option>
                      <option value="Brasil">Brasil</option>
                      <option value="Portugal">Portugal</option>
                      <option value="Japão">Japão</option>
                      <option value="Uruguai">Uruguai</option>
                    </select>
                  </div>
                  <div style={{ width: '70px' }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Gols</label>
                    <input type="number" value={editRalabostaScore1} onChange={e => setEditRalabostaScore1(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.05)', color: '#fff', textAlign: 'center' }} />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Time 2</label>
                    <select value={editRalabostaTeam2} onChange={e => setEditRalabostaTeam2(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: '#1c1c1e', color: '#fff' }}>
                      <option value="">Selecione...</option>
                      <option value="Brasil">Brasil</option>
                      <option value="Portugal">Portugal</option>
                      <option value="Japão">Japão</option>
                      <option value="Uruguai">Uruguai</option>
                    </select>
                  </div>
                  <div style={{ width: '70px' }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Gols</label>
                    <input type="number" value={editRalabostaScore2} onChange={e => setEditRalabostaScore2(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.05)', color: '#fff', textAlign: 'center' }} />
                  </div>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', cursor: 'pointer', marginTop: '12px' }}>
                  <input type="checkbox" checked={editRalabostaPenalties} onChange={e => setEditRalabostaPenalties(e.target.checked)} />
                  Decidido nos Pênaltis
                </label>
              </div>

            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '24px', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
              <button onClick={() => setEditingLastMatch(null)} style={{ padding: '10px 16px', borderRadius: '8px', border: 'none', background: 'rgba(255,255,255,0.1)', color: '#fff', cursor: 'pointer', fontWeight: 600 }}>Cancelar</button>
              <button onClick={handleSaveLastMatchEdits} disabled={savingLastMatch} style={{ padding: '10px 16px', borderRadius: '8px', border: 'none', background: '#6366f1', color: '#fff', cursor: 'pointer', fontWeight: 600 }}>
                {savingLastMatch ? 'Salvando...' : 'Salvar Placar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

