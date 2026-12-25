import React, { useMemo, useState } from 'react';
import type { AdaptedPlayerRole } from '../services/sorteioService';

export interface CampinhoPlayer {
  id: string;
  name?: string | null;
  position?: string | null;
  category?: 'Mensalista' | 'Diarista';
  photo_url?: string | null;
  shirt_number?: number | null;
}

interface CampinhoTaticoProps {
  teamName: string;
  players: CampinhoPlayer[];
  adaptedPlayers?: AdaptedPlayerRole[];
}

type TacticalLine = 'GK' | 'DEF' | 'MID' | 'FWD';
type PositionSigla = 'GOL' | 'ZAG' | 'MEI' | 'ATA';

export interface PositionedPlayer {
  player: CampinhoPlayer;
  safeName: string;
  line: TacticalLine;
  sigla: PositionSigla;
  remanejadoLabel: string | null;
  xPercent: number;
  yPercent: number;
}

const MAX_PLAYERS_PER_ROW = 3;

const POSITION_STYLES: Record<
  PositionSigla,
  { border: string; glow: string; badgeBg: string; textColor: string }
> = {
  ATA: {
    border: '#22d3ee', // Ciano
    glow: '0 0 12px rgba(34, 211, 238, 0.7), 0 0 4px rgba(34, 211, 238, 0.9)',
    badgeBg: 'rgba(34, 211, 238, 0.16)',
    textColor: '#67e8f9',
  },
  MEI: {
    border: '#a855f7', // Roxo
    glow: '0 0 12px rgba(168, 85, 247, 0.7), 0 0 4px rgba(168, 85, 247, 0.9)',
    badgeBg: 'rgba(168, 85, 247, 0.18)',
    textColor: '#d8b4fe',
  },
  ZAG: {
    border: '#ef4444', // Vermelho
    glow: '0 0 12px rgba(239, 68, 68, 0.7), 0 0 4px rgba(239, 68, 68, 0.9)',
    badgeBg: 'rgba(239, 68, 68, 0.18)',
    textColor: '#fca5a5',
  },
  GOL: {
    border: '#FFD700', // Dourado / Amarelo
    glow: '0 0 12px rgba(255, 215, 0, 0.75), 0 0 4px rgba(255, 215, 0, 0.95)',
    badgeBg: 'rgba(255, 215, 0, 0.18)',
    textColor: '#fde047',
  },
};

function mapPositionToSigla(position: string | null | undefined): PositionSigla {
  const normalized = (position || '').trim().toLowerCase();
  if (normalized === 'goleiro' || normalized === 'gol') return 'GOL';
  if (normalized === 'atacante' || normalized === 'ata' || normalized === 'pivô' || normalized === 'pivo') {
    return 'ATA';
  }
  if (normalized === 'zagueiro' || normalized === 'zag' || normalized === 'lateral' || normalized === 'fixo') {
    return 'ZAG';
  }
  return 'MEI';
}

function mapSiglaToLine(sigla: PositionSigla): TacticalLine {
  if (sigla === 'GOL') return 'GK';
  if (sigla === 'ZAG') return 'DEF';
  if (sigla === 'ATA') return 'FWD';
  return 'MID';
}

function getHorizontalPositions(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [50];
  if (count === 2) return [30, 70];
  if (count === 3) return [18, 50, 82];
  const step = 76 / (count - 1);
  return Array.from({ length: count }, (_, idx) => Math.round(12 + idx * step));
}

function getSafePlayerName(name: string | null | undefined): string {
  const trimmed = (name || '').trim();
  return trimmed.length > 0 ? trimmed : 'Jogador';
}

function getPlayerInitials(name: string | null | undefined): string {
  const parts = getSafePlayerName(name).split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'JG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatShirtNumber(shirtNumber: number | null | undefined): string | null {
  if (typeof shirtNumber !== 'number' || !Number.isFinite(shirtNumber) || shirtNumber <= 0) {
    return null;
  }
  return String(Math.trunc(shirtNumber)).padStart(2, '0');
}

function chunkIntoRows<T>(items: T[], maxPerRow: number): T[][] {
  if (items.length <= maxPerRow) return items.length > 0 ? [items] : [];
  const rowCount = Math.ceil(items.length / maxPerRow);
  const baseSize = Math.floor(items.length / rowCount);
  const extra = items.length % rowCount;
  const rows: T[][] = [];
  let cursor = 0;
  for (let r = 0; r < rowCount; r++) {
    const size = baseSize + (r < extra ? 1 : 0);
    rows.push(items.slice(cursor, cursor + size));
    cursor += size;
  }
  return rows;
}

export function computePitchPositions(
  players: CampinhoPlayer[] | null | undefined,
  adaptedPlayers: AdaptedPlayerRole[] = []
): PositionedPlayer[] {
  if (!Array.isArray(players) || players.length === 0) return [];

  // Deduplicação defensiva por ID e filtro de itens nulos/inválidos
  const seenIds = new Set<string>();
  const validPlayers: CampinhoPlayer[] = [];
  for (const player of players) {
    if (!player || typeof player.id !== 'string' || !player.id.trim()) continue;
    if (seenIds.has(player.id)) continue;
    seenIds.add(player.id);
    validPlayers.push(player);
  }

  if (validPlayers.length === 0) return [];

  const adaptedMap = new Map<string, AdaptedPlayerRole>();
  if (Array.isArray(adaptedPlayers)) {
    adaptedPlayers.forEach((ap) => {
      if (ap && ap.playerId) adaptedMap.set(ap.playerId, ap);
    });
  }

  type LineEntry = {
    player: CampinhoPlayer;
    safeName: string;
    line: TacticalLine;
    sigla: PositionSigla;
    remanejadoLabel: string | null;
  };

  const lines: Record<TacticalLine, LineEntry[]> = {
    FWD: [],
    MID: [],
    DEF: [],
    GK: [],
  };

  validPlayers.forEach((player) => {
    const safeName = getSafePlayerName(player.name);
    const adapted = adaptedMap.get(player.id);
    if (adapted) {
      const origSigla = mapPositionToSigla(adapted.originalPosition);
      const effSigla = mapPositionToSigla(adapted.adaptedPosition);
      const line = mapSiglaToLine(effSigla);
      lines[line].push({
        player,
        safeName,
        line,
        sigla: effSigla,
        remanejadoLabel: origSigla !== effSigla ? `${origSigla}→${effSigla}` : null,
      });
    } else {
      const sigla = mapPositionToSigla(player.position);
      const line = mapSiglaToLine(sigla);
      lines[line].push({
        player,
        safeName,
        line,
        sigla,
        remanejadoLabel: null,
      });
    }
  });

  const hasGoalkeeper = lines.GK.length > 0;
  const lineOrder: TacticalLine[] = hasGoalkeeper ? ['FWD', 'MID', 'DEF', 'GK'] : ['FWD', 'MID', 'DEF'];

  // Se todas as linhas cabem em 1 fileira (<= 3 jogadores cada), preserva as coordenadas táticas ideais
  const needsSubRows = lineOrder.some((line) => lines[line].length > MAX_PLAYERS_PER_ROW);

  if (!needsSubRows) {
    // Regra para 6 jogadores de linha (sem goleiro): deixa a área do gol inferior limpa
    // e distribui apenas as 3 linhas de campo (Ataque, Meio-campo, Defesa).
    const lineYMap: Record<TacticalLine, number> = hasGoalkeeper
      ? { FWD: 14, MID: 39, DEF: 63, GK: 85 }
      : { FWD: 17, MID: 49, DEF: 78, GK: 88 };

    const positioned: PositionedPlayer[] = [];
    for (const line of lineOrder) {
      const group = lines[line];
      const xs = getHorizontalPositions(group.length);
      group.forEach((entry, idx) => {
        positioned.push({
          player: entry.player,
          safeName: entry.safeName,
          line: entry.line,
          sigla: entry.sigla,
          remanejadoLabel: entry.remanejadoLabel,
          xPercent: xs[idx],
          yPercent: lineYMap[line],
        });
      });
    }
    return positioned;
  }

  // Modo anti-sobreposição para cenários extremos (ex.: 6 atacantes ou 7+ jogadores):
  // quebra linhas lotadas em sub-fileiras de no máximo 3 atletas e distribui Y uniformemente.
  const rows: LineEntry[][] = [];
  for (const line of lineOrder) {
    const subRows = chunkIntoRows(lines[line], MAX_PLAYERS_PER_ROW);
    rows.push(...subRows);
  }

  const topY = 14;
  const bottomY = hasGoalkeeper ? 86 : 80; // Sem goleiro, mantém a pequena área inferior limpa
  const rowStep = rows.length > 1 ? (bottomY - topY) / (rows.length - 1) : 0;

  const positioned: PositionedPlayer[] = [];
  rows.forEach((row, rowIdx) => {
    const yPercent = rows.length === 1 ? 49 : Math.round(topY + rowIdx * rowStep);
    const xs = getHorizontalPositions(row.length);
    row.forEach((entry, colIdx) => {
      positioned.push({
        player: entry.player,
        safeName: entry.safeName,
        line: entry.line,
        sigla: entry.sigla,
        remanejadoLabel: entry.remanejadoLabel,
        xPercent: xs[colIdx],
        yPercent,
      });
    });
  });

  return positioned;
}

export const CampinhoTatico: React.FC<CampinhoTaticoProps> = ({
  teamName,
  players,
  adaptedPlayers = [],
}) => {
  const [failedPhotoKeys, setFailedPhotoKeys] = useState<Set<string>>(() => new Set());

  const positionedPlayers = useMemo(
    () => computePitchPositions(players, adaptedPlayers),
    [players, adaptedPlayers]
  );

  const hasGoalkeeper = useMemo(
    () => positionedPlayers.some((p) => p.line === 'GK'),
    [positionedPlayers]
  );

  const distinctRowCount = useMemo(() => {
    const ys = new Set(positionedPlayers.map((p) => p.yPercent));
    return ys.size;
  }, [positionedPlayers]);

  const pitchHeight = useMemo(() => {
    if (distinctRowCount >= 4) {
      return `${Math.max(368, distinctRowCount * 92)}px`;
    }
    return hasGoalkeeper ? '368px' : '328px';
  }, [distinctRowCount, hasGoalkeeper]);

  const markPhotoFailed = (photoKey: string) => {
    setFailedPhotoKeys((prev) => {
      if (prev.has(photoKey)) return prev;
      const next = new Set(prev);
      next.add(photoKey);
      return next;
    });
  };

  return (
    <div
      data-testid={`campinho-tatico-${teamName}`}
      data-has-goalkeeper={hasGoalkeeper ? 'true' : 'false'}
      style={{
        position: 'relative',
        width: '100%',
        minWidth: 0,
        height: pitchHeight,
        borderRadius: '16px',
        overflow: 'hidden',
        background: 'linear-gradient(180deg, #052014 0%, #08301e 50%, #052014 100%)',
        border: '1px solid rgba(0, 255, 102, 0.28)',
        boxShadow: 'inset 0 0 28px rgba(0, 0, 0, 0.55), 0 0 12px rgba(0, 255, 102, 0.08)',
        boxSizing: 'border-box',
      }}
    >
      {/* Gramado SVG vertical dark mode com faixas suaves e linhas verde neon */}
      <svg
        viewBox="0 0 300 380"
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
        }}
      >
        {/* Faixas sutis do gramado */}
        <rect x="0" y="0" width="300" height="47.5" fill="rgba(0, 255, 102, 0.025)" />
        <rect x="0" y="95" width="300" height="47.5" fill="rgba(0, 255, 102, 0.025)" />
        <rect x="0" y="190" width="300" height="47.5" fill="rgba(0, 255, 102, 0.025)" />
        <rect x="0" y="285" width="300" height="47.5" fill="rgba(0, 255, 102, 0.025)" />

        {/* Linhas do campo */}
        <g stroke="rgba(0, 255, 102, 0.32)" strokeWidth="1.5" fill="none">
          {/* Contorno externo */}
          <rect x="12" y="12" width="276" height="356" rx="6" />

          {/* Linha do meio-campo */}
          <line x1="12" y1="190" x2="288" y2="190" />

          {/* Círculo central e ponto central */}
          <circle cx="150" cy="190" r="38" />
          <circle cx="150" cy="190" r="2.5" fill="rgba(0, 255, 102, 0.45)" />

          {/* Grande área superior */}
          <rect x="66" y="12" width="168" height="58" />
          {/* Pequena área superior */}
          <rect x="108" y="12" width="84" height="22" />
          {/* Arco da grande área superior */}
          <path d="M 116 70 A 38 28 0 0 0 184 70" />

          {/* Grande área inferior */}
          <rect x="66" y="310" width="168" height="58" />
          {/* Pequena área inferior */}
          <rect x="108" y="346" width="84" height="22" />
          {/* Arco da grande área inferior */}
          <path d="M 116 310 A 38 28 0 0 1 184 310" />

          {/* Escanteios */}
          <path d="M 12 22 A 10 10 0 0 0 22 12" />
          <path d="M 278 12 A 10 10 0 0 0 288 22" />
          <path d="M 12 358 A 10 10 0 0 1 22 368" />
          <path d="M 278 368 A 10 10 0 0 1 288 358" />
        </g>
      </svg>

      {/* Estado vazio */}
      {positionedPlayers.length === 0 ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            textAlign: 'center',
            color: 'rgba(203, 213, 225, 0.72)',
            fontSize: '0.82rem',
            fontWeight: 600,
          }}
        >
          Nenhum jogador escalado
        </div>
      ) : (
        /* Jogadores posicionados dinamicamente */
        positionedPlayers.map(({ player, safeName, sigla, remanejadoLabel, xPercent, yPercent }) => {
          const posStyle = POSITION_STYLES[sigla];
          const isDiarista = player.category === 'Diarista';
          const shirtStr = formatShirtNumber(player.shirt_number);
          const trimmedPhoto = typeof player.photo_url === 'string' ? player.photo_url.trim() : '';
          const photoKey = `${player.id}::${trimmedPhoto}`;
          const showPhoto = Boolean(trimmedPhoto) && !failedPhotoKeys.has(photoKey);

          return (
            <div
              key={player.id}
              data-testid={`pitch-player-${player.id}`}
              data-position-sigla={sigla}
              style={{
                position: 'absolute',
                left: `${xPercent}%`,
                top: `${yPercent}%`,
                transform: 'translate(-50%, -50%)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: '92px',
                maxWidth: '30%',
                zIndex: 2,
                pointerEvents: 'auto',
              }}
            >
              {/* Avatar circular com borda neon por posição + badge da camisa */}
              <div style={{ position: 'relative', width: '44px', height: '44px', flexShrink: 0 }}>
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '50%',
                    border: `2.5px solid ${posStyle.border}`,
                    boxShadow: posStyle.glow,
                    overflow: 'hidden',
                    backgroundColor: '#0A0F1A',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {showPhoto ? (
                    <img
                      src={trimmedPhoto}
                      alt={safeName}
                      onError={() => markPhotoFailed(photoKey)}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                      }}
                    />
                  ) : (
                    <span
                      data-testid={`pitch-initials-${player.id}`}
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: 800,
                        color: '#e2e8f0',
                        letterSpacing: '0.4px',
                      }}
                    >
                      {getPlayerInitials(safeName)}
                    </span>
                  )}
                </div>

                {/* Mini-badge da camisa no canto inferior direito */}
                {shirtStr && (
                  <span
                    data-testid={`pitch-shirt-${player.id}`}
                    style={{
                      position: 'absolute',
                      right: '-5px',
                      bottom: '-3px',
                      minWidth: '20px',
                      height: '18px',
                      padding: '0 4px',
                      borderRadius: '9999px',
                      backgroundColor: '#04070D',
                      border: `1.5px solid ${posStyle.border}`,
                      color: '#ffffff',
                      fontSize: '0.62rem',
                      fontWeight: 900,
                      lineHeight: 1,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 2px 6px rgba(0, 0, 0, 0.85)',
                    }}
                  >
                    {shirtStr}
                  </span>
                )}
              </div>

              {/* Legenda compacta abaixo da foto: Nome + (Diarista) + Sigla */}
              <div
                style={{
                  marginTop: '5px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '2px',
                  width: '100%',
                  minWidth: 0,
                }}
              >
                <span
                  title={isDiarista ? `${safeName} (Diarista)` : safeName}
                  style={{
                    maxWidth: '100%',
                    padding: '1px 6px',
                    borderRadius: '6px',
                    backgroundColor: 'rgba(4, 7, 13, 0.78)',
                    color: '#ffffff',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    lineHeight: 1.25,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    textAlign: 'center',
                    boxSizing: 'border-box',
                  }}
                >
                  {safeName}
                  {isDiarista ? ' (Diarista)' : ''}
                </span>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <span
                    style={{
                      fontSize: '0.6rem',
                      fontWeight: 800,
                      letterSpacing: '0.4px',
                      color: posStyle.textColor,
                      backgroundColor: posStyle.badgeBg,
                      border: `1px solid ${posStyle.border}55`,
                      padding: '0 5px',
                      borderRadius: '4px',
                      lineHeight: 1.4,
                    }}
                  >
                    {sigla}
                  </span>

                  {remanejadoLabel && (
                    <span
                      data-testid={`pitch-remanejado-${player.id}`}
                      title={`Remanejado no sorteio: ${remanejadoLabel}`}
                      style={{
                        fontSize: '0.56rem',
                        fontWeight: 800,
                        color: '#FFD700',
                        backgroundColor: 'rgba(255, 215, 0, 0.14)',
                        border: '1px solid rgba(255, 215, 0, 0.4)',
                        padding: '0 4px',
                        borderRadius: '4px',
                        lineHeight: 1.4,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {remanejadoLabel}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};
