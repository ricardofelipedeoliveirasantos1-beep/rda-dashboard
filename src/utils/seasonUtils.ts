/**
 * Utilitário Centralizado de Gestão de Temporadas do RDA
 * 
 * Regras:
 * - Cada ano civil representa uma temporada independente.
 * - O ano da temporada é extraído de forma imutável da string ISO da data da partida (YYYY-MM-DD),
 *   evitando deslocamentos de fuso horário brasileiro (UTC-3).
 * - A virada de ano é automática: ao iniciar um novo ano, o ano corrente torna-se a temporada atual.
 * - Anos anteriores permanecem como histórico permanente para consulta sem alteração de dados.
 */

const STORAGE_KEY = 'rda_selected_season';
const EVENT_NAME = 'rda_season_changed';

/**
 * Extrai o ano de uma partida a partir da string da data de forma imune a fuso horário.
 * Ex: "2026-11-27" -> "2026", "2027-01-01" -> "2027"
 */
export function getMatchYear(matchDate: string | null | undefined): string {
  if (!matchDate) return '';
  const trimmed = String(matchDate).trim();
  // Se for formato YYYY-MM-DD ou ISO
  if (trimmed.length >= 4) {
    const year = trimmed.substring(0, 4);
    if (/^\d{4}$/.test(year)) {
      return year;
    }
  }
  return '';
}

/**
 * Retorna o ano civil atual como string (ex: "2026", "2027").
 */
export function getCurrentSeasonYear(): string {
  return new Date().getFullYear().toString();
}

/**
 * Obtém a temporada atualmente selecionada no dispositivo/navegador.
 * Se não houver preferência salva ou for inválida, retorna a temporada do ano atual.
 */
export function getSelectedSeason(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && /^\d{4}$/.test(saved)) {
      return saved;
    }
  } catch (err) {
    console.warn('Erro ao ler localStorage para temporada:', err);
  }
  return getCurrentSeasonYear();
}

/**
 * Salva a temporada selecionada e notifica todos os componentes ativos via CustomEvent.
 */
export function setSelectedSeason(year: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, year);
  } catch (err) {
    console.warn('Erro ao salvar temporada no localStorage:', err);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: year }));
  }
}

/**
 * Registra um listener para quando a temporada selecionada for alterada.
 */
export function onSeasonChange(callback: (year: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const custom = event as CustomEvent<string>;
    if (custom.detail) {
      callback(custom.detail);
    }
  };
  window.addEventListener(EVENT_NAME, handler);
  return () => window.removeEventListener(EVENT_NAME, handler);
}

export interface SeasonInfo {
  year: string;
  isCurrent: boolean;
  isHistorical: boolean;
  matchCount: number;
}

/**
 * Mapeia todas as temporadas disponíveis a partir do histórico de partidas e garante
 * que o ano atual sempre esteja presente na lista (mesmo que com 0 partidas).
 */
export function getAvailableSeasons(matches: any[], extraYears?: string[]): SeasonInfo[] {
  const currentYear = getCurrentSeasonYear();
  const yearCounts: Record<string, number> = {};

  (matches || []).forEach(m => {
    const y = getMatchYear(m.match_date);
    if (y) {
      yearCounts[y] = (yearCounts[y] || 0) + (m.status === 'finished' ? 1 : 0);
    }
  });

  // Garante que anos extras cadastrados (ex: novas temporadas criadas no Supabase) existam
  if (Array.isArray(extraYears)) {
    extraYears.forEach(y => {
      if (y && /^\d{4}$/.test(y) && yearCounts[y] === undefined) {
        yearCounts[y] = 0;
      }
    });
  }

  // Garante que o ano atual exista sempre
  if (yearCounts[currentYear] === undefined) {
    yearCounts[currentYear] = 0;
  }

  // Garante que 2026 exista sempre como marco histórico caso haja partidas
  if (yearCounts['2026'] === undefined) {
    yearCounts['2026'] = 0;
  }

  const sortedYears = Object.keys(yearCounts).sort((a, b) => Number(b) - Number(a));

  return sortedYears.map(year => ({
    year,
    isCurrent: year === currentYear,
    isHistorical: Number(year) < Number(currentYear),
    matchCount: yearCounts[year] || 0
  }));
}

/**
 * Filtra partidas pela temporada selecionada.
 */
export function filterMatchesBySeason(matches: any[], seasonYear: string): any[] {
  if (!seasonYear) return matches;
  return (matches || []).filter(m => getMatchYear(m.match_date) === seasonYear);
}
