import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { CampinhoTatico, computePitchPositions, type CampinhoPlayer } from '../components/CampinhoTatico';
import Partidas from '../components/Partidas';

describe('CampinhoTatico — Posicionamento Tático e Visual', () => {
  const players231: CampinhoPlayer[] = [
    { id: 'p-1', name: 'Carlos Silva', position: 'Atacante', category: 'Mensalista', photo_url: 'https://cdn.test/carlos.jpg', shirt_number: 22 },
    { id: 'p-2', name: 'Pedro Souza', position: 'Meia', category: 'Mensalista', photo_url: null, shirt_number: 23 },
    { id: 'p-3', name: 'Lucas Lima', position: 'Meia', category: 'Diarista', photo_url: null, shirt_number: 25 },
    { id: 'p-4', name: 'Marcos Dias', position: 'Meia', category: 'Mensalista', photo_url: null, shirt_number: 26 },
    { id: 'p-5', name: 'Rafael Costa', position: 'Zagueiro', category: 'Mensalista', photo_url: null, shirt_number: 27 },
    { id: 'p-6', name: 'Bruno Alves', position: 'Zagueiro', category: 'Mensalista', photo_url: null, shirt_number: 28 },
  ];

  it('posiciona 6 jogadores de linha na formação 2-3-1 sem renderizar vaga de goleiro', () => {
    const slots = computePitchPositions(players231);
    expect(slots).toHaveLength(6);
    expect(slots.some((s) => s.sigla === 'GOL')).toBe(false);

    const fwd = slots.filter((s) => s.line === 'FWD');
    const mid = slots.filter((s) => s.line === 'MID');
    const def = slots.filter((s) => s.line === 'DEF');

    expect(fwd).toHaveLength(1);
    expect(fwd[0].xPercent).toBe(50);

    expect(mid).toHaveLength(3);
    expect(mid.map((m) => m.xPercent)).toEqual([18, 50, 82]);

    expect(def).toHaveLength(2);
    expect(def.map((d) => d.xPercent)).toEqual([30, 70]);

    render(<CampinhoTatico teamName="brasil" players={players231} />);
    const pitch = screen.getByTestId('campinho-tatico-brasil');
    expect(pitch).toHaveAttribute('data-has-goalkeeper', 'false');
    expect(screen.queryByText('GOL')).not.toBeInTheDocument();
  });

  it('renderiza foto de perfil, fallback de iniciais, badge de camisa, (Diarista) e tag de remanejamento', () => {
    render(
      <CampinhoTatico
        teamName="brasil"
        players={players231}
        adaptedPlayers={[
          {
            playerId: 'p-4',
            playerName: 'Marcos Dias',
            originalPosition: 'Meia',
            adaptedPosition: 'Zagueiro',
          },
        ]}
      />
    );

    // Foto real para p-1 e iniciais "PS" para p-2 sem foto
    expect(screen.getByAltText('Carlos Silva')).toHaveAttribute('src', 'https://cdn.test/carlos.jpg');
    expect(screen.getByText('PS')).toBeInTheDocument();

    // Mini-badge da camisa
    expect(screen.getByTestId('pitch-shirt-p-1')).toHaveTextContent('22');
    expect(screen.getByTestId('pitch-shirt-p-6')).toHaveTextContent('28');

    // Mantém (Diarista) na legenda
    expect(screen.getByText('Lucas Lima (Diarista)')).toBeInTheDocument();

    // Tag discreta de remanejamento (MEI→ZAG)
    expect(screen.getByTestId('pitch-remanejado-p-4')).toHaveTextContent('MEI→ZAG');
    expect(screen.getByTestId('pitch-player-p-4')).toHaveAttribute('data-position-sigla', 'ZAG');
  });

  it('adapta dinamicamente quando há goleiro escalado', () => {
    const withGk: CampinhoPlayer[] = [
      { id: 'gk-1', name: 'Dida', position: 'Goleiro', category: 'Mensalista', shirt_number: 1 },
      ...players231.slice(0, 5),
    ];

    render(<CampinhoTatico teamName="portugal" players={withGk} />);
    const pitch = screen.getByTestId('campinho-tatico-portugal');
    expect(pitch).toHaveAttribute('data-has-goalkeeper', 'true');
    expect(screen.getByTestId('pitch-player-gk-1')).toHaveAttribute('data-position-sigla', 'GOL');
    expect(screen.getByText('GOL')).toBeInTheDocument();
  });

  it('aciona fallback para iniciais quando a imagem da foto retorna erro 404 (onError)', () => {
    const playerWithBrokenImg: CampinhoPlayer[] = [
      { id: 'img-404', name: 'Ricardo Santos', position: 'Atacante', photo_url: 'https://cdn.test/404.jpg', shirt_number: 10 },
    ];

    render(<CampinhoTatico teamName="brasil" players={playerWithBrokenImg} />);
    const img = screen.getByAltText('Ricardo Santos');
    expect(img).toBeInTheDocument();

    fireEvent.error(img);

    expect(screen.queryByAltText('Ricardo Santos')).not.toBeInTheDocument();
    expect(screen.getByTestId('pitch-initials-img-404')).toHaveTextContent('RS');
  });

  it('suporta dados nulos/ausentes (sem nome, sem camisa, sem posição, nome longo) sem quebrar', () => {
    const weirdPlayers: CampinhoPlayer[] = [
      { id: 'n-1', name: null, position: null, shirt_number: null, photo_url: null },
      {
        id: 'n-2',
        name: 'Pedro Henrique de Alcântara Francisco Antônio João Carlos Xavier',
        position: undefined,
        shirt_number: Number.NaN,
        photo_url: '   ',
      },
      // ID duplicado proposital para validar deduplicação sem warning de key duplicada
      { id: 'n-1', name: 'Duplicado', position: 'Atacante', shirt_number: 9 },
    ];

    render(<CampinhoTatico teamName="japao" players={weirdPlayers} />);
    const pitch = screen.getByTestId('campinho-tatico-japao');
    expect(pitch.querySelectorAll('[data-testid^="pitch-player-"]').length).toBe(2);
    expect(screen.getByText('Jogador')).toBeInTheDocument();
    expect(screen.queryByTestId('pitch-shirt-n-1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pitch-shirt-n-2')).not.toBeInTheDocument();
  });

  it('lida com cenários extremos (0, 1, 7+ jogadores e 6 atacantes) sem sumir ninguém nem sobrepor coordenadas', () => {
    // 0 jogadores
    const { rerender } = render(<CampinhoTatico teamName="uruguai" players={[]} />);
    expect(screen.getByText('Nenhum jogador escalado')).toBeInTheDocument();

    // 1 jogador
    rerender(
      <CampinhoTatico
        teamName="uruguai"
        players={[{ id: 'solo', name: 'Único', position: 'Atacante', shirt_number: 9 }]}
      />
    );
    expect(screen.getByTestId('pitch-player-solo')).toBeInTheDocument();

    // 6 atacantes (mesma posição) -> deve dividir em 2 sub-fileiras de 3 sem sobreposição
    const sixStrikers: CampinhoPlayer[] = Array.from({ length: 6 }, (_, i) => ({
      id: `ata-${i + 1}`,
      name: `Atacante ${i + 1}`,
      position: 'Atacante',
      shirt_number: 10 + i,
    }));
    const strikerSlots = computePitchPositions(sixStrikers);
    expect(strikerSlots).toHaveLength(6);
    const uniqueCoords6 = new Set(strikerSlots.map((s) => `${s.xPercent},${s.yPercent}`));
    expect(uniqueCoords6.size).toBe(6);
    const strikerRows = new Set(strikerSlots.map((s) => s.yPercent));
    expect(strikerRows.size).toBe(2);

    // 8 jogadores (7+) -> todos visíveis e com coordenadas únicas
    const eightPlayers: CampinhoPlayer[] = Array.from({ length: 8 }, (_, i) => ({
      id: `p8-${i + 1}`,
      name: `Jogador ${i + 1}`,
      position: i === 0 ? 'Goleiro' : i < 5 ? 'Meia' : 'Atacante',
      shirt_number: i + 1,
    }));
    const slots8 = computePitchPositions(eightPlayers);
    expect(slots8).toHaveLength(8);
    const uniqueCoords8 = new Set(slots8.map((s) => `${s.xPercent},${s.yPercent}`));
    expect(uniqueCoords8.size).toBe(8);

    rerender(<CampinhoTatico teamName="uruguai" players={eightPlayers} />);
    const pitch = screen.getByTestId('campinho-tatico-uruguai');
    expect(pitch.querySelectorAll('[data-testid^="pitch-player-"]').length).toBe(8);
  });
});

describe('Partidas — Alternador Campinho / Lista sincronizado com Sorteio Flash e Limpar Times', () => {
  const mockPlayers = Array.from({ length: 24 }, (_, i) => ({
    id: `pl-${i + 1}`,
    name: `Atleta ${String(i + 1).padStart(2, '0')}`,
    birth_date: null,
    position: i < 4 ? 'Atacante' : i < 12 ? 'Zagueiro' : 'Meia',
    category: i < 18 ? 'Mensalista' : 'Diarista',
    fee: i < 18 ? 50 : 25,
    photo_url: null,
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
        neq: vi.fn(() => query),
        in: vi.fn(() => query),
        order: vi.fn(() => query),
        limit: vi.fn(() => query),
        single: vi.fn(() => Promise.resolve({ data: Array.isArray(data) ? (data[0] ?? null) : data, error: null })),
        then: vi.fn((resolve: any) => Promise.resolve({ data, error: null }).then(resolve)),
        catch: vi.fn((reject: any) => Promise.resolve({ data, error: null }).catch(reject)),
      };
      return query;
    };

    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'v_public_seasons' || table === 'seasons') {
        return createQueryMock([
          { id: '2026', year: '2026', status: 'in_progress', start_date: '2026-01-01', end_date: null },
        ]);
      }
      if (table === 'players') return createQueryMock(mockPlayers);
      if (table === 'settings') {
        return createQueryMock({ id: 'default', daily_fee: 25, default_location: 'Arena RDA' });
      }
      return createQueryMock([]);
    });
  });

  it('alterna entre Campinho e Lista exibindo uma visão por vez e sincroniza com Sorteio Flash e Limpar Times', async () => {
    render(<Partidas mode="partidas" userRole="admin" can={() => true} />);

    await screen.findByRole('button', { name: /Nova Partida/i });
    fireEvent.click(screen.getByRole('button', { name: /Nova Partida/i }));
    await screen.findByText(/Selecionar todos/i);
    fireEvent.click(screen.getByText(/Selecionar todos/i));
    fireEvent.click(screen.getByRole('button', { name: /^Continuar$/i }));

    await screen.findByText(/Montagem dos Times/i);

    // Ativa o modo Campinho no card Brasil antes do sorteio
    const campinhoTab = screen.getByTestId('toggle-campinho-brasil');
    const listaTab = screen.getByTestId('toggle-lista-brasil');
    fireEvent.click(campinhoTab);

    expect(campinhoTab).toHaveAttribute('aria-selected', 'true');
    expect(listaTab).toHaveAttribute('aria-selected', 'false');

    const brasilCard = document.getElementById('team-brasil')!;
    expect(within(brasilCard).getByTestId('campinho-tatico-brasil')).toBeInTheDocument();
    expect(within(brasilCard).queryByTitle('Opções do jogador')).not.toBeInTheDocument();

    // Executa Sorteio Flash: o Campinho deve popular imediatamente com 6 jogadores sem goleiro
    fireEvent.click(screen.getByText(/Sorteio Flash/i));
    await waitFor(() => {
      const pitch = within(brasilCard).getByTestId('campinho-tatico-brasil');
      expect(pitch.querySelectorAll('[data-testid^="pitch-player-"]').length).toBe(6);
      expect(pitch).toHaveAttribute('data-has-goalkeeper', 'false');
    });

    // Alterna para Lista: o Campinho desaparece e a lista exibe os 6 jogadores com menu 3 pontos
    fireEvent.click(listaTab);
    expect(within(brasilCard).queryByTestId('campinho-tatico-brasil')).not.toBeInTheDocument();
    expect(within(brasilCard).getAllByTitle('Opções do jogador')).toHaveLength(6);

    // Volta para Campinho e clica em Limpar Times: o Campinho limpa em tempo real
    fireEvent.click(campinhoTab);
    fireEvent.click(screen.getByText(/Limpar Times/i));

    await waitFor(() => {
      const pitch = within(brasilCard).getByTestId('campinho-tatico-brasil');
      expect(pitch.querySelectorAll('[data-testid^="pitch-player-"]').length).toBe(0);
      expect(within(pitch).getByText('Nenhum jogador escalado')).toBeInTheDocument();
    });
  });
});
