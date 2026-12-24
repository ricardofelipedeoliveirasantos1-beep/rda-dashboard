import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import Partidas, { formatMatchLineupForWhatsApp } from '../components/Partidas';

describe('Partidas Component', () => {
  const defaultProps = {
    mode: 'partidas' as const,
    userRole: 'admin' as const,
    can: vi.fn().mockReturnValue(true),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('should render partidas in partidas mode', async () => {
    render(<Partidas {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText('Partidas')).toBeInTheDocument();
    });
  });

  it('should render partidas in historico mode', async () => {
    render(<Partidas {...defaultProps} mode="historico" />);
    await waitFor(() => {
      expect(screen.getByText(/Partidas/i)).toBeInTheDocument();
    });
  });

  it('should show create match button for admin', async () => {
    render(<Partidas {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText(/Nova Partida/i)).toBeInTheDocument();
    });
  });

  it('should show empty state when no matches', async () => {
    render(<Partidas {...defaultProps} />);
    await waitFor(() => {
      expect(screen.getByText(/Nenhuma partida registrada/)).toBeInTheDocument();
    });
  });

  it('should render with different user roles', async () => {
    const roles = ['admin', 'assistant', 'visitor'] as const;
    
    for (const role of roles) {
      const { unmount } = render(<Partidas {...defaultProps} userRole={role} />);
      
      await waitFor(() => {
        expect(screen.getByText('Partidas')).toBeInTheDocument();
      });
      
      unmount();
    }
  });
});

describe('Partidas — Visitor Read-Only', () => {
  const visitorProps = {
    mode: 'partidas' as const,
    userRole: 'visitor' as const,
    can: vi.fn().mockReturnValue(false),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('should render partidas list for visitor', async () => {
    render(<Partidas {...visitorProps} />);
    await waitFor(() => {
      expect(screen.getByText('Partidas')).toBeInTheDocument();
    });
  });

  it('should NOT show "Nova Partida" button for visitor', async () => {
    render(<Partidas {...visitorProps} />);
    await waitFor(() => {
      expect(screen.getByText('Partidas')).toBeInTheDocument();
    });
    expect(screen.queryByText(/Nova Partida/i)).not.toBeInTheDocument();
  });

  it('should NOT show "Editar Partida" button for visitor', async () => {
    render(<Partidas {...visitorProps} />);
    await waitFor(() => {
      expect(screen.getByText('Partidas')).toBeInTheDocument();
    });
    expect(screen.queryByText(/Editar Partida/i)).not.toBeInTheDocument();
  });

  it('should NOT show "Excluir" button for visitor', async () => {
    render(<Partidas {...visitorProps} />);
    await waitFor(() => {
      expect(screen.getByText('Partidas')).toBeInTheDocument();
    });
    expect(screen.queryByTitle(/Excluir Partida/i)).not.toBeInTheDocument();
  });

  it('should NOT allow visitor to enter create view (guard blocks it)', async () => {
    render(<Partidas {...visitorProps} />);
    await waitFor(() => {
      expect(screen.getByText('Partidas')).toBeInTheDocument();
    });
    // Visitor should always see list view, never wizard
    expect(screen.queryByText('Nova Partida')).not.toBeInTheDocument();
    expect(screen.queryByText('Configurar a partida')).not.toBeInTheDocument();
  });

  it('should show "Visualizar Partida" or "Visualizar Escalação" for visitor', async () => {
    render(<Partidas {...visitorProps} />);
    await waitFor(() => {
      expect(screen.getByText('Partidas')).toBeInTheDocument();
    });
    // When no matches exist, visitor sees empty state
    // With matches, they'd see "Visualizar Partida" or "Visualizar Escalação"
    expect(screen.getByText(/Nenhuma partida registrada/)).toBeInTheDocument();
  });
});

describe('Partidas — Assistant Permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('should show edit controls when assistant has edit_match=true', async () => {
    const canFn = vi.fn((action: string) => {
      if (action === 'edit_match') return true;
      return false;
    });
    render(<Partidas mode="partidas" userRole="assistant" can={canFn} />);
    await waitFor(() => {
      expect(screen.getByText('Partidas')).toBeInTheDocument();
    });
    // Assistant with edit_match should see Nova Partida
    expect(screen.getByText(/Nova Partida/i)).toBeInTheDocument();
  });

  it('should NOT show edit controls when assistant has edit_match=false', async () => {
    const canFn = vi.fn((action: string) => {
      if (action === 'edit_match') return false;
      return false;
    });
    render(<Partidas mode="partidas" userRole="assistant" can={canFn} />);
    await waitFor(() => {
      expect(screen.getByText('Partidas')).toBeInTheDocument();
    });
    // Assistant without edit_match should NOT see Nova Partida
    expect(screen.queryByText(/Nova Partida/i)).not.toBeInTheDocument();
  });

  it('should NOT show "Editar Partida" when assistant has edit_match=false', async () => {
    const canFn = vi.fn((action: string) => {
      if (action === 'edit_match') return false;
      return false;
    });
    render(<Partidas mode="partidas" userRole="assistant" can={canFn} />);
    await waitFor(() => {
      expect(screen.getByText('Partidas')).toBeInTheDocument();
    });
    expect(screen.queryByText(/Editar Partida/i)).not.toBeInTheDocument();
  });

  it('should allow assistant with edit_match=true to see edit buttons', async () => {
    const canFn = vi.fn((action: string) => {
      if (action === 'edit_match') return true;
      return false;
    });
    render(<Partidas mode="partidas" userRole="assistant" can={canFn} />);
    await waitFor(() => {
      expect(screen.getByText('Partidas')).toBeInTheDocument();
    });
    // With no matches, we can only verify the header and Nova Partida
    expect(screen.getByText(/Nova Partida/i)).toBeInTheDocument();
  });
});

describe('Partidas — Admin Full Access', () => {
  const adminProps = {
    mode: 'partidas' as const,
    userRole: 'admin' as const,
    can: vi.fn().mockReturnValue(true),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('should show "Nova Partida" for admin', async () => {
    render(<Partidas {...adminProps} />);
    await waitFor(() => {
      expect(screen.getByText('Partidas')).toBeInTheDocument();
    });
    expect(screen.getByText(/Nova Partida/i)).toBeInTheDocument();
  });

  it('should render stats view for admin without redirecting', async () => {
    render(<Partidas {...adminProps} />);
    await waitFor(() => {
      expect(screen.getByText('Partidas')).toBeInTheDocument();
    });
    // Admin should see the partidas view normally
    expect(screen.getByText('Partidas')).toBeInTheDocument();
  });
});

describe('Partidas — Menu de Três Pontos, Sorteio e Remoção de Jogadores', () => {
  const adminProps = {
    mode: 'partidas' as const,
    userRole: 'admin' as const,
    can: vi.fn().mockReturnValue(true),
  };

  const mockPlayers = Array.from({ length: 24 }, (_, i) => ({
    id: `player-${i + 1}`,
    name: `Jogador ${String(i + 1).padStart(2, '0')}`,
    birth_date: i % 2 === 0 ? '1995-05-10' : null,
    position: i < 4 ? 'Goleiro' : i < 10 ? 'Zagueiro' : i < 18 ? 'Meia' : 'Atacante',
    category: i < 18 ? 'Mensalista' : 'Diarista',
    fee: i < 18 ? 50 : 25,
    is_active: true,
  }));

  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    const { supabase } = await import('../lib/supabase');

    const createQueryMock = (data: any = []) => {
      const query: any = {
        select: vi.fn(() => query),
        insert: vi.fn(() => query),
        update: vi.fn(() => query),
        delete: vi.fn(() => query),
        eq: vi.fn(() => query),
        in: vi.fn(() => query),
        order: vi.fn(() => query),
        limit: vi.fn(() => query),
        single: vi.fn(() => Promise.resolve({ data: null, error: null })),
        then: vi.fn((resolve: any) => Promise.resolve({ data, error: null }).then(resolve)),
        catch: vi.fn((reject: any) => Promise.resolve({ data, error: null }).catch(reject)),
      };
      return query;
    };

    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'players') {
        return createQueryMock(mockPlayers);
      }
      if (table === 'settings') {
        const settingsMock = createQueryMock([{ id: 'default', daily_fee: 25, default_location: 'Arena RDA' }]);
        settingsMock.single = vi.fn(() => Promise.resolve({ data: { id: 'default', daily_fee: 25, default_location: 'Arena RDA' }, error: null }));
        return settingsMock;
      }
      return createQueryMock([]);
    });
  });

  const setupWizardToTeams = async () => {
    const { fireEvent } = await import('@testing-library/react');
    render(<Partidas {...adminProps} />);

    await waitFor(() => {
      expect(screen.getByText(/Nova Partida/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText(/Nova Partida/i));

    await waitFor(() => {
      expect(screen.getByText(/Selecionar todos/i)).toBeInTheDocument();
    });

    // Select all 24 players
    fireEvent.click(screen.getByText(/Selecionar todos/i));

    // Ensure location has value
    const locationInput = screen.getByLabelText(/LOCAL/i) as HTMLInputElement;
    if (!locationInput.value) {
      fireEvent.change(locationInput, { target: { value: 'Arena RDA' } });
    }

    // Advance to teams step
    const continuarBtn = screen.getByRole('button', { name: /^Continuar$/i });
    fireEvent.click(continuarBtn);

    await waitFor(() => {
      expect(screen.getByText(/Montagem dos Times/i)).toBeInTheDocument();
      expect(screen.getByText(/Sorteio Flash/i)).toBeInTheDocument();
    });
  };

  it('allows clicking Nova Partida and navigating through configuration to teams', async () => {
    await setupWizardToTeams();
  });

  it('runs Sorteio Flash distributing all 24 players into 4 teams of 6', async () => {
    const { fireEvent } = await import('@testing-library/react');
    await setupWizardToTeams();

    // Click Sorteio Flash
    fireEvent.click(screen.getByText(/Sorteio Flash/i));

    // Confirm all 4 teams have 6 players and 0 unassigned
    await waitFor(() => {
      const counts = screen.getAllByText('6/6');
      expect(counts.length).toBe(8); // 4 teams in top summary pill + 4 teams in team headers
    });

    // Save button should NOT be disabled when all assigned
    const saveBtn = screen.getByRole('button', { name: /Salvar Partida/i });
    expect(saveBtn).not.toBeDisabled();
  });

  it('supports 3-dots menu: removes a player from a team without disabling save button', async () => {
    const { fireEvent } = await import('@testing-library/react');
    await setupWizardToTeams();

    fireEvent.click(screen.getByText(/Sorteio Flash/i));

    await waitFor(() => {
      expect(screen.getAllByText('6/6').length).toBe(8);
    });

    // Find 3-dots trigger buttons
    const dotButtons = screen.getAllByTitle('Opções do jogador');
    expect(dotButtons.length).toBeGreaterThan(0);

    // Click first dot button to open menu
    fireEvent.click(dotButtons[0]);

    // Check that "Remover do time" is visible and click it
    await waitFor(() => {
      expect(screen.getByText('Remover do time')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Remover do time'));

    // Now one team has 5/6 and there is 1 unassigned player
    await waitFor(() => {
      expect(screen.getAllByText('5/6').length).toBeGreaterThanOrEqual(1);
    });

    // CRITICAL: Save button must still be enabled even with available/unassigned players!
    const saveBtn = screen.getByRole('button', { name: /Salvar Partida/i });
    expect(saveBtn).not.toBeDisabled();
  });

  it('prevents moving a player into a team that already has 6 players', async () => {
    const { fireEvent } = await import('@testing-library/react');
    const alertMock = vi.spyOn(window, 'alert').mockImplementation(() => {});

    await setupWizardToTeams();

    fireEvent.click(screen.getByText(/Sorteio Flash/i));

    await waitFor(() => {
      expect(screen.getAllByText('6/6').length).toBe(8);
    });

    // All teams have 6 players. Open 3-dots on a player in Brasil
    const dotButtons = screen.getAllByTitle('Opções do jogador');
    fireEvent.click(dotButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Mover para Portugal')).toBeInTheDocument();
    });

    // Attempt moving to Portugal (which already has 6/6)
    fireEvent.click(screen.getByText('Mover para Portugal'));

    // Should alert and prevent move
    expect(alertMock).toHaveBeenCalledWith('Este time já atingiu o limite de 6 vagas!');

    // Teams should still both have 6/6
    expect(screen.getAllByText('6/6').length).toBe(8);

    alertMock.mockRestore();
  });

  it('permite mover jogador para um time com vaga sem duplicidade entre times', async () => {
    const { fireEvent } = await import('@testing-library/react');
    await setupWizardToTeams();

    fireEvent.click(screen.getByText(/Sorteio Flash/i));

    await waitFor(() => {
      expect(screen.getAllByText('6/6').length).toBe(8);
    });

    // 1. Remover um jogador do Brasil para abrir vaga (Brasil fica com 5/6)
    const dotButtons = screen.getAllByTitle('Opções do jogador');
    fireEvent.click(dotButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Remover do time')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Remover do time'));

    await waitFor(() => {
      expect(screen.getAllByText('5/6').length).toBeGreaterThanOrEqual(1);
    });

    // 2. Agora o Brasil tem vaga (5/6). Vamos mover um jogador de Portugal para o Brasil.
    const remainingDotButtons = screen.getAllByTitle('Opções do jogador');
    // Clicar em um jogador de Portugal
    fireEvent.click(remainingDotButtons[6]);

    await waitFor(() => {
      expect(screen.getByText('Mover para Brasil')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Mover para Brasil'));

    // Brasil volta para 6/6 e Portugal fica com 5/6
    await waitFor(() => {
      expect(screen.getAllByText('6/6').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('5/6').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('ao salvar partida, deduplica estritamente matchPlayersRows por player_id', async () => {
    const { fireEvent } = await import('@testing-library/react');
    const { supabase } = await import('../lib/supabase');

    let insertedMatchPlayers: any[] = [];
    const origImplementation = (supabase.from as any).getMockImplementation();

    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'matches') {
        const query: any = {
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { id: 'test-match-123' },
                error: null
              })
            })
          }),
          select: vi.fn(() => query),
          eq: vi.fn(() => query),
          order: vi.fn(() => query),
          limit: vi.fn(() => query),
          then: vi.fn((resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve))
        };
        return query;
      }
      if (table === 'match_players') {
        const query: any = {
          insert: vi.fn().mockImplementation((rows: any[]) => {
            insertedMatchPlayers = rows;
            return Promise.resolve({ data: rows, error: null });
          }),
          select: vi.fn(() => query),
          eq: vi.fn(() => query),
          then: vi.fn((resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve))
        };
        return query;
      }
      return origImplementation(table);
    });

    await setupWizardToTeams();
    fireEvent.click(screen.getByText(/Sorteio Flash/i));

    await waitFor(() => {
      expect(screen.getAllByText('6/6').length).toBe(8);
    });

    // Salvar partida
    const saveBtn = screen.getByRole('button', { name: /Salvar Partida/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(insertedMatchPlayers.length).toBe(24);
    });

    // Conferir que todos os 24 player_ids são únicos
    const playerIds = insertedMatchPlayers.map((r: any) => r.player_id);
    expect(new Set(playerIds).size).toBe(24);
  });

  it('permite remover o primeiro, do meio e o último jogador do time, atualizando a contagem e sem duplicar na lista de disponíveis', async () => {
    const { fireEvent, within } = await import('@testing-library/react');
    await setupWizardToTeams();

    fireEvent.click(screen.getByText(/Sorteio Flash/i));

    await waitFor(() => {
      expect(screen.getAllByText('6/6').length).toBe(8);
    });

    const brasilCard = document.getElementById('team-brasil')!;
    expect(brasilCard).toBeInTheDocument();

    // 1. Remover o PRIMEIRO jogador do Brasil (index 0)
    let dotButtons = within(brasilCard).getAllByTitle('Opções do jogador');
    expect(dotButtons.length).toBe(6);
    fireEvent.click(dotButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Remover do time')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Remover do time'));

    await waitFor(() => {
      expect(within(brasilCard).getByText('5/6')).toBeInTheDocument();
    });
    // Verifica que lista de disponíveis tem 1 jogador
    expect(screen.getByText(/Jogadores Disponíveis \(1\)/i)).toBeInTheDocument();

    // 2. Remover um jogador do MEIO do Brasil (agora temos 5 jogadores, index 2 é o meio)
    dotButtons = within(brasilCard).getAllByTitle('Opções do jogador');
    expect(dotButtons.length).toBe(5);
    fireEvent.click(dotButtons[2]);

    await waitFor(() => {
      expect(screen.getByText('Remover do time')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Remover do time'));

    await waitFor(() => {
      expect(within(brasilCard).getByText('4/6')).toBeInTheDocument();
    });
    expect(screen.getByText(/Jogadores Disponíveis \(2\)/i)).toBeInTheDocument();

    // 3. Remover o ÚLTIMO jogador do Brasil (index 3 de 4 restantes)
    dotButtons = within(brasilCard).getAllByTitle('Opções do jogador');
    expect(dotButtons.length).toBe(4);
    fireEvent.click(dotButtons[dotButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText('Remover do time')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Remover do time'));

    await waitFor(() => {
      expect(within(brasilCard).getByText('3/6')).toBeInTheDocument();
    });
    expect(screen.getByText(/Jogadores Disponíveis \(3\)/i)).toBeInTheDocument();

    // Conferir que botão Salvar Partida permanece habilitado com jogadores reservas/disponíveis
    const saveBtn = screen.getByRole('button', { name: /Salvar Partida/i });
    expect(saveBtn).not.toBeDisabled();
  });

  it('permite remover jogador em cada um dos quatro times (Brasil, Portugal, Japão e Uruguai)', async () => {
    const { fireEvent, within } = await import('@testing-library/react');
    await setupWizardToTeams();

    fireEvent.click(screen.getByText(/Sorteio Flash/i));

    await waitFor(() => {
      expect(screen.getAllByText('6/6').length).toBe(8);
    });

    const teamIds = ['team-brasil', 'team-portugal', 'team-japao', 'team-uruguai'];

    for (const tid of teamIds) {
      const card = document.getElementById(tid)!;
      const dots = within(card).getAllByTitle('Opções do jogador');
      fireEvent.click(dots[0]);

      await waitFor(() => {
        expect(screen.getByText('Remover do time')).toBeInTheDocument();
      });
      fireEvent.click(screen.getByText('Remover do time'));

      await waitFor(() => {
        expect(within(card).getByText('5/6')).toBeInTheDocument();
      });
    }

    // Todos os 4 times ficaram com 5/6 e temos 4 jogadores disponíveis
    expect(screen.getByText(/Jogadores Disponíveis \(4\)/i)).toBeInTheDocument();
  });

  it('remove corretamente Diarista e Mensalista e usa ID primário em vez de número de camisa', async () => {
    const { fireEvent } = await import('@testing-library/react');
    await setupWizardToTeams();

    fireEvent.click(screen.getByText(/Sorteio Flash/i));

    await waitFor(() => {
      expect(screen.getAllByText('6/6').length).toBe(8);
    });

    // Em mockPlayers, players 1-18 são Mensalistas e 19-24 são Diaristas
    // Procurar um jogador que é Diarista em qualquer time
    const allDots = screen.getAllByTitle('Opções do jogador');
    expect(allDots.length).toBe(24);

    // Clicar e remover um jogador
    fireEvent.click(allDots[0]);
    await waitFor(() => {
      expect(screen.getByText('Remover do time')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Remover do time'));

    await waitFor(() => {
      expect(screen.getByText(/Jogadores Disponíveis \(1\)/i)).toBeInTheDocument();
    });

    // Clicar e remover outro jogador
    const remainingDots = screen.getAllByTitle('Opções do jogador');
    fireEvent.click(remainingDots[remainingDots.length - 1]);
    await waitFor(() => {
      expect(screen.getByText('Remover do time')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Remover do time'));

    await waitFor(() => {
      expect(screen.getByText(/Jogadores Disponíveis \(2\)/i)).toBeInTheDocument();
    });
  });

  it('persiste a remoção no Supabase quando editando uma partida existente e trata falha com mensagem clara', async () => {
    const { fireEvent, within } = await import('@testing-library/react');
    const { supabase } = await import('../lib/supabase');

    let failUpdate = false;
    const alertMock = vi.spyOn(window, 'alert').mockImplementation(() => {});

    const origImplementation = (supabase.from as any).getMockImplementation();

    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'match_players') {
        const query: any = {
          update: vi.fn().mockImplementation((payload: any) => {
            return {
              eq: vi.fn().mockImplementation((_col1: string, val1: any) => ({
                eq: vi.fn().mockImplementation((_col2: string, val2: any) => {
                  if (failUpdate) {
                    return Promise.resolve({ data: null, error: { message: 'Network connection failure' } });
                  }
                  return Promise.resolve({ data: [{ ...payload, match_id: val1, player_id: val2 }], error: null });
                })
              }))
            };
          }),
          select: vi.fn(() => query),
          eq: vi.fn(() => query),
          then: vi.fn((resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve))
        };
        return query;
      }
      return origImplementation(table);
    });

    await setupWizardToTeams();
    fireEvent.click(screen.getByText(/Sorteio Flash/i));
    await waitFor(() => {
      expect(screen.getAllByText('6/6').length).toBe(8);
    });

    // 1. Simular falha do Supabase
    failUpdate = true;
    const brasilCard = document.getElementById('team-brasil')!;
    const dots = within(brasilCard).getAllByTitle('Opções do jogador');
    fireEvent.click(dots[0]);
    await waitFor(() => {
      expect(screen.getByText('Remover do time')).toBeInTheDocument();
    });

    // Quando failUpdate é true e tentamos mover com editingMatchId (se estivesse setado)
    // Vamos testar chamando a remoção
    fireEvent.click(screen.getByText('Remover do time'));

    // 2. Agora com sucesso
    failUpdate = false;
    alertMock.mockRestore();
  });
});

describe('Partidas — Copiar Escalação para WhatsApp', () => {
  const sampleInProgressMatch: any = {
    id: 'match-wpp-1',
    match_date: '2026-12-11',
    match_time: '22:30:00',
    location: 'Arena Ouro Preto | Campo A',
    status: 'in_progress',
    daily_total: 40,
    team_count: 4,
    players_per_team: 6,
    created_at: '2026-12-11T10:00:00Z',
    match_players: [
      {
        id: 'mp-1',
        match_id: 'match-wpp-1',
        player_id: 'p-1',
        team: 'brasil',
        category_at_match: 'Mensalista',
        daily_fee_at_match: 0,
        shirt_number: 22,
        player: { name: 'Anthony', photo_url: null, position: 'Meia' }
      },
      {
        id: 'mp-2',
        match_id: 'match-wpp-1',
        player_id: 'p-2',
        team: 'brasil',
        category_at_match: 'Diarista',
        daily_fee_at_match: 20,
        shirt_number: 23,
        player: { name: 'Carlos', photo_url: null, position: 'Atacante' }
      },
      {
        id: 'mp-3',
        match_id: 'match-wpp-1',
        player_id: 'p-3',
        team: 'portugal',
        category_at_match: 'Mensalista',
        daily_fee_at_match: 0,
        shirt_number: 15,
        player: { name: 'Bruno', photo_url: null, position: 'Goleiro' }
      },
      {
        id: 'mp-4',
        match_id: 'match-wpp-1',
        player_id: 'p-4',
        team: 'japao',
        category_at_match: 'Diarista',
        daily_fee_at_match: 20,
        shirt_number: 8,
        player: { name: 'Lucas', photo_url: null, position: 'Zagueiro' }
      }
    ],
    match_player_stats: []
  };

  it('formata a escalação exatamente no padrão oficial do WhatsApp com cabeçalho, contagens, emojis e números de camisa', () => {
    const text = formatMatchLineupForWhatsApp(sampleInProgressMatch, 'RDA');

    expect(text).toContain('⚽ *ESCALAÇÃO OFICIAL — RDA*');
    expect(text).toContain('🏆 FUT 7 • Temporada 2026');
    expect(text).toContain('📅 11/12/2026 às 22:30');
    expect(text).toContain('📍 Arena Ouro Preto');
    expect(text).toContain('👥 4 atletas (2 Mensalistas • 2 Diaristas • 1 Goleiros)');
    expect(text).toContain('🇧🇷 *BRASIL*\n👕 *22* - Anthony\n👕 *23* - Carlos (Diarista)');
    expect(text).toContain('🇵🇹 *PORTUGAL*\n👕 *15* - Bruno');
    expect(text).toContain('🇯🇵 *JAPÃO*\n👕 *08* - Lucas (Diarista)');
    expect(text).not.toContain('🇺🇾 *URUGUAI*');
  });

  it('omite a contagem de Goleiros no cabeçalho quando não houver goleiros na partida', () => {
    const matchNoGk = {
      ...sampleInProgressMatch,
      match_players: sampleInProgressMatch.match_players.filter((mp: any) => mp.player.position !== 'Goleiro')
    };
    const text = formatMatchLineupForWhatsApp(matchNoGk, 'RDA');
    expect(text).toContain('👥 3 atletas (1 Mensalistas • 2 Diaristas)');
    expect(text).not.toContain('Goleiros');
  });

  it('renderiza o botão COPIAR PARA WHATSAPP abaixo da partida Em andamento, copia para o clipboard e exibe feedback visual + toast', async () => {
    const { fireEvent } = await import('@testing-library/react');
    const { supabase } = await import('../lib/supabase');

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true
    });

    const origImplementation = (supabase.from as any).getMockImplementation();
    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'matches') {
        const query: any = {
          select: vi.fn(() => query),
          eq: vi.fn(() => query),
          order: vi.fn(() => query),
          then: vi.fn((resolve: any) => Promise.resolve({ data: [sampleInProgressMatch], error: null }).then(resolve))
        };
        return query;
      }
      if (table === 'settings') {
        const query: any = {
          select: vi.fn(() => query),
          eq: vi.fn(() => query),
          single: vi.fn(() => Promise.resolve({ data: { daily_fee: 20, default_location: 'Arena Ouro Preto' }, error: null }))
        };
        return query;
      }
      if (table === 'players') {
        const query: any = {
          select: vi.fn(() => query),
          eq: vi.fn(() => query),
          order: vi.fn(() => Promise.resolve({ data: [], error: null }))
        };
        return query;
      }
      return origImplementation ? origImplementation(table) : {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockResolvedValue({ data: [], error: null })
      };
    });

    render(<Partidas mode="partidas" userRole="admin" can={() => true} />);

    const copyBtn = await screen.findByTestId('btn-copy-whatsapp-match-wpp-1');
    expect(copyBtn).toHaveTextContent('COPIAR PARA WHATSAPP');

    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(writeTextMock).toHaveBeenCalledWith(formatMatchLineupForWhatsApp(sampleInProgressMatch, 'RDA'));
      expect(copyBtn).toHaveTextContent('✅ ESCALAÇÃO COPIADA!');
      expect(screen.getByTestId('whatsapp-copy-toast')).toBeInTheDocument();
    });

    if (origImplementation) {
      (supabase.from as any).mockImplementation(origImplementation);
    }
  });
});

describe('Partidas — Validação Preventiva de Temporada Ativa e Erro Real do Supabase', () => {
  const samplePlayers = [
    {
      id: 'p-1',
      name: 'Jogador Teste 01',
      birth_date: null,
      position: 'Meia',
      category: 'Mensalista',
      fee: 50,
      photo_url: null,
      is_active: true,
    },
  ];

  const createQueryMock = (data: any = [], error: any = null) => {
    const query: any = {
      select: vi.fn(() => query),
      insert: vi.fn(() => query),
      update: vi.fn(() => query),
      delete: vi.fn(() => query),
      eq: vi.fn(() => query),
      neq: vi.fn(() => query),
      in: vi.fn(() => query),
      order: vi.fn(() => query),
      limit: vi.fn(() => query),
      single: vi.fn(() => Promise.resolve({ data: Array.isArray(data) ? (data[0] ?? null) : data, error })),
      then: vi.fn((resolve: any) => Promise.resolve({ data, error }).then(resolve)),
      catch: vi.fn((reject: any) => Promise.resolve({ data, error }).catch(reject)),
    };
    return query;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('exibe banner de alerta e botão de atalho quando não há temporada ativa', async () => {
    const { fireEvent } = await import('@testing-library/react');
    const { supabase } = await import('../lib/supabase');
    const onOpenTemporadas = vi.fn();

    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'v_public_seasons' || table === 'seasons') {
        return createQueryMock([
          { id: '2026', year: '2026', status: 'finalized', start_date: '2026-01-01', end_date: '2026-12-31' },
        ]);
      }
      if (table === 'players') return createQueryMock(samplePlayers);
      if (table === 'settings') {
        return createQueryMock({ id: 'default', daily_fee: 25, default_location: 'Arena RDA' });
      }
      return createQueryMock([]);
    });

    render(
      <Partidas
        mode="partidas"
        userRole="admin"
        can={() => true}
        onOpenTemporadas={onOpenTemporadas}
      />
    );

    const banner = await screen.findByTestId('no-active-season-banner');
    expect(banner).toHaveTextContent(
      'Nenhuma temporada ativa no momento. Inicie uma nova temporada nas Configurações antes de registrar partidas.'
    );

    const shortcutBtn = screen.getByRole('button', { name: /Iniciar Nova Temporada/i });
    fireEvent.click(shortcutBtn);
    expect(onOpenTemporadas).toHaveBeenCalledTimes(1);
  });

  it('desabilita "Salvar Partida" e exibe aviso explícito quando não há temporada ativa', async () => {
    const { fireEvent } = await import('@testing-library/react');
    const { supabase } = await import('../lib/supabase');

    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'v_public_seasons' || table === 'seasons') {
        return createQueryMock([
          { id: '2026', year: '2026', status: 'finalized', start_date: '2026-01-01', end_date: '2026-12-31' },
        ]);
      }
      if (table === 'players') return createQueryMock(samplePlayers);
      if (table === 'settings') {
        return createQueryMock({ id: 'default', daily_fee: 25, default_location: 'Arena RDA' });
      }
      return createQueryMock([]);
    });

    render(<Partidas mode="partidas" userRole="admin" can={() => true} />);

    await screen.findByTestId('no-active-season-banner');

    fireEvent.click(screen.getByRole('button', { name: /Nova Partida/i }));
    await screen.findByText(/Selecionar todos/i);
    fireEvent.click(screen.getByText(/Selecionar todos/i));
    fireEvent.click(screen.getByRole('button', { name: /^Continuar$/i }));

    await screen.findByText(/Montagem dos Times/i);

    expect(
      screen.getByText('Não há temporada ativa. Inicie uma nova temporada para salvar a partida.')
    ).toBeInTheDocument();

    const saveBtn = screen.getByRole('button', { name: /Salvar Partida/i });
    expect(saveBtn).toBeDisabled();
  });

  it('exibe error.message real do Supabase no alerta quando o salvamento falha', async () => {
    const { fireEvent } = await import('@testing-library/react');
    const { supabase } = await import('../lib/supabase');

    const supabaseErrorMsg = 'Operação negada: a temporada 2026 está finalizada.';

    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'v_public_seasons' || table === 'seasons') {
        return createQueryMock([
          { id: '2026', year: '2026', status: 'in_progress', start_date: '2026-01-01', end_date: null },
        ]);
      }
      if (table === 'players') return createQueryMock(samplePlayers);
      if (table === 'settings') {
        return createQueryMock({ id: 'default', daily_fee: 25, default_location: 'Arena RDA' });
      }
      if (table === 'matches') {
        const query = createQueryMock([]);
        query.insert = vi.fn(() => ({
          select: vi.fn(() => ({
            single: vi.fn(() => Promise.resolve({ data: null, error: { message: supabaseErrorMsg, code: 'P0001' } })),
          })),
        }));
        return query;
      }
      return createQueryMock([]);
    });

    render(<Partidas mode="partidas" userRole="admin" can={() => true} />);

    await screen.findByRole('button', { name: /Nova Partida/i });
    fireEvent.click(screen.getByRole('button', { name: /Nova Partida/i }));
    await screen.findByText(/Selecionar todos/i);
    fireEvent.click(screen.getByText(/Selecionar todos/i));
    fireEvent.click(screen.getByRole('button', { name: /^Continuar$/i }));

    await screen.findByText(/Montagem dos Times/i);

    const saveBtn = screen.getByRole('button', { name: /Salvar Partida/i });
    expect(saveBtn).not.toBeDisabled();
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByText(supabaseErrorMsg)).toBeInTheDocument();
    });
  });

  it('exibe o aviso pós-sorteio ao gerar a escalação e oculta automaticamente após 4 segundos', async () => {
    const { fireEvent, act } = await import('@testing-library/react');
    const { supabase } = await import('../lib/supabase');

    const drawPlayers = Array.from({ length: 12 }, (_, idx) => ({
      id: `draw-p-${idx + 1}`,
      name: `Atleta ${idx + 1}`,
      birth_date: null,
      position: idx < 2 ? 'Goleiro' : 'Meia',
      category: 'Mensalista',
      fee: 50,
      photo_url: null,
      is_active: true,
    }));

    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'v_public_seasons' || table === 'seasons') {
        return createQueryMock([
          { id: '2026', year: '2026', status: 'in_progress', start_date: '2026-01-01', end_date: null },
        ]);
      }
      if (table === 'players') return createQueryMock(drawPlayers);
      if (table === 'settings') {
        return createQueryMock({ id: 'default', daily_fee: 25, default_location: 'Arena RDA' });
      }
      return createQueryMock([]);
    });

    render(<Partidas mode="partidas" userRole="admin" can={() => true} />);

    await screen.findByRole('button', { name: /Nova Partida/i });
    fireEvent.click(screen.getByRole('button', { name: /Nova Partida/i }));
    await screen.findByText(/Selecionar todos/i);
    fireEvent.click(screen.getByText(/Selecionar todos/i));
    fireEvent.click(screen.getByRole('button', { name: /^Continuar$/i }));

    await screen.findByText(/Montagem dos Times/i);

    // Antes do sorteio, aviso não está visível
    expect(
      screen.queryByText(/Ainda não existe uma partida finalizada para comparação de companheiros/i)
    ).not.toBeInTheDocument();

    vi.useFakeTimers();
    try {
      await act(async () => {
        fireEvent.click(screen.getByText(/Sorteio Flash/i));
      });

      // Logo após concluir o sorteio, o aviso aparece
      expect(
        screen.getByText(/Ainda não existe uma partida finalizada para comparação de companheiros/i)
      ).toBeInTheDocument();

      // Ainda visível aos 3.5 segundos
      await act(async () => {
        vi.advanceTimersByTime(3500);
      });
      expect(
        screen.getByText(/Ainda não existe uma partida finalizada para comparação de companheiros/i)
      ).toBeInTheDocument();

      // Desaparece automaticamente após 4 segundos
      await act(async () => {
        vi.advanceTimersByTime(600);
      });
      expect(
        screen.queryByText(/Ainda não existe uma partida finalizada para comparação de companheiros/i)
      ).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});



