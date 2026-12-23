import React from 'react';
import { Users, Edit, User } from 'lucide-react';

/* ==========================================================================
   ILUSTRAÇÕES E ÍCONES SVG PERSONALIZADOS (ESTILO 3D & NEON GLOW)
   ========================================================================== */

// Ramo de louro dourado esquerdo
export const LaurelLeft = () => (
  <svg width="22" height="26" viewBox="0 0 24 30" fill="none" style={{ color: '#fbbf24', filter: 'drop-shadow(0 0 6px rgba(251, 191, 36, 0.6))' }}>
    <path d="M12 28C6 26 2 20 2 13C2 7 6 2 6 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    <path d="M12 28C10 21 6 15 3 11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
    <path d="M11 22C8 17 6 11 5 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
    <path d="M9 16C7 13 6 9 7 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
  </svg>
);

// Ramo de louro dourado direito
export const LaurelRight = () => (
  <svg width="22" height="26" viewBox="0 0 24 30" fill="none" style={{ color: '#fbbf24', filter: 'drop-shadow(0 0 6px rgba(251, 191, 36, 0.6))' }}>
    <path d="M12 28C18 26 22 20 22 13C22 7 18 2 18 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    <path d="M12 28C14 21 18 15 21 11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
    <path d="M13 22C16 17 18 11 19 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
    <path d="M15 16C17 13 18 9 17 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
  </svg>
);

// Ícone do cabeçalho de Resumo: Bar Chart estilizado azul com brilho
export const BlueChartIcon = () => (
  <div style={{
    width: '38px',
    height: '38px',
    borderRadius: '10px',
    background: 'linear-gradient(135deg, #0ea5e9 0%, #0369a1 100%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 0 14px rgba(14, 165, 233, 0.7)',
    border: '1px solid rgba(56, 189, 248, 0.6)',
    flexShrink: 0
  }}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <path d="M18 20V10M12 20V4M6 20V14" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  </div>
);

// Ícone do cabeçalho de Calendário Ciano Neon Fiel (para Resumo Mensal e Próxima Partida)
export const CyanCalendarNeonHeaderIcon: React.FC<{ size?: number }> = ({ size = 38 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 28 28"
    fill="none"
    style={{ filter: 'drop-shadow(0 0 10px rgba(0, 229, 255, 0.85))', flexShrink: 0 }}
    aria-hidden="true"
  >
    <rect x="3" y="6" width="22" height="19" rx="4" stroke="#00e5ff" strokeWidth="2.4" fill="none"/>
    <line x1="3" y1="12" x2="25" y2="12" stroke="#00e5ff" strokeWidth="2.2"/>
    <rect x="7.5" y="2" width="2.5" height="5.5" rx="1.2" fill="#00e5ff" />
    <rect x="18" y="2" width="2.5" height="5.5" rx="1.2" fill="#00e5ff" />
    <circle cx="8" cy="16" r="1.3" fill="#00e5ff"/>
    <circle cx="14" cy="16" r="1.3" fill="#00e5ff"/>
    <circle cx="20" cy="16" r="1.3" fill="#00e5ff"/>
    <circle cx="8" cy="20.5" r="1.3" fill="#00e5ff"/>
    <circle cx="14" cy="20.5" r="1.3" fill="#00e5ff"/>
    <circle cx="20" cy="20.5" r="1.3" fill="#00e5ff"/>
  </svg>
);

export const CyanCalendarIcon = () => <CyanCalendarNeonHeaderIcon size={38} />;

// Pilha isométrica de 3 moedas para os indicadores do Resumo Mensal
export const CoinsIsometricStack: React.FC<{
  topColor: string;
  edgeColor: string;
  strokeColor: string;
  glowColor: string;
}> = ({ topColor, edgeColor, strokeColor, glowColor }) => (
  <svg
    width="38"
    height="32"
    viewBox="0 0 38 32"
    fill="none"
    style={{ filter: `drop-shadow(0 0 8px ${glowColor})`, flexShrink: 0 }}
    aria-hidden="true"
  >
    {/* Moeda 1 (Base/inferior) */}
    <path d="M7 19.5 C7 17 14 15 22 15 C30 15 37 17 37 19.5 L37 23 C37 25.5 30 27.5 22 27.5 C14 27.5 7 25.5 7 23 Z" fill={edgeColor} />
    <ellipse cx="22" cy="19.5" rx="15" ry="4.5" fill={topColor} stroke={strokeColor} strokeWidth="0.8" />

    {/* Moeda 2 (Meio) */}
    <path d="M7 14 C7 11.5 14 9.5 22 9.5 C30 9.5 37 11.5 37 14 L37 17.5 C37 20 30 22 22 22 C14 22 7 20 7 17.5 Z" fill={edgeColor} />
    <ellipse cx="22" cy="14" rx="15" ry="4.5" fill={topColor} stroke={strokeColor} strokeWidth="0.8" />

    {/* Moeda 3 (Topo) */}
    <path d="M7 8.5 C7 6 14 4 22 4 C30 4 37 6 37 8.5 L37 12 C37 14.5 30 16.5 22 16.5 C14 16.5 7 14.5 7 12 Z" fill={edgeColor} />
    <ellipse cx="22" cy="8.5" rx="15" ry="4.5" fill={topColor} stroke={strokeColor} strokeWidth="0.8" />
  </svg>
);

// Bola de futebol 3D realista no canto superior direito com feixe de luz de estádio
export const SoccerBallCornerDecor = () => (
  <svg className="rda-header-soccer-ball-decor" viewBox="0 0 120 120" fill="none">
    <defs>
      {/* Feixe de luz azul de estádio */}
      <radialGradient id="stadiumGlow" cx="60%" cy="40%" r="55%">
        <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.75" />
        <stop offset="50%" stopColor="#0284c7" stopOpacity="0.3" />
        <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
      </radialGradient>
      {/* Esfera 3D da bola */}
      <radialGradient id="ballShading" cx="35%" cy="30%" r="65%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="60%" stopColor="#cbd5e1" />
        <stop offset="90%" stopColor="#475569" />
        <stop offset="100%" stopColor="#0f172a" />
      </radialGradient>
      <linearGradient id="patchGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#1e293b" />
        <stop offset="100%" stopColor="#020617" />
      </linearGradient>
    </defs>
    {/* Halo de luz de estádio */}
    <circle cx="80" cy="40" r="50" fill="url(#stadiumGlow)" />
    <path d="M0 45 Q 60 20 120 40" stroke="#00d2ff" strokeWidth="2" opacity="0.6" filter="blur(1px)"/>
    {/* Bola de futebol */}
    <g transform="translate(45, 0)">
      <circle cx="50" cy="50" r="40" fill="url(#ballShading)" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
      {/* Gomos pretos da bola */}
      <polygon points="50,32 62,41 57,55 43,55 38,41" fill="url(#patchGrad)" stroke="#64748b" strokeWidth="1"/>
      <polygon points="50,15 58,11 63,18 58,25 50,21" fill="url(#patchGrad)" stroke="#64748b" strokeWidth="1"/>
      <polygon points="76,30 84,36 80,48 71,46 68,36" fill="url(#patchGrad)" stroke="#64748b" strokeWidth="1"/>
      <polygon points="68,67 78,63 85,73 78,82 68,78" fill="url(#patchGrad)" stroke="#64748b" strokeWidth="1"/>
      <polygon points="32,67 42,78 35,88 24,82 24,70" fill="url(#patchGrad)" stroke="#64748b" strokeWidth="1"/>
      <polygon points="24,35 33,36 30,46 20,48 16,38" fill="url(#patchGrad)" stroke="#64748b" strokeWidth="1"/>
      {/* Linhas de costura */}
      <line x1="50" y1="32" x2="50" y2="21" stroke="#475569" strokeWidth="1.2"/>
      <line x1="62" y1="41" x2="68" y2="36" stroke="#475569" strokeWidth="1.2"/>
      <line x1="57" y1="55" x2="68" y2="67" stroke="#475569" strokeWidth="1.2"/>
      <line x1="43" y1="55" x2="32" y2="67" stroke="#475569" strokeWidth="1.2"/>
      <line x1="38" y1="41" x2="33" y2="36" stroke="#475569" strokeWidth="1.2"/>
      {/* Brilho esférico */}
      <ellipse cx="40" cy="30" rx="15" ry="8" fill="#ffffff" opacity="0.35" transform="rotate(-25 40 30)"/>
    </g>
  </svg>
);

// Pilhas de moedas douradas em 3D (para o cabeçalho Financeiro Geral)
export const GoldCoinsIcon = () => (
  <div style={{
    width: '42px',
    height: '42px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    filter: 'drop-shadow(0 0 10px rgba(245, 158, 11, 0.6))',
    flexShrink: 0
  }}>
    <svg width="38" height="38" viewBox="0 0 48 48" fill="none">
      <defs>
        <linearGradient id="coinGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="40%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#a16207" />
        </linearGradient>
        <linearGradient id="coinEdge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ca8a04" />
          <stop offset="100%" stopColor="#713f12" />
        </linearGradient>
      </defs>
      {/* Pilha 1 (trás) */}
      <ellipse cx="18" cy="36" rx="13" ry="5.5" fill="url(#coinEdge)" />
      <ellipse cx="18" cy="34" rx="13" ry="5.5" fill="url(#coinGold)" stroke="#fef08a" strokeWidth="0.8"/>
      <ellipse cx="18" cy="28" rx="13" ry="5.5" fill="url(#coinEdge)" />
      <ellipse cx="18" cy="26" rx="13" ry="5.5" fill="url(#coinGold)" stroke="#fef08a" strokeWidth="0.8"/>
      <ellipse cx="18" cy="20" rx="13" ry="5.5" fill="url(#coinEdge)" />
      <ellipse cx="18" cy="18" rx="13" ry="5.5" fill="url(#coinGold)" stroke="#fef08a" strokeWidth="0.8"/>
      
      {/* Pilha 2 (frente direita) */}
      <ellipse cx="32" cy="38" rx="12" ry="5" fill="url(#coinEdge)" />
      <ellipse cx="32" cy="36" rx="12" ry="5" fill="url(#coinGold)" stroke="#fef08a" strokeWidth="0.8"/>
      <ellipse cx="32" cy="31" rx="12" ry="5" fill="url(#coinEdge)" />
      <ellipse cx="32" cy="29" rx="12" ry="5" fill="url(#coinGold)" stroke="#fef08a" strokeWidth="0.8"/>
      <ellipse cx="32" cy="24" rx="12" ry="5" fill="url(#coinEdge)" />
      <ellipse cx="32" cy="22" rx="12" ry="5" fill="url(#coinGold)" stroke="#fef08a" strokeWidth="0.8"/>
    </svg>
  </div>
);

// Escudo dourado decorativo com louros e moedas (para o canto superior direito do Financeiro)
export const GoldShieldCornerDecor = () => (
  <svg className="rda-header-shield-decor" viewBox="0 0 100 100" fill="none">
    <defs>
      <radialGradient id="shieldBlueGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#00d2ff" stopOpacity="0.6" />
        <stop offset="100%" stopColor="#00d2ff" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="shieldGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="50%" stopColor="#eab308" />
        <stop offset="100%" stopColor="#854d0e" />
      </linearGradient>
    </defs>
    {/* Feixe azul inferior */}
    <circle cx="50" cy="50" r="45" fill="url(#shieldBlueGlow)" />
    {/* Ramo de louros dourados */}
    <path d="M22 65 C16 48 20 30 32 20" stroke="url(#shieldGold)" strokeWidth="3" strokeLinecap="round"/>
    <path d="M78 65 C84 48 80 30 68 20" stroke="url(#shieldGold)" strokeWidth="3" strokeLinecap="round"/>
    <path d="M20 54 C24 50 25 44 23 38" stroke="url(#shieldGold)" strokeWidth="2.5" strokeLinecap="round"/>
    <path d="M80 54 C76 50 75 44 77 38" stroke="url(#shieldGold)" strokeWidth="2.5" strokeLinecap="round"/>
    {/* Escudo */}
    <path d="M50 16 L72 26 C72 50 62 68 50 78 C38 68 28 50 28 26 Z"
          fill="#061226" stroke="url(#shieldGold)" strokeWidth="2.5" filter="drop-shadow(0 0 8px rgba(234, 179, 8, 0.6))"/>
    {/* Borda interna do escudo */}
    <path d="M50 22 L67 30 C67 48 58 63 50 71 C42 63 33 48 33 30 Z"
          fill="#081e3d" stroke="#fef08a" strokeWidth="1" opacity="0.7"/>
    {/* Moedas no centro do escudo */}
    <ellipse cx="50" cy="48" rx="8" ry="3.5" fill="#ca8a04" />
    <ellipse cx="50" cy="46" rx="8" ry="3.5" fill="#facc15" stroke="#fef08a" strokeWidth="0.8"/>
    <ellipse cx="50" cy="42" rx="8" ry="3.5" fill="#ca8a04" />
    <ellipse cx="50" cy="40" rx="8" ry="3.5" fill="#facc15" stroke="#fef08a" strokeWidth="0.8"/>
  </svg>
);

// Chuteira neon roxa (para Assistências)
export const PurpleCleatIcon = () => (
  <div style={{
    width: '42px',
    height: '42px',
    borderRadius: '12px',
    background: 'rgba(168, 85, 247, 0.15)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 0 14px rgba(168, 85, 247, 0.5)',
    border: '1.2px solid rgba(168, 85, 247, 0.5)',
    flexShrink: 0
  }}>
    <svg width="26" height="26" viewBox="0 0 32 32" fill="none">
      <path d="M6 14 C10 13 14 11 18 8 C20 7 24 10 26 14 C27 16 26 19 23 20 L8 22 C6 22 5 20 6 18 Z"
            fill="#a855f7" stroke="#e9d5ff" strokeWidth="1.5"/>
      {/* Travas da chuteira */}
      <rect x="8" y="22" width="2" height="3" rx="1" fill="#c084fc"/>
      <rect x="13" y="22" width="2" height="3" rx="1" fill="#c084fc"/>
      <rect x="18" y="21" width="2" height="3" rx="1" fill="#c084fc"/>
      <rect x="22" y="20" width="2" height="3" rx="1" fill="#c084fc"/>
      {/* Linhas de cadarço */}
      <path d="M14 12 L17 14 M12 14 L15 16 M10 16 L13 18" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round"/>
    </svg>
  </div>
);

// Bola verde neon (para Gols)
export const GreenBallIcon = () => (
  <div style={{
    width: '42px',
    height: '42px',
    borderRadius: '50%',
    background: 'radial-gradient(circle, #22c55e 0%, #15803d 100%)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 0 16px rgba(34, 197, 94, 0.7)',
    border: '1.5px solid #4ade80',
    flexShrink: 0
  }}>
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="#14532d" strokeWidth="1.5" />
      <polygon points="12,7 15,10 14,14 10,14 9,10" fill="#14532d" stroke="#4ade80" strokeWidth="1"/>
      <line x1="12" y1="7" x2="12" y2="2" stroke="#14532d" strokeWidth="1.2"/>
      <line x1="15" y1="10" x2="20" y2="9" stroke="#14532d" strokeWidth="1.2"/>
      <line x1="14" y1="14" x2="18" y2="18" stroke="#14532d" strokeWidth="1.2"/>
      <line x1="10" y1="14" x2="6" y2="18" stroke="#14532d" strokeWidth="1.2"/>
      <line x1="9" y1="10" x2="4" y2="9" stroke="#14532d" strokeWidth="1.2"/>
    </svg>
  </div>
);

// Moedas verdes em 3D para o Saldo Líquido Acumulado
export const GreenCoinsHighlightIcon = () => (
  <div style={{
    width: '46px',
    height: '46px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    filter: 'drop-shadow(0 0 12px rgba(34, 197, 94, 0.8))',
    flexShrink: 0
  }}>
    <svg width="42" height="42" viewBox="0 0 48 48" fill="none">
      <defs>
        <linearGradient id="coinGreen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#86efac" />
          <stop offset="50%" stopColor="#22c55e" />
          <stop offset="100%" stopColor="#14532d" />
        </linearGradient>
        <linearGradient id="coinGreenEdge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#16a34a" />
          <stop offset="100%" stopColor="#052e16" />
        </linearGradient>
      </defs>
      {/* Pilha 1 */}
      <ellipse cx="18" cy="36" rx="13" ry="5.5" fill="url(#coinGreenEdge)" />
      <ellipse cx="18" cy="34" rx="13" ry="5.5" fill="url(#coinGreen)" stroke="#bbf7d0" strokeWidth="0.9"/>
      <ellipse cx="18" cy="27" rx="13" ry="5.5" fill="url(#coinGreenEdge)" />
      <ellipse cx="18" cy="25" rx="13" ry="5.5" fill="url(#coinGreen)" stroke="#bbf7d0" strokeWidth="0.9"/>
      <ellipse cx="18" cy="18" rx="13" ry="5.5" fill="url(#coinGreenEdge)" />
      <ellipse cx="18" cy="16" rx="13" ry="5.5" fill="url(#coinGreen)" stroke="#bbf7d0" strokeWidth="0.9"/>
      
      {/* Pilha 2 */}
      <ellipse cx="32" cy="38" rx="12" ry="5" fill="url(#coinGreenEdge)" />
      <ellipse cx="32" cy="36" rx="12" ry="5" fill="url(#coinGreen)" stroke="#bbf7d0" strokeWidth="0.9"/>
      <ellipse cx="32" cy="29" rx="12" ry="5" fill="url(#coinGreenEdge)" />
      <ellipse cx="32" cy="27" rx="12" ry="5" fill="url(#coinGreen)" stroke="#bbf7d0" strokeWidth="0.9"/>
      <ellipse cx="32" cy="20" rx="12" ry="5" fill="url(#coinGreenEdge)" />
      <ellipse cx="32" cy="18" rx="12" ry="5" fill="url(#coinGreen)" stroke="#bbf7d0" strokeWidth="0.9"/>
    </svg>
  </div>
);

// Marcas d'água sutis nos fundos dos cards de métrica (Resumo da Temporada)
export const WatermarkUsers = () => (
  <svg
    width="88"
    height="88"
    viewBox="0 0 80 64"
    fill="currentColor"
    style={{
      position: 'absolute',
      right: '4px',
      top: '50%',
      transform: 'translateY(-50%)',
      width: '88px',
      height: '88px',
      opacity: 0.07,
      pointerEvents: 'none',
      zIndex: 0,
      color: '#93c5fd'
    }}
    aria-hidden="true"
  >
    <circle cx="22" cy="24" r="10" />
    <path d="M8 54 C8 40 14 36 22 36 C30 36 36 40 36 54 Z" />
    <circle cx="58" cy="24" r="10" />
    <path d="M44 54 C44 40 50 36 58 36 C66 36 72 40 72 54 Z" />
    <circle cx="40" cy="18" r="12" />
    <path d="M22 56 C22 39 30 34 40 34 C50 34 58 39 58 56 Z" />
  </svg>
);

export const WatermarkCalendar = () => (
  <svg
    width="88"
    height="88"
    viewBox="0 0 72 72"
    fill="none"
    style={{
      position: 'absolute',
      right: '4px',
      top: '50%',
      transform: 'translateY(-50%)',
      width: '88px',
      height: '88px',
      opacity: 0.07,
      pointerEvents: 'none',
      zIndex: 0,
      color: '#fde047'
    }}
    aria-hidden="true"
  >
    <rect x="18" y="6" width="6" height="12" rx="3" fill="currentColor" />
    <rect x="48" y="6" width="6" height="12" rx="3" fill="currentColor" />
    <rect x="8" y="12" width="56" height="52" rx="10" stroke="currentColor" strokeWidth="5" />
    <line x1="8" y1="26" x2="64" y2="26" stroke="currentColor" strokeWidth="5" />
    <rect x="17" y="34" width="7" height="6" rx="1.5" fill="currentColor" />
    <rect x="32.5" y="34" width="7" height="6" rx="1.5" fill="currentColor" />
    <rect x="48" y="34" width="7" height="6" rx="1.5" fill="currentColor" />
    <rect x="17" y="46" width="7" height="6" rx="1.5" fill="currentColor" />
    <rect x="32.5" y="46" width="7" height="6" rx="1.5" fill="currentColor" />
    <rect x="48" y="46" width="7" height="6" rx="1.5" fill="currentColor" />
  </svg>
);

export const WatermarkSoccerBall = () => (
  <svg
    width="88"
    height="88"
    viewBox="0 0 80 80"
    fill="none"
    stroke="currentColor"
    style={{
      position: 'absolute',
      right: '4px',
      top: '50%',
      transform: 'translateY(-50%)',
      width: '88px',
      height: '88px',
      opacity: 0.07,
      pointerEvents: 'none',
      zIndex: 0,
      color: '#6ee7b7'
    }}
    aria-hidden="true"
  >
    <circle cx="40" cy="40" r="34" strokeWidth="5" />
    <polygon points="40,26 52,35 47,48 33,48 28,35" fill="currentColor" strokeWidth="3" strokeLinejoin="round" />
    <line x1="40" y1="26" x2="40" y2="8" strokeWidth="4" />
    <line x1="52" y1="35" x2="68" y2="28" strokeWidth="4" />
    <line x1="47" y1="48" x2="59" y2="65" strokeWidth="4" />
    <line x1="33" y1="48" x2="21" y2="65" strokeWidth="4" />
    <line x1="28" y1="35" x2="12" y2="28" strokeWidth="4" />
    <path d="M26 12 L40 8 L54 12" strokeWidth="3.5" />
    <path d="M68 28 L73 42 L67 54" strokeWidth="3.5" />
    <path d="M59 65 L40 73 L21 65" strokeWidth="3.5" />
    <path d="M13 54 L7 42 L12 28" strokeWidth="3.5" />
  </svg>
);

export const WatermarkCleat = () => (
  <svg
    width="88"
    height="88"
    viewBox="0 0 90 70"
    fill="currentColor"
    style={{
      position: 'absolute',
      right: '4px',
      top: '50%',
      transform: 'translateY(-50%)',
      width: '88px',
      height: '88px',
      opacity: 0.07,
      pointerEvents: 'none',
      zIndex: 0,
      color: '#d8b4fe'
    }}
    aria-hidden="true"
  >
    <path d="M12 36 C18 35 28 32 38 24 C46 18 56 20 66 30 C74 38 72 44 64 47 L16 50 C10 50 8 45 12 36 Z" />
    <rect x="18" y="51" width="5" height="7" rx="1.5" />
    <rect x="30" y="51" width="5" height="7" rx="1.5" />
    <rect x="42" y="49" width="5" height="7" rx="1.5" />
    <rect x="54" y="47" width="5" height="7" rx="1.5" />
    <path d="M30 27 L37 32 M24 31 L31 36 M18 35 L25 40" stroke="#000" strokeWidth="2.5" strokeLinecap="round" opacity="0.4" />
  </svg>
);



/* ==========================================================================
   ÍCONES EXCLUSIVOS PARA RESUMO DA TEMPORADA E FINANCEIRO GERAL
   (100% FIÉIS À IMAGEM DE REFERÊNCIA OFICIAL)
   ========================================================================== */

export const BarChartSeasonIcon = () => (
  <svg width="34" height="34" viewBox="0 0 36 36" fill="none" style={{ filter: 'drop-shadow(0 0 10px rgba(0, 229, 255, 0.7))', flexShrink: 0 }}>
    <defs>
      <linearGradient id="barBlueSeason" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#0284c7" />
      </linearGradient>
      <linearGradient id="barYellowSeason" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="100%" stopColor="#eab308" />
      </linearGradient>
      <linearGradient id="barOrangeSeason" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fb923c" />
        <stop offset="100%" stopColor="#ea580c" />
      </linearGradient>
    </defs>
    <rect x="5" y="16" width="7" height="15" rx="3" fill="url(#barBlueSeason)" />
    <rect x="14.5" y="7" width="7" height="24" rx="3" fill="url(#barYellowSeason)" />
    <rect x="24" y="13" width="7" height="18" rx="3" fill="url(#barOrangeSeason)" />
  </svg>
);

export const PlayersGroupIcon = () => (
  <svg width="46" height="38" viewBox="0 0 48 38" fill="none" style={{ filter: 'drop-shadow(0 0 12px rgba(56, 189, 248, 0.85))' }}>
    <defs>
      <linearGradient id="playerCyanGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#67e8f9" />
        <stop offset="100%" stopColor="#06b6d4" />
      </linearGradient>
    </defs>
    <circle cx="13" cy="14" r="6" fill="#38bdf8" />
    <path d="M4 33 C4 26 8 22 13 22 C16.5 22 19.5 23.5 21 26" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" fill="#38bdf8" />
    <circle cx="35" cy="14" r="6" fill="#38bdf8" />
    <path d="M44 33 C44 26 40 22 35 22 C31.5 22 28.5 23.5 27 26" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" fill="#38bdf8" />
    <circle cx="24" cy="11" r="7.5" fill="url(#playerCyanGrad)" stroke="#a5f3fc" strokeWidth="0.8" />
    <path d="M12 33 C12 24 17 20 24 20 C31 20 36 24 36 33 Z" fill="url(#playerCyanGrad)" />
  </svg>
);

export const CalendarSeasonIcon = () => (
  <svg width="44" height="44" viewBox="0 0 40 40" fill="none" style={{ filter: 'drop-shadow(0 0 12px rgba(245, 158, 11, 0.75))' }}>
    <rect x="5" y="8" width="30" height="27" rx="6" fill="#f8fafc" stroke="#ffffff" strokeWidth="1" />
    <path d="M5 14 C5 10.6863 7.68629 8 11 8 H29 C32.3137 8 35 10.6863 35 14 V16 H5 V14 Z" fill="#ef4444" />
    <rect x="11" y="5" width="3" height="6" rx="1.5" fill="#fca5a5" stroke="#b91c1c" strokeWidth="0.8" />
    <rect x="26" y="5" width="3" height="6" rx="1.5" fill="#fca5a5" stroke="#b91c1c" strokeWidth="0.8" />
    <rect x="9" y="20" width="4" height="3" rx="1" fill="#94a3b8" />
    <rect x="15.5" y="20" width="4" height="3" rx="1" fill="#94a3b8" />
    <rect x="22" y="20" width="4" height="3" rx="1" fill="#94a3b8" />
    <rect x="28.5" y="20" width="4" height="3" rx="1" fill="#94a3b8" />
    <rect x="9" y="26" width="4" height="3" rx="1" fill="#94a3b8" />
    <rect x="15.5" y="26" width="4" height="3" rx="1" fill="#94a3b8" />
    <rect x="22" y="26" width="4" height="3" rx="1" fill="#94a3b8" />
    <rect x="28.5" y="26" width="4" height="3" rx="1" fill="#94a3b8" />
  </svg>
);

export const SoccerBallSeasonIcon = () => (
  <svg width="44" height="44" viewBox="0 0 44 44" fill="none" style={{ filter: 'drop-shadow(0 0 14px rgba(0, 230, 118, 0.75))' }}>
    <defs>
      <radialGradient id="seasonBallShade" cx="35%" cy="30%" r="65%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="60%" stopColor="#e2e8f0" />
        <stop offset="90%" stopColor="#475569" />
        <stop offset="100%" stopColor="#0f172a" />
      </radialGradient>
    </defs>
    <circle cx="22" cy="22" r="19" fill="url(#seasonBallShade)" stroke="#ffffff" strokeWidth="1.2" />
    <polygon points="22,14 28,18 26,26 18,26 16,18" fill="#1e293b" stroke="#64748b" strokeWidth="0.8" />
    <polygon points="22,5 26,3 29,7 27,10 22,8" fill="#1e293b" stroke="#64748b" strokeWidth="0.6" />
    <polygon points="35,13 40,17 37,22 32,20 30,15" fill="#1e293b" stroke="#64748b" strokeWidth="0.6" />
    <polygon points="31,31 36,29 39,34 35,39 30,37" fill="#1e293b" stroke="#64748b" strokeWidth="0.6" />
    <polygon points="13,31 17,37 13,40 8,37 8,31" fill="#1e293b" stroke="#64748b" strokeWidth="0.6" />
    <polygon points="9,13 13,15 11,20 6,22 4,17" fill="#1e293b" stroke="#64748b" strokeWidth="0.6" />
    <line x1="22" y1="14" x2="22" y2="8" stroke="#475569" strokeWidth="0.8" />
    <line x1="28" y1="18" x2="32" y2="15" stroke="#475569" strokeWidth="0.8" />
    <line x1="26" y1="26" x2="31" y2="31" stroke="#475569" strokeWidth="0.8" />
    <line x1="18" y1="26" x2="13" y2="31" stroke="#475569" strokeWidth="0.8" />
    <line x1="16" y1="18" x2="11" y2="15" stroke="#475569" strokeWidth="0.8" />
    <ellipse cx="16" cy="13" rx="6" ry="3" fill="#ffffff" opacity="0.5" transform="rotate(-30 16 13)" />
  </svg>
);

export const CleatSeasonIcon = () => (
  <svg width="46" height="36" viewBox="0 0 48 38" fill="none" style={{ filter: 'drop-shadow(0 0 14px rgba(168, 85, 247, 0.85))' }}>
    <defs>
      <linearGradient id="cleatGradSeason" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#d8b4fe" />
        <stop offset="45%" stopColor="#a855f7" />
        <stop offset="100%" stopColor="#6b21a8" />
      </linearGradient>
    </defs>
    <path d="M8 22 C12 21 18 19 24 14 C28 11 34 14 38 19 C40 21 38 25 34 26 L10 28 C7 28 6 26 8 22 Z"
      fill="url(#cleatGradSeason)" stroke="#f3e8ff" strokeWidth="1.2" />
    <rect x="10" y="28" width="3" height="4" rx="1.5" fill="#f3e8ff" />
    <rect x="17" y="28" width="3" height="4" rx="1.5" fill="#f3e8ff" />
    <rect x="24" y="27" width="3" height="4" rx="1.5" fill="#f3e8ff" />
    <rect x="30" y="26" width="3" height="4" rx="1.5" fill="#f3e8ff" />
    <path d="M18 17 L22 19 M15 19 L19 21 M12 21 L16 23" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const GoldCoinsHeaderIcon = () => (
  <svg width="36" height="36" viewBox="0 0 40 40" fill="none" style={{ filter: 'drop-shadow(0 0 12px rgba(234, 179, 8, 0.85))', flexShrink: 0 }}>
    <defs>
      <linearGradient id="goldCoinTopSeason" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="50%" stopColor="#eab308" />
        <stop offset="100%" stopColor="#a16207" />
      </linearGradient>
      <linearGradient id="goldCoinEdgeSeason" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#ca8a04" />
        <stop offset="100%" stopColor="#713f12" />
      </linearGradient>
    </defs>
    <ellipse cx="15" cy="27" rx="11" ry="5" fill="url(#goldCoinEdgeSeason)" />
    <ellipse cx="15" cy="25" rx="11" ry="5" fill="url(#goldCoinTopSeason)" stroke="#fef08a" strokeWidth="0.8" />
    <ellipse cx="15" cy="19" rx="11" ry="5" fill="url(#goldCoinEdgeSeason)" />
    <ellipse cx="15" cy="17" rx="11" ry="5" fill="url(#goldCoinTopSeason)" stroke="#fef08a" strokeWidth="0.8" />
    <ellipse cx="26" cy="30" rx="11" ry="5" fill="url(#goldCoinEdgeSeason)" />
    <ellipse cx="26" cy="28" rx="11" ry="5" fill="url(#goldCoinTopSeason)" stroke="#fef08a" strokeWidth="0.8" />
    <ellipse cx="26" cy="22" rx="11" ry="5" fill="url(#goldCoinEdgeSeason)" />
    <ellipse cx="26" cy="20" rx="11" ry="5" fill="url(#goldCoinTopSeason)" stroke="#fef08a" strokeWidth="0.8" />
  </svg>
);

// Ícone da Bolsa Rosa Porta-Moedas (Fiel à Imagem de Referência Oficial)
export const PinkCoinPurseIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={Math.round((size * 40) / 44)} viewBox="0 0 44 40" fill="none" style={{ filter: 'drop-shadow(0 0 6px rgba(255, 105, 180, 0.7))', flexShrink: 0 }}>
    <defs>
      <linearGradient id="purseBodyGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#ff758c" />
        <stop offset="50%" stopColor="#ff4d79" />
        <stop offset="100%" stopColor="#c2185b" />
      </linearGradient>
      <linearGradient id="goldClaspGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="60%" stopColor="#eab308" />
        <stop offset="100%" stopColor="#a16207" />
      </linearGradient>
    </defs>
    <circle cx="20" cy="7" r="3" fill="url(#goldClaspGrad)" stroke="#fef08a" strokeWidth="0.8" />
    <circle cx="25" cy="7" r="3" fill="url(#goldClaspGrad)" stroke="#fef08a" strokeWidth="0.8" />
    <path d="M12 13 C12 10.5 16 9.5 22.5 9.5 C29 9.5 33 10.5 33 13" stroke="url(#goldClaspGrad)" strokeWidth="2.5" strokeLinecap="round" fill="none" />
    <path d="M13 13 C9 15 5 21 6 28 C7 34 11 36 22.5 36 C34 36 38 34 39 28 C40 21 36 15 32 13 Z"
          fill="url(#purseBodyGrad)" stroke="#ffa4b6" strokeWidth="1.2" />
    <path d="M15 16 C12 21 11 27 12 33" stroke="#ff94a8" strokeWidth="1.2" strokeLinecap="round" opacity="0.6" fill="none" />
    <path d="M30 16 C33 21 34 27 33 33" stroke="#b01246" strokeWidth="1.2" strokeLinecap="round" opacity="0.6" fill="none" />
    <ellipse cx="22.5" cy="22" rx="7" ry="4" fill="#ffffff" opacity="0.25" />
  </svg>
);

// Ícone Azul com Seta Branca para Baixo (Fiel à Imagem de Referência Oficial)
export const CyanArrowDownIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" fill="none" style={{ filter: 'drop-shadow(0 0 6px rgba(0, 180, 255, 0.75))', flexShrink: 0 }}>
    <defs>
      <linearGradient id="blueSquareGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#0284c7" />
      </linearGradient>
    </defs>
    <rect x="5" y="5" width="30" height="30" rx="9" fill="url(#blueSquareGrad)" stroke="#7dd3fc" strokeWidth="1.2" />
    <path d="M20 12 V28 M14 22 L20 28 L26 22" stroke="#ffffff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// Ícone do Despertador Vermelho (Fiel à Imagem de Referência Oficial)
export const RedAlarmClockIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" fill="none" style={{ filter: 'drop-shadow(0 0 6px rgba(239, 68, 68, 0.8))', flexShrink: 0 }}>
    <defs>
      <linearGradient id="alarmGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#f87171" />
        <stop offset="60%" stopColor="#ef4444" />
        <stop offset="100%" stopColor="#991b1b" />
      </linearGradient>
    </defs>
    <ellipse cx="11" cy="11" rx="4.5" ry="2.6" fill="url(#alarmGrad)" stroke="#fca5a5" strokeWidth="0.8" transform="rotate(-30 11 11)" />
    <ellipse cx="29" cy="11" rx="4.5" ry="2.6" fill="url(#alarmGrad)" stroke="#fca5a5" strokeWidth="0.8" transform="rotate(30 29 11)" />
    <line x1="12" y1="31" x2="8" y2="36" stroke="#ef4444" strokeWidth="3" strokeLinecap="round" />
    <line x1="28" y1="31" x2="32" y2="36" stroke="#ef4444" strokeWidth="3" strokeLinecap="round" />
    <circle cx="20" cy="22" r="13" fill="url(#alarmGrad)" stroke="#fca5a5" strokeWidth="1.2" />
    <circle cx="20" cy="22" r="10" fill="#ffffff" />
    <line x1="20" y1="22" x2="20" y2="16" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" />
    <line x1="20" y1="22" x2="25" y2="22" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="20" cy="22" r="1.6" fill="#ef4444" />
  </svg>
);

// Ícone do Cartão de Crédito Dourado (Fiel à Imagem de Referência Oficial)
export const GoldCreditCardIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={Math.round((size * 40) / 42)} viewBox="0 0 42 40" fill="none" style={{ filter: 'drop-shadow(0 0 6px rgba(234, 179, 8, 0.75))', flexShrink: 0 }}>
    <defs>
      <linearGradient id="cardGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#fde047" />
        <stop offset="45%" stopColor="#eab308" />
        <stop offset="100%" stopColor="#a16207" />
      </linearGradient>
    </defs>
    <rect x="5" y="10" width="32" height="22" rx="4.5" fill="url(#cardGrad)" stroke="#fef08a" strokeWidth="1.2" />
    <rect x="5" y="15" width="32" height="5" fill="#582e0a" />
    <rect x="9" y="23" width="7" height="5" rx="1.5" fill="#fef08a" stroke="#ca8a04" strokeWidth="0.8" />
    <line x1="20" y1="25" x2="33" y2="25" stroke="#fef08a" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />
    <line x1="20" y1="28" x2="28" y2="28" stroke="#fef08a" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />
  </svg>
);

// Ícone de Gráfico de Barras Coloridas (Fiel à Imagem de Referência Oficial)
export const MultiColorBarChartIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" fill="none" style={{ filter: 'drop-shadow(0 0 6px rgba(239, 68, 68, 0.75))', flexShrink: 0 }}>
    <defs>
      <linearGradient id="bar1Grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#0284c7" />
      </linearGradient>
      <linearGradient id="bar2Grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fb923c" />
        <stop offset="100%" stopColor="#ea580c" />
      </linearGradient>
      <linearGradient id="bar3Grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#f87171" />
        <stop offset="100%" stopColor="#dc2626" />
      </linearGradient>
    </defs>
    <rect x="8" y="22" width="6.5" height="13" rx="2" fill="url(#bar1Grad)" stroke="#7dd3fc" strokeWidth="0.8" />
    <rect x="17" y="15" width="6.5" height="20" rx="2" fill="url(#bar2Grad)" stroke="#fdba74" strokeWidth="0.8" />
    <rect x="26" y="8" width="6.5" height="27" rx="2" fill="url(#bar3Grad)" stroke="#fca5a5" strokeWidth="0.8" />
  </svg>
);

// Ícone das Moedas Douradas (Fiel à Imagem de Referência Oficial)
export const GoldCoinsItemIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={Math.round((size * 42) / 44)} viewBox="0 0 44 42" fill="none" style={{ filter: 'drop-shadow(0 0 6px rgba(253, 224, 71, 0.85))', flexShrink: 0 }}>
    <defs>
      <linearGradient id="goldCoinSide" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#ca8a04" />
        <stop offset="100%" stopColor="#713f12" />
      </linearGradient>
      <linearGradient id="goldCoinFace" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="50%" stopColor="#fde047" />
        <stop offset="100%" stopColor="#ca8a04" />
      </linearGradient>
    </defs>
    <ellipse cx="16" cy="30" rx="10" ry="4.5" fill="url(#goldCoinSide)" />
    <ellipse cx="16" cy="28" rx="10" ry="4.5" fill="url(#goldCoinFace)" stroke="#fef08a" strokeWidth="0.8" />
    <ellipse cx="16" cy="23" rx="10" ry="4.5" fill="url(#goldCoinSide)" />
    <ellipse cx="16" cy="21" rx="10" ry="4.5" fill="url(#goldCoinFace)" stroke="#fef08a" strokeWidth="0.8" />
    <ellipse cx="16" cy="16" rx="10" ry="4.5" fill="url(#goldCoinSide)" />
    <ellipse cx="16" cy="14" rx="10" ry="4.5" fill="url(#goldCoinFace)" stroke="#fef08a" strokeWidth="0.8" />
    
    <ellipse cx="27" cy="33" rx="10" ry="4.5" fill="url(#goldCoinSide)" />
    <ellipse cx="27" cy="31" rx="10" ry="4.5" fill="url(#goldCoinFace)" stroke="#fef08a" strokeWidth="0.8" />
    <ellipse cx="27" cy="26" rx="10" ry="4.5" fill="url(#goldCoinSide)" />
    <ellipse cx="27" cy="24" rx="10" ry="4.5" fill="url(#goldCoinFace)" stroke="#fef08a" strokeWidth="0.8" />
    <ellipse cx="27" cy="19" rx="10" ry="4.5" fill="url(#goldCoinSide)" />
    <ellipse cx="27" cy="17" rx="10" ry="4.5" fill="url(#goldCoinFace)" stroke="#fef08a" strokeWidth="0.8" />
    <ellipse cx="27" cy="12" rx="10" ry="4.5" fill="url(#goldCoinSide)" />
    <ellipse cx="27" cy="10" rx="10" ry="4.5" fill="url(#goldCoinFace)" stroke="#fef08a" strokeWidth="0.8" />
  </svg>
);

/* ==========================================================================
   COMPONENTE 1: RESUMO DA TEMPORADA (100% FIEL À REFERÊNCIA)
   ========================================================================== */

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const buildSmoothPath = (pts: { x: number; y: number }[]): string => {
  if (pts.length === 0) return '';
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  }
  return d;
};

export const MonthlyEvolutionChart: React.FC<{ goals: number[]; assists: number[] }> = ({ goals, assists }) => {
  const [activeIdx, setActiveIdx] = React.useState<number | null>(null);

  const W = 340;
  const H = 176;
  const padL = 14;
  const padR = 14;
  const padT = 24;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const g = Array.from({ length: 12 }, (_, i) => Number(goals[i] || 0));
  const a = Array.from({ length: 12 }, (_, i) => Number(assists[i] || 0));
  const maxVal = Math.max(1, ...g, ...a);

  const xAt = (i: number) => padL + (plotW * i) / 11;
  const yAt = (v: number) => padT + plotH - (v / maxVal) * plotH;

  const gPts = g.map((v, i) => ({ x: xAt(i), y: yAt(v) }));
  const aPts = a.map((v, i) => ({ x: xAt(i), y: yAt(v) }));
  const gridLevels = [0, 0.25, 0.5, 0.75, 1];

  const tooltipX = activeIdx !== null ? Math.min(Math.max(xAt(activeIdx), 62), W - 62) : 0;

  return (
    <div data-testid="chart-evolucao-mensal" style={{ width: '100%', marginTop: '14px' }}>
      <div style={{ height: '1px', width: '100%', background: 'rgba(255,255,255,0.1)', marginBottom: '12px' }} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '13px', fontWeight: 800, color: '#ffffff' }}>Evolução Mensal</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11px', fontWeight: 600, color: '#d4d4d8' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#22c55e', boxShadow: '0 0 6px #22c55e' }} />
            Gols
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11px', fontWeight: 600, color: '#d4d4d8' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#facc15', boxShadow: '0 0 6px #facc15' }} />
            Assistências
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        style={{ display: 'block', width: '100%', height: 'auto', overflow: 'visible' }}
        role="img"
        aria-label="Evolução mensal de gols e assistências"
      >
        <defs>
          <filter id="glowGoals" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        {gridLevels.map((lv) => {
          const y = padT + plotH - lv * plotH;
          return <line key={lv} x1={padL} x2={W - padR} y1={y} y2={y} stroke="rgba(255,255,255,0.07)" strokeWidth="1" />;
        })}

        <path d={buildSmoothPath(gPts)} fill="none" stroke="#22c55e" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" filter="url(#glowGoals)" />
        <path d={buildSmoothPath(aPts)} fill="none" stroke="#facc15" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" filter="url(#glowGoals)" />

        {g.map((gv, i) => {
          const av = a[i];
          const goalsAbove = gv >= av;
          const gLabelY = gPts[i].y + (goalsAbove ? -8 : 15);
          const aLabelY = aPts[i].y + (goalsAbove ? 15 : -8);
          const isActive = activeIdx === i;
          return (
            <g key={i}>
              <circle cx={gPts[i].x} cy={gPts[i].y} r={isActive ? 4.6 : 3.2} fill="#0a0f1a" stroke="#22c55e" strokeWidth="2" />
              <circle cx={aPts[i].x} cy={aPts[i].y} r={isActive ? 4.6 : 3.2} fill="#0a0f1a" stroke="#facc15" strokeWidth="2" />
              <text x={gPts[i].x} y={gLabelY} textAnchor="middle" fontSize="9" fontWeight="700" fill="#bbf7d0">{gv}</text>
              <text x={aPts[i].x} y={aLabelY} textAnchor="middle" fontSize="9" fontWeight="700" fill="#fef08a">{av}</text>
              <text x={xAt(i)} y={H - 8} textAnchor="middle" fontSize="9" fontWeight={isActive ? 800 : 500} fill={isActive ? '#ffffff' : '#94a3b8'}>{MONTH_LABELS[i]}</text>
              <rect
                x={xAt(i) - plotW / 22}
                y={0}
                width={plotW / 11}
                height={H}
                fill="transparent"
                style={{ cursor: 'pointer' }}
                onClick={() => setActiveIdx(isActive ? null : i)}
                onMouseEnter={() => setActiveIdx(i)}
                onMouseLeave={() => setActiveIdx(null)}
              />
            </g>
          );
        })}

        {activeIdx !== null && (
          <g pointerEvents="none" data-testid="chart-tooltip">
            <rect x={tooltipX - 56} y={0} width={112} height={22} rx={6} fill="#0a0f1a" stroke="rgba(255,255,255,0.25)" />
            <text x={tooltipX} y={14} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#ffffff">
              {MONTH_LABELS[activeIdx]}: {g[activeIdx]} gols • {a[activeIdx]} assist.
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};

export interface ResumoTemporadaCardProps {
  totalPlayers: number;
  totalMensalistas: number;
  totalDiaristas: number;
  totalMatches: number;
  totalGoals: number;
  totalAssists: number;
  monthlyGoals?: number[];
  monthlyAssists?: number[];
  seasonYear?: string;
}

export const ResumoTemporadaCard: React.FC<ResumoTemporadaCardProps> = ({
  totalPlayers,
  totalMensalistas,
  totalDiaristas,
  totalMatches,
  totalGoals,
  totalAssists,
  monthlyGoals = [],
  monthlyAssists = [],
  seasonYear
}) => {
  return (
    <div className="rda-premium-card" data-testid="card-resumo-temporada">
      <div className="rda-season-header-centered">
        <div className="rda-season-header-title-row">
          <BarChartSeasonIcon />
          <span className="rda-season-header-title-text">RESUMO DA TEMPORADA</span>
        </div>
        <span className="rda-season-header-subtitle">
          DESEMPENHO GERAL DO RACHA{seasonYear ? ` • TEMPORADA ${seasonYear}` : ''}
        </span>
      </div>

      <div
        className="rda-season-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: '12px',
          width: '100%'
        }}
      >
        {/* 1. Jogadores (Superior Esquerdo) */}
        <div
          className="rda-season-box rda-season-box--players"
          style={{
            position: 'relative',
            overflow: 'hidden',
            borderRadius: '16px',
            padding: '10px 12px',
            minHeight: '108px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            boxSizing: 'border-box',
            background: 'linear-gradient(135deg, #0c1d3d 0%, #071126 100%)',
            border: '1px solid rgba(59, 130, 246, 0.55)',
            boxShadow: '0 0 12px rgba(59, 130, 246, 0.18)'
          }}
        >
          <WatermarkUsers />
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              width: '100%'
            }}
          >
            <span
              className="rda-season-box-number"
              style={{
                display: 'block',
                fontSize: '28px',
                fontWeight: 800,
                lineHeight: 1,
                color: '#ffffff',
                fontVariantNumeric: 'tabular-nums',
                textAlign: 'center'
              }}
            >
              {totalPlayers}
            </span>
            <span
              className="rda-season-box-label"
              style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: 500,
                color: '#d4d4d8',
                marginTop: '2px',
                textAlign: 'center'
              }}
            >
              Jogadores
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: '6px',
              width: '100%',
              marginTop: '6px',
              position: 'relative',
              zIndex: 1
            }}
          >
            {/* Subcard Esquerdo (Mensalistas) */}
            <div
              aria-label={`${totalMensalistas} Mensalistas`}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '2px',
                padding: '4px 4px',
                borderRadius: '10px',
                boxSizing: 'border-box',
                overflow: 'hidden',
                background: 'rgba(6, 78, 59, 0.78)',
                border: '1px solid rgba(16, 185, 129, 0.75)'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px'
                }}
              >
                <Users size={12} width={12} height={12} style={{ color: '#34d399', flexShrink: 0 }} />
                <span
                  style={{
                    fontSize: '13px',
                    fontWeight: 800,
                    lineHeight: 1,
                    color: '#ffffff'
                  }}
                >
                  {totalMensalistas}
                </span>
              </div>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 500,
                  lineHeight: 1.1,
                  color: '#e4e4e7',
                  whiteSpace: 'nowrap'
                }}
              >
                Mensalistas
              </span>
            </div>

            {/* Subcard Direito (Diaristas) */}
            <div
              aria-label={`${totalDiaristas} Diaristas`}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '2px',
                padding: '4px 4px',
                borderRadius: '10px',
                boxSizing: 'border-box',
                overflow: 'hidden',
                background: 'rgba(127, 29, 29, 0.78)',
                border: '1px solid rgba(239, 68, 68, 0.75)'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px'
                }}
              >
                <Users size={12} width={12} height={12} style={{ color: '#f87171', flexShrink: 0 }} />
                <span
                  style={{
                    fontSize: '13px',
                    fontWeight: 800,
                    lineHeight: 1,
                    color: '#ffffff'
                  }}
                >
                  {totalDiaristas}
                </span>
              </div>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 500,
                  lineHeight: 1.1,
                  color: '#e4e4e7',
                  whiteSpace: 'nowrap'
                }}
              >
                Diaristas
              </span>
            </div>
          </div>
        </div>

        {/* 2. Partidas (Superior Direito) */}
        <div
          className="rda-season-box rda-season-box--matches"
          style={{
            position: 'relative',
            overflow: 'hidden',
            borderRadius: '16px',
            padding: '10px 12px',
            minHeight: '108px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            boxSizing: 'border-box',
            background: 'linear-gradient(135deg, #2e1e08 0%, #1a1004 100%)',
            border: '1px solid rgba(34, 211, 238, 0.5)',
            boxShadow: '0 0 12px rgba(34, 211, 238, 0.15)'
          }}
        >
          <WatermarkCalendar />
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              width: '100%'
            }}
          >
            <span
              className="rda-season-box-number"
              style={{
                display: 'block',
                fontSize: '28px',
                fontWeight: 800,
                lineHeight: 1,
                color: '#ffffff',
                fontVariantNumeric: 'tabular-nums',
                textAlign: 'center'
              }}
            >
              {totalMatches}
            </span>
            <span
              className="rda-season-box-label"
              style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: 500,
                color: '#d4d4d8',
                marginTop: '2px',
                textAlign: 'center'
              }}
            >
              Partidas
            </span>
          </div>
        </div>

        {/* 3. Gols (Inferior Esquerdo) */}
        <div
          className="rda-season-box rda-season-box--goals"
          style={{
            position: 'relative',
            overflow: 'hidden',
            borderRadius: '16px',
            padding: '10px 12px',
            minHeight: '108px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            boxSizing: 'border-box',
            background: 'linear-gradient(135deg, #062b19 0%, #03170d 100%)',
            border: '1px solid rgba(16, 185, 129, 0.6)',
            boxShadow: '0 0 12px rgba(16, 185, 129, 0.18)'
          }}
        >
          <WatermarkSoccerBall />
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              width: '100%'
            }}
          >
            <span
              className="rda-season-box-number"
              style={{
                display: 'block',
                fontSize: '28px',
                fontWeight: 800,
                lineHeight: 1,
                color: '#ffffff',
                fontVariantNumeric: 'tabular-nums',
                textAlign: 'center'
              }}
            >
              {totalGoals}
            </span>
            <span
              className="rda-season-box-label"
              style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: 500,
                color: '#d4d4d8',
                marginTop: '2px',
                textAlign: 'center'
              }}
            >
              Gols
            </span>
          </div>
        </div>

        {/* 4. Assistências (Inferior Direito) */}
        <div
          className="rda-season-box rda-season-box--assists"
          style={{
            position: 'relative',
            overflow: 'hidden',
            borderRadius: '16px',
            padding: '10px 12px',
            minHeight: '108px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            boxSizing: 'border-box',
            background: 'linear-gradient(135deg, #240b36 0%, #12051c 100%)',
            border: '1px solid rgba(168, 85, 247, 0.6)',
            boxShadow: '0 0 12px rgba(168, 85, 247, 0.18)'
          }}
        >
          <WatermarkCleat />
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              width: '100%'
            }}
          >
            <span
              className="rda-season-box-number"
              style={{
                display: 'block',
                fontSize: '28px',
                fontWeight: 800,
                lineHeight: 1,
                color: '#ffffff',
                fontVariantNumeric: 'tabular-nums',
                textAlign: 'center'
              }}
            >
              {totalAssists}
            </span>
            <span
              className="rda-season-box-label"
              style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: 500,
                color: '#d4d4d8',
                marginTop: '2px',
                textAlign: 'center'
              }}
            >
              Assistências
            </span>
          </div>
        </div>
      </div>

      <MonthlyEvolutionChart goals={monthlyGoals} assists={monthlyAssists} />
    </div>
  );
};

/* ==========================================================================
   COMPONENTE 2: FINANCEIRO GERAL (100% FIEL À REFERÊNCIA)
   ========================================================================== */

const formatCurrencyBRL = (val: number): string => {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
};

export interface CashFlowPoint {
  month: string;
  income: number;
  expense: number;
}

const formatCompactBRL = (value: number): string => {
  const abs = Math.abs(value);
  if (abs >= 1000) {
    const rounded = Math.abs(value) >= 100000 ? Math.round(value / 1000) : Math.round((value / 1000) * 10) / 10;
    return `${rounded.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k`;
  }
  return Math.round(value).toLocaleString('pt-BR');
};

const roundedTopBarPath = (x: number, y: number, width: number, height: number, radius: number): string => {
  if (height <= 0) return '';
  const r = Math.min(radius, width / 2, height);
  return `M ${x} ${y + height} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} L ${x + width - r} ${y} Q ${x + width} ${y} ${x + width} ${y + r} L ${x + width} ${y + height} Z`;
};

const buildLastSixMonthSlots = () => {
  const now = new Date();
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
    const monthIndex = date.getMonth();
    return {
      key: `${date.getFullYear()}-${String(monthIndex + 1).padStart(2, '0')}`,
      label: MONTH_LABELS[monthIndex]
    };
  });
};

export const CashFlowChart: React.FC<{ data?: CashFlowPoint[] }> = ({ data = [] }) => {
  const [activeBar, setActiveBar] = React.useState<{ index: number; kind: 'income' | 'expense' } | null>(null);
  const filterId = React.useId().replace(/:/g, '');
  const dataByMonth = new Map(data.map((item) => [item.month, item]));
  const values = buildLastSixMonthSlots().map((slot) => {
    const entry = dataByMonth.get(slot.key);
    return {
      ...slot,
      income: Number(entry?.income || 0),
      expense: Number(entry?.expense || 0)
    };
  });

  const W = 340;
  const H = 204;
  const padL = 8;
  const padR = 8;
  const padT = 28;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxValue = Math.max(1, ...values.flatMap((value) => [value.income, value.expense]));
  const groupW = plotW / 6;
  const barW = 11;
  const barGap = 4;
  const yAt = (value: number) => padT + plotH - (value / maxValue) * plotH;
  const baselineY = yAt(0);
  const gridLevels = [0, 0.25, 0.5, 0.75, 1];

  const activePoint = activeBar
    ? {
        label: values[activeBar.index].label,
        value: activeBar.kind === 'income' ? values[activeBar.index].income : values[activeBar.index].expense
      }
    : null;
  const tooltipX = activeBar
    ? Math.min(Math.max(padL + groupW * (activeBar.index + 0.5), 78), W - 78)
    : 0;

  return (
    <div data-testid="chart-fluxo-caixa" style={{ width: '100%', minWidth: 0, marginTop: '14px' }}>
      <div style={{ height: '1px', width: '100%', background: 'rgba(255,255,255,0.1)', marginBottom: '12px' }} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
        <span style={{ fontSize: '12px', fontWeight: 800, color: '#ffffff', letterSpacing: '0.04em' }}>
          FLUXO DE CAIXA (6 MESES)
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '10px', fontWeight: 700, color: '#d4d4d8' }}>
            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#22c55e', boxShadow: '0 0 6px #22c55e' }} />
            Entradas
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '10px', fontWeight: 700, color: '#d4d4d8' }}>
            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#f43f5e', boxShadow: '0 0 6px #f43f5e' }} />
            Saídas
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        style={{ display: 'block', width: '100%', height: 'auto', overflow: 'visible' }}
        role="img"
        aria-label="Fluxo de caixa dos últimos 6 meses: entradas e saídas"
      >
        <defs>
          <filter id={`${filterId}-income-glow`} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="1.8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id={`${filterId}-expense-glow`} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="1.8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect
          x="0"
          y="0"
          width={W}
          height={H}
          fill="rgba(0,0,0,0)"
          pointerEvents="all"
          onClick={() => setActiveBar(null)}
        />

        {gridLevels.map((level) => {
          const y = padT + plotH - level * plotH;
          return (
            <line
              key={level}
              x1={padL}
              x2={W - padR}
              y1={y}
              y2={y}
              stroke={level === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.06)'}
              strokeWidth="1"
            />
          );
        })}

        {values.map((point, index) => {
          const groupCenter = padL + groupW * (index + 0.5);
          const incomeX = groupCenter - barGap / 2 - barW;
          const expenseX = groupCenter + barGap / 2;
          const incomeY = yAt(point.income);
          const expenseY = yAt(point.expense);
          const incomeH = baselineY - incomeY;
          const expenseH = baselineY - expenseY;
          const incomeActive = activeBar?.index === index && activeBar.kind === 'income';
          const expenseActive = activeBar?.index === index && activeBar.kind === 'expense';

          return (
            <g key={point.key}>
              {incomeH > 0 && (
                <path
                  d={roundedTopBarPath(incomeX, incomeY, barW, incomeH, 4)}
                  fill="#22c55e"
                  opacity={incomeActive ? 1 : 0.94}
                  filter={`url(#${filterId}-income-glow)`}
                />
              )}
              {expenseH > 0 && (
                <path
                  d={roundedTopBarPath(expenseX, expenseY, barW, expenseH, 4)}
                  fill="#f43f5e"
                  opacity={expenseActive ? 1 : 0.94}
                  filter={`url(#${filterId}-expense-glow)`}
                />
              )}

              <text x={incomeX + barW / 2} y={incomeY - 5} textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#86efac">
                {formatCompactBRL(point.income)}
              </text>
              <text x={expenseX + barW / 2} y={expenseY - 5} textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#fda4af">
                {formatCompactBRL(point.expense)}
              </text>

              <rect
                x={incomeX - 1.5}
                y={padT}
                width={barW + 3}
                height={plotH + 8}
                fill="rgba(0,0,0,0)"
                pointerEvents="all"
                style={{ cursor: 'pointer' }}
                onClick={(event) => {
                  event.stopPropagation();
                  setActiveBar({ index, kind: 'income' });
                }}
                onPointerEnter={(event) => {
                  if (event.pointerType === 'mouse') setActiveBar({ index, kind: 'income' });
                }}
                onPointerLeave={(event) => {
                  if (event.pointerType === 'mouse') setActiveBar(null);
                }}
              />
              <rect
                x={expenseX - 1.5}
                y={padT}
                width={barW + 3}
                height={plotH + 8}
                fill="rgba(0,0,0,0)"
                pointerEvents="all"
                style={{ cursor: 'pointer' }}
                onClick={(event) => {
                  event.stopPropagation();
                  setActiveBar({ index, kind: 'expense' });
                }}
                onPointerEnter={(event) => {
                  if (event.pointerType === 'mouse') setActiveBar({ index, kind: 'expense' });
                }}
                onPointerLeave={(event) => {
                  if (event.pointerType === 'mouse') setActiveBar(null);
                }}
              />

              <text
                x={groupCenter}
                y={H - 8}
                textAnchor="middle"
                fontSize="9"
                fontWeight={activeBar?.index === index ? 800 : 600}
                fill={activeBar?.index === index ? '#ffffff' : '#94a3b8'}
              >
                {point.label}
              </text>
            </g>
          );
        })}

        {activePoint && activeBar && (
          <g pointerEvents="none" data-testid="chart-fluxo-tooltip">
            <rect
              x={tooltipX - 76}
              y={0}
              width={152}
              height={20}
              rx={6}
              fill="#061225"
              stroke={activeBar.kind === 'income' ? 'rgba(34,197,94,0.65)' : 'rgba(244,63,94,0.65)'}
            />
            <text x={tooltipX} y={13.5} textAnchor="middle" fontSize="8.3" fontWeight="700" fill="#ffffff">
              {activePoint.label} • {activeBar.kind === 'income' ? 'Entradas' : 'Saídas'}: {formatCurrencyBRL(activePoint.value)}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};

export interface FinanceiroGeralCardProps {
  totalRevenue: number;
  totalExpenses: number;
  monthlyRevenue: number;
  monthlyExpenses: number;
  pendingAmount: number;
  accumulatedBalance: number;
  cashFlow?: CashFlowPoint[];
}

export const FinanceiroGeralCard: React.FC<FinanceiroGeralCardProps> = ({
  totalRevenue,
  totalExpenses,
  monthlyRevenue,
  monthlyExpenses,
  pendingAmount,
  accumulatedBalance,
  cashFlow
}) => {
  return (
    <div
      className="rda-premium-card"
      data-testid="card-financeiro-geral"
      style={{
        position: 'relative',
        background: 'radial-gradient(circle at 85% 15%, rgba(0, 180, 255, 0.12) 0%, rgba(6, 12, 26, 0.95) 55%, #030611 100%)',
        border: '1.5px solid #00d4ff',
        borderRadius: '20px',
        boxShadow: '0 0 14px rgba(0, 212, 255, 0.35), inset 0 0 8px rgba(0, 212, 255, 0.08)',
        padding: '16px 14px',
        overflow: 'hidden',
        boxSizing: 'border-box',
        width: '100%'
      }}
    >
      <div className="rda-season-header-centered" style={{ textAlign: 'center', marginBottom: '14px', position: 'relative', zIndex: 2 }}>
        <div className="rda-season-header-title-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
          <GoldCoinsHeaderIcon />
          <span
            className="rda-season-header-title-text"
            style={{
              fontSize: '18px',
              fontWeight: 800,
              color: '#ffffff',
              letterSpacing: '0.04em',
              textShadow: '0 0 10px rgba(0, 212, 255, 0.5)'
            }}
          >
            FINANCEIRO GERAL
          </span>
        </div>
        <span
          className="rda-season-header-subtitle"
          style={{
            display: 'block',
            fontSize: '11px',
            fontWeight: 700,
            color: '#00d4ff',
            letterSpacing: '0.06em',
            marginTop: '3px'
          }}
        >
          CONTROLE DE RECEITAS, DESPESAS E SALDO
        </span>
      </div>

      <div
        className="rda-finance-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: '10px',
          width: '100%',
          boxSizing: 'border-box'
        }}
      >
        {/* 1. Arrecadação Total */}
        <div
          className="rda-finance-row-item"
          style={{
            position: 'relative',
            background: 'rgba(6, 20, 44, 0.85)',
            border: '1.5px solid #00c8ff',
            borderRadius: '16px',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            boxShadow: '0 0 12px rgba(0, 200, 255, 0.3)',
            minHeight: '74px',
            boxSizing: 'border-box',
            overflow: 'hidden'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%', minWidth: 0 }}>
            <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <PinkCoinPurseIcon size={18} />
            </div>
            <span style={{ fontSize: '11px', fontWeight: 600, color: '#cbd5e1', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Arrecadação Total
            </span>
          </div>
          <div style={{ width: '100%', minWidth: 0, marginTop: '4px' }}>
            <span
              className="rda-finance-row-val rda-val--green"
              style={{
                display: 'block',
                width: '100%',
                whiteSpace: 'nowrap',
                fontVariantNumeric: 'tabular-nums',
                fontSize: '18px',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                color: '#00e676',
                textShadow: '0 0 10px rgba(0, 230, 118, 0.5)'
              }}
            >
              {formatCurrencyBRL(totalRevenue)}
            </span>
          </div>
        </div>

        {/* 2. Despesas Totais */}
        <div
          className="rda-finance-row-item"
          style={{
            position: 'relative',
            background: 'rgba(6, 20, 44, 0.85)',
            border: '1.5px solid #00c8ff',
            borderRadius: '16px',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            boxShadow: '0 0 12px rgba(0, 200, 255, 0.3)',
            minHeight: '74px',
            boxSizing: 'border-box',
            overflow: 'hidden'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%', minWidth: 0 }}>
            <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <GoldCreditCardIcon size={18} />
            </div>
            <span style={{ fontSize: '11px', fontWeight: 600, color: '#cbd5e1', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Despesas Totais
            </span>
          </div>
          <div style={{ width: '100%', minWidth: 0, marginTop: '4px' }}>
            <span
              className="rda-finance-row-val rda-val--red"
              style={{
                display: 'block',
                width: '100%',
                whiteSpace: 'nowrap',
                fontVariantNumeric: 'tabular-nums',
                fontSize: '18px',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                color: '#ff5252',
                textShadow: '0 0 10px rgba(255, 82, 82, 0.5)'
              }}
            >
              {formatCurrencyBRL(totalExpenses)}
            </span>
          </div>
        </div>

        {/* 3. Recebido no mês */}
        <div
          className="rda-finance-row-item"
          style={{
            position: 'relative',
            background: 'rgba(6, 20, 44, 0.85)',
            border: '1.5px solid #00c8ff',
            borderRadius: '16px',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            boxShadow: '0 0 12px rgba(0, 200, 255, 0.3)',
            minHeight: '74px',
            boxSizing: 'border-box',
            overflow: 'hidden'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%', minWidth: 0 }}>
            <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CyanArrowDownIcon size={18} />
            </div>
            <span style={{ fontSize: '11px', fontWeight: 600, color: '#cbd5e1', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Recebido no mês
            </span>
          </div>
          <div style={{ width: '100%', minWidth: 0, marginTop: '4px' }}>
            <span
              className="rda-finance-row-val rda-val--green"
              style={{
                display: 'block',
                width: '100%',
                whiteSpace: 'nowrap',
                fontVariantNumeric: 'tabular-nums',
                fontSize: '18px',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                color: '#00e676',
                textShadow: '0 0 10px rgba(0, 230, 118, 0.5)'
              }}
            >
              {formatCurrencyBRL(monthlyRevenue)}
            </span>
          </div>
        </div>

        {/* 4. Despesas (mês) */}
        <div
          className="rda-finance-row-item"
          style={{
            position: 'relative',
            background: 'rgba(6, 20, 44, 0.85)',
            border: '1.5px solid #00c8ff',
            borderRadius: '16px',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            boxShadow: '0 0 12px rgba(0, 200, 255, 0.3)',
            minHeight: '74px',
            boxSizing: 'border-box',
            overflow: 'hidden'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%', minWidth: 0 }}>
            <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <MultiColorBarChartIcon size={18} />
            </div>
            <span style={{ fontSize: '11px', fontWeight: 600, color: '#cbd5e1', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Despesas (mês)
            </span>
          </div>
          <div style={{ width: '100%', minWidth: 0, marginTop: '4px' }}>
            <span
              className="rda-finance-row-val rda-val--red"
              style={{
                display: 'block',
                width: '100%',
                whiteSpace: 'nowrap',
                fontVariantNumeric: 'tabular-nums',
                fontSize: '18px',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                color: '#ff5252',
                textShadow: '0 0 10px rgba(255, 82, 82, 0.5)'
              }}
            >
              {formatCurrencyBRL(monthlyExpenses)}
            </span>
          </div>
        </div>

        {/* 5. Pendências (mês) */}
        <div
          className="rda-finance-row-item"
          style={{
            position: 'relative',
            background: 'rgba(6, 20, 44, 0.85)',
            border: '1.5px solid #00c8ff',
            borderRadius: '16px',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            boxShadow: '0 0 12px rgba(0, 200, 255, 0.3)',
            minHeight: '74px',
            boxSizing: 'border-box',
            overflow: 'hidden'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%', minWidth: 0 }}>
            <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <RedAlarmClockIcon size={18} />
            </div>
            <span style={{ fontSize: '11px', fontWeight: 600, color: '#cbd5e1', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Pendências (mês)
            </span>
          </div>
          <div style={{ width: '100%', minWidth: 0, marginTop: '4px' }}>
            <span
              className="rda-finance-row-val rda-val--red"
              style={{
                display: 'block',
                width: '100%',
                whiteSpace: 'nowrap',
                fontVariantNumeric: 'tabular-nums',
                fontSize: '18px',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                color: '#ff5252',
                textShadow: '0 0 10px rgba(255, 82, 82, 0.5)'
              }}
            >
              {formatCurrencyBRL(pendingAmount)}
            </span>
          </div>
        </div>

        {/* 6. Saldo Líquido Atual (Destaque Máximo Verde Neon) */}
        <div
          className="rda-finance-row-item rda-finance-row-item--highlight"
          style={{
            position: 'relative',
            background: 'linear-gradient(135deg, rgba(3, 46, 20, 0.96) 0%, rgba(1, 26, 11, 0.98) 100%)',
            border: '2px solid #00e676',
            borderRadius: '16px',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            boxShadow: '0 0 24px rgba(0, 230, 118, 0.45), inset 0 0 16px rgba(0, 230, 118, 0.22)',
            minHeight: '74px',
            boxSizing: 'border-box',
            overflow: 'hidden'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%', minWidth: 0 }}>
            <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <GoldCoinsItemIcon size={18} />
            </div>
            <span style={{ fontSize: '11px', fontWeight: 600, color: '#ffffff', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Saldo Líquido Atual
            </span>
          </div>
          <div style={{ width: '100%', minWidth: 0, marginTop: '4px' }}>
            <span
              className="rda-finance-row-val rda-val--green-highlight"
              style={{
                display: 'block',
                width: '100%',
                whiteSpace: 'nowrap',
                fontVariantNumeric: 'tabular-nums',
                fontSize: '18px',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                color: '#00e676',
                textShadow: '0 0 14px rgba(0, 230, 118, 0.65)'
              }}
            >
              {formatCurrencyBRL(accumulatedBalance)}
            </span>
          </div>
        </div>
      </div>

      <CashFlowChart data={cashFlow} />
    </div>
  );
};

/* ==========================================================================
   COMPONENTE 3: RESUMO MENSAL (ATUAL)
   ========================================================================== */

export interface ResumoMensalCardProps {
  paidCount: number;
  pendingCount: number;
  diaristsCount: number;
}

export const ResumoMensalCard: React.FC<ResumoMensalCardProps> = ({
  paidCount,
  pendingCount,
  diaristsCount
}) => {
  return (
    <div className="rda-premium-card" data-testid="card-resumo-mensal">
      {/* Cabeçalho Fiel à Imagem de Referência: Ícone Ciano Neon à Esquerda */}
      <div className="rda-header-left-aligned">
        <CyanCalendarNeonHeaderIcon size={38} />
        <div className="rda-header-left-titles">
          <h2 className="rda-header-left-title">RESUMO MENSAL (ATUAL)</h2>
          <span className="rda-header-left-subtitle">CONTROLE DE MENSALIDADES DO MÊS</span>
        </div>
      </div>

      {/* Grid com os 3 Cards em Linha Única: Verde, Vermelho e Dourado */}
      <div className="rda-monthly-3cards-grid">
        {/* Card 1: Mensalistas Pagos (Neon Verde) */}
        <div className="rda-monthly-fiel-card rda-monthly-fiel-card--paid">
          <div className="rda-monthly-fiel-top-row">
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              border: '2.5px solid #00e676',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 10px rgba(0, 230, 118, 0.75)',
              background: 'rgba(0, 230, 118, 0.12)'
            }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M5 12.5L9.5 17L19 7.5" stroke="#00e676" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <CoinsIsometricStack
              topColor="#00e676"
              edgeColor="#008037"
              strokeColor="#b9f6ca"
              glowColor="rgba(0, 230, 118, 0.7)"
            />
          </div>
          <div className="rda-monthly-fiel-number">{paidCount}</div>
          <div className="rda-monthly-fiel-label">Mensalistas pagos</div>
        </div>

        {/* Card 2: Mensalistas Pendentes (Neon Vermelho) */}
        <div className="rda-monthly-fiel-card rda-monthly-fiel-card--pending">
          <div className="rda-monthly-fiel-top-row">
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              border: '2.5px solid #ff2a4b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 10px rgba(255, 42, 75, 0.75)',
              background: 'rgba(255, 42, 75, 0.12)'
            }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <line x1="12" y1="6" x2="12" y2="13.5" stroke="#ff2a4b" strokeWidth="3.2" strokeLinecap="round"/>
                <circle cx="12" cy="17.5" r="1.8" fill="#ff2a4b"/>
              </svg>
            </div>
            <CoinsIsometricStack
              topColor="#ff2a4b"
              edgeColor="#991128"
              strokeColor="#ffcdd2"
              glowColor="rgba(255, 42, 75, 0.7)"
            />
          </div>
          <div className="rda-monthly-fiel-number">{pendingCount}</div>
          <div className="rda-monthly-fiel-label">Mensalistas pendentes</div>
        </div>

        {/* Card 3: Diaristas (Neon Dourado/Amarelo) */}
        <div className="rda-monthly-fiel-card rda-monthly-fiel-card--diarists">
          <div className="rda-monthly-fiel-top-row">
            <div style={{
              width: '34px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              filter: 'drop-shadow(0 0 8px rgba(255, 183, 0, 0.8))'
            }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
                <circle cx="9" cy="8" r="3.5" stroke="#ffb700" strokeWidth="2.4" fill="none"/>
                <path d="M3 19C3 15.5 6 13.5 9 13.5C12 13.5 15 15.5 15 19" stroke="#ffb700" strokeWidth="2.4" strokeLinecap="round"/>
                <circle cx="16.5" cy="8" r="2.8" stroke="#ffb700" strokeWidth="2" fill="none"/>
                <path d="M15 14C16.5 14 19.5 14.8 20 18.5" stroke="#ffb700" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            </div>
            <CoinsIsometricStack
              topColor="#ffb700"
              edgeColor="#996a00"
              strokeColor="#fff9c4"
              glowColor="rgba(255, 183, 0, 0.7)"
            />
          </div>
          <div className="rda-monthly-fiel-number">{diaristsCount}</div>
          <div className="rda-monthly-fiel-label">
            Diaristas<br />(Últ. Partida)
          </div>
        </div>
      </div>
    </div>
  );
};

/* ==========================================================================
   COMPONENTE 4: PRÓXIMA PARTIDA (100% FIEL À REFERÊNCIA)
   ========================================================================== */

export interface ProximaPartidaCardProps {
  nextMatch: any;
  onViewMatches: () => void;
}

export const ProximaPartidaCard: React.FC<ProximaPartidaCardProps> = ({
  nextMatch,
  onViewMatches
}) => {
  const locationText = nextMatch?.location
    ? (nextMatch.location.split('|')[0].trim() || 'Arena Ouro Preto')
    : 'Arena Ouro Preto';

  const dateText = nextMatch?.match_date
    ? nextMatch.match_date.split('-').reverse().join('/')
    : '27/11/2026';

  const timeText = nextMatch?.match_time
    ? (nextMatch.match_time.slice(0, 5) + 'h')
    : '22:30h';

  return (
    <div className="rda-premium-card" data-testid="card-proxima-partida">
      {/* Cabeçalho Fiel à Imagem de Referência: Ícone Ciano Neon à Esquerda */}
      <div className="rda-header-left-aligned">
        <CyanCalendarNeonHeaderIcon size={38} />
        <div className="rda-header-left-titles">
          <h2 className="rda-header-left-title">PRÓXIMA PARTIDA</h2>
          <span className="rda-header-left-subtitle">INFORMAÇÕES DO PRÓXIMO JOGO</span>
        </div>
      </div>

      {/* Faixa Horizontal Arredondada com 3 Colunas Divididas por Linhas Verticais */}
      <div className="rda-nextmatch-fiel-strip">
        {/* Coluna 1: Localização */}
        <div className="rda-nextmatch-fiel-col">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" style={{ filter: 'drop-shadow(0 0 8px rgba(0, 229, 255, 0.85))' }}>
            <path d="M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2Z" stroke="#00e5ff" strokeWidth="2.4" fill="none"/>
            <circle cx="12" cy="9" r="2.8" fill="#00e5ff"/>
          </svg>
          <span className="rda-nextmatch-fiel-val">{locationText}</span>
        </div>

        {/* Divisor 1 */}
        <div className="rda-nextmatch-fiel-vdivider" />

        {/* Coluna 2: Data */}
        <div className="rda-nextmatch-fiel-col">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" style={{ filter: 'drop-shadow(0 0 8px rgba(0, 229, 255, 0.85))' }}>
            <rect x="3" y="5" width="18" height="16" rx="3" stroke="#00e5ff" strokeWidth="2.4" fill="none"/>
            <line x1="3" y1="10" x2="21" y2="10" stroke="#00e5ff" strokeWidth="2"/>
            <rect x="7" y="2" width="2" height="4" rx="1" fill="#00e5ff"/>
            <rect x="15" y="2" width="2" height="4" rx="1" fill="#00e5ff"/>
            <circle cx="8" cy="14" r="1.3" fill="#00e5ff"/>
            <circle cx="12" cy="14" r="1.3" fill="#00e5ff"/>
            <circle cx="16" cy="14" r="1.3" fill="#00e5ff"/>
            <circle cx="8" cy="17.5" r="1.3" fill="#00e5ff"/>
            <circle cx="12" cy="17.5" r="1.3" fill="#00e5ff"/>
            <circle cx="16" cy="17.5" r="1.3" fill="#00e5ff"/>
          </svg>
          <span className="rda-nextmatch-fiel-val">{dateText}</span>
        </div>

        {/* Divisor 2 */}
        <div className="rda-nextmatch-fiel-vdivider" />

        {/* Coluna 3: Horário */}
        <div className="rda-nextmatch-fiel-col">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" style={{ filter: 'drop-shadow(0 0 8px rgba(0, 229, 255, 0.85))' }}>
            <circle cx="12" cy="12" r="10" stroke="#00e5ff" strokeWidth="2.4" fill="none"/>
            <path d="M12 6.5V12L15.5 15" stroke="#00e5ff" strokeWidth="2.4" strokeLinecap="round"/>
          </svg>
          <span className="rda-nextmatch-fiel-val">{timeText}</span>
        </div>
      </div>

      {/* Botão Inferior "Ver Partidas" Fiel */}
      <button
        className="rda-nextmatch-fiel-btn"
        onClick={onViewMatches}
        type="button"
        data-testid="btn-ver-partidas"
      >
        <div className="rda-nextmatch-fiel-btn-center">
          <CyanCalendarNeonHeaderIcon size={26} />
          <span className="rda-nextmatch-fiel-btn-label">Ver Partidas</span>
        </div>
        <svg className="rda-nextmatch-fiel-btn-arrow" width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path d="M5 12H19M19 12L13 6M19 12L13 18" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>
    </div>
  );
};

/* ==========================================================================
   COMPONENTE 5: ÚLTIMA PARTIDA (FIDELIDADE 2D)
   ========================================================================== */

const LastMatchEmoji: React.FC<{ emoji: string; label: string }> = ({ emoji, label }) => (
  <span className="rda-lastmatch-emoji" role="img" aria-label={label}>{emoji}</span>
);

const LastMatchScoreIcon: React.FC = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="rda-lastmatch-score-icon" aria-hidden="true">
    <rect x="1.5" y="4.5" width="21" height="15" rx="3.5" fill="#0b1c33" stroke="#9fd8ff" strokeWidth="1.6" />
    <rect x="4" y="7" width="16" height="10" rx="2" fill="#12365c" stroke="#5cc8ff" strokeWidth="0.9" />
    <path d="M7 2.6H10M14 2.6H17" stroke="#9fd8ff" strokeWidth="1.4" strokeLinecap="round" />
    <text x="12" y="14.7" textAnchor="middle" fontSize="8.6" fontWeight="800" fill="#ffffff" fontFamily="Outfit, sans-serif">2:1</text>
  </svg>
);

export interface UltimaPartidaCardProps {
  lastMatch: any;
  canEdit?: boolean;
  onEdit?: () => void;
  onOpenHistory: () => void;
}

export const UltimaPartidaCard: React.FC<UltimaPartidaCardProps> = ({
  lastMatch,
  canEdit,
  onEdit,
  onOpenHistory
}) => {
  // Parse dos dados reais da última partida
  let realLocation = 'Arena Ouro Preto';
  let detail: any = null;

  if (lastMatch?.location) {
    const locParts = lastMatch.location.split('|');
    realLocation = locParts[0].trim() || 'Arena Ouro Preto';
    if (locParts.length > 1 && locParts[1].startsWith('{')) {
      try {
        const parsed = JSON.parse(locParts[1]);
        if (parsed.isDashboardDetail) detail = parsed;
      } catch (e) {}
    }
  }

  const dateText = lastMatch?.match_date
    ? lastMatch.match_date.split('-').reverse().join('/')
    : '20/11/2026';

  let scoreText = 'Placar: Colete x S/ Colete';
  if (detail) {
    const t1 = detail.finalTeam1 || 'Colete';
    const s1 = detail.finalScore1 !== undefined && detail.finalScore1 !== null ? detail.finalScore1 : '';
    const s2 = detail.finalScore2 !== undefined && detail.finalScore2 !== null ? detail.finalScore2 : '';
    const t2 = detail.finalTeam2 || 'S/ Colete';
    const pen = detail.finalPenalties ? ' (Pên)' : '';
    scoreText = `Placar: ${t1} ${s1} x ${s2} ${t2}${pen}`.trim();
  } else if (lastMatch) {
    const t1 = lastMatch.team_1_name || 'Colete';
    const s1 = lastMatch.team_1_score !== null && lastMatch.team_1_score !== undefined ? lastMatch.team_1_score : '';
    const s2 = lastMatch.team_2_score !== null && lastMatch.team_2_score !== undefined ? lastMatch.team_2_score : '';
    const t2 = lastMatch.team_2_name || 'S/ Colete';
    scoreText = `Placar: ${t1} ${s1} x ${s2} ${t2}`.trim();
  }

  let championText = 'Campeão: N/A';
  if (lastMatch) {
    let champ = 'Empate / N/A';
    if (lastMatch.champion_team === 'team_1') champ = lastMatch.team_1_name || 'Colete';
    else if (lastMatch.champion_team === 'team_2') champ = lastMatch.team_2_name || 'S/ Colete';
    else if (lastMatch.champion_team) champ = lastMatch.champion_team;
    championText = `Campeão: ${champ}`;
  }

  let ralabostaText = 'Ralabosta: N/A';
  if (lastMatch) {
    const ralaVal = lastMatch.team_count === 4 ? lastMatch.fourth_place_team :
                    lastMatch.team_count === 3 ? lastMatch.third_place_team : null;
    let ralaName = 'N/A';
    if (ralaVal === 'team_1') ralaName = lastMatch.team_1_name || 'Colete';
    else if (ralaVal === 'team_2') ralaName = lastMatch.team_2_name || 'S/ Colete';
    else if (ralaVal) ralaName = ralaVal;
    ralabostaText = `Ralabosta: ${ralaName}`;
  }

  return (
    <div className="rda-premium-card rda-lastmatch-card" data-testid="card-ultima-partida">
      {/* Cabeçalho */}
      <div className="rda-lastmatch-header">
        <div className="rda-lastmatch-header-left">
          {/* Ícone de Pulso/Heartbeat Ciano Neon */}
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="rda-neon-cyan-icon">
            <path d="M2 12H6L9 4L14 20L17 11L19 14H22" stroke="#00e5ff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <span className="rda-header-vdivider" />
          <h2 className="rda-lastmatch-title">ÚLTIMA PARTIDA</h2>
        </div>

        {/* Botão de Edição Superior Direito */}
        {canEdit && onEdit && (
          <button
            onClick={onEdit}
            className="rda-lastmatch-edit-btn"
            title="Editar Última Partida"
            type="button"
            data-testid="btn-edit-last-match"
          >
            <Edit size={16} color="#00e5ff" />
          </button>
        )}
      </div>

      {/* Corpo: 5 Linhas de Informações à Esquerda + Prancheta Tática 2D à Direita */}
      <div className="rda-lastmatch-body">
        {/* 5 Linhas de Informações */}
        <div className="rda-lastmatch-rows">
          {/* Linha 1: Data */}
          <div className="rda-lastmatch-row">
            <div className="rda-lastmatch-row-icon">
              <LastMatchEmoji emoji="📅" label="Calendário" />
            </div>
            <span className="rda-lastmatch-row-text">{dateText}</span>
          </div>

          {/* Linha 2: Local */}
          <div className="rda-lastmatch-row">
            <div className="rda-lastmatch-row-icon">
              <LastMatchEmoji emoji="📍" label="Localização" />
            </div>
            <span className="rda-lastmatch-row-text">{realLocation}</span>
          </div>

          {/* Linha 3: Placar */}
          <div className="rda-lastmatch-row">
            <div className="rda-lastmatch-row-icon">
              <LastMatchScoreIcon />
            </div>
            <span className="rda-lastmatch-row-text">{scoreText}</span>
          </div>

          {/* Linha 4: Campeão */}
          <div className="rda-lastmatch-row">
            <div className="rda-lastmatch-row-icon">
              <LastMatchEmoji emoji="🏆" label="Troféu" />
            </div>
            <span className="rda-lastmatch-row-text">{championText}</span>
          </div>

          {/* Linha 5: Ralabosta */}
          <div className="rda-lastmatch-row">
            <div className="rda-lastmatch-row-icon">
              <LastMatchEmoji emoji="🙈" label="Macaco que não vê mal" />
            </div>
            <span className="rda-lastmatch-row-text">{ralabostaText}</span>
          </div>
        </div>

        {/* Prancheta Tática 2D */}
        <div className="rda-lastmatch-tactic-col">
          <TacticalClipboard2D />
        </div>
      </div>

      {/* Botão Inferior "Abrir Histórico" */}
      <button
        className="rda-lastmatch-history-btn"
        onClick={onOpenHistory}
        type="button"
        data-testid="btn-abrir-historico"
      >
        <svg className="rda-lastmatch-history-btn-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3.5 11A8.5 8.5 0 1 1 5.7 17.4" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M3 5.5V11H8.5" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12 7.5V12L15.5 14" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="rda-lastmatch-history-btn-label">Abrir Histórico</span>
        <svg className="rda-lastmatch-btn-arrow" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9 5L16 12L9 19" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
};

/* ==========================================================================
   COMPONENTE 6: ANIVERSARIANTES DO MÊS (FIDELIDADE 2D)
   ========================================================================== */

export interface BirthdayPlayer {
  name: string;
  age: number;
  date: string;
  photo?: string;
}

export interface AniversariantesCardProps {
  birthdays: BirthdayPlayer[];
}

export const AniversariantesCard: React.FC<AniversariantesCardProps> = ({
  birthdays
}) => {
  return (
    <div className="rda-premium-card rda-birthdays-card" data-testid="card-aniversariantes">
      {/* Cabeçalho */}
      <div className="rda-birthdays-header">
        <div className="rda-birthdays-header-left">
          {/* Ícone de Medalha/Award Ciano com Estrela */}
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="rda-neon-cyan-icon">
            <circle cx="12" cy="8" r="6" stroke="#00e5ff" strokeWidth="2.2" />
            <path d="M12 5L13 7.2L15.5 7.4L13.6 9L14.2 11.4L12 10.1L9.8 11.4L10.4 9L8.5 7.4L11 7.2L12 5Z" fill="#00e5ff" />
            <path d="M8.2 13L7 21L12 18L17 21L15.8 13" stroke="#00e5ff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <span className="rda-header-vdivider" />
          <h2 className="rda-birthdays-title">ANIVERSARIANTES DO MÊS</h2>
        </div>
      </div>

      {/* Corpo: Lista de Aniversariantes à Esquerda + Bolo 2D à Direita */}
      <div className="rda-birthdays-body">
        {/* Lista de Aniversariantes (até 3 jogadores) */}
        <div className="rda-birthdays-items">
          {birthdays && birthdays.length > 0 ? (
            birthdays.slice(0, 3).map((player, idx) => (
              <div key={idx} className="rda-birthday-row">
                {/* Avatar circular com contorno ciano luminoso */}
                <div className="rda-birthday-avatar-wrap">
                  {player.photo ? (
                    <img
                      src={player.photo}
                      alt={player.name}
                      className="rda-birthday-avatar-img"
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <div className="rda-birthday-avatar-placeholder">
                      <User size={20} color="#00e5ff" />
                    </div>
                  )}
                </div>

                {/* Nome e Idade/Data */}
                <div className="rda-birthday-info">
                  <span className="rda-birthday-name">{player.name}</span>
                  <span className="rda-birthday-desc">
                    Fará {player.age} anos · {player.date}
                  </span>
                </div>
              </div>
            ))
          ) : (
            <div className="rda-birthdays-empty">
              Nenhum aniversariante neste mês.
            </div>
          )}
        </div>

        {/* Bolo de Aniversário 2D */}
        <div className="rda-birthdays-cake-col">
          <BirthdayCake2D />
        </div>
      </div>
    </div>
  );
};

export const TacticalClipboard2D: React.FC = () => (
  <svg
    viewBox="0 0 150 180"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="rda-tactical-clipboard-svg"
    style={{ width: '100%', height: 'auto', filter: 'drop-shadow(0 0 14px rgba(0, 229, 255, 0.85))' }}
    aria-label="Campo tático 2D da última partida"
  >
    <defs>
      <linearGradient id="lastMatchFieldGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#1da34b" />
        <stop offset="100%" stopColor="#0a6b2c" />
      </linearGradient>
      <linearGradient id="lastMatchBorderGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#8bfbff" />
        <stop offset="50%" stopColor="#00e5ff" />
        <stop offset="100%" stopColor="#008cff" />
      </linearGradient>
    </defs>

    <path d="M36 12H114L140 168H10Z" fill="#00e5ff" opacity="0.12" />
    <path d="M36 12H114L140 168H10Z" fill="url(#lastMatchFieldGrad)" stroke="url(#lastMatchBorderGrad)" strokeWidth="3.5" strokeLinejoin="round" />

    <g stroke="#ffffff" strokeOpacity="0.9" strokeWidth="1.6" fill="none" strokeLinejoin="round">
      <path d="M48 12V38H102V12" />
      <path d="M62 12V24H88V12" />
      <path d="M23 90H127" />
      <ellipse cx="75" cy="90" rx="14" ry="12" />
      <path d="M52 168V142H98V168" />
      <path d="M62 168V156H88V168" />
    </g>
    <circle cx="75" cy="90" r="1.8" fill="#ffffff" />

    <rect x="68" y="5" width="14" height="8" rx="2" fill="#0b2540" stroke="#7dfcff" strokeWidth="2" />
    <rect x="68" y="167" width="14" height="8" rx="2" fill="#0b2540" stroke="#7dfcff" strokeWidth="2" />

    <path d="M48 52L55 59M55 52L48 59" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M96 52L103 59M103 52L96 59" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M38 122L45 129M45 122L38 129" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M106 122L113 129M113 122L106 129" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />

    <path d="M62 132C80 136 100 120 108 94" stroke="#00e5ff" strokeWidth="3" strokeLinecap="round" fill="none" />
    <path d="M100 95L109 91L112 100" stroke="#00e5ff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
);

export const BirthdayCake2D: React.FC = () => (
  <svg
    viewBox="0 0 120 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="rda-birthday-cake-svg"
    style={{ width: "100%", maxWidth: "125px", height: "auto", filter: "drop-shadow(0 0 10px rgba(0, 229, 255, 0.75)" }}
    aria-label="Bolo de Aniversário 2D"
  >
    <rect x="12" y="94" width="96" height="6" rx="3" fill="#00e5ff" style={{ filter: "drop-shadow(0 0 6px #00e5ff)" }} />
    <path d="M18 94V68C18 64 21 61 25 61H95C99 61 102 64 102 68V94H18Z" fill="#03162e" stroke="#00e5ff" strokeWidth="2.5" />
    <path d="M18 72C22 76 28 76 32 72C36 68 42 68 46 72C50 76 56 76 60 72C64 68 70 68 74 72C78 76 84 76 88 72C92 68 98 68 102 72" stroke="#00e5ff" strokeWidth="2.8" strokeLinecap="round" fill="none" />
    <rect x="36" y="44" width="7" height="17" rx="2" fill="#03162e" stroke="#00e5ff" strokeWidth="2" />
    <line x1="37" y1="48" x2="42" y2="48" stroke="#00e5ff" strokeWidth="1.5" />
    <line x1="37" y1="53" x2="42" y2="53" stroke="#00e5ff" strokeWidth="1.5" />
    <rect x="56.5" y="42" width="7" height="19" rx="2" fill="#03162e" stroke="#00e5ff" strokeWidth="2" />
    <line x1="57.5" y1="47" x2="62.5" y2="47" stroke="#00e5ff" strokeWidth="1.5" />
    <line x1="57.5" y1="52" x2="62.5" y2="52" stroke="#00e5ff" strokeWidth="1.5" />
    <rect x="77" y="44" width="7" height="17" rx="2" fill="#03162e" stroke="#00e5ff" strokeWidth="2" />
    <line x1="78" y1="48" x2="83" y2="48" stroke="#00e5ff" strokeWidth="1.5" />
    <line x1="78" y1="53" x2="83" y2="53" stroke="#00e5ff" strokeWidth="1.5" />
    <line x1="16" y1="46" x2="24" y2="52" stroke="#00e5ff" strokeWidth="2.5" strokeLinecap="round" />
    <line x1="22" y1="36" x2="28" y2="40" stroke="#00e5ff" strokeWidth="2.5" strokeLinecap="round" />
    <line x1="96" y1="40" x2="102" y2="36" stroke="#00e5ff" strokeWidth="2.5" strokeLinecap="round" />
    <line x1="100" y1="52" x2="108" y2="46" stroke="#00e5ff" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);