import React, { useState } from 'react';
import { ChevronDown, ChevronUp, User, Trophy } from 'lucide-react';

export interface PlayerStatValues {
  goals: number;
  assists: number;
  yellow: number;
  blue: number;
  red: number;
}

export type StatFieldKey = keyof PlayerStatValues;

interface PlayerStatsAccordionRowProps {
  playerId: string;
  playerName: string;
  photoUrl?: string | null;
  position?: string | null;
  shirtNumber?: number | null;
  isDiarista?: boolean;
  isChampion?: boolean;
  isRalabosta?: boolean;
  stats: PlayerStatValues;
  isExpanded: boolean;
  onToggleExpand: () => void;
  canEdit: boolean;
  disabled?: boolean;
  onUpdateStat: (field: StatFieldKey, delta: number) => void;
  diaristaSlot?: React.ReactNode;
}

interface StatDef {
  key: StatFieldKey;
  icon: string;
  ariaLabel: string;
  accentColor: string;
  badgeBg: string;
  badgeBorder: string;
}

const ALL_STATS: StatDef[] = [
  {
    key: 'goals',
    icon: '⚽',
    ariaLabel: 'Gols',
    accentColor: '#ffffff',
    badgeBg: 'rgba(255, 255, 255, 0.1)',
    badgeBorder: 'rgba(255, 255, 255, 0.22)',
  },
  {
    key: 'assists',
    icon: '👟',
    ariaLabel: 'Assistências',
    accentColor: '#818cf8',
    badgeBg: 'rgba(129, 140, 248, 0.16)',
    badgeBorder: 'rgba(129, 140, 248, 0.35)',
  },
  {
    key: 'yellow',
    icon: '🟨',
    ariaLabel: 'Cartão Amarelo',
    accentColor: '#facc15',
    badgeBg: 'rgba(250, 204, 21, 0.14)',
    badgeBorder: 'rgba(250, 204, 21, 0.35)',
  },
  {
    key: 'blue',
    icon: '🟦',
    ariaLabel: 'Cartão Azul',
    accentColor: '#38bdf8',
    badgeBg: 'rgba(56, 189, 248, 0.14)',
    badgeBorder: 'rgba(56, 189, 248, 0.35)',
  },
  {
    key: 'red',
    icon: '🟥',
    ariaLabel: 'Cartão Vermelho',
    accentColor: '#f87171',
    badgeBg: 'rgba(248, 113, 113, 0.14)',
    badgeBorder: 'rgba(248, 113, 113, 0.35)',
  },
];

export const PlayerStatsAccordionRow: React.FC<PlayerStatsAccordionRowProps> = ({
  playerId,
  playerName,
  photoUrl,
  position,
  shirtNumber,
  isDiarista = false,
  isChampion = false,
  isRalabosta = false,
  stats,
  isExpanded,
  onToggleExpand,
  canEdit,
  disabled = false,
  onUpdateStat,
  diaristaSlot,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const safeName = (playerName || '').trim() || 'Jogador';
  const showPhoto = Boolean(photoUrl && photoUrl.trim()) && !imgFailed;
  const activeSummaryStats = isDiarista ? [] : ALL_STATS.filter((s) => (stats[s.key] || 0) > 0);
  const isExpandable = !isDiarista || Boolean(diaristaSlot);

  const renderStatColumn = (col: StatDef) => {
    const value = stats[col.key] || 0;
    const isMinusDisabled = disabled || value <= 0;

    return (
      <div
        key={col.key}
        data-testid={`stat-block-${playerId}-${col.key}`}
        title={col.ariaLabel}
        style={{
          backgroundColor: 'rgba(4, 7, 13, 0.72)',
          border: value > 0 ? `1px solid ${col.badgeBorder}` : '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '10px',
          padding: '7px 4px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '6px',
          minWidth: 0,
          boxSizing: 'border-box',
        }}
      >
        {/* Topo: apenas ícone centralizado (sem rótulo de texto) */}
        <span
          aria-hidden="true"
          style={{
            fontSize: '1.05rem',
            lineHeight: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '20px',
          }}
        >
          {col.icon}
        </span>

        {canEdit ? (
          <>
            {/* Botão + (verde escuro arredondado) */}
            <button
              type="button"
              aria-label={`Aumentar ${col.ariaLabel} de ${safeName}`}
              data-testid={`stat-inc-${playerId}-${col.key}`}
              disabled={disabled}
              onClick={(e) => {
                e.stopPropagation();
                onUpdateStat(col.key, 1);
              }}
              style={{
                width: '100%',
                height: '34px',
                borderRadius: '8px',
                border: '1px solid rgba(0, 255, 102, 0.4)',
                backgroundColor: disabled ? 'rgba(22, 101, 52, 0.25)' : 'rgba(21, 128, 61, 0.42)',
                color: '#00FF66',
                fontSize: '1.1rem',
                fontWeight: 900,
                lineHeight: 1,
                cursor: disabled ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 0,
                touchAction: 'manipulation',
                boxSizing: 'border-box',
              }}
            >
              +
            </button>

            {/* Valor numérico centralizado em branco e negrito */}
            <span
              data-testid={`stat-val-${playerId}-${col.key}`}
              style={{
                fontSize: '1rem',
                fontWeight: 800,
                color: '#ffffff',
                lineHeight: 1.1,
                textAlign: 'center',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {value}
            </span>

            {/* Base: Botão - (escuro discreto, opaco quando valor = 0) */}
            <button
              type="button"
              aria-label={`Diminuir ${col.ariaLabel} de ${safeName}`}
              data-testid={`stat-dec-${playerId}-${col.key}`}
              disabled={isMinusDisabled}
              onClick={(e) => {
                e.stopPropagation();
                onUpdateStat(col.key, -1);
              }}
              style={{
                width: '100%',
                height: '30px',
                borderRadius: '8px',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                backgroundColor: isMinusDisabled ? 'rgba(255, 255, 255, 0.03)' : 'rgba(255, 255, 255, 0.09)',
                color: isMinusDisabled ? 'rgba(148, 163, 184, 0.4)' : '#e2e8f0',
                opacity: isMinusDisabled ? 0.45 : 1,
                fontSize: '1.05rem',
                fontWeight: 900,
                lineHeight: 1,
                cursor: isMinusDisabled ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 0,
                touchAction: 'manipulation',
                boxSizing: 'border-box',
              }}
            >
              -
            </button>
          </>
        ) : (
          <span
            data-testid={`stat-val-${playerId}-${col.key}`}
            style={{
              width: '100%',
              textAlign: 'center',
              fontSize: '1rem',
              fontWeight: 800,
              color: value > 0 ? '#ffffff' : '#94a3b8',
              fontVariantNumeric: 'tabular-nums',
              padding: '6px 0',
            }}
          >
            {value}
          </span>
        )}
      </div>
    );
  };

  return (
    <div
      data-testid={`player-stats-card-${playerId}`}
      style={{
        backgroundColor: isExpanded ? 'rgba(10, 15, 26, 0.96)' : 'rgba(255, 255, 255, 0.025)',
        border: isExpanded
          ? '1px solid rgba(255, 215, 0, 0.35)'
          : '1px solid rgba(255, 255, 255, 0.06)',
        borderRadius: '12px',
        overflow: 'hidden',
        transition: 'border-color 0.2s ease, background-color 0.2s ease',
        width: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
      }}
    >
      {/* Cabeçalho compacto clicável (Estado Recolhido / Toggle) */}
      <button
        type="button"
        aria-expanded={isExpandable ? isExpanded : undefined}
        data-testid={`player-stats-toggle-${playerId}`}
        onClick={() => {
          if (isExpandable) onToggleExpand();
        }}
        style={{
          width: '100%',
          minHeight: '48px',
          padding: '9px 10px',
          background: 'transparent',
          border: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          cursor: isExpandable ? 'pointer' : 'default',
          textAlign: 'left',
          boxSizing: 'border-box',
          minWidth: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: '1 1 auto' }}>
          {/* Avatar circular */}
          {showPhoto ? (
            <img
              src={photoUrl!.trim()}
              alt={safeName}
              loading="lazy"
              decoding="async"
              onError={() => setImgFailed(true)}
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                objectFit: 'cover',
                flexShrink: 0,
                border: '1px solid rgba(255, 255, 255, 0.14)',
              }}
            />
          ) : (
            <div
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                backgroundColor: '#1e293b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                border: '1px solid rgba(255, 255, 255, 0.1)',
              }}
            >
              <User size={14} color="#94a3b8" />
            </div>
          )}

          {/* Badge branco do número da camisa */}
          {shirtNumber != null && Number.isFinite(shirtNumber) && shirtNumber > 0 && (
            <span
              style={{
                backgroundColor: '#ffffff',
                color: '#000000',
                fontSize: '0.72rem',
                fontWeight: 900,
                padding: '2px 5px',
                borderRadius: '5px',
                minWidth: '24px',
                textAlign: 'center',
                flexShrink: 0,
                lineHeight: 1.2,
              }}
            >
              {String(Math.trunc(shirtNumber)).padStart(2, '0')}
            </span>
          )}

          {/* Nome + (Diarista) + posição discreta */}
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: '1 1 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0 }}>
              <span
                style={{
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  color: '#f8fafc',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {safeName}
              </span>
              {isDiarista && (
                <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 500, flexShrink: 0 }}>
                  (Diarista)
                </span>
              )}
              {isChampion && !isDiarista && (
                <Trophy size={12} style={{ color: '#FFD700', flexShrink: 0 }} />
              )}
            </div>
            {position && (
              <span style={{ fontSize: '0.68rem', color: '#94a3b8', lineHeight: 1.2 }}>
                {position}
              </span>
            )}
          </div>
        </div>

        {/* Lado direito: Mini-badges de estatísticas ativas (>0) quando recolhido + Seta */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {!isExpanded && activeSummaryStats.length > 0 && (
            <div
              data-testid={`player-stats-summary-${playerId}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                flexWrap: 'wrap',
                justifyContent: 'flex-end',
                maxWidth: '132px',
              }}
            >
              {activeSummaryStats.map((s) => (
                <span
                  key={s.key}
                  title={`${s.ariaLabel}: ${stats[s.key]}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '2px',
                    padding: '2px 5px',
                    borderRadius: '6px',
                    backgroundColor: s.badgeBg,
                    border: `1px solid ${s.badgeBorder}`,
                    color: s.accentColor,
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    fontVariantNumeric: 'tabular-nums',
                    lineHeight: 1.1,
                  }}
                >
                  <span aria-hidden="true" style={{ fontSize: '0.68rem' }}>{s.icon}</span>
                  <span>{stats[s.key]}</span>
                </span>
              ))}
            </div>
          )}

          {isRalabosta && !isDiarista && (
            <span
              title="Ralabosta"
              style={{
                fontSize: '0.66rem',
                color: '#f59e0b',
                backgroundColor: 'rgba(245, 158, 11, 0.12)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                padding: '2px 5px',
                borderRadius: '6px',
                fontWeight: 800,
              }}
            >
              💩
            </span>
          )}

          {isExpandable && (
            <span
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '50%',
                backgroundColor: isExpanded ? 'rgba(255, 215, 0, 0.14)' : 'rgba(255, 255, 255, 0.04)',
                color: isExpanded ? '#FFD700' : '#94a3b8',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </span>
          )}
        </div>
      </button>

      {/* Gaveta Expandida: 5 colunas verticais na mesma linha (sem rótulos de texto) ou slot de Diarista */}
      {isExpandable && isExpanded && (
        <div
          data-testid={`player-stats-drawer-${playerId}`}
          style={{
            padding: '8px',
            borderTop: '1px solid rgba(255, 255, 255, 0.06)',
            backgroundColor: 'rgba(4, 7, 13, 0.45)',
            boxSizing: 'border-box',
            width: '100%',
            minWidth: 0,
          }}
        >
          {isDiarista ? (
            diaristaSlot
          ) : (
            <div
              data-testid={`player-stats-grid-${playerId}`}
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                gap: '6px',
                width: '100%',
                minWidth: 0,
                boxSizing: 'border-box',
              }}
            >
              {ALL_STATS.map((col) => renderStatColumn(col))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
