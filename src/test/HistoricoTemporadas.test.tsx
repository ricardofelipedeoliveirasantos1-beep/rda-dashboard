import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import HistoricoTemporadas from '../components/HistoricoTemporadas';
import * as seasonService from '../services/seasonService';

describe('RDA — Tela de Histórico de Temporadas e Virada de Ano', () => {
  const mockSeasonsList: seasonService.PublicSeasonItem[] = [
    {
      id: '2027',
      year: '2027',
      status: 'in_progress',
      start_date: '2027-01-01',
      end_date: null
    },
    {
      id: '2026',
      year: '2026',
      status: 'finalized',
      start_date: '2026-01-01',
      end_date: '2026-12-31'
    }
  ];

  const mockRanking2026: seasonService.SeasonRankingPlayer[] = [
    {
      player_id: 'p1',
      player_name: 'Artilheiro Rei',
      player_photo: 'https://example.com/p1.jpg',
      games: 40,
      goals: 45,
      assists: 15,
      champion: 18,
      vice: 8,
      ralabosta: 2,
      points: 45 + 15 + (18 * 3) + (8 * 1) // 122
    },
    {
      player_id: 'p2',
      player_name: 'Garçom Mágico',
      player_photo: null,
      games: 38,
      goals: 12,
      assists: 35,
      champion: 14,
      vice: 10,
      ralabosta: 1,
      points: 12 + 35 + (14 * 3) + (10 * 1) // 99
    },
    {
      player_id: 'p3',
      player_name: 'Zagueiro Campeão',
      player_photo: null,
      games: 35,
      goals: 5,
      assists: 8,
      champion: 20,
      vice: 5,
      ralabosta: 3,
      points: 5 + 8 + (20 * 3) + (5 * 1) // 78
    },
    {
      player_id: 'p4',
      player_name: 'Lanterna Sofredor',
      player_photo: null,
      games: 30,
      goals: 2,
      assists: 1,
      champion: 1,
      vice: 4,
      ralabosta: 15,
      points: 2 + 1 + (1 * 3) + (4 * 1) // 10
    }
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(seasonService, 'fetchPublicSeasonsList').mockResolvedValue(mockSeasonsList);
    vi.spyOn(seasonService, 'fetchSeasonRankingRPC').mockImplementation(async (year: string) => {
      if (year === '2026') return mockRanking2026;
      return [];
    });
  });

  it('1. Renderiza a tela com o seletor de ano alimentado por v_public_seasons', async () => {
    render(
      <HistoricoTemporadas
        userRole="admin"
        can={() => true}
        selectedSeason="2026"
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/Histórico & Temporadas/i)).toBeInTheDocument();
    });

    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select).toBeInTheDocument();
    expect(select.options.length).toBe(2);
    expect(select.options[0].value).toBe('2027');
    expect(select.options[1].value).toBe('2026');
  });

  it('2. Exibe o badge de status correto para temporada finalizada e em andamento', async () => {
    render(
      <HistoricoTemporadas
        userRole="admin"
        can={() => true}
        selectedSeason="2026"
      />
    );

    await waitFor(() => {
      expect(screen.getByText('FINALIZADA')).toBeInTheDocument();
    });

    // Troca para 2027
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: '2027' } });

    await waitFor(() => {
      expect(screen.getByText('EM ANDAMENTO')).toBeInTheDocument();
    });
  });

  it('3. Exibe os 4 cards de destaque do ano (Artilheiro, Assistências, Maior Campeão e Ralabosta)', async () => {
    render(
      <HistoricoTemporadas
        userRole="admin"
        can={() => true}
        selectedSeason="2026"
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Artilheiro do Ano')).toBeInTheDocument();
      expect(screen.getByText('Líder de Assistências')).toBeInTheDocument();
      expect(screen.getByText('Maior Campeão')).toBeInTheDocument();
      expect(screen.getByText('Ralabosta do Ano')).toBeInTheDocument();
    });

    // Valida nomes nos cards
    expect(screen.getAllByText('Artilheiro Rei').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Garçom Mágico').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Zagueiro Campeão').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Lanterna Sofredor').length).toBeGreaterThanOrEqual(1);
  });

  it('4. Exibe a tabela completa com foto, jogos, gols, assistências, títulos, vices, ralabosta e pontos', async () => {
    render(
      <HistoricoTemporadas
        userRole="admin"
        can={() => true}
        selectedSeason="2026"
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Classificação Oficial da Temporada 2026')).toBeInTheDocument();
    });

    // Verifica colunas da tabela
    expect(screen.getByText('Jogador')).toBeInTheDocument();
    expect(screen.getByText('Jogos')).toBeInTheDocument();
    expect(screen.getByText('Gols')).toBeInTheDocument();
    expect(screen.getByText('Assist.')).toBeInTheDocument();
    expect(screen.getByText('Títulos')).toBeInTheDocument();
    expect(screen.getByText('Vices')).toBeInTheDocument();
    expect(screen.getByText('Ralabosta')).toBeInTheDocument();
    expect(screen.getByText('Pontos')).toBeInTheDocument();

    // Pontos do 1º colocado: 122
    expect(screen.getByText('122')).toBeInTheDocument();
  });

  it('5. Usuário Admin visualiza botão "+ Nova Temporada" e consegue abrir modal para criar 2027', async () => {
    const createSpy = vi.spyOn(seasonService, 'createNewSeasonRPC').mockResolvedValue({ success: true });

    render(
      <HistoricoTemporadas
        userRole="admin"
        can={() => true}
        selectedSeason="2026"
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Nova Temporada')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Nova Temporada'));

    await waitFor(() => {
      expect(screen.getByText('Iniciar Nova Temporada')).toBeInTheDocument();
    });

    const createButton = screen.getByRole('button', { name: /Criar Temporada/i });
    fireEvent.click(createButton);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith('2027', expect.anything(), undefined);
    });
  });

  it('6. Usuário Admin visualiza modal e consegue finalizar temporada chamando rpc_finalize_season', async () => {
    const finalizeSpy = vi.spyOn(seasonService, 'finalizeSeasonRPC').mockResolvedValue({ success: true });

    render(
      <HistoricoTemporadas
        userRole="admin"
        can={() => true}
        selectedSeason="2027" // 2027 está in_progress
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Finalizar Temporada')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Finalizar Temporada'));

    await waitFor(() => {
      expect(screen.getByText('Finalizar Temporada 2027')).toBeInTheDocument();
    });

    const confirmButton = screen.getByRole('button', { name: /Confirmar Encerramento/i });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(finalizeSpy).toHaveBeenCalledWith('2027', expect.stringContaining('Encerramento oficial'));
    });
  });

  it('7. Visitante não visualiza botões administrativos de criar ou finalizar temporada', async () => {
    render(
      <HistoricoTemporadas
        userRole="visitor"
        can={() => false}
        selectedSeason="2026"
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/Histórico & Temporadas/i)).toBeInTheDocument();
    });

    expect(screen.queryByText('Nova Temporada')).not.toBeInTheDocument();
    expect(screen.queryByText('Finalizar Temporada')).not.toBeInTheDocument();
    expect(screen.queryByText('Reabrir Temporada')).not.toBeInTheDocument();
  });

  it('8. Permite alternar entre a visão de "Temporadas" e "Partidas Finalizadas"', async () => {
    render(
      <HistoricoTemporadas
        userRole="admin"
        can={() => true}
        selectedSeason="2026"
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Partidas Finalizadas')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Partidas Finalizadas'));

    await waitFor(() => {
      expect(screen.getByText(/Histórico de partidas finalizadas/i)).toBeInTheDocument();
    });
  });

  it('9. Clicar em um jogador da tabela abre o modal com suas estatísticas detalhadas no ano', async () => {
    render(
      <HistoricoTemporadas
        userRole="admin"
        can={() => true}
        selectedSeason="2026"
      />
    );

    await waitFor(() => {
      expect(screen.getAllByText('Artilheiro Rei').length).toBeGreaterThanOrEqual(1);
    });

    const playerItems = screen.getAllByText('Artilheiro Rei');
    fireEvent.click(playerItems[playerItems.length - 1]); // Clica na linha da tabela

    await waitFor(() => {
      expect(screen.getByText('Pontuação Total Oficial')).toBeInTheDocument();
      expect(screen.getByText('122 pts')).toBeInTheDocument();
    });

    // Fechar modal
    fireEvent.click(screen.getByRole('button', { name: /Fechar/i }));
    await waitFor(() => {
      expect(screen.queryByText('Pontuação Total Oficial')).not.toBeInTheDocument();
    });
  });
});
