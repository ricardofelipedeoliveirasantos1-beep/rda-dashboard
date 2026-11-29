import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getMatchYear,
  getCurrentSeasonYear,
  getSelectedSeason,
  setSelectedSeason,
  onSeasonChange,
  getAvailableSeasons,
  filterMatchesBySeason
} from '../utils/seasonUtils';

describe('seasonUtils — Gestão de Temporadas do RDA', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  describe('getMatchYear (Imunidade a deslocamento de fuso horário)', () => {
    it('deve extrair o ano 2026 corretamente para 31/12/2026', () => {
      expect(getMatchYear('2026-12-31')).toBe('2026');
    });

    it('deve extrair o ano 2027 corretamente para 01/01/2027 (virada de ano)', () => {
      expect(getMatchYear('2027-01-01')).toBe('2027');
    });

    it('deve extrair o ano 2027 corretamente para 31/12/2027', () => {
      expect(getMatchYear('2027-12-31')).toBe('2027');
    });

    it('deve extrair o ano 2028 corretamente para 01/01/2028', () => {
      expect(getMatchYear('2028-01-01')).toBe('2028');
    });

    it('deve retornar string vazia para datas nulas ou inválidas', () => {
      expect(getMatchYear(null)).toBe('');
      expect(getMatchYear(undefined)).toBe('');
      expect(getMatchYear('invalid')).toBe('');
    });
  });

  describe('getSelectedSeason & setSelectedSeason', () => {
    it('deve retornar o ano atual por padrão se nada estiver salvo', () => {
      const currentYear = new Date().getFullYear().toString();
      expect(getSelectedSeason()).toBe(currentYear);
    });

    it('deve persistir e recuperar a temporada selecionada no localStorage', () => {
      setSelectedSeason('2026');
      expect(getSelectedSeason()).toBe('2026');
      expect(localStorage.getItem('rda_selected_season')).toBe('2026');

      setSelectedSeason('2027');
      expect(getSelectedSeason()).toBe('2027');
    });

    it('deve disparar evento customizado ao alterar a temporada', () => {
      const listener = vi.fn();
      const unsubscribe = onSeasonChange(listener);

      setSelectedSeason('2026');
      expect(listener).toHaveBeenCalledWith('2026');

      unsubscribe();
    });
  });

  describe('filterMatchesBySeason', () => {
    const mockMatches = [
      { id: '1', match_date: '2026-11-20', status: 'finished' },
      { id: '2', match_date: '2026-12-31', status: 'finished' },
      { id: '3', match_date: '2027-01-01', status: 'finished' },
      { id: '4', match_date: '2027-02-15', status: 'finished' },
    ];

    it('deve filtrar somente partidas de 2026', () => {
      const res2026 = filterMatchesBySeason(mockMatches, '2026');
      expect(res2026).toHaveLength(2);
      expect(res2026.map(m => m.id)).toEqual(['1', '2']);
    });

    it('deve filtrar somente partidas de 2027', () => {
      const res2027 = filterMatchesBySeason(mockMatches, '2027');
      expect(res2027).toHaveLength(2);
      expect(res2027.map(m => m.id)).toEqual(['3', '4']);
    });

    it('deve retornar array vazio se o ano não possuir partidas', () => {
      const res2025 = filterMatchesBySeason(mockMatches, '2025');
      expect(res2025).toHaveLength(0);
    });
  });

  describe('getAvailableSeasons', () => {
    it('deve retornar anos únicos ordenados decrescente e incluir ano atual e 2026', () => {
      const mockMatches = [
        { match_date: '2026-08-15', status: 'finished' },
        { match_date: '2026-09-20', status: 'finished' },
      ];

      const seasons = getAvailableSeasons(mockMatches);
      const years = seasons.map(s => s.year);

      expect(years).toContain('2026');
      const currentYear = getCurrentSeasonYear();
      expect(years).toContain(currentYear);

      const s2026 = seasons.find(s => s.year === '2026');
      expect(s2026?.matchCount).toBe(2);
    });
  });
});
