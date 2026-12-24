import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { getCachedData, invalidateCache, CACHE_TTL } from '../services/dataCache';
import { subscribeRealtimeSync } from '../services/realtimeSync';
import { DollarSign, Save, AlertCircle, Check, ClipboardList, History, ChevronDown, ChevronUp, FileText, Users, User, Shield, Plus, X, Loader2, Eye, EyeOff, Calendar, Trophy, Lock, Edit3, Sparkles, CheckCircle2, Clock, Wrench } from 'lucide-react';
import LancarHistoricoManual from './LancarHistoricoManual';
import ImportarPlanilha from './ImportarPlanilha';
import type { AssistantPermissions } from '../App';
import { getSelectedSeason, setSelectedSeason, onSeasonChange, getAvailableSeasons, type SeasonInfo } from '../utils/seasonUtils';
import {
  fetchSeasonsData,
  finalizeSeason,
  openSeasonEdition,
  saveSeasonEdition,
  cancelSeasonEdition,
  reopenSeason,
  fetchSeasonAuditHistory,
  calculateSeasonSummary,
  type SeasonRecord,
  type SeasonAuditLog,
  type SeasonSummaryReport,
  type SeasonStatus
} from '../services/seasonService';

interface ConfiguracoesProps {
  userRole: 'admin' | 'assistant' | 'visitor' | 'treasurer';
  can: (action: any) => boolean;
  assistantPermissions: AssistantPermissions;
  setAssistantPermissions: React.Dispatch<React.SetStateAction<AssistantPermissions>>;
  appLogoUrl: string | null;
  setAppLogoUrl: React.Dispatch<React.SetStateAction<string | null>>;
  selectedSeason?: string;
  onSelectSeason?: (season: string) => void;
  maintenanceMode?: boolean;
  onMaintenanceModeChange?: (enabled: boolean) => void;
  initialSection?: 'temporadas' | null;
  onInitialSectionHandled?: () => void;
}

interface AssistantProfile {
  id: string;
  name: string;
  role: string;
  created_at: string;
}

const SEASON_PERMISSIONS_CONFIG = [
  {
    key: 'view_seasons' as const,
    label: 'Visualizar Temporadas e Histórico',
    description: 'Permite consultar temporadas, rankings anuais e relatórios oficiais',
    defaultVal: true,
  },
  {
    key: 'finalize_season' as const,
    label: 'Finalizar e Criar Temporadas',
    description: 'Permite encerrar o ano atual e abrir uma nova temporada',
    defaultVal: false,
  },
  {
    key: 'edit_season' as const,
    label: 'Editar Temporada Finalizada',
    description: 'Permite abrir, alterar e salvar/cancelar edições em temporadas encerradas',
    defaultVal: false,
  },
  {
    key: 'reopen_season' as const,
    label: 'Reabrir Temporada',
    description: 'Permite reabrir formalmente uma temporada já finalizada',
    defaultVal: false,
  },
];

export default function Configuracoes({
  userRole: _userRole,
  can: _can,
  assistantPermissions,
  setAssistantPermissions,
  appLogoUrl,
  setAppLogoUrl,
  selectedSeason,
  onSelectSeason,
  maintenanceMode = false,
  onMaintenanceModeChange,
  initialSection = null,
  onInitialSectionHandled
}: ConfiguracoesProps) {
  const [isMaintenanceOpen, setIsMaintenanceOpen] = useState<boolean>(false);
  const [isMaintenanceEnabled, setIsMaintenanceEnabled] = useState<boolean>(maintenanceMode);
  const [savingMaintenance, setSavingMaintenance] = useState<boolean>(false);
  const [maintenanceFeedback, setMaintenanceFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    setIsMaintenanceEnabled(maintenanceMode);
  }, [maintenanceMode]);

  const handleToggleMaintenanceMode = async () => {
    if (_userRole !== 'admin' || savingMaintenance) return;
    const nextValue = !isMaintenanceEnabled;
    setSavingMaintenance(true);
    setMaintenanceFeedback(null);
    try {
      const { error: updateError } = await supabase
        .from('settings')
        .upsert(
          { id: 'default', modo_manutencao: nextValue },
          { onConflict: 'id' }
        );
      if (updateError) throw updateError;
      invalidateCache('settings');
      setIsMaintenanceEnabled(nextValue);
      onMaintenanceModeChange?.(nextValue);
      setMaintenanceFeedback({
        type: 'success',
        message: nextValue
          ? 'Modo Manutenção ATIVADO! Visitantes e jogadores verão a tela de aviso.'
          : 'Modo Manutenção DESATIVADO! O aplicativo está liberado para todos.'
      });
    } catch (err: any) {
      console.error('Erro ao alterar modo de manutenção:', err);
      setMaintenanceFeedback({
        type: 'error',
        message: 'Não foi possível salvar o Modo Manutenção. Verifique se a migration SQL foi aplicada no Supabase.'
      });
    } finally {
      setSavingMaintenance(false);
    }
  };
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [monthlyFeeInput, setMonthlyFeeInput] = useState('R$ 0,00');
  const [dailyFeeInput, setDailyFeeInput] = useState('R$ 0,00');
  const [defaultLocationInput, setDefaultLocationInput] = useState('');
  const [defaultMatchDay, setDefaultMatchDay] = useState('Sexta-feira');
  const [defaultMatchTime, setDefaultMatchTime] = useState('20:00');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [activeSection, setActiveSection] = useState<null | 'manual_history' | 'import_spreadsheet'>(null);
  const [isAjustesOpen, setIsAjustesOpen] = useState(false);
  const [isUsersOpen, setIsUsersOpen] = useState(false);
  const [isTemporadasOpen, setIsTemporadasOpen] = useState(initialSection === 'temporadas');

  useEffect(() => {
    if (initialSection === 'temporadas') {
      setIsTemporadasOpen(true);
      onInitialSectionHandled?.();
      if (typeof document !== 'undefined') {
        setTimeout(() => {
          document.getElementById('config-temporadas-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      }
    }
  }, [initialSection, onInitialSectionHandled]);
  const [isLogoOpen, setIsLogoOpen] = useState(false);
  const [isDataToolsOpen, setIsDataToolsOpen] = useState(false);
  const [activeSeason, setActiveSeason] = useState<string>(() => selectedSeason || getSelectedSeason());
  const [availableSeasons, setAvailableSeasons] = useState<SeasonInfo[]>([]);
  const [seasonFeedback, setSeasonFeedback] = useState<string | null>(null);

  // Estados do Sistema de Temporadas e Encerramento Administrativo
  const [seasonsData, setSeasonsData] = useState<SeasonRecord[]>([]);
  const [allMatchesData, setAllMatchesData] = useState<any[]>([]);
  const [finalizeModalSeason, setFinalizeModalSeason] = useState<SeasonRecord | null>(null);
  const [summaryPreview, setSummaryPreview] = useState<SeasonSummaryReport | null>(null);
  const [finalizingSeason, setFinalizingSeason] = useState(false);
  const [editionModeSeason, setEditionModeSeason] = useState<string | null>(null);
  const [reportModalSeason, setReportModalSeason] = useState<SeasonRecord | null>(null);
  const [auditLogs, setAuditLogs] = useState<SeasonAuditLog[]>([]);

  // User management state
  const [assistants, setAssistants] = useState<AssistantProfile[]>([]);
  const [treasurers, setTreasurers] = useState<AssistantProfile[]>([]);
  const [loadingAssistants, setLoadingAssistants] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createRole, setCreateRole] = useState<'assistant' | 'treasurer'>('assistant');
  const [createName, setCreateName] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createConfirmPassword, setCreateConfirmPassword] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [showCreateConfirmPassword, setShowCreateConfirmPassword] = useState(false);
  const [creatingAssistant, setCreatingAssistant] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState(false);

  // Permissions modal state
  const [showPermissionsModal, setShowPermissionsModal] = useState(false);
  const [editingAssistantId, setEditingAssistantId] = useState<string | null>(null);
  const [editingAssistantName, setEditingAssistantName] = useState('');
  const [editingAssistantRole, setEditingAssistantRole] = useState<'assistant' | 'treasurer'>('assistant');
  const [editPerms, setEditPerms] = useState<AssistantPermissions>({
    view_finance: false,
    create_match: false, edit_match: false, insert_stats: false,
    edit_players: false, delete_players: false, manage_finance: false,
    manage_expenses: false, edit_expenses: false, delete_expenses: false,
    manage_monthly_payments: false,
    create_notices: false, edit_notices: false, delete_notices: false,
    import_history: false, adjust_balance: false,
    view_seasons: true, finalize_season: false, edit_season: false, reopen_season: false,
    manage_player_exemption: false, copy_whatsapp_summary: false
  });
  const [savingPerms, setSavingPerms] = useState(false);

  // Change password modal state (Redefinir Senha)
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [pwAssistantId, setPwAssistantId] = useState<string | null>(null);
  const [pwAssistantName, setPwAssistantName] = useState('');
  const [pwAssistantRole, setPwAssistantRole] = useState<'assistant' | 'treasurer'>('assistant');
  const [pwAssistantEmail, setPwAssistantEmail] = useState<string>('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  // Status de ativação dos assistentes (active = true por padrão)
  const [assistantStatus, setAssistantStatus] = useState<Map<string, boolean>>(new Map());
  const [userEmails, setUserEmails] = useState<Map<string, string>>(new Map());

  // Edit credentials modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editUserId, setEditUserId] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserEmail, setEditUserEmail] = useState('');
  const [editUserRole, setEditUserRole] = useState<'assistant' | 'treasurer'>('assistant');
  const [editingCredentials, setEditingCredentials] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Current admin email
  const [adminEmail, setAdminEmail] = useState<string | null>(null);

  const [isPermissionsOpen, setIsPermissionsOpen] = useState(false);
  const [isTreasurerPermissionsOpen, setIsTreasurerPermissionsOpen] = useState(false);

  const [treasurerPermissionsMap, setTreasurerPermissionsMap] = useState<Map<string, Record<string, boolean>>>(new Map());

  const formatCurrencyBRL = (value: number): string => {
    return (value ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  const parseCurrencyBRL = (formattedValue: string): number => {
    const raw = formattedValue.replace(/[^0-9]/g, '');
    if (!raw) return 0;
    return parseFloat(raw) / 100;
  };

  const handleCurrencyChange = (value: string, setter: (val: string) => void) => {
    const digits = value.replace(/[^0-9]/g, '');
    if (!digits) {
      setter('R$ 0,00');
      return;
    }
    const val = parseFloat(digits) / 100;
    setter(formatCurrencyBRL(val));
  };

  // Temporadas: carregar lista de temporadas e sincronizar estado ativo
  const reloadSeasonsData = async () => {
    try {
      const matchesData = await getCachedData('matches_with_stats', async () => {
        const { data } = await supabase.from('matches').select(`
          *,
          match_players (*, player:players (*)),
          match_player_stats (*)
        `).order('match_date', { ascending: false });
        return data || [];
      }, CACHE_TTL.matches);
      const matches = matchesData || [];
      setAllMatchesData(matches);
      setAvailableSeasons(getAvailableSeasons(matches));
      const sRecords = await fetchSeasonsData(matches);
      setSeasonsData(sRecords);
    } catch (err) {
      console.error('Erro ao carregar temporadas disponíveis:', err);
    }
  };

  useEffect(() => {
    reloadSeasonsData();
    const handleStatusChange = () => {
      reloadSeasonsData();
    };
    window.addEventListener('rda_season_status_changed', handleStatusChange);
    const unsubscribeSync = subscribeRealtimeSync(['seasons', 'matches', 'settings'], () => {
      reloadSeasonsData();
    });
    return () => {
      window.removeEventListener('rda_season_status_changed', handleStatusChange);
      unsubscribeSync();
    };
  }, []);

  useEffect(() => {
    if (selectedSeason) {
      setActiveSeason(selectedSeason);
    }
    const unsub = onSeasonChange((s) => {
      setActiveSeason(s);
    });
    return () => unsub();
  }, [selectedSeason]);

  const handleSeasonSelect = (year: string) => {
    setActiveSeason(year);
    setSelectedSeason(year);
    onSelectSeason?.(year);
    setSeasonFeedback(`Temporada ${year} selecionada! Os indicadores do Dashboard e Ranking foram sincronizados.`);
    setTimeout(() => setSeasonFeedback(null), 4000);
  };

  const handleOpenFinalizeModal = (s: SeasonRecord) => {
    const summary = calculateSeasonSummary(s.year, allMatchesData);
    setSummaryPreview(summary);
    setFinalizeModalSeason(s);
  };

  const handleConfirmFinalize = async () => {
    if (!finalizeModalSeason || !summaryPreview) return;
    setFinalizingSeason(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const adminName = adminEmail ? adminEmail.split('@')[0] : 'Administrador RDA';
      const adminId = user?.id || 'admin-local';

      await finalizeSeason(finalizeModalSeason.year, { id: adminId, name: adminName }, summaryPreview, 'Encerramento oficial da temporada');
      setSeasonFeedback(`Temporada ${finalizeModalSeason.year} finalizada com sucesso! Relatório oficial gerado.`);
      setFinalizeModalSeason(null);
      setSummaryPreview(null);
      await reloadSeasonsData();
    } catch (err: any) {
      console.error('Erro ao finalizar temporada:', err);
      alert(err.message || 'Erro ao finalizar temporada. Tente novamente.');
    } finally {
      setFinalizingSeason(false);
    }
  };

  const handleOpenEdition = async (year: string) => {
    const reason = prompt(`Informe a justificativa obrigatória para abrir a temporada ${year} em modo de edição:`);
    if (!reason || !reason.trim()) {
      alert('Operação cancelada: a justificativa é obrigatória para abrir o modo de edição.');
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      const adminName = adminEmail ? adminEmail.split('@')[0] : 'Administrador RDA';
      const adminId = user?.id || 'admin-local';

      await openSeasonEdition(year, { id: adminId, name: adminName }, reason.trim());
      setEditionModeSeason(year);
      setSeasonFeedback(`Temporada ${year} está em modo de edição administrativa.`);
      await reloadSeasonsData();
    } catch (err: any) {
      console.error('Erro ao abrir edição de temporada:', err);
      alert(err.message || 'Erro ao abrir modo de edição.');
    }
  };

  const handleSaveEdition = async (year: string) => {
    const reason = prompt(`Informe a justificativa das alterações salvas na temporada ${year}:`);
    if (!reason || !reason.trim()) {
      alert('Operação cancelada: a justificativa é obrigatória para salvar as alterações da edição.');
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      const adminName = adminEmail ? adminEmail.split('@')[0] : 'Administrador RDA';
      const adminId = user?.id || 'admin-local';

      const currentSeason = seasonsData.find(s => s.year === year);
      const newSummary = calculateSeasonSummary(year, allMatchesData);

      await saveSeasonEdition(year, { id: adminId, name: adminName }, newSummary, currentSeason?.summary_report || null, reason.trim());
      setEditionModeSeason(null);
      setSeasonFeedback(`Alterações da temporada ${year} salvas com sucesso! Novo relatório gerado.`);
      await reloadSeasonsData();
    } catch (err: any) {
      console.error('Erro ao salvar alterações da edição:', err);
      alert(err.message || 'Erro ao salvar alterações da edição.');
    }
  };

  const handleCancelEdition = async (year: string) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const adminName = adminEmail ? adminEmail.split('@')[0] : 'Administrador RDA';
      const adminId = user?.id || 'admin-local';
      await cancelSeasonEdition(year, { id: adminId, name: adminName }, 'Edição cancelada pelo usuário');
      setEditionModeSeason(null);
      setSeasonFeedback(`Modo de edição da temporada ${year} cancelado.`);
      await reloadSeasonsData();
    } catch (err: any) {
      console.error('Erro ao cancelar edição:', err);
      alert(err.message || 'Erro ao cancelar edição.');
    }
  };

  const handleReopenSeason = async (year: string) => {
    const reason = prompt(`Informe a justificativa obrigatória para reabertura formal da temporada ${year}:`);
    if (!reason || !reason.trim()) {
      alert('Operação cancelada: a justificativa é obrigatória para reabertura formal.');
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      const adminName = adminEmail ? adminEmail.split('@')[0] : 'Administrador RDA';
      const adminId = user?.id || 'admin-local';

      await reopenSeason(year, { id: adminId, name: adminName }, reason.trim());
      setSeasonFeedback(`Temporada ${year} reaberta com sucesso! Status alterado para Em Andamento.`);
      await reloadSeasonsData();
    } catch (err: any) {
      console.error('Erro ao reabrir temporada:', err);
      alert(err.message || 'Erro ao reabrir temporada.');
    }
  };

  const handleOpenReportModal = async (s: SeasonRecord) => {
    setReportModalSeason(s);
    try {
      const logs = await fetchSeasonAuditHistory(s.year);
      setAuditLogs(logs);
    } catch (err) {
      console.error('Erro ao carregar histórico de auditoria:', err);
    }
  };

  // Load settings from Supabase
  useEffect(() => {
    async function loadSettings() {
      try {
        setLoading(true);
        const error: any = null;
        const data = await getCachedData('settings', async () => {
          const { data } = await supabase.from('settings').select('monthly_fee, daily_fee, default_location, default_match_day, default_match_time').eq('id', 'default').single();
          return data;
        }, CACHE_TTL.settings);

        if (error) {
          // If relation does not exist, let the UI reflect that they need to create the table
          if (error?.code === 'PGRST116' || error?.message?.includes('settings')) {
            console.log('Tabela settings não encontrada, usando padrões temporários.');
            setMonthlyFeeInput(formatCurrencyBRL(60));
            setDailyFeeInput(formatCurrencyBRL(20));
            setDefaultLocationInput('Arena Ouro Preto');
            setDefaultMatchDay('Sexta-feira');
            setDefaultMatchTime('20:00');
          } else {
            throw error;
          }
        } else if (data) {
          setMonthlyFeeInput(formatCurrencyBRL(data.monthly_fee));
          setDailyFeeInput(formatCurrencyBRL(data.daily_fee));
          setDefaultLocationInput(data.default_location || 'Arena Ouro Preto');
          setDefaultMatchDay(data.default_match_day || 'Sexta-feira');
          setDefaultMatchTime(data.default_match_time || '20:00');
        }
      } catch (err: any) {
        console.error('Erro ao buscar configurações:', err);
        setFeedback({ type: 'error', message: 'Erro ao carregar valores padrão.' });
      } finally {
        setLoading(false);
      }
    }

    loadSettings();
  }, []);

  // Fetch assistants and admin email
  useEffect(() => {
    if (_userRole !== 'admin') return;

    async function loadUsers() {
      setLoadingAssistants(true);
      try {
        // Fetch current admin email from auth
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          setAdminEmail(session.user.email || null);
        }

        // Fetch assistants and treasurers from profiles
        const { data: profiles, error } = await supabase
          .from('profiles')
          .select('id, name, role, created_at')
          .in('role', ['assistant', 'treasurer'])
          .order('created_at', { ascending: true });

        if (error) {
          console.error('Erro ao buscar usuários:', error);
        } else {
          setAssistants(profiles?.filter(p => p.role === 'assistant') || []);
          setTreasurers(profiles?.filter(p => p.role === 'treasurer') || []);

          // Carregar permissões de tesoureiros
          const { data: tpData } = await supabase.from('treasurer_permissions').select('*');
          if (tpData) {
            const tpMap = new Map();
            tpData.forEach(tp => tpMap.set(tp.profile_id, tp));
            setTreasurerPermissionsMap(tpMap);
          }
        }
      } catch (err) {
        console.error('Erro ao carregar usuários:', err);
      } finally {
        setLoadingAssistants(false);
      }
    }

    loadUsers();
  }, [_userRole]);


  const handleSave = async () => {
    const monthlyVal = parseCurrencyBRL(monthlyFeeInput);
    const dailyVal = parseCurrencyBRL(dailyFeeInput);
    const locationVal = defaultLocationInput.trim();

    if (monthlyVal < 0 || dailyVal < 0) {
      setFeedback({ type: 'error', message: 'Os valores não podem ser negativos.' });
      return;
    }
    if (!locationVal) {
      setFeedback({ type: 'error', message: 'O local padrão não pode ficar em branco.' });
      return;
    }

    try {
      setSaving(true);
      setFeedback(null);

      // Upsert the single settings row
      const { error } = await supabase
        .from('settings')
        .upsert({
          id: 'default',
          monthly_fee: monthlyVal,
          daily_fee: dailyVal,
          default_location: locationVal,
          default_match_day: defaultMatchDay,
          default_match_time: defaultMatchTime,
          updated_at: new Date().toISOString()
        });

      if (error) throw error;

      invalidateCache('settings');

      setFeedback({ type: 'success', message: 'Valores atualizados com sucesso.' });
    } catch (err: any) {
      console.error('Erro ao salvar configurações:', err);
      setFeedback({ type: 'error', message: 'Não foi possível salvar os valores.' });
    } finally {
      setSaving(false);
    }
  };

  // --- User Management Handlers ---

  const validatePassword = (pw: string): boolean => {
    return /^\d{6}$/.test(pw);
  };

  const handleCreateAssistant = async () => {
    setCreateError(null);
    setCreateSuccess(false);

    const isTreasurer = createRole === 'treasurer';

    if (!createName.trim()) {
      setCreateError(isTreasurer ? 'Informe o nome do tesoureiro.' : 'Informe o nome do assistente.');
      return;
    }
    if (!createEmail.trim()) {
      setCreateError(isTreasurer ? 'Informe o e-mail do tesoureiro.' : 'Informe o e-mail do assistente.');
      return;
    }
    if (!validatePassword(createPassword)) {
      setCreateError('A senha deve conter exatamente 6 números.');
      return;
    }
    if (createPassword !== createConfirmPassword) {
      setCreateError('As senhas não conferem.');
      return;
    }
    if (createRole === 'assistant' && assistants.length >= 4) {
      setCreateError('Limite máximo de 4 assistentes atingido.');
      return;
    }
    if (createRole === 'treasurer' && treasurers.length >= 1) {
      setCreateError('Limite máximo de 1 tesoureiro atingido.');
      return;
    }

    setCreatingAssistant(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setCreateError('Sessão não encontrada. Faça login novamente.');
        return;
      }

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-assistant`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            action: 'create',
            email: createEmail.trim(),
            password: createPassword,
            name: createName.trim(),
            targetRole: createRole,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        setCreateError(result.error || (isTreasurer ? 'Erro ao criar tesoureiro.' : 'Erro ao criar assistente.'));
        return;
      }

      setCreateSuccess(true);
      setCreateName('');
      setCreateEmail('');
      setCreatePassword('');
      setCreateConfirmPassword('');
      setShowCreatePassword(false);
      setShowCreateConfirmPassword(false);

      // Refresh assistants and treasurers list
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, name, role, created_at')
        .in('role', ['assistant', 'treasurer'])
        .order('created_at', { ascending: true });
      if (profiles) {
        setAssistants(profiles.filter(p => p.role === 'assistant'));
        setTreasurers(profiles.filter(p => p.role === 'treasurer'));
      }
      await loadAssistantStatus();

      setTimeout(() => {
        setShowCreateModal(false);
        setCreateSuccess(false);
      }, 1500);
    } catch (err: any) {
      console.error(isTreasurer ? 'Erro ao criar tesoureiro:' : 'Erro ao criar assistente:', err);
      setCreateError('Erro de conexão com o servidor.');
    } finally {
      setCreatingAssistant(false);
    }
  };

  const openPermissions = async (profile: AssistantProfile) => {
    setEditingAssistantId(profile.id);
    setEditingAssistantName(profile.name);
    setEditingAssistantRole(profile.role as 'assistant' | 'treasurer');
    setShowPermissionsModal(true);

    const targetTable = profile.role === 'treasurer' ? 'treasurer_permissions' : 'assistant_permissions';
    const { data: perms } = await supabase
      .from(targetTable)
      .select('*')
      .eq('profile_id', profile.id)
      .single();

    if (perms) {
      setEditPerms({
        view_finance: perms.view_finance ?? false,
        create_match: perms.create_match ?? false,
        edit_match: perms.edit_match ?? false,
        insert_stats: perms.insert_stats ?? false,
        edit_players: perms.edit_players ?? false,
        delete_players: perms.delete_players ?? false,
        manage_finance: perms.manage_finance ?? false,
        manage_expenses: perms.manage_expenses ?? false,
        edit_expenses: perms.edit_expenses ?? false,
        delete_expenses: perms.delete_expenses ?? false,
        manage_monthly_payments: perms.manage_monthly_payments ?? false,
        create_notices: perms.create_notices ?? false,
        edit_notices: perms.edit_notices ?? false,
        delete_notices: perms.delete_notices ?? false,
        import_history: perms.import_history ?? false,
        adjust_balance: perms.adjust_balance ?? false,
        view_seasons: perms.view_seasons ?? true,
        finalize_season: perms.finalize_season ?? false,
        edit_season: perms.edit_season ?? false,
        reopen_season: perms.reopen_season ?? false,
        manage_player_exemption: perms.manage_player_exemption ?? false,
        copy_whatsapp_summary: perms.copy_whatsapp_summary ?? false,
      });
    } else {
      setEditPerms({
        view_finance: false,
        create_match: false, edit_match: false, insert_stats: false,
        edit_players: false, delete_players: false, manage_finance: false,
        manage_expenses: false, edit_expenses: false, delete_expenses: false,
        manage_monthly_payments: false,
        create_notices: false, edit_notices: false, delete_notices: false,
        import_history: false, adjust_balance: false,
        view_seasons: true,
        finalize_season: false,
        edit_season: false,
        reopen_season: false,
        manage_player_exemption: false,
        copy_whatsapp_summary: false,
      });
    }
  };

  const savePermissions = async () => {
    if (!editingAssistantId) return;
    setSavingPerms(true);
    try {
      const targetTable = editingAssistantRole === 'treasurer' ? 'treasurer_permissions' : 'assistant_permissions';
      const { error } = await supabase
        .from(targetTable)
        .upsert({
          profile_id: editingAssistantId,
          ...editPerms,
          updated_at: new Date().toISOString()
        }, { onConflict: 'profile_id' });

      if (error) throw error;

      if (editingAssistantRole === 'treasurer') {
        const newMap = new Map(treasurerPermissionsMap);
        newMap.set(editingAssistantId, { ...(treasurerPermissionsMap.get(editingAssistantId) || {}), ...editPerms });
        setTreasurerPermissionsMap(newMap);
      }

      setShowPermissionsModal(false);
      alert('Permissões salvas com sucesso!');
    } catch (err: any) {
      console.error('Erro ao salvar permissões:', err);
      alert('Erro ao salvar permissões: ' + (err.message || 'desconhecido'));
    } finally {
      setSavingPerms(false);
    }
  };

  const handleChangePassword = async () => {
    setPwError(null);
    setPwSuccess(null);

    if (!validatePassword(newPassword)) {
      setPwError('A senha deve conter exatamente 6 números.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('As senhas não conferem.');
      return;
    }

    setChangingPassword(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setPwError('Sessão não encontrada. Faça login novamente.');
        return;
      }

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-assistant`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            action: 'update_password',
            assistant_id: pwAssistantId,
            password: newPassword,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        setPwError(result.error || 'Erro ao redefinir senha.');
        return;
      }

      setPwSuccess('Senha redefinida com sucesso!');
      setTimeout(() => {
        setShowPasswordModal(false);
        setNewPassword('');
        setConfirmNewPassword('');
        setShowNewPassword(false);
        setShowConfirmNewPassword(false);
        setPwSuccess(null);
      }, 1400);
    } catch (err: any) {
      console.error('Erro ao redefinir senha:', err);
      setPwError('Erro de conexão com o servidor.');
    } finally {
      setChangingPassword(false);
    }
  };

  // Busca status de ativação via Edge Function (list) — admin only
  const loadAssistantStatus = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-assistant`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ action: 'list' }),
        }
      );
      const result = await response.json();
      if (response.ok && Array.isArray(result.assistants)) {
        const statusMap = new Map<string, boolean>();
        const emailsMap = new Map<string, string>();
        result.assistants.forEach((a: any) => {
          statusMap.set(a.id, a.active);
          if (a.email) emailsMap.set(a.id, a.email);
        });
        setAssistantStatus(statusMap);
        setUserEmails(emailsMap);
      }
    } catch (err) {
      console.error('Erro ao carregar status dos assistentes:', err);
    }
  };

  const handleUpdateCredentials = async () => {
    setEditError(null);
    if (!editUserName.trim()) {
      setEditError('Informe o nome do usuário.');
      return;
    }
    if (!editUserEmail.trim()) {
      setEditError('Informe o e-mail do usuário.');
      return;
    }
    if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(editUserEmail.trim())) {
      setEditError('Formato de e-mail inválido.');
      return;
    }

    setEditingCredentials(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setEditError('Sessão não encontrada. Faça login novamente.');
        return;
      }

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-assistant`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            action: 'update_credentials',
            assistant_id: editUserId,
            name: editUserName.trim(),
            email: editUserEmail.trim().toLowerCase(),
          }),
        }
      );

      const result = await response.json();
      if (!response.ok) {
        setEditError(result.error || 'Erro ao atualizar credenciais.');
        return;
      }

      if (editUserRole === 'treasurer') {
        setTreasurers(prev => prev.map(t => t.id === editUserId ? { ...t, name: editUserName.trim() } : t));
      } else {
        setAssistants(prev => prev.map(a => a.id === editUserId ? { ...a, name: editUserName.trim() } : a));
      }
      const nextEmails = new Map(userEmails);
      nextEmails.set(editUserId!, editUserEmail.trim().toLowerCase());
      setUserEmails(nextEmails);

      setShowEditModal(false);
      alert('Credenciais atualizadas com sucesso!');
    } catch (err: any) {
      console.error('Erro ao atualizar credenciais:', err);
      setEditError('Erro de conexão com o servidor.');
    } finally {
      setEditingCredentials(false);
    }
  };

  const runAssistantAction = async (
    action: 'disable' | 'enable' | 'delete',
    assistantId: string
  ): Promise<string | null> => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return 'Sessão não encontrada. Faça login novamente.';
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-assistant`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ action, assistant_id: assistantId }),
        }
      );
      const result = await response.json();
      if (!response.ok) return result.error || 'Erro na operação.';
      return null;
    } catch (err: any) {
      console.error('Erro na operação do assistente:', err);
      return 'Erro de conexão com o servidor.';
    }
  };

  const handleDisableAssistant = async (assistantId: string, roleName: string = 'assistente') => {
    if (!confirm(`Desativar este ${roleName}? Ele não conseguirá mais entrar. O histórico não será apagado.`)) return;
    const error = await runAssistantAction('disable', assistantId);
    if (error) { alert(error); return; }
    const next = new Map(assistantStatus);
    next.set(assistantId, false);
    setAssistantStatus(next);
    alert(`${roleName} desativado.`);
  };

  const handleEnableAssistant = async (assistantId: string, roleName: string = 'assistente') => {
    if (!confirm(`Reativar este ${roleName}?`)) return;
    const error = await runAssistantAction('enable', assistantId);
    if (error) { alert(error); return; }
    const next = new Map(assistantStatus);
    next.set(assistantId, true);
    setAssistantStatus(next);
    alert(`${roleName} reativado.`);
  };

  const handleDeleteAssistant = async (assistant: AssistantProfile, roleName: string = 'assistente') => {
    if (!confirm(`Excluir ${assistant.name}? Esta ação não pode ser desfeita. O histórico do RDA não será apagado.`)) return;
    const error = await runAssistantAction('delete', assistant.id);
    if (error) { alert(error); return; }

    if (assistant.role === 'treasurer') {
      setTreasurers((prev) => prev.filter((a) => a.id !== assistant.id));
    } else {
      setAssistants((prev) => prev.filter((a) => a.id !== assistant.id));
    }
    alert(`${roleName} excluído.`);
  };


  if (loading) {
    return (
      <div className="dashboard-card dashboard-card--neon" style={{ padding: '60px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '200px' }}>
        <div className="loader-spinner" style={{ width: '40px', height: '40px', borderRadius: '50%', border: '3px solid rgba(255,255,255,0.1)', borderTopColor: '#6366f1', animation: 'spin 1s linear infinite' }} />
        <span style={{ color: 'var(--text-secondary)', marginTop: '16px', fontSize: '0.9rem' }}>Carregando configurações...</span>
      </div>
    );
  }

  // If a sub-section is active, render it full-width
  if (activeSection === 'manual_history') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
        <div style={{ padding: '0 4px', marginBottom: '4px' }}>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, background: 'linear-gradient(135deg, #ffffff, #a3a3a3)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Configurações</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '4px' }}>Gerencie as regras e valores padrão do RDA.</p>
        </div>
        <LancarHistoricoManual onClose={() => setActiveSection(null)} />
      </div>
    );
  }

  if (activeSection === 'import_spreadsheet') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
        <div style={{ padding: '0 4px', marginBottom: '4px' }}>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, background: 'linear-gradient(135deg, #ffffff, #a3a3a3)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Configurações</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '4px' }}>Gerencie as regras e valores padrão do RDA.</p>
        </div>
        <ImportarPlanilha onClose={() => setActiveSection(null)} />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
      <div style={{ padding: '0 4px', marginBottom: '4px' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, background: 'linear-gradient(135deg, #ffffff, #a3a3a3)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Configurações</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '4px' }}>Gerencie as regras e valores padrão do RDA.</p>
      </div>

      {/* MODO MANUTENÇÃO (EXCLUSIVO ADMIN — ACORDEÃO FECHADO POR PADRÃO) */}
      {_userRole === 'admin' && (
        <section
          data-testid="card-modo-manutencao"
          className="dashboard-card dashboard-card--neon"
          style={{ gap: isMaintenanceOpen ? '16px' : '0' }}
        >
          <div
            className="card-header"
            onClick={() => setIsMaintenanceOpen(!isMaintenanceOpen)}
            style={{ cursor: 'pointer', userSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}
          >
            <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Wrench size={18} style={{ color: '#00e5ff' }} /> MODO MANUTENÇÃO
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
              <span
                data-testid="badge-modo-manutencao"
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: '6px',
                  letterSpacing: '0.04em',
                  color: isMaintenanceEnabled ? '#FACC15' : '#94a3b8',
                  backgroundColor: isMaintenanceEnabled ? 'rgba(250, 204, 21, 0.15)' : 'rgba(255, 255, 255, 0.06)',
                  border: isMaintenanceEnabled ? '1px solid rgba(250, 204, 21, 0.45)' : '1px solid rgba(255, 255, 255, 0.1)',
                  whiteSpace: 'nowrap'
                }}
              >
                {isMaintenanceEnabled ? 'ATIVO' : 'INATIVO'}
              </span>
              {isMaintenanceOpen ? (
                <ChevronUp size={20} style={{ color: 'var(--text-muted)' }} />
              ) : (
                <ChevronDown size={20} style={{ color: 'var(--text-muted)' }} />
              )}
            </div>
          </div>

          {isMaintenanceOpen && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.45, flex: 1, minWidth: 0 }}>
                  Bloqueia temporariamente o acesso de visitantes e jogadores enquanto você atualiza o app. Você (Admin) continua acessando normalmente.
                </p>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isMaintenanceEnabled}
                  aria-label="Alternar Modo Manutenção"
                  data-testid="toggle-modo-manutencao"
                  disabled={savingMaintenance}
                  onClick={handleToggleMaintenanceMode}
                  style={{
                    width: '52px',
                    height: '30px',
                    borderRadius: '999px',
                    padding: '3px',
                    border: isMaintenanceEnabled ? '1.5px solid #FACC15' : '1.5px solid rgba(255, 255, 255, 0.18)',
                    backgroundColor: isMaintenanceEnabled ? 'rgba(245, 158, 11, 0.35)' : 'rgba(255, 255, 255, 0.08)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: isMaintenanceEnabled ? 'flex-end' : 'flex-start',
                    cursor: savingMaintenance ? 'wait' : 'pointer',
                    flexShrink: 0,
                    transition: 'all 0.2s ease',
                    boxSizing: 'border-box'
                  }}
                >
                  <span
                    style={{
                      width: '22px',
                      height: '22px',
                      borderRadius: '50%',
                      backgroundColor: isMaintenanceEnabled ? '#FACC15' : '#94a3b8',
                      boxShadow: isMaintenanceEnabled ? '0 0 8px rgba(250, 204, 21, 0.7)' : 'none',
                      display: 'block',
                      transition: 'all 0.2s ease'
                    }}
                  />
                </button>
              </div>

              {maintenanceFeedback && (
                <div
                  style={{
                    padding: '8px 12px',
                    borderRadius: '10px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    color: maintenanceFeedback.type === 'success' ? '#00E676' : '#f87171',
                    backgroundColor: maintenanceFeedback.type === 'success' ? 'rgba(0, 230, 118, 0.1)' : 'rgba(239, 68, 68, 0.12)',
                    border: maintenanceFeedback.type === 'success' ? '1px solid rgba(0, 230, 118, 0.35)' : '1px solid rgba(239, 68, 68, 0.4)'
                  }}
                >
                  {maintenanceFeedback.message}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* CARD DE TEMPORADAS E HISTÓRICO */}
      <section id="config-temporadas-section" className="dashboard-card dashboard-card--neon" style={{ gap: isTemporadasOpen ? '16px' : '0' }}>
        <div
          className="card-header"
          onClick={() => setIsTemporadasOpen(!isTemporadasOpen)}
          style={{ cursor: 'pointer', userSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Calendar size={18} style={{ color: '#00e5ff' }} /> Temporadas e Histórico
          </span>
          {isTemporadasOpen ? (
            <ChevronUp size={20} style={{ color: 'var(--text-muted)' }} />
          ) : (
            <ChevronDown size={20} style={{ color: 'var(--text-muted)' }} />
          )}
        </div>

        {isTemporadasOpen && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span style={{ fontSize: '0.78rem', color: '#00e5ff', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                SELEÇÃO E CONSULTA DE TEMPORADAS DO RDA
              </span>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>
                Selecione uma temporada para consultar seus indicadores, estatísticas e rankings históricos correspondentes no Dashboard e no Ranking Geral.
              </p>
            </div>

            {seasonFeedback && (
              <div style={{
                padding: '10px 14px',
                borderRadius: '8px',
                backgroundColor: 'rgba(0, 230, 118, 0.12)',
                border: '1px solid rgba(0, 230, 118, 0.4)',
                color: '#00e676',
                fontSize: '0.82rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <Check size={16} /> {seasonFeedback}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '14px' }}>
              {(seasonsData.length > 0 ? seasonsData : availableSeasons.map(a => ({
                id: a.year,
                year: a.year,
                status: (a.isCurrent ? 'in_progress' : 'awaiting_closure') as SeasonStatus,
                start_date: `${a.year}-01-01`,
                end_date: null,
                closed_at: null,
                closed_by: null,
                closed_by_name: null,
                summary_report: null,
                matchCount: a.matchCount,
                totalGoals: 0,
                totalAssists: 0,
                isCurrent: a.isCurrent
              }))).map((s) => {
                const isSelected = activeSeason === s.year;
                const isFinalized = s.status === 'finalized';
                const isEditing = s.status === 'in_edition' || editionModeSeason === s.year;
                const canFinalize = _userRole === 'admin' || _can('finalize_season');
                const canEdit = _userRole === 'admin' || _can('edit_season');
                const canReopen = _userRole === 'admin' || _can('reopen_season');
                const canViewSeasons = _userRole === 'admin' || _can('view_seasons');

                const getStatusInfo = (status: SeasonStatus) => {
                  switch (status) {
                    case 'finalized':
                      return {
                        label: 'FINALIZADA',
                        color: '#00e5ff',
                        bg: 'rgba(0, 229, 255, 0.15)',
                        border: '1px solid #00e5ff',
                        glow: 'rgba(0, 229, 255, 0.35)',
                        icon: <CheckCircle2 size={13} color="#00e5ff" />
                      };
                    case 'in_edition':
                      return {
                        label: 'EM EDIÇÃO',
                        color: '#c084fc',
                        bg: 'rgba(168, 85, 247, 0.15)',
                        border: '1px solid #a855f7',
                        glow: 'rgba(168, 85, 247, 0.35)',
                        icon: <Edit3 size={13} color="#c084fc" />
                      };
                    case 'in_progress':
                      return {
                        label: 'EM ANDAMENTO',
                        color: '#00e676',
                        bg: 'rgba(0, 230, 118, 0.15)',
                        border: '1px solid #00e676',
                        glow: 'rgba(0, 230, 118, 0.35)',
                        icon: <Sparkles size={13} color="#00e676" />
                      };
                    case 'awaiting_closure':
                    default:
                      return {
                        label: 'AGUARDANDO ENCERRAMENTO',
                        color: '#fbbf24',
                        bg: 'rgba(251, 191, 36, 0.15)',
                        border: '1px solid #fbbf24',
                        glow: 'rgba(251, 191, 36, 0.35)',
                        icon: <Clock size={13} color="#fbbf24" />
                      };
                  }
                };

                const statusInfo = getStatusInfo(s.status);

                return (
                  <div
                    key={s.year}
                    style={{
                      padding: '18px',
                      borderRadius: '14px',
                      transition: 'all 0.25s ease',
                      backgroundColor: isSelected ? 'rgba(6, 32, 75, 0.95)' : 'rgba(10, 25, 47, 0.65)',
                      border: isSelected ? '2px solid #00e5ff' : '1px solid rgba(0, 229, 255, 0.2)',
                      boxShadow: isSelected
                        ? '0 0 25px rgba(0, 229, 255, 0.35), inset 0 0 16px rgba(0, 229, 255, 0.15)'
                        : '0 4px 20px rgba(0,0,0,0.4)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                      position: 'relative'
                    }}
                  >
                    {/* Top Row: Year & Status Badge */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Calendar size={20} color={isSelected ? '#00e5ff' : '#94a3b8'} />
                        <span style={{ fontSize: '1.3rem', fontWeight: 900, color: '#ffffff' }}>
                          Temporada {s.year}
                        </span>
                      </div>

                      <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '0.68rem',
                        fontWeight: 900,
                        letterSpacing: '0.04em',
                        backgroundColor: statusInfo.bg,
                        border: statusInfo.border,
                        color: statusInfo.color,
                        boxShadow: `0 0 10px ${statusInfo.glow}`
                      }}>
                        {statusInfo.icon}
                        {statusInfo.label}
                      </div>
                    </div>

                    {/* Stats Grid */}
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: '6px',
                      padding: '8px 10px',
                      backgroundColor: 'rgba(0,0,0,0.25)',
                      borderRadius: '8px',
                      border: '1px solid rgba(255,255,255,0.05)',
                      textAlign: 'center'
                    }}>
                      <div>
                        <span style={{ fontSize: '1rem', fontWeight: 800, color: '#00e5ff', display: 'block' }}>{s.matchCount}</span>
                        <span style={{ fontSize: '0.65rem', color: '#94a3b8', textTransform: 'uppercase' }}>Partidas</span>
                      </div>
                      <div>
                        <span style={{ fontSize: '1rem', fontWeight: 800, color: '#22c55e', display: 'block' }}>{s.totalGoals}</span>
                        <span style={{ fontSize: '0.65rem', color: '#94a3b8', textTransform: 'uppercase' }}>Gols</span>
                      </div>
                      <div>
                        <span style={{ fontSize: '1rem', fontWeight: 800, color: '#3b82f6', display: 'block' }}>{s.totalAssists}</span>
                        <span style={{ fontSize: '0.65rem', color: '#94a3b8', textTransform: 'uppercase' }}>Assists</span>
                      </div>
                    </div>

                    {/* Dates & Responsible */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Data Início:</span>
                        <span style={{ color: '#fff', fontWeight: 600 }}>{s.start_date ? s.start_date.split('-').reverse().join('/') : '—'}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Encerramento:</span>
                        <span style={{ color: isFinalized ? '#00e5ff' : 'var(--text-muted)', fontWeight: 600 }}>
                          {s.closed_at ? new Date(s.closed_at).toLocaleDateString('pt-BR') : (isFinalized ? 'Concluído' : 'Em aberto')}
                        </span>
                      </div>
                      {s.closed_by_name && (
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Responsável:</span>
                          <span style={{ color: '#fff', fontWeight: 600 }}>{s.closed_by_name}</span>
                        </div>
                      )}
                    </div>

                    {/* Mode in Edition Banner */}
                    {isEditing && (
                      <div style={{
                        padding: '10px 12px',
                        borderRadius: '8px',
                        backgroundColor: 'rgba(168, 85, 247, 0.15)',
                        border: '1px solid #a855f7',
                        color: '#c084fc',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Edit3 size={14} /> MODO DE EDIÇÃO ADMINISTRATIVA ATIVO
                        </div>
                        <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                          <button
                            type="button"
                            onClick={() => handleSaveEdition(s.year)}
                            style={{
                              flex: 1,
                              padding: '6px',
                              borderRadius: '6px',
                              backgroundColor: '#a855f7',
                              border: 'none',
                              color: '#fff',
                              fontSize: '0.75rem',
                              fontWeight: 800,
                              cursor: 'pointer'
                            }}
                          >
                            Salvar Alterações
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelEdition(s.year)}
                            style={{
                              flex: 1,
                              padding: '6px',
                              borderRadius: '6px',
                              backgroundColor: 'rgba(255,255,255,0.08)',
                              border: '1px solid rgba(255,255,255,0.2)',
                              color: '#fff',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Actions Toolbar */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
                      {/* Botão Selecionar para Consulta */}
                      <button
                        type="button"
                        onClick={() => handleSeasonSelect(s.year)}
                        style={{
                          width: '100%',
                          padding: '8px 12px',
                          borderRadius: '8px',
                          fontSize: '0.78rem',
                          fontWeight: isSelected ? 800 : 700,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          transition: 'all 0.2s',
                          border: isSelected ? '1.5px solid #00e5ff' : '1px solid rgba(255,255,255,0.1)',
                          backgroundColor: isSelected ? 'rgba(0, 229, 255, 0.25)' : 'rgba(255,255,255,0.03)',
                          color: isSelected ? '#00e5ff' : '#94a3b8',
                          boxShadow: isSelected ? '0 0 10px rgba(0, 229, 255, 0.3)' : 'none'
                        }}
                      >
                        {isSelected ? <Check size={14} /> : <Calendar size={14} />}
                        {isSelected ? 'Temporada Ativa para Consulta' : 'Selecionar Temporada'}
                      </button>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(85px, 1fr))', gap: '6px' }}>
                        {/* Botão Finalizar Temporada */}
                        {canFinalize && !isFinalized && !isEditing && (
                          <button
                            type="button"
                            onClick={() => handleOpenFinalizeModal(s)}
                            style={{
                              padding: '7px 10px',
                              borderRadius: '8px',
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '4px',
                              border: '1px solid #fbbf24',
                              backgroundColor: 'rgba(251, 191, 36, 0.15)',
                              color: '#fbbf24'
                            }}
                          >
                            <Lock size={12} /> Finalizar
                          </button>
                        )}

                        {/* Botão Editar Temporada */}
                        {canEdit && isFinalized && !isEditing && (
                          <button
                            type="button"
                            onClick={() => handleOpenEdition(s.year)}
                            style={{
                              padding: '7px 10px',
                              borderRadius: '8px',
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '4px',
                              border: '1px solid #c084fc',
                              backgroundColor: 'rgba(168, 85, 247, 0.15)',
                              color: '#c084fc'
                            }}
                          >
                            <Edit3 size={12} /> Editar
                          </button>
                        )}

                        {/* Botão Reabrir Temporada */}
                        {canReopen && isFinalized && !isEditing && (
                          <button
                            type="button"
                            onClick={() => handleReopenSeason(s.year)}
                            style={{
                              padding: '7px 10px',
                              borderRadius: '8px',
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '4px',
                              border: '1px solid #38bdf8',
                              backgroundColor: 'rgba(56, 189, 248, 0.15)',
                              color: '#38bdf8'
                            }}
                          >
                            <Sparkles size={12} /> Reabrir
                          </button>
                        )}

                        {/* Botão Ver Relatório Oficial */}
                        {canViewSeasons && (isFinalized || s.summary_report) && (
                          <button
                            type="button"
                            onClick={() => handleOpenReportModal(s)}
                            style={{
                              padding: '7px 10px',
                              borderRadius: '8px',
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '4px',
                              border: '1px solid #00e5ff',
                              backgroundColor: 'rgba(0, 229, 255, 0.12)',
                              color: '#00e5ff'
                            }}
                          >
                            <FileText size={12} /> Relatório
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* CARD DE AJUSTE DE VALORES */}
      <section className="dashboard-card dashboard-card--neon" style={{ gap: isAjustesOpen ? '16px' : '0' }}>
        <div
          className="card-header"
          onClick={() => setIsAjustesOpen(!isAjustesOpen)}
          style={{ cursor: 'pointer', userSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <DollarSign size={18} style={{ color: '#818cf8' }} /> Configuração de Valores
          </span>
          {isAjustesOpen ? (
            <ChevronUp size={20} style={{ color: 'var(--text-muted)' }} />
          ) : (
            <ChevronDown size={20} style={{ color: 'var(--text-muted)' }} />
          )}
        </div>

        {isAjustesOpen && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label htmlFor="monthly-fee" style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Mensalidade padrão
                </label>
                <input
                  id="monthly-fee"
                  type="text"
                  value={monthlyFeeInput}
                  onChange={(e) => handleCurrencyChange(e.target.value, setMonthlyFeeInput)}
                  style={{
                    width: '100%',
                    padding: '12px',
                    backgroundColor: 'rgba(255,255,255,0.02)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '12px',
                    color: 'var(--text-primary)',
                    fontSize: '0.95rem',
                    fontWeight: 700,
                    outline: 'none',
                    transition: 'border-color 0.2s',
                  }}
                  onFocus={(e) => e.target.style.borderColor = 'rgba(99,102,241,0.5)'}
                  onBlur={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.08)'}
                />
              </div>

              <div>
                <label htmlFor="daily-fee" style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Diária padrão
                </label>
                <input
                  id="daily-fee"
                  type="text"
                  value={dailyFeeInput}
                  onChange={(e) => handleCurrencyChange(e.target.value, setDailyFeeInput)}
                  style={{
                    width: '100%',
                    padding: '12px',
                    backgroundColor: 'rgba(255,255,255,0.02)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '12px',
                    color: 'var(--text-primary)',
                    fontSize: '0.95rem',
                    fontWeight: 700,
                    outline: 'none',
                    transition: 'border-color 0.2s',
                  }}
                  onFocus={(e) => e.target.style.borderColor = 'rgba(99,102,241,0.5)'}
                  onBlur={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.08)'}
                />
              </div>

              <div>
                <label htmlFor="default-location" style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Local padrão
                </label>
                <input
                  id="default-location"
                  type="text"
                  value={defaultLocationInput}
                  onChange={(e) => setDefaultLocationInput(e.target.value)}
                  placeholder="Ex: Arena Ouro Preto"
                  style={{
                    width: '100%',
                    padding: '12px',
                    backgroundColor: 'rgba(255,255,255,0.02)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '12px',
                    color: 'var(--text-primary)',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    outline: 'none',
                    transition: 'border-color 0.2s',
                  }}
                  onFocus={(e) => e.target.style.borderColor = 'rgba(99,102,241,0.5)'}
                  onBlur={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.08)'}
                />
              </div>

              <div style={{ borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '16px', marginTop: '4px' }}>
                <h3 style={{ fontSize: '0.9rem', color: '#fff', marginBottom: '12px' }}>Padrão de Partidas</h3>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label htmlFor="default-day" style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                      Dia da semana
                    </label>
                    <select
                      id="default-day"
                      value={defaultMatchDay}
                      onChange={(e) => setDefaultMatchDay(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '12px',
                        backgroundColor: 'rgba(255,255,255,0.02)',
                        border: '1px solid rgba(255,255,255,0.08)',
                        borderRadius: '12px',
                        color: 'var(--text-primary)',
                        fontSize: '0.9rem',
                        fontWeight: 600,
                        outline: 'none',
                        transition: 'border-color 0.2s',
                        appearance: 'none'
                      }}
                      onFocus={(e) => e.target.style.borderColor = 'rgba(99,102,241,0.5)'}
                      onBlur={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.08)'}
                    >
                      <option value="Domingo" style={{ background: '#1a1a1a' }}>Domingo</option>
                      <option value="Segunda-feira" style={{ background: '#1a1a1a' }}>Segunda-feira</option>
                      <option value="Terça-feira" style={{ background: '#1a1a1a' }}>Terça-feira</option>
                      <option value="Quarta-feira" style={{ background: '#1a1a1a' }}>Quarta-feira</option>
                      <option value="Quinta-feira" style={{ background: '#1a1a1a' }}>Quinta-feira</option>
                      <option value="Sexta-feira" style={{ background: '#1a1a1a' }}>Sexta-feira</option>
                      <option value="Sábado" style={{ background: '#1a1a1a' }}>Sábado</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="default-time" style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                      Horário
                    </label>
                    <input
                      id="default-time"
                      type="time"
                      value={defaultMatchTime}
                      onChange={(e) => setDefaultMatchTime(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '12px',
                        backgroundColor: 'rgba(255,255,255,0.02)',
                        border: '1px solid rgba(255,255,255,0.08)',
                        borderRadius: '12px',
                        color: 'var(--text-primary)',
                        fontSize: '0.9rem',
                        fontWeight: 600,
                        outline: 'none',
                        transition: 'border-color 0.2s',
                        colorScheme: 'dark'
                      }}
                      onFocus={(e) => e.target.style.borderColor = 'rgba(99,102,241,0.5)'}
                      onBlur={(e) => e.target.style.borderColor = 'rgba(255,255,255,0.08)'}
                    />
                  </div>
                </div>
              </div>

            </div>

            {feedback && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '12px',
                borderRadius: '10px',
                backgroundColor: feedback.type === 'success' ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
                border: `1px solid ${feedback.type === 'success' ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)'}`,
                color: feedback.type === 'success' ? '#4ade80' : '#f87171',
                fontSize: '0.85rem',
                fontWeight: 600,
                marginTop: '4px'
              }}>
                {feedback.type === 'success' ? <Check size={16} /> : <AlertCircle size={16} />}
                {feedback.message}
              </div>
            )}

            <button
              onClick={handleSave}
              disabled={saving}
              style={{
                width: '100%',
                padding: '14px',
                backgroundColor: '#6366f1',
                color: '#ffffff',
                border: 'none',
                borderRadius: '12px',
                fontWeight: 700,
                fontSize: '0.95rem',
                cursor: saving ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                marginTop: '6px',
                opacity: saving ? 0.7 : 1,
                transition: 'background-color 0.2s',
                boxShadow: '0 4px 12px rgba(99,102,241,0.2)'
              }}
              onMouseEnter={(e) => {
                if (!saving) e.currentTarget.style.backgroundColor = '#4f46e5';
              }}
              onMouseLeave={(e) => {
                if (!saving) e.currentTarget.style.backgroundColor = '#6366f1';
              }}
            >
              {saving ? <Loader2 size={18} className="spin" /> : <Save size={18} />}
              <span>{saving ? 'Salvando...' : 'Salvar valores'}</span>
            </button>
          </>
        )}
      </section>


      {/* SEÇÃO: LOGO DO RDA */}
      <section className="dashboard-card dashboard-card--neon" style={{ gap: isLogoOpen ? '16px' : '0' }}>
        <div
          className="card-header"
          onClick={() => setIsLogoOpen(!isLogoOpen)}
          style={{ cursor: 'pointer', userSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            🖼️ Logo do RDA
          </span>
          {isLogoOpen ? (
            <ChevronUp size={20} style={{ color: 'var(--text-muted)' }} />
          ) : (
            <ChevronDown size={20} style={{ color: 'var(--text-muted)' }} />
          )}
        </div>

        {isLogoOpen && (
          <>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.83rem', margin: 0 }}>
              Envie a imagem que será mostrada no topo de todas as telas (Formatos: PNG, JPG, JPEG, WEBP até 5MB).
            </p>

            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <img
                src={appLogoUrl || "/logo.jpg"}
                alt="Logo RDA"
                style={{ maxWidth: '120px', maxHeight: '50px', borderRadius: '8px', objectFit: 'contain', border: '1px solid rgba(255,255,255,0.08)' }}
              />

              <label
                style={{
                  padding: '10px 14px',
                  backgroundColor: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '12px',
                  color: 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  transition: 'var(--transition)'
                }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.03)'}
              >
                <span>Upload Logo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 2 * 1024 * 1024) {
                      alert('O arquivo deve ter no máximo 2MB.');
                      return;
                    }
                    try {
                      setSaving(true);
                      // Converter para base64 e salvar direto na tabela settings
                      const base64 = await new Promise<string>((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onload = () => resolve(reader.result as string);
                        reader.onerror = reject;
                        reader.readAsDataURL(file);
                      });

                      const { error: settingsError } = await supabase
                        .from('settings')
                        .update({ app_logo_url: base64 })
                        .eq('id', 'default');
                      if (settingsError) throw settingsError;

                      setAppLogoUrl(base64);
                      alert('Logo enviada e salva com sucesso!');
                    } catch (err: any) {
                      console.error('Erro no upload da logo:', err);
                      alert('Erro ao enviar a logo: ' + (err.message || JSON.stringify(err)));
                    } finally {
                      setSaving(false);
                    }
                  }}
                  style={{ display: 'none' }}
                />
              </label>

              {appLogoUrl && (
                <button
                  onClick={async () => {
                    if (!confirm('Deseja remover a logo personalizada?')) return;
                    try {
                      setSaving(true);
                      const { error: settingsError } = await supabase
                        .from('settings')
                        .update({ app_logo_url: null })
                        .eq('id', 'default');
                      if (settingsError) throw settingsError;
                      setAppLogoUrl(null);
                      alert('Logo personalizada removida!');
                    } catch (err: any) {
                      console.error('Erro ao remover logo:', err);
                      alert('Erro ao remover logo.');
                    } finally {
                      setSaving(false);
                    }
                  }}
                  style={{ padding: '10px 14px', backgroundColor: 'rgba(239,68,68,0.05)', border: '1px solid rgba(239,68,68,0.15)', color: '#ef4444', borderRadius: '12px', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  Remover
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {/* SEÇÃO: CONTROLE DE ACESSO DE ASSISTENTES (ADMIN APENAS) */}
      {_userRole === 'admin' && (
        <section className="dashboard-card dashboard-card--neon" style={{ gap: isPermissionsOpen ? '16px' : '0' }}>
          <div
            className="card-header"
            onClick={() => setIsPermissionsOpen(!isPermissionsOpen)}
            style={{ cursor: 'pointer', userSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              🛡️ Permissões de Assistente
            </span>
            {isPermissionsOpen ? (
              <ChevronUp size={20} style={{ color: 'var(--text-muted)' }} />
            ) : (
              <ChevronDown size={20} style={{ color: 'var(--text-muted)' }} />
            )}
          </div>

          {isPermissionsOpen && (
            <>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.83rem', margin: 0 }}>
                Configure as permissões gerais aplicadas aos usuários com perfil de Assistente.
              </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px', marginTop: '4px' }}>
            {[
              { key: 'view_finance' as const, label: 'Visualizar Financeiro (somente leitura)', description: 'Permite consultar valores reais, navegar entre os meses e visualizar relatórios, sem cadastrar, editar, excluir ou ajustar valores.' },
              { key: 'manage_finance' as const, label: 'Gerenciar Financeiro', description: 'Permite cadastrar gastos, realizar lançamentos e operar o financeiro.' },
              { key: 'adjust_balance' as const, label: 'Ajustar Saldo Acumulado', description: 'Permite adicionar valores ou corrigir o saldo acumulado do caixa na área Financeira.' },
              { key: 'manage_monthly_payments' as const, label: 'Gerenciar Mensalidades', description: 'Permite registrar ou alterar pagamentos de mensalistas.' },
              { key: 'manage_player_exemption' as const, label: 'Gerenciar isenção de mensalidade (marcar atleta isento e ver aba Isentos)' },
              { key: 'copy_whatsapp_summary' as const, label: 'Copiar resumo financeiro para WhatsApp' },
              { key: 'manage_expenses' as const, label: 'Adicionar Despesas', description: 'Permite adicionar novas despesas no mês selecionado.' },
              { key: 'edit_expenses' as const, label: 'Editar Despesas', description: 'Permite editar despesas já lançadas.' },
              { key: 'delete_expenses' as const, label: 'Excluir Despesas', description: 'Permite excluir despesas registradas.' },
              { key: 'create_match' as const, label: 'Criar Partidas' },
              { key: 'edit_match' as const, label: 'Editar/Excluir Partidas' },
              { key: 'insert_stats' as const, label: 'Lançar/Editar Estatísticas' },
              { key: 'edit_players' as const, label: 'Editar Jogadores' },
              { key: 'delete_players' as const, label: 'Excluir Jogadores' },
              { key: 'create_notices' as const, label: 'Criar Avisos' },
              { key: 'edit_notices' as const, label: 'Editar Avisos' },
              { key: 'delete_notices' as const, label: 'Excluir Avisos' },
              { key: 'import_history' as const, label: 'Importar Histórico' },
            ].map((item) => {
              const isChecked = Boolean(assistantPermissions[item.key]);
              return (
                <label
                  key={item.key}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    padding: '12px 16px',
                    backgroundColor: 'rgba(255,255,255,0.015)',
                    border: '1px solid rgba(255,255,255,0.03)',
                    borderRadius: '12px',
                    cursor: 'pointer',
                    userSelect: 'none',
                    transition: 'var(--transition)'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.03)'}
                  onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.015)'}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={async () => {
                      const updated = {
                        ...assistantPermissions,
                        [item.key]: !isChecked
                      };
                      setAssistantPermissions(updated);
                      localStorage.setItem('rda_assistant_permissions', JSON.stringify(updated));
                      localStorage.setItem('assistant_permissions', JSON.stringify(updated));

                      // Write to supabase assistant_permissions table if connected
                      try {
                        const { data: assistantProfiles } = await supabase
                          .from('profiles')
                          .select('id')
                          .eq('role', 'assistant');

                        if (assistantProfiles && assistantProfiles.length > 0) {
                          for (const p of assistantProfiles) {
                            await supabase
                              .from('assistant_permissions')
                              .upsert({
                                profile_id: p.id,
                                ...updated,
                                updated_at: new Date().toISOString()
                              }, { onConflict: 'profile_id' });
                          }
                        }
                      } catch (err) {
                        console.error('Erro ao salvar permissões no banco:', err);
                      }
                    }}
                    style={{ width: '16px', height: '16px', minWidth: '16px', flexShrink: 0, accentColor: '#6366f1', cursor: 'pointer', marginTop: '2px' }}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600, color: isChecked ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{item.label}</span>
                    {(item as any).description && (
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px', lineHeight: 1.25 }}>{(item as any).description}</span>
                    )}
                  </div>
                </label>
              );
            })}
            </div>

            {/* SUBSEÇÃO DEDICADA: TEMPORADAS E HISTÓRICO */}
            <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '0.92rem', fontWeight: 800, color: '#818cf8', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    🏆 Temporadas e Histórico
                  </span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    (Controles de virada de ano e consulta de temporadas)
                  </span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
                {SEASON_PERMISSIONS_CONFIG.map((item) => {
                  const isChecked = assistantPermissions[item.key] !== undefined
                    ? Boolean(assistantPermissions[item.key])
                    : item.defaultVal;

                  return (
                    <label
                      key={item.key}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: '12px',
                        padding: '12px 16px',
                        backgroundColor: isChecked ? 'rgba(99,102,241,0.06)' : 'rgba(255,255,255,0.015)',
                        border: isChecked ? '1px solid rgba(99,102,241,0.25)' : '1px solid rgba(255,255,255,0.03)',
                        borderRadius: '12px',
                        cursor: 'pointer',
                        userSelect: 'none',
                        transition: 'var(--transition)'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = isChecked ? 'rgba(99,102,241,0.1)' : 'rgba(255,255,255,0.03)'}
                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = isChecked ? 'rgba(99,102,241,0.06)' : 'rgba(255,255,255,0.015)'}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                        <span style={{ fontSize: '0.85rem', fontWeight: 700, color: isChecked ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                          {item.label}
                        </span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px', lineHeight: 1.3 }}>
                          {item.description}
                        </span>
                      </div>

                      {/* Switch Toggle */}
                      <div
                        style={{
                          width: '40px',
                          height: '22px',
                          borderRadius: '9999px',
                          backgroundColor: isChecked ? '#6366f1' : 'rgba(255,255,255,0.15)',
                          position: 'relative',
                          transition: 'all 0.2s ease',
                          flexShrink: 0,
                          marginTop: '2px',
                          boxShadow: isChecked ? '0 0 10px rgba(99,102,241,0.4)' : 'none'
                        }}
                      >
                        <div
                          style={{
                            width: '16px',
                            height: '16px',
                            borderRadius: '50%',
                            backgroundColor: '#ffffff',
                            position: 'absolute',
                            top: '3px',
                            left: isChecked ? '21px' : '3px',
                            transition: 'left 0.2s ease',
                            boxShadow: '0 1px 3px rgba(0,0,0,0.4)'
                          }}
                        />
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={async () => {
                            const updated = {
                              ...assistantPermissions,
                              [item.key]: !isChecked
                            };
                            setAssistantPermissions(updated);
                            localStorage.setItem('rda_assistant_permissions', JSON.stringify(updated));
                            localStorage.setItem('assistant_permissions', JSON.stringify(updated));

                            try {
                              const { data: assistantProfiles } = await supabase
                                .from('profiles')
                                .select('id')
                                .eq('role', 'assistant');

                              if (assistantProfiles && assistantProfiles.length > 0) {
                                for (const p of assistantProfiles) {
                                  await supabase
                                    .from('assistant_permissions')
                                    .upsert({
                                      profile_id: p.id,
                                      ...updated,
                                      updated_at: new Date().toISOString()
                                    }, { onConflict: 'profile_id' });
                                }
                              }
                            } catch (err) {
                              console.error('Erro ao salvar permissões no banco:', err);
                            }
                          }}
                          style={{ display: 'none' }}
                        />
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
            </>
          )}
        </section>
      )}

      {/* SEÇÃO: CONTROLE DE ACESSO DE TESOUREIROS (ADMIN APENAS) */}
      {_userRole === 'admin' && (
        <section className="dashboard-card dashboard-card--neon" style={{ gap: isTreasurerPermissionsOpen ? '16px' : '0' }}>
          <div
            className="card-header"
            onClick={() => setIsTreasurerPermissionsOpen(!isTreasurerPermissionsOpen)}
            style={{ cursor: 'pointer', userSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              💰 Permissões do Tesoureiro
            </span>
            {isTreasurerPermissionsOpen ? (
              <ChevronUp size={20} style={{ color: 'var(--text-muted)' }} />
            ) : (
              <ChevronDown size={20} style={{ color: 'var(--text-muted)' }} />
            )}
          </div>

          {isTreasurerPermissionsOpen && (
            <>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.83rem', margin: 0 }}>
                Configure a matriz completa de permissões para cada Tesoureiro cadastrado.
              </p>

              {treasurers.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '16px', color: 'var(--text-muted)', fontSize: '0.85rem', border: '1px dashed rgba(255,255,255,0.08)', borderRadius: '10px' }}>
                  Nenhum tesoureiro cadastrado.
                </div>
              ) : (
                treasurers.map(treasurer => {
                  const perms = (treasurerPermissionsMap.get(treasurer.id) || {}) as Record<string, boolean>;

                  const TREASURER_PERMS_ITEMS = [
                    { key: 'view_finance', label: 'Visualizar Financeiro (somente leitura)', description: 'Permite consultar valores reais, navegar entre os meses e visualizar relatórios, sem cadastrar, editar, excluir ou ajustar valores.' },
                    { key: 'manage_finance', label: 'Gerenciar Financeiro', description: 'Permite cadastrar gastos, realizar lançamentos e operar o financeiro.' },
                    { key: 'adjust_balance', label: 'Ajustar Saldo Acumulado', description: 'Permite adicionar valores ou corrigir o saldo acumulado do caixa na área Financeira.' },
                    { key: 'manage_monthly_payments', label: 'Gerenciar Mensalidades', description: 'Permite registrar ou alterar pagamentos de mensalistas.' },
                    { key: 'manage_player_exemption', label: 'Gerenciar isenção de mensalidade (marcar atleta isento e ver aba Isentos)' },
                    { key: 'copy_whatsapp_summary', label: 'Copiar resumo financeiro para WhatsApp' },
                    { key: 'manage_expenses', label: 'Adicionar Despesas', description: 'Permite adicionar novas despesas no mês selecionado.' },
                    { key: 'edit_expenses', label: 'Editar Despesas', description: 'Permite editar despesas já lançadas.' },
                    { key: 'delete_expenses', label: 'Excluir Despesas', description: 'Permite excluir despesas registradas.' },
                    { key: 'create_match', label: 'Criar Partidas', description: 'Permite criar novas partidas e escalações.' },
                    { key: 'edit_match', label: 'Editar/Excluir Partidas', description: 'Permite editar e excluir partidas.' },
                    { key: 'insert_stats', label: 'Lançar/Editar Estatísticas', description: 'Permite lançar notas e estatísticas.' },
                    { key: 'edit_players', label: 'Editar Jogadores', description: 'Permite alterar cadastro de jogadores.' },
                    { key: 'delete_players', label: 'Excluir Jogadores', description: 'Permite remover jogadores.' },
                    { key: 'create_notices', label: 'Criar Avisos', description: 'Permite publicar avisos.' },
                    { key: 'edit_notices', label: 'Editar Avisos', description: 'Permite modificar avisos.' },
                    { key: 'delete_notices', label: 'Excluir Avisos', description: 'Permite remover avisos.' },
                    { key: 'import_history', label: 'Importar Histórico', description: 'Permite importar dados do histórico.' },
                  ];

                  return (
                    <div key={treasurer.id} style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '16px', backgroundColor: 'rgba(255,255,255,0.015)', border: '1px solid rgba(251,191,36,0.15)', borderRadius: '14px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#fbbf24' }}>💰 {treasurer.name}</span>
                        <button
                          onClick={() => openPermissions(treasurer)}
                          style={{
                            padding: '6px 12px', borderRadius: '8px',
                            backgroundColor: 'rgba(251,191,36,0.12)', border: '1px solid rgba(251,191,36,0.3)',
                            color: '#fbbf24', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer'
                          }}
                        >
                          Abrir Modal Completo
                        </button>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
                        {TREASURER_PERMS_ITEMS.map(item => {
                          const isChecked = Boolean(perms[item.key]);
                          return (
                            <label
                              key={item.key}
                              style={{
                                display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '12px 14px',
                                backgroundColor: isChecked ? 'rgba(251,191,36,0.05)' : 'rgba(255,255,255,0.02)',
                                border: isChecked ? '1px solid rgba(251,191,36,0.2)' : '1px solid rgba(255,255,255,0.04)',
                                borderRadius: '12px', cursor: 'pointer', userSelect: 'none', transition: 'var(--transition)'
                              }}
                              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = isChecked ? 'rgba(251,191,36,0.08)' : 'rgba(255,255,255,0.04)'}
                              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = isChecked ? 'rgba(251,191,36,0.05)' : 'rgba(255,255,255,0.02)'}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={async () => {
                                  const updated = { ...perms, [item.key]: !isChecked };

                                  const newMap = new Map(treasurerPermissionsMap);
                                  newMap.set(treasurer.id, updated);
                                  setTreasurerPermissionsMap(newMap);

                                  try {
                                    await supabase
                                      .from('treasurer_permissions')
                                      .upsert({
                                        profile_id: treasurer.id,
                                        ...updated,
                                        updated_at: new Date().toISOString()
                                      }, { onConflict: 'profile_id' });
                                  } catch (err) {
                                    console.error('Erro ao salvar permissões de tesoureiro no banco:', err);
                                  }
                                }}
                                style={{ width: '16px', height: '16px', minWidth: '16px', flexShrink: 0, accentColor: '#fbbf24', cursor: 'pointer', marginTop: '2px' }}
                              />
                              <div style={{ display: 'flex', flexDirection: 'column' }}>
                                <span style={{ fontSize: '0.84rem', fontWeight: 600, color: isChecked ? '#fff' : 'var(--text-secondary)' }}>{item.label}</span>
                                {item.description && (
                                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px', lineHeight: 1.25 }}>{item.description}</span>
                                )}
                              </div>
                            </label>
                          );
                        })}
                      </div>

                      {/* SUBSEÇÃO DEDICADA: TEMPORADAS E HISTÓRICO DO TESOUREIRO */}
                      <div style={{ marginTop: '8px', paddingTop: '14px', borderTop: '1px solid rgba(251,191,36,0.15)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontSize: '0.88rem', fontWeight: 800, color: '#fbbf24', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              🏆 Temporadas e Histórico
                            </span>
                            <span style={{ fontSize: '0.70rem', color: 'var(--text-muted)' }}>
                              (Permissões delegadas de temporadas para {treasurer.name})
                            </span>
                          </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '10px' }}>
                          {SEASON_PERMISSIONS_CONFIG.map((item) => {
                            const isChecked = perms[item.key] !== undefined
                              ? Boolean(perms[item.key])
                              : item.defaultVal;

                            return (
                              <label
                                key={item.key}
                                style={{
                                  display: 'flex',
                                  alignItems: 'flex-start',
                                  justifyContent: 'space-between',
                                  gap: '12px',
                                  padding: '12px 14px',
                                  backgroundColor: isChecked ? 'rgba(251,191,36,0.06)' : 'rgba(255,255,255,0.02)',
                                  border: isChecked ? '1px solid rgba(251,191,36,0.25)' : '1px solid rgba(255,255,255,0.04)',
                                  borderRadius: '12px',
                                  cursor: 'pointer',
                                  userSelect: 'none',
                                  transition: 'var(--transition)'
                                }}
                                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = isChecked ? 'rgba(251,191,36,0.1)' : 'rgba(255,255,255,0.04)'}
                                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = isChecked ? 'rgba(251,191,36,0.06)' : 'rgba(255,255,255,0.02)'}
                              >
                                <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                                  <span style={{ fontSize: '0.84rem', fontWeight: 700, color: isChecked ? '#fff' : 'var(--text-secondary)' }}>
                                    {item.label}
                                  </span>
                                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px', lineHeight: 1.3 }}>
                                    {item.description}
                                  </span>
                                </div>

                                {/* Switch Toggle */}
                                <div
                                  style={{
                                    width: '40px',
                                    height: '22px',
                                    borderRadius: '9999px',
                                    backgroundColor: isChecked ? '#fbbf24' : 'rgba(255,255,255,0.15)',
                                    position: 'relative',
                                    transition: 'all 0.2s ease',
                                    flexShrink: 0,
                                    marginTop: '2px',
                                    boxShadow: isChecked ? '0 0 10px rgba(251,191,36,0.4)' : 'none'
                                  }}
                                >
                                  <div
                                    style={{
                                      width: '16px',
                                      height: '16px',
                                      borderRadius: '50%',
                                      backgroundColor: isChecked ? '#1a1a1a' : '#ffffff',
                                      position: 'absolute',
                                      top: '3px',
                                      left: isChecked ? '21px' : '3px',
                                      transition: 'left 0.2s ease',
                                      boxShadow: '0 1px 3px rgba(0,0,0,0.4)'
                                    }}
                                  />
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={async () => {
                                      const updated = { ...perms, [item.key]: !isChecked };
                                      const newMap = new Map(treasurerPermissionsMap);
                                      newMap.set(treasurer.id, updated);
                                      setTreasurerPermissionsMap(newMap);

                                      try {
                                        await supabase
                                          .from('treasurer_permissions')
                                          .upsert({
                                            profile_id: treasurer.id,
                                            ...updated,
                                            updated_at: new Date().toISOString()
                                          }, { onConflict: 'profile_id' });
                                      } catch (err) {
                                        console.error('Erro ao salvar permissões de tesoureiro no banco:', err);
                                      }
                                    }}
                                    style={{ display: 'none' }}
                                  />
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}
        </section>
      )}


      {/* ── USUÁRIOS E ACESSO (ADMIN APENAS) ── */}
      {_userRole === 'admin' && (
        <section className="dashboard-card dashboard-card--neon" style={{ gap: isUsersOpen ? '16px' : '0' }}>
          <div
            className="card-header"
            onClick={() => {
              setIsUsersOpen(!isUsersOpen);
              if (!isUsersOpen) loadAssistantStatus();
            }}
            style={{ cursor: 'pointer', userSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Users size={18} style={{ color: '#818cf8' }} /> Usuários e Acesso
            </span>
            {isUsersOpen ? (
              <ChevronUp size={20} style={{ color: 'var(--text-muted)' }} />
            ) : (
              <ChevronDown size={20} style={{ color: 'var(--text-muted)' }} />
            )}
          </div>

          {isUsersOpen && (
            <>
              {/* ADMINISTRADOR */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '14px', borderRadius: '12px', backgroundColor: 'rgba(99,102,241,0.04)', border: '1px solid rgba(99,102,241,0.15)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{
                    width: '44px', height: '44px', borderRadius: '50%',
                    background: 'linear-gradient(135deg,#6366f1,#8b5cf6)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                  }}>
                    <Shield size={20} style={{ color: '#fff' }} />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                    <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#fff' }}>Administrador</span>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                      {adminEmail || 'Email não disponível'}
                    </span>
                  </div>
                </div>
              </div>

              {/* ASSISTENTES */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#fff' }}>Assistentes</span>
                  <span style={{
                    fontSize: '0.75rem', fontWeight: 700, padding: '4px 10px', borderRadius: '8px',
                    backgroundColor: assistants.length >= 4 ? 'rgba(239,68,68,0.12)' : 'rgba(99,102,241,0.12)',
                    color: assistants.length >= 4 ? '#f87171' : '#818cf8',
                    border: `1px solid ${assistants.length >= 4 ? 'rgba(239,68,68,0.25)' : 'rgba(99,102,241,0.25)'}`
                  }}>
                    {assistants.length} / 4
                  </span>
                </div>

                {loadingAssistants ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', color: 'var(--text-muted)', fontSize: '0.85rem', gap: '8px' }}>
                    <Loader2 size={16} className="spin" /> Carregando...
                  </div>
                ) : assistants.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '16px', color: 'var(--text-muted)', fontSize: '0.85rem', border: '1px dashed rgba(255,255,255,0.08)', borderRadius: '10px' }}>
                    Nenhum assistente cadastrado.
                  </div>
                ) : (
                  assistants.map((assistant) => {
                    const isActive = assistantStatus.get(assistant.id) ?? true;
                    return (
                    <div key={assistant.id} style={{
                      padding: '14px', borderRadius: '12px',
                      backgroundColor: 'rgba(255,255,255,0.015)',
                      border: '1px solid rgba(255,255,255,0.04)',
                      display: 'flex', flexDirection: 'column', gap: '10px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{
                          width: '40px', height: '40px', borderRadius: '50%',
                          background: 'linear-gradient(135deg,#0ea5e9,#6366f1)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                        }}>
                          <User size={18} style={{ color: '#fff' }} />
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                          <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#fff' }}>{assistant.name}</span>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                            {userEmails.get(assistant.id) || 'Email não disponível'}
                          </span>
                          <span style={{ fontSize: '0.70rem', color: '#38bdf8', fontWeight: 600, marginTop: '2px' }}>Assistente</span>
                        </div>
                        <span style={{
                          fontSize: '0.65rem', fontWeight: 700, padding: '3px 8px', borderRadius: '6px',
                          backgroundColor: isActive ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.12)',
                          color: isActive ? '#4ade80' : '#f87171',
                          border: `1px solid ${isActive ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.25)'}`
                        }}>
                          {isActive ? 'Ativo' : 'Desativado'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          onClick={() => openPermissions(assistant)}
                          disabled={!isActive}
                          style={{
                            flex: 1, padding: '8px', borderRadius: '8px', minWidth: '80px',
                            backgroundColor: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)',
                            color: '#818cf8', fontSize: '0.75rem', fontWeight: 700, cursor: isActive ? 'pointer' : 'not-allowed',
                            opacity: isActive ? 1 : 0.5
                          }}
                        >
                          Permissões
                        </button>
                        <button
                          onClick={() => {
                            setEditUserId(assistant.id);
                            setEditUserName(assistant.name);
                            setEditUserEmail(userEmails.get(assistant.id) || '');
                            setEditUserRole('assistant');
                            setEditError(null);
                            setShowEditModal(true);
                          }}
                          disabled={!isActive}
                          style={{
                            flex: 1, padding: '8px', borderRadius: '8px', minWidth: '80px',
                            backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)',
                            color: 'var(--text-primary)', fontSize: '0.75rem', fontWeight: 700, cursor: isActive ? 'pointer' : 'not-allowed',
                            opacity: isActive ? 1 : 0.5
                          }}
                        >
                          Editar
                        </button>
                        <button
                          onClick={() => {
                            setPwAssistantId(assistant.id);
                            setPwAssistantName(assistant.name);
                            setPwAssistantRole('assistant');
                            setPwAssistantEmail(userEmails.get(assistant.id) || '');
                            setShowPasswordModal(true);
                            setNewPassword('');
                            setConfirmNewPassword('');
                            setShowNewPassword(false);
                            setShowConfirmNewPassword(false);
                            setPwError(null);
                            setPwSuccess(null);
                          }}
                          disabled={!isActive}
                          title="Redefinir senha do assistente"
                          style={{
                            flex: 1, padding: '8px', borderRadius: '8px', minWidth: '80px',
                            backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)',
                            color: 'var(--text-primary)', fontSize: '0.75rem', fontWeight: 700, cursor: isActive ? 'pointer' : 'not-allowed',
                            opacity: isActive ? 1 : 0.5
                          }}
                        >
                          Redefinir Senha
                        </button>
                        <button
                          onClick={() => isActive ? handleDisableAssistant(assistant.id) : handleEnableAssistant(assistant.id)}
                          style={{
                            flex: 1, padding: '8px', borderRadius: '8px', minWidth: '80px',
                            backgroundColor: isActive ? 'rgba(245,158,11,0.08)' : 'rgba(34,197,94,0.08)',
                            border: `1px solid ${isActive ? 'rgba(245,158,11,0.25)' : 'rgba(34,197,94,0.25)'}`,
                            color: isActive ? '#fbbf24' : '#4ade80', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer'
                          }}
                        >
                          {isActive ? 'Desativar' : 'Reativar'}
                        </button>
                        <button
                          onClick={() => handleDeleteAssistant(assistant)}
                          style={{
                            flex: 1, padding: '8px', borderRadius: '8px', minWidth: '80px',
                            backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)',
                            color: '#f87171', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer'
                          }}
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  );
                  })
                )}

                {assistants.length < 4 && (
                  <button
                    onClick={() => {
                      setCreateRole('assistant');
                      setShowCreateModal(true);
                      setCreateName('');
                      setCreateEmail('');
                      setCreatePassword('');
                      setCreateConfirmPassword('');
                      setShowCreatePassword(false);
                      setShowCreateConfirmPassword(false);
                      setCreateError(null);
                      setCreateSuccess(false);
                    }}
                    style={{
                      width: '100%', padding: '12px', borderRadius: '12px',
                      backgroundColor: 'rgba(34,197,94,0.08)', border: '1px dashed rgba(34,197,94,0.3)',
                      color: '#4ade80', fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                    }}
                  >
                    <Plus size={16} />
                    {assistants.length === 0 ? 'Criar Assistente' : `Criar Assistente (${assistants.length + 1}/4)`}
                  </button>
                )}

                {assistants.length >= 4 && (
                  <div style={{
                    textAlign: 'center', padding: '10px', fontSize: '0.78rem', fontWeight: 600,
                    color: 'var(--text-muted)', borderRadius: '8px',
                    backgroundColor: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.04)'
                  }}>
                    Limite de 4 assistentes atingido.
                  </div>
                )}
              </div>

              {/* TESOUREIRO */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#fbbf24' }}>Tesoureiro</span>
                  <span style={{
                    fontSize: '0.75rem', fontWeight: 700, padding: '4px 10px', borderRadius: '8px',
                    backgroundColor: treasurers.length >= 1 ? 'rgba(239,68,68,0.12)' : 'rgba(251,191,36,0.12)',
                    color: treasurers.length >= 1 ? '#f87171' : '#fbbf24',
                    border: `1px solid ${treasurers.length >= 1 ? 'rgba(239,68,68,0.25)' : 'rgba(251,191,36,0.25)'}`
                  }}>
                    {treasurers.length} / 1
                  </span>
                </div>

                {loadingAssistants ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', color: 'var(--text-muted)', fontSize: '0.85rem', gap: '8px' }}>
                    <Loader2 size={16} className="spin" /> Carregando...
                  </div>
                ) : treasurers.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '16px', color: 'var(--text-muted)', fontSize: '0.85rem', border: '1px dashed rgba(255,255,255,0.08)', borderRadius: '10px' }}>
                    Nenhum tesoureiro cadastrado.
                  </div>
                ) : (
                  treasurers.map((treasurer) => {
                    const isActive = assistantStatus.get(treasurer.id) ?? true;
                    return (
                    <div key={treasurer.id} style={{
                      padding: '14px', borderRadius: '12px',
                      backgroundColor: 'rgba(255,255,255,0.015)',
                      border: '1px solid rgba(251,191,36,0.2)',
                      display: 'flex', flexDirection: 'column', gap: '10px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{
                          width: '40px', height: '40px', borderRadius: '50%',
                          background: 'linear-gradient(135deg,#fbbf24,#d97706)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                        }}>
                          <DollarSign size={18} style={{ color: '#fff' }} />
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                          <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#fff' }}>{treasurer.name}</span>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                            {userEmails.get(treasurer.id) || 'Email não disponível'}
                          </span>
                          <span style={{ fontSize: '0.70rem', color: '#fbbf24', fontWeight: 600, marginTop: '2px' }}>Tesoureiro</span>
                        </div>
                        <span style={{
                          fontSize: '0.65rem', fontWeight: 700, padding: '3px 8px', borderRadius: '6px',
                          backgroundColor: isActive ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.12)',
                          color: isActive ? '#4ade80' : '#f87171',
                          border: `1px solid ${isActive ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.25)'}`
                        }}>
                          {isActive ? 'Ativo' : 'Desativado'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          onClick={() => openPermissions(treasurer)}
                          disabled={!isActive}
                          style={{
                            flex: 1, padding: '8px', borderRadius: '8px', minWidth: '80px',
                            backgroundColor: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.25)',
                            color: '#fbbf24', fontSize: '0.75rem', fontWeight: 700, cursor: isActive ? 'pointer' : 'not-allowed',
                            opacity: isActive ? 1 : 0.5
                          }}
                        >
                          Permissões
                        </button>
                        <button
                          onClick={() => {
                            setEditUserId(treasurer.id);
                            setEditUserName(treasurer.name);
                            setEditUserEmail(userEmails.get(treasurer.id) || '');
                            setEditUserRole('treasurer');
                            setEditError(null);
                            setShowEditModal(true);
                          }}
                          disabled={!isActive}
                          style={{
                            flex: 1, padding: '8px', borderRadius: '8px', minWidth: '80px',
                            backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)',
                            color: 'var(--text-primary)', fontSize: '0.75rem', fontWeight: 700, cursor: isActive ? 'pointer' : 'not-allowed',
                            opacity: isActive ? 1 : 0.5
                          }}
                        >
                          Editar
                        </button>
                        <button
                          onClick={() => {
                            setPwAssistantId(treasurer.id);
                            setPwAssistantName(treasurer.name);
                            setPwAssistantRole('treasurer');
                            setPwAssistantEmail(userEmails.get(treasurer.id) || '');
                            setShowPasswordModal(true);
                            setNewPassword('');
                            setConfirmNewPassword('');
                            setShowNewPassword(false);
                            setShowConfirmNewPassword(false);
                            setPwError(null);
                            setPwSuccess(null);
                          }}
                          disabled={!isActive}
                          title="Redefinir senha do tesoureiro"
                          style={{
                            flex: 1, padding: '8px', borderRadius: '8px', minWidth: '80px',
                            backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)',
                            color: 'var(--text-primary)', fontSize: '0.75rem', fontWeight: 700, cursor: isActive ? 'pointer' : 'not-allowed',
                            opacity: isActive ? 1 : 0.5
                          }}
                        >
                          Redefinir Senha
                        </button>
                        <button
                          onClick={() => isActive ? handleDisableAssistant(treasurer.id, 'tesoureiro') : handleEnableAssistant(treasurer.id, 'tesoureiro')}
                          style={{
                            flex: 1, padding: '8px', borderRadius: '8px', minWidth: '80px',
                            backgroundColor: isActive ? 'rgba(245,158,11,0.08)' : 'rgba(34,197,94,0.08)',
                            border: `1px solid ${isActive ? 'rgba(245,158,11,0.25)' : 'rgba(34,197,94,0.25)'}`,
                            color: isActive ? '#fbbf24' : '#4ade80', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer'
                          }}
                        >
                          {isActive ? 'Desativar' : 'Reativar'}
                        </button>
                        <button
                          onClick={() => handleDeleteAssistant(treasurer, 'tesoureiro')}
                          style={{
                            flex: 1, padding: '8px', borderRadius: '8px', minWidth: '80px',
                            backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)',
                            color: '#f87171', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer'
                          }}
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  );
                  })
                )}

                {treasurers.length < 1 && (
                  <button
                    onClick={() => {
                      setCreateRole('treasurer');
                      setShowCreateModal(true);
                      setCreateName('');
                      setCreateEmail('');
                      setCreatePassword('');
                      setCreateConfirmPassword('');
                      setShowCreatePassword(false);
                      setShowCreateConfirmPassword(false);
                      setCreateError(null);
                      setCreateSuccess(false);
                    }}
                    style={{
                      width: '100%', padding: '12px', borderRadius: '12px',
                      backgroundColor: 'rgba(251,191,36,0.08)', border: '1px dashed rgba(251,191,36,0.3)',
                      color: '#fbbf24', fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                    }}
                  >
                    <Plus size={16} />
                    Criar Tesoureiro
                  </button>
                )}

                {treasurers.length >= 1 && (
                  <div style={{
                    textAlign: 'center', padding: '10px', fontSize: '0.78rem', fontWeight: 600,
                    color: 'var(--text-muted)', borderRadius: '8px',
                    backgroundColor: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.04)'
                  }}>
                    Limite de 1 tesoureiro atingido.
                  </div>
                )}
              </div>

              {/* VISITANTE */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '14px', borderRadius: '12px', backgroundColor: 'rgba(255,255,255,0.01)', border: '1px solid rgba(255,255,255,0.03)' }}>
                <div style={{
                  width: '44px', height: '44px', borderRadius: '50%',
                  background: 'linear-gradient(135deg,#374151,#4b5563)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                }}>
                  <User size={20} style={{ color: '#9ca3af' }} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                  <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#fff' }}>Visitante</span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Acesso público · Sem login · Somente leitura
                  </span>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {/* ── FERRAMENTAS DE DADOS ── */}
      <section className="dashboard-card dashboard-card--neon" style={{ gap: isDataToolsOpen ? '16px' : '0' }}>
        <div
          className="card-header"
          onClick={() => setIsDataToolsOpen(!isDataToolsOpen)}
          style={{ cursor: 'pointer', userSelect: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ClipboardList size={18} style={{ color: '#818cf8' }} /> Ferramentas de Dados
          </span>
          {isDataToolsOpen ? (
            <ChevronUp size={20} style={{ color: 'var(--text-muted)' }} />
          ) : (
            <ChevronDown size={20} style={{ color: 'var(--text-muted)' }} />
          )}
        </div>

        {isDataToolsOpen && (
          <>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.83rem', margin: 0 }}>
              Importe ou lance manualmente o histórico de partidas antigas do RDA.
            </p>

            {/* Importar Planilha */}
            <button
              onClick={() => setActiveSection('import_spreadsheet')}
              style={{
                width: '100%',
                padding: '12px',
                background: 'linear-gradient(135deg, rgba(34,197,94,0.15), rgba(21,128,61,0.1))',
                border: '1px solid rgba(34,197,94,0.3)',
                borderRadius: '12px',
                color: '#4ade80',
                fontWeight: 700,
                fontSize: '0.9rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                transition: 'var(--transition)',
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(34,197,94,0.6)'; e.currentTarget.style.backgroundColor = 'rgba(34,197,94,0.2)'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(34,197,94,0.3)'; e.currentTarget.style.backgroundColor = ''; }}
            >
              <FileText size={17} />
              Importar Planilha
            </button>

            {/* Lançar Histórico Manualmente */}
            <button
              onClick={() => setActiveSection('manual_history')}
              style={{
                width: '100%',
                padding: '12px',
                background: 'linear-gradient(135deg, rgba(99,102,241,0.18), rgba(139,92,246,0.12))',
                border: '1px solid rgba(99,102,241,0.3)',
                borderRadius: '12px',
                color: '#a5b4fc',
                fontWeight: 700,
                fontSize: '0.9rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                transition: 'var(--transition)',
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(99,102,241,0.55)'; e.currentTarget.style.backgroundColor = 'rgba(99,102,241,0.22)'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(99,102,241,0.3)'; e.currentTarget.style.backgroundColor = ''; }}
            >
              <History size={17} />
              Lançar Histórico Manualmente
            </button>
          </>
        )}
      </section>

      {/* ── MODAL: CRIAR ASSISTENTE ── */}
      {showCreateModal && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.7)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 9999, backdropFilter: 'blur(4px)'
        }} onClick={() => setShowCreateModal(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{
            backgroundColor: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '20px', padding: '28px 24px', width: '340px',
            display: 'flex', flexDirection: 'column', gap: '16px',
            boxShadow: '0 20px 60px rgba(0,0,0,0.8)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ color: '#fff', fontSize: '1rem', fontWeight: 800, margin: 0 }}>
                {createRole === 'treasurer' ? 'Criar Tesoureiro' : 'Criar Assistente'}
              </h3>
              <button onClick={() => setShowCreateModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <input type="text" placeholder="Nome" value={createName} onChange={(e) => setCreateName(e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', backgroundColor: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }} />
              <input type="email" placeholder="E-mail" value={createEmail} onChange={(e) => setCreateEmail(e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', backgroundColor: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }} />

              <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
                <input
                  type={showCreatePassword ? 'text' : 'password'}
                  placeholder="Senha (6 números)"
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                  maxLength={6}
                  style={{ width: '100%', padding: '10px 42px 10px 12px', borderRadius: '10px', backgroundColor: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box', letterSpacing: '0.2em' }}
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePassword(prev => !prev)}
                  title={showCreatePassword ? "Ocultar senha" : "Ver senha"}
                  aria-label={showCreatePassword ? "Ocultar senha" : "Ver senha"}
                  style={{
                    position: 'absolute', right: '4px', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', color: showCreatePassword ? '#38bdf8' : 'var(--text-muted)',
                    cursor: 'pointer', padding: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    borderRadius: '6px', minWidth: '36px', minHeight: '36px', touchAction: 'manipulation'
                  }}
                >
                  {showCreatePassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>

              <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
                <input
                  type={showCreateConfirmPassword ? 'text' : 'password'}
                  placeholder="Confirmar senha"
                  value={createConfirmPassword}
                  onChange={(e) => setCreateConfirmPassword(e.target.value)}
                  maxLength={6}
                  style={{ width: '100%', padding: '10px 42px 10px 12px', borderRadius: '10px', backgroundColor: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box', letterSpacing: '0.2em' }}
                />
                <button
                  type="button"
                  onClick={() => setShowCreateConfirmPassword(prev => !prev)}
                  title={showCreateConfirmPassword ? "Ocultar confirmação de senha" : "Ver confirmação de senha"}
                  aria-label={showCreateConfirmPassword ? "Ocultar confirmação de senha" : "Ver confirmação de senha"}
                  style={{
                    position: 'absolute', right: '4px', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', color: showCreateConfirmPassword ? '#38bdf8' : 'var(--text-muted)',
                    cursor: 'pointer', padding: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    borderRadius: '6px', minWidth: '36px', minHeight: '36px', touchAction: 'manipulation'
                  }}
                >
                  {showCreateConfirmPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>

              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '-4px' }}>A senha deve conter exatamente 6 números.</span>
            </div>

            {createError && (
              <div style={{ padding: '8px 12px', borderRadius: '8px', backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', color: '#f87171', fontSize: '0.8rem', fontWeight: 600 }}>
                {createError}
              </div>
            )}

            {createSuccess && (
              <div style={{ padding: '8px 12px', borderRadius: '8px', backgroundColor: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.2)', color: '#4ade80', fontSize: '0.8rem', fontWeight: 600 }}>
                {createRole === 'treasurer' ? 'Tesoureiro criado' : 'Assistente criado'} com sucesso!
              </div>
            )}

            <button onClick={handleCreateAssistant} disabled={creatingAssistant}
              style={{ padding: '12px', borderRadius: '10px', border: 'none', background: createRole === 'treasurer' ? 'linear-gradient(135deg,#fbbf24,#d97706)' : 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', fontSize: '0.9rem', fontWeight: 700, cursor: creatingAssistant ? 'not-allowed' : 'pointer', opacity: creatingAssistant ? 0.7 : 1 }}>
              {creatingAssistant ? 'Criando...' : (createRole === 'treasurer' ? 'Criar Tesoureiro' : 'Criar Assistente')}
            </button>
          </div>
        </div>
      )}

      {/* ── MODAL: PERMISSÕES ── */}
      {showPermissionsModal && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.7)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 9999, backdropFilter: 'blur(4px)'
        }} onClick={() => setShowPermissionsModal(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{
            backgroundColor: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '20px', padding: '28px 24px', width: '380px',
            display: 'flex', flexDirection: 'column', gap: '16px',
            boxShadow: '0 20px 60px rgba(0,0,0,0.8)', maxHeight: '80vh', overflowY: 'auto'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ color: '#fff', fontSize: '1rem', fontWeight: 800, margin: 0 }}>Permissões</h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{editingAssistantName}</span>
                  <span style={{ fontSize: '0.65rem', padding: '1px 6px', borderRadius: '4px', backgroundColor: editingAssistantRole === 'treasurer' ? 'rgba(251,191,36,0.15)' : 'rgba(99,102,241,0.15)', color: editingAssistantRole === 'treasurer' ? '#fbbf24' : '#818cf8', fontWeight: 700 }}>
                    {editingAssistantRole === 'treasurer' ? 'Tesoureiro' : 'Assistente'}
                  </span>
                </div>
              </div>
              <button onClick={() => setShowPermissionsModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {[
                { key: 'view_finance' as const, label: 'Visualizar Financeiro (somente leitura)', desc: 'Permite consultar valores reais, navegar entre meses e ver relatórios, sem cadastrar, editar, excluir ou ajustar valores.' },
                { key: 'manage_finance' as const, label: 'Gerenciar Financeiro', desc: 'Permite cadastrar gastos, realizar lançamentos e operar o financeiro.' },
                { key: 'adjust_balance' as const, label: 'Ajustar Saldo Acumulado', desc: 'Permite adicionar valores ou corrigir o saldo acumulado do caixa na área Financeira.' },
                { key: 'manage_monthly_payments' as const, label: 'Gerenciar Mensalidades', desc: 'Permite registrar ou alterar pagamentos de mensalistas.' },
                { key: 'manage_player_exemption' as const, label: 'Gerenciar isenção de mensalidade (marcar atleta isento e ver aba Isentos)', desc: 'Permite marcar mensalistas como isentos e acessar a aba Isentos.' },
                { key: 'copy_whatsapp_summary' as const, label: 'Copiar resumo financeiro para WhatsApp', desc: 'Permite usar o botão Copiar Resumo WhatsApp na tela Financeiro.' },
                { key: 'manage_expenses' as const, label: 'Adicionar Despesas', desc: 'Permite adicionar novas despesas no mês selecionado.' },
                { key: 'edit_expenses' as const, label: 'Editar Despesas', desc: 'Permite editar despesas já lançadas.' },
                { key: 'delete_expenses' as const, label: 'Excluir Despesas', desc: 'Permite excluir despesas registradas.' },
                { key: 'create_match' as const, label: 'Criar Partidas', desc: 'Permite criar novas partidas e escalações.' },
                { key: 'edit_match' as const, label: 'Editar/Excluir Partidas', desc: 'Permite editar e excluir partidas.' },
                { key: 'insert_stats' as const, label: 'Lançar/Editar Estatísticas', desc: 'Permite lançar notas e estatísticas.' },
                { key: 'edit_players' as const, label: 'Editar Jogadores', desc: 'Permite alterar cadastro de jogadores.' },
                { key: 'delete_players' as const, label: 'Excluir Jogadores', desc: 'Permite remover jogadores.' },
                { key: 'create_notices' as const, label: 'Criar Avisos', desc: 'Permite publicar avisos.' },
                { key: 'edit_notices' as const, label: 'Editar Avisos', desc: 'Permite modificar avisos.' },
                { key: 'delete_notices' as const, label: 'Excluir Avisos', desc: 'Permite remover avisos.' },
                { key: 'import_history' as const, label: 'Importar Histórico', desc: 'Permite importar dados do histórico.' },
              ].map((item) => {
                const isChecked = Boolean(editPerms[item.key]);
                return (
                  <label key={item.key} style={{
                    display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '10px 12px',
                    backgroundColor: isChecked ? (editingAssistantRole === 'treasurer' ? 'rgba(251,191,36,0.06)' : 'rgba(99,102,241,0.06)') : 'rgba(255,255,255,0.02)',
                    border: isChecked ? (editingAssistantRole === 'treasurer' ? '1px solid rgba(251,191,36,0.25)' : '1px solid rgba(99,102,241,0.25)') : '1px solid rgba(255,255,255,0.04)',
                    borderRadius: '10px', cursor: 'pointer', userSelect: 'none'
                  }}>
                    <input type="checkbox" checked={isChecked}
                      onChange={() => setEditPerms(prev => ({ ...prev, [item.key]: !isChecked }))}
                      style={{ width: '16px', height: '16px', accentColor: editingAssistantRole === 'treasurer' ? '#fbbf24' : '#6366f1', cursor: 'pointer', marginTop: '2px' }} />
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: '0.85rem', fontWeight: 600, color: isChecked ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{item.label}</span>
                      <span style={{ fontSize: '0.70rem', color: 'var(--text-muted)', marginTop: '2px', lineHeight: 1.25 }}>{item.desc}</span>
                    </div>
                  </label>
                );
              })}

              {/* SUBSEÇÃO DEDICADA: TEMPORADAS E HISTÓRICO NO MODAL */}
              <div style={{ marginTop: '8px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                  <span style={{ fontSize: '0.88rem', fontWeight: 800, color: editingAssistantRole === 'treasurer' ? '#fbbf24' : '#818cf8', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    🏆 Temporadas e Histórico
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {SEASON_PERMISSIONS_CONFIG.map((item) => {
                    const isChecked = editPerms[item.key] !== undefined
                      ? Boolean(editPerms[item.key])
                      : item.defaultVal;

                    return (
                      <label
                        key={item.key}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          justifyContent: 'space-between',
                          gap: '12px',
                          padding: '10px 12px',
                          backgroundColor: isChecked ? (editingAssistantRole === 'treasurer' ? 'rgba(251,191,36,0.06)' : 'rgba(99,102,241,0.06)') : 'rgba(255,255,255,0.02)',
                          border: isChecked ? (editingAssistantRole === 'treasurer' ? '1px solid rgba(251,191,36,0.25)' : '1px solid rgba(99,102,241,0.25)') : '1px solid rgba(255,255,255,0.04)',
                          borderRadius: '10px',
                          cursor: 'pointer',
                          userSelect: 'none'
                        }}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: isChecked ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                            {item.label}
                          </span>
                          <span style={{ fontSize: '0.70rem', color: 'var(--text-muted)', marginTop: '2px', lineHeight: 1.25 }}>
                            {item.description}
                          </span>
                        </div>

                        {/* Switch Toggle */}
                        <div
                          style={{
                            width: '38px',
                            height: '20px',
                            borderRadius: '9999px',
                            backgroundColor: isChecked ? (editingAssistantRole === 'treasurer' ? '#fbbf24' : '#6366f1') : 'rgba(255,255,255,0.15)',
                            position: 'relative',
                            transition: 'all 0.2s ease',
                            flexShrink: 0,
                            marginTop: '2px',
                            boxShadow: isChecked ? (editingAssistantRole === 'treasurer' ? '0 0 8px rgba(251,191,36,0.4)' : '0 0 8px rgba(99,102,241,0.4)') : 'none'
                          }}
                        >
                          <div
                            style={{
                              width: '14px',
                              height: '14px',
                              borderRadius: '50%',
                              backgroundColor: (isChecked && editingAssistantRole === 'treasurer') ? '#1a1a1a' : '#ffffff',
                              position: 'absolute',
                              top: '3px',
                              left: isChecked ? '21px' : '3px',
                              transition: 'left 0.2s ease',
                              boxShadow: '0 1px 3px rgba(0,0,0,0.4)'
                            }}
                          />
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => setEditPerms(prev => ({ ...prev, [item.key]: !isChecked }))}
                            style={{ display: 'none' }}
                          />
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <button onClick={savePermissions} disabled={savingPerms}
              style={{ padding: '12px', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', fontSize: '0.9rem', fontWeight: 700, cursor: savingPerms ? 'not-allowed' : 'pointer', opacity: savingPerms ? 0.7 : 1 }}>
              {savingPerms ? 'Salvando...' : 'Salvar Permissões'}
            </button>
          </div>
        </div>
      )}

      {/* ── MODAL: REDEFINIR SENHA ── */}
      {showPasswordModal && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.7)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 9999, backdropFilter: 'blur(4px)'
        }} onClick={() => {
          setShowPasswordModal(false);
          setPwSuccess(null);
        }}>
          <div onClick={(e) => e.stopPropagation()} style={{
            backgroundColor: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '20px', padding: '28px 24px', width: '340px',
            display: 'flex', flexDirection: 'column', gap: '16px',
            boxShadow: '0 20px 60px rgba(0,0,0,0.8)'
          }}>
            {/* Identificação do usuário selecionado */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h3 style={{ color: '#fff', fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>Redefinir Senha</h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                  <span style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: pwAssistantRole === 'treasurer' ? 'rgba(251,191,36,0.15)' : 'rgba(99,102,241,0.15)',
                    color: pwAssistantRole === 'treasurer' ? '#fbbf24' : '#818cf8',
                    border: pwAssistantRole === 'treasurer' ? '1px solid rgba(251,191,36,0.3)' : '1px solid rgba(99,102,241,0.3)',
                  }}>
                    {pwAssistantRole === 'treasurer' ? 'Tesoureiro' : 'Assistente'}
                  </span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {pwAssistantName}
                  </span>
                </div>
                {pwAssistantEmail && (
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginTop: '2px' }}>
                    {pwAssistantEmail}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPasswordModal(false);
                  setPwSuccess(null);
                }}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
                aria-label="Fechar modal"
              >
                <X size={18} />
              </button>
            </div>

            {/* Campos de senha */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  placeholder="Nova senha (6 números)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  maxLength={6}
                  style={{
                    width: '100%',
                    padding: '10px 42px 10px 12px',
                    borderRadius: '10px',
                    backgroundColor: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    color: '#fff',
                    fontSize: '0.9rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    letterSpacing: '0.2em'
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(prev => !prev)}
                  title={showNewPassword ? 'Ocultar senha' : 'Ver senha'}
                  aria-label={showNewPassword ? 'Ocultar senha' : 'Ver senha'}
                  style={{
                    position: 'absolute', right: '4px', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', color: showNewPassword ? '#38bdf8' : 'var(--text-muted)',
                    cursor: 'pointer', padding: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    borderRadius: '6px', minWidth: '36px', minHeight: '36px', touchAction: 'manipulation'
                  }}
                >
                  {showNewPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>

              <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
                <input
                  type={showConfirmNewPassword ? 'text' : 'password'}
                  placeholder="Confirmar nova senha"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  maxLength={6}
                  style={{
                    width: '100%',
                    padding: '10px 42px 10px 12px',
                    borderRadius: '10px',
                    backgroundColor: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    color: '#fff',
                    fontSize: '0.9rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                    letterSpacing: '0.2em'
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmNewPassword(prev => !prev)}
                  title={showConfirmNewPassword ? 'Ocultar confirmação de senha' : 'Ver confirmação de senha'}
                  aria-label={showConfirmNewPassword ? 'Ocultar confirmação de senha' : 'Ver confirmação de senha'}
                  style={{
                    position: 'absolute', right: '4px', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', color: showConfirmNewPassword ? '#38bdf8' : 'var(--text-muted)',
                    cursor: 'pointer', padding: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    borderRadius: '6px', minWidth: '36px', minHeight: '36px', touchAction: 'manipulation'
                  }}
                >
                  {showConfirmNewPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>

              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '-4px' }}>
                A senha deve conter exatamente 6 números.
              </span>
            </div>

            {pwError && (
              <div style={{
                padding: '8px 12px', borderRadius: '8px',
                backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)',
                color: '#f87171', fontSize: '0.8rem', fontWeight: 600
              }}>
                {pwError}
              </div>
            )}

            {pwSuccess && (
              <div style={{
                padding: '8px 12px', borderRadius: '8px',
                backgroundColor: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.2)',
                color: '#4ade80', fontSize: '0.8rem', fontWeight: 600
              }}>
                {pwSuccess}
              </div>
            )}

            {/* Botões Cancelar e Salvar Nova Senha */}
            <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
              <button
                type="button"
                onClick={() => {
                  setShowPasswordModal(false);
                  setNewPassword('');
                  setConfirmNewPassword('');
                  setShowNewPassword(false);
                  setShowConfirmNewPassword(false);
                  setPwError(null);
                  setPwSuccess(null);
                }}
                disabled={changingPassword}
                style={{
                  flex: 1, padding: '12px', borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.1)', backgroundColor: 'rgba(255,255,255,0.04)',
                  color: 'var(--text-secondary)', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer'
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleChangePassword}
                disabled={changingPassword || !!pwSuccess}
                style={{
                  flex: 1.5, padding: '12px', borderRadius: '10px', border: 'none',
                  background: 'linear-gradient(135deg,#0ea5e9,#6366f1)', color: '#fff',
                  fontSize: '0.9rem', fontWeight: 700,
                  cursor: (changingPassword || !!pwSuccess) ? 'not-allowed' : 'pointer',
                  opacity: (changingPassword || !!pwSuccess) ? 0.7 : 1,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                }}
              >
                {changingPassword ? 'Salvando...' : 'Salvar Nova Senha'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: EDITAR CREDENCIAIS ── */}
      {showEditModal && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.7)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 9999, backdropFilter: 'blur(4px)'
        }} onClick={() => setShowEditModal(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{
            backgroundColor: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '20px', padding: '28px 24px', width: '340px',
            display: 'flex', flexDirection: 'column', gap: '16px',
            boxShadow: '0 20px 60px rgba(0,0,0,0.8)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ color: '#fff', fontSize: '1rem', fontWeight: 800, margin: 0 }}>
                  Editar Credenciais
                </h3>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  {editUserRole === 'treasurer' ? 'Tesoureiro' : 'Assistente'}
                </span>
              </div>
              <button onClick={() => setShowEditModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '4px', display: 'block' }}>Nome Completo</label>
                <input
                  type="text"
                  placeholder="Nome do usuário"
                  value={editUserName}
                  onChange={(e) => setEditUserName(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', backgroundColor: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '4px', display: 'block' }}>E-mail de Acesso</label>
                <input
                  type="email"
                  placeholder="exemplo@rda.com"
                  value={editUserEmail}
                  onChange={(e) => setEditUserEmail(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', backgroundColor: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }}
                />
              </div>
            </div>

            {editError && (
              <div style={{ padding: '8px 12px', borderRadius: '8px', backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', color: '#f87171', fontSize: '0.8rem', fontWeight: 600 }}>
                {editError}
              </div>
            )}

            <button onClick={handleUpdateCredentials} disabled={editingCredentials}
              style={{ padding: '12px', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg,#0ea5e9,#6366f1)', color: '#fff', fontSize: '0.9rem', fontWeight: 700, cursor: editingCredentials ? 'not-allowed' : 'pointer', opacity: editingCredentials ? 0.7 : 1 }}>
              {editingCredentials ? 'Salvando...' : 'Salvar Alterações'}
            </button>
          </div>
        </div>
      )}

      {/* ── MODAL: FINALIZAR TEMPORADA ADMINISTRATIVAMENTE ── */}
      {finalizeModalSeason && summaryPreview && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.85)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 9999, backdropFilter: 'blur(6px)', padding: '16px'
        }} onClick={() => !finalizingSeason && setFinalizeModalSeason(null)}>
          <div onClick={(e) => e.stopPropagation()} style={{
            backgroundColor: '#0c1b33', border: '1.5px solid #00e5ff',
            borderRadius: '20px', padding: '24px', width: 'min(500px, 100%)',
            maxHeight: '90vh', overflowY: 'auto',
            display: 'flex', flexDirection: 'column', gap: '16px',
            boxShadow: '0 0 40px rgba(0, 229, 255, 0.25)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Trophy size={24} color="#fbbf24" fill="#fbbf24" />
                <div>
                  <h3 style={{ color: '#fff', fontSize: '1.15rem', fontWeight: 900, margin: 0 }}>
                    Finalizar Temporada {finalizeModalSeason.year}
                  </h3>
                  <span style={{ fontSize: '0.75rem', color: '#00e5ff', fontWeight: 700 }}>
                    Encerramento Administrativo Oficial
                  </span>
                </div>
              </div>
              <button
                onClick={() => !finalizingSeason && setFinalizeModalSeason(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>
              Revise o quadro de destaques e indicadores consolidados abaixo. Ao confirmar, a temporada será homologada como <strong>FINALIZADA</strong> e o relatório oficial correspondente será registrado.
            </p>

            {/* Destaques Consolidados da Temporada */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 1fr)',
              gap: '10px',
              backgroundColor: 'rgba(0,0,0,0.3)',
              borderRadius: '12px',
              padding: '12px',
              border: '1px solid rgba(255,255,255,0.06)'
            }}>
              <div style={{ padding: '8px', backgroundColor: 'rgba(251, 191, 36, 0.08)', borderRadius: '8px', border: '1px solid rgba(251, 191, 36, 0.2)' }}>
                <span style={{ fontSize: '0.68rem', color: '#fbbf24', fontWeight: 800, textTransform: 'uppercase' }}>🏆 Campeão</span>
                <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#fff', display: 'block' }}>
                  {summaryPreview.championPlayer ? `${summaryPreview.championPlayer.name} (${summaryPreview.championPlayer.count})` : '—'}
                </span>
              </div>

              <div style={{ padding: '8px', backgroundColor: 'rgba(156, 163, 175, 0.08)', borderRadius: '8px', border: '1px solid rgba(156, 163, 175, 0.2)' }}>
                <span style={{ fontSize: '0.68rem', color: '#9ca3af', fontWeight: 800, textTransform: 'uppercase' }}>🥈 Vice-Campeão</span>
                <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#fff', display: 'block' }}>
                  {summaryPreview.vicePlayer ? `${summaryPreview.vicePlayer.name} (${summaryPreview.vicePlayer.count})` : '—'}
                </span>
              </div>

              <div style={{ padding: '8px', backgroundColor: 'rgba(34, 197, 94, 0.08)', borderRadius: '8px', border: '1px solid rgba(34, 197, 94, 0.2)' }}>
                <span style={{ fontSize: '0.68rem', color: '#22c55e', fontWeight: 800, textTransform: 'uppercase' }}>⚽ Artilheiro</span>
                <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#fff', display: 'block' }}>
                  {summaryPreview.topScorer ? `${summaryPreview.topScorer.name} (${summaryPreview.topScorer.count} gols)` : '—'}
                </span>
              </div>

              <div style={{ padding: '8px', backgroundColor: 'rgba(59, 130, 246, 0.08)', borderRadius: '8px', border: '1px solid rgba(59, 130, 246, 0.2)' }}>
                <span style={{ fontSize: '0.68rem', color: '#3b82f6', fontWeight: 800, textTransform: 'uppercase' }}>👟 Assistências</span>
                <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#fff', display: 'block' }}>
                  {summaryPreview.topAssist ? `${summaryPreview.topAssist.name} (${summaryPreview.topAssist.count})` : '—'}
                </span>
              </div>

              <div style={{ padding: '8px', backgroundColor: 'rgba(168, 85, 247, 0.08)', borderRadius: '8px', border: '1px solid rgba(168, 85, 247, 0.2)' }}>
                <span style={{ fontSize: '0.68rem', color: '#a855f7', fontWeight: 800, textTransform: 'uppercase' }}>⭐ Líder Pontos</span>
                <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#fff', display: 'block' }}>
                  {summaryPreview.topPoints ? `${summaryPreview.topPoints.name} (${summaryPreview.topPoints.count} pts)` : '—'}
                </span>
              </div>

              <div style={{ padding: '8px', backgroundColor: 'rgba(239, 68, 68, 0.08)', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                <span style={{ fontSize: '0.68rem', color: '#ef4444', fontWeight: 800, textTransform: 'uppercase' }}>🧻 Ralabosta</span>
                <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#fff', display: 'block' }}>
                  {summaryPreview.ralabostaPlayer ? `${summaryPreview.ralabostaPlayer.name} (${summaryPreview.ralabostaPlayer.count})` : '—'}
                </span>
              </div>
            </div>

            {/* Totais Gerais */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-around',
              padding: '10px',
              backgroundColor: 'rgba(0, 229, 255, 0.06)',
              borderRadius: '10px',
              border: '1px solid rgba(0, 229, 255, 0.2)',
              textAlign: 'center'
            }}>
              <div>
                <span style={{ fontSize: '1.1rem', fontWeight: 900, color: '#00e5ff', display: 'block' }}>{summaryPreview.totalMatches}</span>
                <span style={{ fontSize: '0.65rem', color: '#94a3b8', textTransform: 'uppercase' }}>Partidas</span>
              </div>
              <div>
                <span style={{ fontSize: '1.1rem', fontWeight: 900, color: '#22c55e', display: 'block' }}>{summaryPreview.totalGoals}</span>
                <span style={{ fontSize: '0.65rem', color: '#94a3b8', textTransform: 'uppercase' }}>Gols</span>
              </div>
              <div>
                <span style={{ fontSize: '1.1rem', fontWeight: 900, color: '#3b82f6', display: 'block' }}>{summaryPreview.totalAssists}</span>
                <span style={{ fontSize: '0.65rem', color: '#94a3b8', textTransform: 'uppercase' }}>Assistências</span>
              </div>
            </div>

            <div style={{
              padding: '10px 12px',
              borderRadius: '8px',
              backgroundColor: 'rgba(245, 158, 11, 0.1)',
              border: '1px solid rgba(245, 158, 11, 0.3)',
              color: '#fbbf24',
              fontSize: '0.74rem',
              lineHeight: 1.35
            }}>
              🛡️ <strong>Garantia de Preservação:</strong> Esta finalização não apaga partidas, não zera estatísticas e não altera valores financeiros. O histórico permanece disponível permanentemente para consulta.
            </div>

            <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
              <button
                type="button"
                onClick={() => setFinalizeModalSeason(null)}
                disabled={finalizingSeason}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.1)',
                  backgroundColor: 'rgba(255,255,255,0.05)',
                  color: '#fff',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleConfirmFinalize}
                disabled={finalizingSeason}
                style={{
                  flex: 2,
                  padding: '12px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #00e5ff, #0088cc)',
                  color: '#000',
                  fontSize: '0.85rem',
                  fontWeight: 900,
                  cursor: finalizingSeason ? 'not-allowed' : 'pointer',
                  opacity: finalizingSeason ? 0.7 : 1,
                  boxShadow: '0 0 20px rgba(0, 229, 255, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                {finalizingSeason ? <Loader2 size={16} className="spinner" /> : <Lock size={16} />}
                {finalizingSeason ? 'Finalizando...' : 'Confirmar Encerramento'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: RELATÓRIO OFICIAL DE ENCERRAMENTO ── */}
      {reportModalSeason && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.85)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 9999, backdropFilter: 'blur(6px)', padding: '16px'
        }} onClick={() => setReportModalSeason(null)}>
          <div onClick={(e) => e.stopPropagation()} style={{
            backgroundColor: '#0c1b33', border: '1.5px solid #00e5ff',
            borderRadius: '20px', padding: '24px', width: 'min(520px, 100%)',
            maxHeight: '90vh', overflowY: 'auto',
            display: 'flex', flexDirection: 'column', gap: '16px',
            boxShadow: '0 0 40px rgba(0, 229, 255, 0.25)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FileText size={24} color="#00e5ff" />
                <div>
                  <h3 style={{ color: '#fff', fontSize: '1.15rem', fontWeight: 900, margin: 0 }}>
                    Relatório Oficial — Temporada {reportModalSeason.year}
                  </h3>
                  <span style={{ fontSize: '0.75rem', color: '#00e5ff', fontWeight: 700 }}>
                    Documento de Homologação Esportiva RDA
                  </span>
                </div>
              </div>
              <button
                onClick={() => setReportModalSeason(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Metadados de Auditoria */}
            <div style={{
              padding: '10px 14px',
              backgroundColor: 'rgba(0, 229, 255, 0.08)',
              borderRadius: '10px',
              border: '1px solid rgba(0, 229, 255, 0.2)',
              fontSize: '0.78rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#94a3b8' }}>Status Administrativo:</span>
                <span style={{ color: '#00e5ff', fontWeight: 800 }}>HOMOLOGADA (FINALIZADA)</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#94a3b8' }}>Versão do Relatório:</span>
                <span style={{ color: '#fff', fontWeight: 700 }}>Versão {reportModalSeason.summary_report?.version || 1}.0</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#94a3b8' }}>Data/Hora de Encerramento:</span>
                <span style={{ color: '#fff', fontWeight: 600 }}>
                  {reportModalSeason.closed_at ? new Date(reportModalSeason.closed_at).toLocaleString('pt-BR') : 'Data Oficial'}
                </span>
              </div>
              {reportModalSeason.closed_by_name && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#94a3b8' }}>Homologado por:</span>
                  <span style={{ color: '#fff', fontWeight: 600 }}>{reportModalSeason.closed_by_name}</span>
                </div>
              )}
            </div>

            {/* Premiações Oficiais */}
            {(() => {
              const report = reportModalSeason.summary_report || calculateSeasonSummary(reportModalSeason.year, allMatchesData);
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <span style={{ fontSize: '0.78rem', color: '#00e5ff', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Quadro Oficial de Honra
                  </span>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, 1fr)',
                    gap: '8px'
                  }}>
                    <div style={{ padding: '8px', backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                      <span style={{ fontSize: '0.68rem', color: '#fbbf24', fontWeight: 800 }}>🏆 Campeão da Temporada</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#fff', display: 'block' }}>
                        {report.championPlayer ? `${report.championPlayer.name} (${report.championPlayer.count}x)` : '—'}
                      </span>
                    </div>

                    <div style={{ padding: '8px', backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                      <span style={{ fontSize: '0.68rem', color: '#9ca3af', fontWeight: 800 }}>🥈 Vice-Campeão</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#fff', display: 'block' }}>
                        {report.vicePlayer ? `${report.vicePlayer.name} (${report.vicePlayer.count}x)` : '—'}
                      </span>
                    </div>

                    <div style={{ padding: '8px', backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                      <span style={{ fontSize: '0.68rem', color: '#22c55e', fontWeight: 800 }}>⚽ Artilheiro Oficial</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#fff', display: 'block' }}>
                        {report.topScorer ? `${report.topScorer.name} (${report.topScorer.count} gols)` : '—'}
                      </span>
                    </div>

                    <div style={{ padding: '8px', backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                      <span style={{ fontSize: '0.68rem', color: '#3b82f6', fontWeight: 800 }}>👟 Líder de Assistências</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#fff', display: 'block' }}>
                        {report.topAssist ? `${report.topAssist.name} (${report.topAssist.count} ass.)` : '—'}
                      </span>
                    </div>

                    <div style={{ padding: '8px', backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                      <span style={{ fontSize: '0.68rem', color: '#a855f7', fontWeight: 800 }}>⭐ Campeão por Pontos</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#fff', display: 'block' }}>
                        {report.topPoints ? `${report.topPoints.name} (${report.topPoints.count} pts)` : '—'}
                      </span>
                    </div>

                    <div style={{ padding: '8px', backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                      <span style={{ fontSize: '0.68rem', color: '#ef4444', fontWeight: 800 }}>🧻 Ralabosta</span>
                      <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#fff', display: 'block' }}>
                        {report.ralabostaPlayer ? `${report.ralabostaPlayer.name} (${report.ralabostaPlayer.count}x)` : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Histórico de Auditoria e Versões */}
            {auditLogs.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>
                  Histórico de Versões e Correções
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '120px', overflowY: 'auto' }}>
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '6px',
                        backgroundColor: 'rgba(255,255,255,0.02)',
                        border: '1px solid rgba(255,255,255,0.05)',
                        fontSize: '0.7rem',
                        display: 'flex',
                        justifyContent: 'space-between'
                      }}
                    >
                      <span style={{ color: '#00e5ff', fontWeight: 700 }}>Versão {log.version} ({log.action})</span>
                      <span style={{ color: '#9ca3af' }}>{new Date(log.created_at).toLocaleDateString('pt-BR')} por {log.performed_by_name || 'Admin'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setReportModalSeason(null)}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '10px',
                border: 'none',
                background: 'linear-gradient(135deg, #00e5ff, #0088cc)',
                color: '#000',
                fontSize: '0.85rem',
                fontWeight: 900,
                cursor: 'pointer',
                marginTop: '4px'
              }}
            >
              Fechar Relatório
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
