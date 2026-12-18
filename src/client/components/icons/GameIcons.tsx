import React from 'react';
import type {
  CardColor,
  ColoredDie,
  DieColor,
  PlayerColor,
  ResourceBundle,
  ResourceType,
} from '../../../engine/types';
import { RESOURCE_LABELS } from '../uiHelpers';

interface IconProps {
  size?: number;
  className?: string;
}

const NUM_STROKE_STYLE: React.CSSProperties = {
  paintOrder: 'stroke fill',
  stroke: '#241308',
  strokeWidth: '4.4px',
  strokeLinejoin: 'round',
};

// ================= 100% 原創對齊原版桌遊配色之底層 Icon（零 Emoji、零微小文字、零網頁框） =================
export const ResourceIcon: React.FC<
  IconProps & {
    type: ResourceType;
    value?: number | string;
    subCost?: number;
    isEndgame?: boolean;
  }
> = ({ type, size = 22, className = '', value, subCost, isEndgame = false }) => {
  switch (type) {
    case 'wood':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          className={`shrink-0 overflow-visible drop-shadow-[0_1.5px_1px_rgba(0,0,0,0.35)] ${className}`}
          aria-label="木頭"
        >
          <rect x="2" y="18" width="21" height="9" rx="3" fill="#8b5222" stroke="#261307" strokeWidth="2.2" />
          <circle cx="23" cy="22.5" r="4.5" fill="#e5b97d" stroke="#261307" strokeWidth="2" />
          <rect x="7" y="9" width="21" height="9" rx="3" fill="#aa672e" stroke="#261307" strokeWidth="2.2" />
          <circle cx="28" cy="13.5" r="4.5" fill="#f3cd95" stroke="#261307" strokeWidth="2" />
          <path d="M9 13.5h11M5 22.5h10" stroke="#5b3312" strokeWidth="1.5" strokeLinecap="round" />
          {value !== undefined && (
            <text
              x="27"
              y="33"
              textAnchor="middle"
              fill="#fffdf5"
              fontSize="16.5"
              fontWeight="900"
              style={NUM_STROKE_STYLE}
            >
              {value}
            </text>
          )}
        </svg>
      );

    case 'stone':
      // 天然粗鑿圓角暖灰山石（非金屬鐵錠）
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          className={`shrink-0 overflow-visible drop-shadow-[0_1.5px_1px_rgba(0,0,0,0.35)] ${className}`}
          aria-label="石頭"
        >
          <path
            d="M4 25 L6 14 L14 9 L24 11 L30 19 L27 28 L10 29 Z"
            fill="#9c9487"
            stroke="#2a1c12"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M6 14 L14 9 L24 11 L20 17 L11 18 Z" fill="#ccc5b8" />
          <path d="M20 17 L24 11 L30 19 L25 23 Z" fill="#7d766b" />
          <path d="M11 18 L20 17 L18 26 L7 25 Z" fill="#b3aba0" />
          <path
            d="M15 26 L18 19 L27 18 L32 23 L30 30 L18 30 Z"
            fill="#b8b0a3"
            stroke="#2a1c12"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path d="M18 19 L27 18 L25 23 L19 24 Z" fill="#ded8cc" />
          <path d="M25 23 L32 23 L30 30 L24 29 Z" fill="#827b70" />
          <path
            d="M11 15 L14 14 M22 25 L25 26"
            stroke="#575047"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          {value !== undefined && (
            <text
              x="27"
              y="33"
              textAnchor="middle"
              fill="#fffdf5"
              fontSize="16.5"
              fontWeight="900"
              style={NUM_STROKE_STYLE}
            >
              {value}
            </text>
          )}
        </svg>
      );

    case 'servant':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          className={`shrink-0 overflow-visible drop-shadow-[0_1.5px_1px_rgba(0,0,0,0.35)] ${className}`}
          aria-label="僕人"
        >
          <circle cx="17" cy="9" r="5" fill="#a855f7" stroke="#280d42" strokeWidth="2.2" />
          <path
            d="M9 17.5C9 15 11.5 14 17 14C22.5 14 25 15 25 17.5L28 21.5L24 23.5L23 21.5L24.5 31.5H19.5L17 25.5L14.5 31.5H9.5L11 21.5L10 23.5L6 21.5L9 17.5Z"
            fill="#8b2fd9"
            stroke="#280d42"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {value !== undefined && (
            <text
              x="27"
              y="33"
              textAnchor="middle"
              fill="#fffdf5"
              fontSize="16.5"
              fontWeight="900"
              style={NUM_STROKE_STYLE}
            >
              {value}
            </text>
          )}
        </svg>
      );

    case 'coin':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          className={`shrink-0 drop-shadow-[0_1.5px_1px_rgba(0,0,0,0.35)] ${className}`}
          aria-label="金錢"
        >
          <circle cx="18" cy="18" r="15" fill="#e5a817" stroke="#3b2104" strokeWidth="2.4" />
          <circle cx="18" cy="18" r="11.2" fill="#ffe169" stroke="#9e6409" strokeWidth="1.5" />
          {value !== undefined ? (
            <text
              x="18"
              y="23.5"
              textAnchor="middle"
              fill="#3b1f04"
              fontSize="17.5"
              fontWeight="900"
            >
              {value}
            </text>
          ) : (
            <path
              d="M18 10L20 15L25 15L21 18.5L22.5 24L18 20.8L13.5 24L15 18.5L11 15L16 15Z"
              fill="#a86407"
            />
          )}
        </svg>
      );

    case 'military':
      // 原版桌遊配色：深綠騎士盾牌 ＋ 背後交叉銀色長劍
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={`shrink-0 overflow-visible drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.4)] ${className}`}
          aria-label="軍事點數"
        >
          <g stroke="#24150a" strokeWidth="1.8" strokeLinejoin="round">
            <path d="M7 5 L12 7 L34 31 L31 34 L9 10 Z" fill="#dbe1e8" />
            <path d="M5 10 L11 4 L13 6 L7 12 Z" fill="#d49b2a" />
            <circle cx="6.5" cy="5.5" r="2.2" fill="#f3c84d" />
          </g>
          <g stroke="#24150a" strokeWidth="1.8" strokeLinejoin="round">
            <path d="M33 5 L28 7 L6 31 L9 34 L31 10 Z" fill="#eef2f6" />
            <path d="M35 10 L29 4 L27 6 L33 12 Z" fill="#d49b2a" />
            <circle cx="33.5" cy="5.5" r="2.2" fill="#f3c84d" />
          </g>
          <path
            d="M20 6 L31 10 V20 C31 27 26.2 31.8 20 34.5 C13.8 31.8 9 27 9 20 V10 L20 6 Z"
            fill="#1e6f3d"
            stroke="#182b1d"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M20 9 L28.2 12 V19.8 C28.2 25.2 24.5 29 20 31.3 C15.5 29 11.8 25.2 11.8 19.8 V12 L20 9 Z"
            fill="#2a8a4e"
            stroke="#cbd5e1"
            strokeWidth="1.5"
          />
          {value !== undefined && (
            <text
              x="20"
              y="25.5"
              textAnchor="middle"
              fill="#fffdf5"
              fontSize="16.5"
              fontWeight="900"
              style={NUM_STROKE_STYLE}
            >
              {value}
            </text>
          )}
          {subCost !== undefined && (
            <>
              <circle cx="33" cy="33" r="8.5" fill="#143d22" stroke="#fde047" strokeWidth="1.8" />
              <text
                x="33"
                y="36.5"
                textAnchor="middle"
                fill="#fde047"
                fontSize="11"
                fontWeight="900"
              >
                -{subCost}
              </text>
            </>
          )}
        </svg>
      );

    case 'faith': {
      // 還原原版桌遊：深紅文藝復興尖葉鳶尾天主教十字架（深外框＋淺銀白內緣＋左下白邊紅字襯線數字）
      const crossPath =
        'M18.8 15.3 V12.2 Q18.4 10.6 15.6 10.2 Q18.8 7.4 21 2.6 Q23.2 7.4 26.4 10.2 Q23.6 10.6 23.2 12.2 V15.3 H26.2 Q27.8 14.9 28.2 12.2 Q31.2 15.3 36.8 17.5 Q31.2 19.7 28.2 22.8 Q27.8 20.1 26.2 19.7 H23.2 V33.2 Q23.6 34.8 26.4 35.4 Q23.2 38.4 21 43.4 Q18.8 38.4 15.6 35.4 Q18.4 34.8 18.8 33.2 V19.7 H15.8 Q14.2 20.1 13.8 22.8 Q10.8 19.7 5.2 17.5 Q10.8 15.3 13.8 12.2 Q14.2 14.9 15.8 15.3 Z';
      const valStr = value !== undefined ? String(value) : '';
      const isDoubleDigit = valStr.length >= 2;
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 42 46"
          className={`shrink-0 overflow-visible drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.45)] ${className}`}
          aria-label="信仰點數"
        >
          {/* 外層深灰棕描邊 */}
          <path
            d={crossPath}
            fill="none"
            stroke="#362c2e"
            strokeWidth="5.2"
            strokeLinejoin="round"
          />
          {/* 中層淺銀白光暈描邊 */}
          <path
            d={crossPath}
            fill="none"
            stroke="#e3d7d9"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          {/* 內層深緋紅十字架本體 */}
          <path
            d={crossPath}
            fill="#a30e17"
            stroke="#66060c"
            strokeWidth="0.65"
            strokeLinejoin="round"
          />
          {/* 十字核心微立體亮紅脊線 */}
          <path
            d="M21 7.2 V38.5 M10 17.5 H32"
            stroke="#d4202b"
            strokeWidth="1.35"
            strokeLinecap="round"
            opacity="0.6"
          />
          {value !== undefined && (
            <text
              x={isDoubleDigit ? '13.5' : '11.5'}
              y="36.5"
              textAnchor="middle"
              fill="#a30e17"
              fontSize={isDoubleDigit ? '19' : '23'}
              fontWeight="900"
              style={{
                fontFamily: 'Georgia, "Times New Roman", serif',
                paintOrder: 'stroke fill',
                stroke: '#ffffff',
                strokeWidth: 4.8,
                strokeLinejoin: 'round',
              }}
            >
              {value}
            </text>
          )}
        </svg>
      );
    }

    case 'vp':
      // 原版桌遊配色：紅底金邊紋章勝利盾（紫卡終局加雙側金桂冠枝葉，零中文字）
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 44 44"
          className={`shrink-0 overflow-visible drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.42)] ${className}`}
          aria-label="勝利點數 VP"
        >
          {isEndgame && (
            <>
              <path
                d="M7 30 C3 22 4 13 11 8 M8 27 L4 24 M7 21 L3 18 M9 15 L6 12"
                stroke="#eab308"
                strokeWidth="2.6"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M37 30 C41 22 40 13 33 8 M36 27 L40 24 M37 21 L41 18 M35 15 L38 12"
                stroke="#eab308"
                strokeWidth="2.6"
                strokeLinecap="round"
                fill="none"
              />
            </>
          )}
          <path
            d="M22 4 L35 9.5 V21.5 C35 30 29.2 35.8 22 39.5 C14.8 35.8 9 30 9 21.5 V9.5 L22 4 Z"
            fill="#991b1b"
            stroke="#2d0a0a"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M22 7.5 L31.8 11.8 V21 C31.8 27.6 27.4 32.2 22 35.2 C16.6 32.2 12.2 27.6 12.2 21 V11.8 L22 7.5 Z"
            fill="#dc2626"
            stroke="#facc15"
            strokeWidth="1.8"
          />
          <circle cx="22" cy="11.5" r="2" fill="#fde047" />
          {value !== undefined ? (
            <text
              x="22"
              y="27.5"
              textAnchor="middle"
              fill={String(value).startsWith('-') ? '#fecaca' : '#fffdf5'}
              fontSize={String(value).length >= 2 ? '16' : '18.5'}
              fontWeight="900"
              style={NUM_STROKE_STYLE}
            >
              {value}
            </text>
          ) : (
            <path
              d="M22 15 L24.2 20 L29.5 20.5 L25.5 24 L26.7 29.2 L22 26.5 L17.3 29.2 L18.5 24 L14.5 20.5 L19.8 20 Z"
              fill="#fde047"
            />
          )}
        </svg>
      );
  }
};

// 底部木質托盤專用：堆疊實體資源堆（石頭已同步改為天然圓角山石堆）
export const ResourcePileGraphic: React.FC<{ type: ResourceType }> = ({ type }) => {
  switch (type) {
    case 'wood':
      return (
        <svg width="46" height="32" viewBox="0 0 48 34" className="drop-shadow-sm">
          <g stroke="#2b170a" strokeWidth="1.7">
            <rect x="4" y="18" width="24" height="9" rx="3" fill="#8a5223" />
            <circle cx="28" cy="22.5" r="4.5" fill="#e2b478" />
            <rect x="16" y="16" width="24" height="9" rx="3" fill="#9c5d28" />
            <circle cx="40" cy="20.5" r="4.5" fill="#ecc38c" />
            <rect x="10" y="9" width="24" height="9" rx="3" fill="#b16c32" />
            <circle cx="34" cy="13.5" r="4.5" fill="#f2cf9e" />
          </g>
        </svg>
      );
    case 'stone':
      return (
        <svg width="46" height="32" viewBox="0 0 48 34" className="drop-shadow-sm">
          <g stroke="#2a1c12" strokeWidth="1.7" strokeLinejoin="round">
            <path d="M4 26 L7 16 L16 12 L25 15 L28 24 L22 30 L8 30 Z" fill="#9c9487" />
            <path d="M7 16 L16 12 L25 15 L19 20 L10 20 Z" fill="#ccc5b8" />
            <path d="M22 27 L25 17 L35 14 L43 19 L42 29 L28 30 Z" fill="#b3aba0" />
            <path d="M25 17 L35 14 L40 20 L29 22 Z" fill="#ded8cc" />
            <path d="M14 17 L17 9 L27 7 L34 12 L31 19 L18 20 Z" fill="#b8b0a3" />
            <path d="M17 9 L27 7 L31 12 L21 13 Z" fill="#e6e0d4" />
          </g>
        </svg>
      );
    case 'servant':
      return (
        <svg width="46" height="32" viewBox="0 0 48 34" className="drop-shadow-sm">
          {[
            { x: 11, y: 11, fill: '#7e22ce' },
            { x: 24, y: 9, fill: '#9333ea' },
            { x: 37, y: 11, fill: '#7e22ce' },
            { x: 18, y: 18, fill: '#a855f7' },
            { x: 31, y: 18, fill: '#a855f7' },
          ].map((m, idx) => (
            <g key={idx} transform={`translate(${m.x - 8},${m.y - 7})`} stroke="#2b1044" strokeWidth="1.4">
              <circle cx="8" cy="4.2" r="2.6" fill={m.fill} />
              <path
                d="M4 8.5C4 7.3 5.5 7 8 7C10.5 7 12 7.3 12 8.5L13.6 10.5L11.5 11.4L12.2 16H9.2L8 13.2L6.8 16H3.8L4.5 11.4L2.4 10.5L4 8.5Z"
                fill={m.fill}
                strokeLinejoin="round"
              />
            </g>
          ))}
        </svg>
      );
    case 'coin':
      return (
        <svg width="46" height="32" viewBox="0 0 48 34" className="drop-shadow-sm">
          <g stroke="#3d2204" strokeWidth="1.6">
            <ellipse cx="15" cy="23" rx="9" ry="5.5" fill="#ca8a04" />
            <ellipse cx="15" cy="20" rx="9" ry="5.5" fill="#facc15" />
            <ellipse cx="32" cy="24" rx="9" ry="5.5" fill="#ca8a04" />
            <ellipse cx="32" cy="21" rx="9" ry="5.5" fill="#fde047" />
            <ellipse cx="24" cy="14" rx="9" ry="5.5" fill="#ca8a04" />
            <ellipse cx="24" cy="11" rx="9" ry="5.5" fill="#fef08a" />
          </g>
        </svg>
      );
    default:
      return <ResourceIcon type={type} size={28} />;
  }
};

export const PrivilegeIcon: React.FC<IconProps & { count?: number }> = ({
  size = 24,
  className = '',
  count,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 36 36"
    className={`shrink-0 overflow-visible drop-shadow-[0_1.5px_1px_rgba(0,0,0,0.35)] ${className}`}
    aria-label="議會特權"
  >
    <path
      d="M7 8C7 5.8 8.8 4.5 11 4.5H27.5C29.4 4.5 31 6 31 8C31 10 29.4 11.5 27.5 11.5H26V27.5C26 29.4 24.4 31 22.5 31H8C6 31 4.5 29.4 4.5 27.5C4.5 25.6 6 24 8 24H9.5V8H7Z"
      fill="#f5e6c4"
      stroke="#3b2312"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <path d="M13.5 12.5H22.5M13.5 17H21" stroke="#8c6239" strokeWidth="2" strokeLinecap="round" />
    <circle cx="20.5" cy="23.5" r="3.8" fill="#dc2626" stroke="#450a0a" strokeWidth="1.6" />
    {count !== undefined && count > 1 && (
      <text
        x="29"
        y="33"
        textAnchor="middle"
        fill="#fffdf5"
        fontSize="16"
        fontWeight="900"
        style={NUM_STROKE_STYLE}
      >
        ×{count}
      </text>
    )}
  </svg>
);

// 原版桌遊經典圖示：立即效果閃電符號（金黃立體閃電＋深棕描邊，一眼區分「花費」與「立即獲得」）
export const ImmediateLightningIcon: React.FC<IconProps> = ({
  size = 20,
  className = '',
}) => (
  <svg
    width={Math.round(size * 0.78)}
    height={size}
    viewBox="0 0 34 44"
    className={`shrink-0 overflow-visible drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.42)] ${className}`}
    aria-label="立即效果"
  >
    <path
      d="M20.5 2.5 L5.5 23.5 H16.5 L12.5 41.5 L28.5 19.5 H17.5 L20.5 2.5 Z"
      fill="#facc15"
      stroke="#2b170a"
      strokeWidth="2.8"
      strokeLinejoin="round"
    />
    {/* 內部金光高光面 */}
    <path
      d="M18.8 6.5 L9 21 H17.6 L15.4 33 L24.8 21.5 H16.5 Z"
      fill="#fef08a"
      opacity="0.72"
    />
  </svg>
);

// 原版桌遊經典圖示：兩張議會特權卷軸中間加醒目「≠」，代表必須選擇兩種不同獎勵
export const DifferentPrivilegesIcon: React.FC<{
  size?: number;
  count?: number;
  className?: string;
}> = ({ size = 28, count = 2, className = '' }) => (
  <span
    className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
    title={`獲得 ${count} 個不同的議會特權（不可重複選擇同一項）`}
  >
    <PrivilegeIcon size={size} />
    <span
      style={{
        width: Math.max(15, Math.round(size * 0.58)),
        height: Math.max(15, Math.round(size * 0.58)),
        fontSize: Math.max(11, Math.round(size * 0.44)),
      }}
      className="-mx-1.5 z-10 rounded-full bg-[#991b1b] border-[1.5px] border-[#fde68a] text-[#fffdf5] font-black flex items-center justify-center leading-none shadow"
    >
      ≠
    </span>
    <PrivilegeIcon size={size} />
    {count > 2 && (
      <span className="ml-0.5 text-[11px] font-black text-[#3b2312]">
        ×{count}
      </span>
    )}
  </span>
);

// 原版桌遊收成符號：綠色圓徽 ＋ 經典彎月銀刃伐木斧頭（輪廓銳利、零微小文字！）
export const HarvestIcon: React.FC<IconProps & { value?: number | string }> = ({
  size = 28,
  className = '',
  value,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    className={`shrink-0 overflow-visible drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.4)] ${className}`}
    aria-label="收成"
  >
    <circle cx="24" cy="24" r="20.5" fill="#1b6b3a" stroke="#1f1309" strokeWidth="2.8" />
    <circle cx="24" cy="24" r="16.5" fill="#258549" stroke="#d9f99d" strokeWidth="1.5" />
    {/* 經典微彎木柄（由左下斜上至右上） */}
    <path
      d="M14 36 C17 31 23 23 30 13"
      stroke="#3b1d08"
      strokeWidth="6.4"
      strokeLinecap="round"
      fill="none"
    />
    <path
      d="M14 36 C17 31 23 23 30 13"
      stroke="#c27838"
      strokeWidth="3.6"
      strokeLinecap="round"
      fill="none"
    />
    {/* 斧頭背部鐵鎚端（左上） */}
    <path
      d="M23 14 L27 10 L31 14 L27 18 Z"
      fill="#64748b"
      stroke="#1e293b"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    {/* 經典張開彎月形斧刃（往右下方張開，一眼辨識是斧頭！） */}
    <path
      d="M27 14 C31 12 35 14 38 19 C36 25 32 29 26 30 C25 25 25 20 23 17 Z"
      fill="#cbd5e1"
      stroke="#1e293b"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    {/* 銳利亮銀斧刃邊緣 */}
    <path
      d="M35 15.5 C36.8 18 37.2 21 35 24.5 C33 27.5 30 29 26.8 29.5"
      stroke="#ffffff"
      strokeWidth="2.2"
      strokeLinecap="round"
      fill="none"
    />
    {value !== undefined && (
      <>
        <circle cx="36" cy="36" r="10.5" fill="#f5e6c4" stroke="#24150a" strokeWidth="2.2" />
        <text
          x="36"
          y="41.5"
          textAnchor="middle"
          fill="#174a29"
          fontSize="16"
          fontWeight="900"
        >
          {value}
        </text>
      </>
    )}
  </svg>
);

// 原版桌遊生產符號：橘黃色立體工匠齒輪（數字置中於核心，零微小文字！）
export const ProductionIcon: React.FC<IconProps & { value?: number | string }> = ({
  size = 28,
  className = '',
  value,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    className={`shrink-0 overflow-visible drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.4)] ${className}`}
    aria-label="生產"
  >
    <g fill="#d97706" stroke="#291506" strokeWidth="2.2" strokeLinejoin="round">
      <rect x="20.5" y="3" width="7" height="42" rx="2" />
      <rect x="3" y="20.5" width="42" height="7" rx="2" />
      <rect x="20.5" y="3" width="7" height="42" rx="2" transform="rotate(45 24 24)" />
      <rect x="20.5" y="3" width="7" height="42" rx="2" transform="rotate(-45 24 24)" />
    </g>
    <circle cx="24" cy="24" r="15.5" fill="#f59e0b" stroke="#291506" strokeWidth="2.4" />
    <circle cx="24" cy="24" r="11" fill="#fef3c7" stroke="#92400e" strokeWidth="1.8" />
    {value !== undefined ? (
      <text
        x="24"
        y="30.5"
        textAnchor="middle"
        fill="#6b3406"
        fontSize="19"
        fontWeight="900"
      >
        {value}
      </text>
    ) : (
      <circle cx="24" cy="24" r="4.5" fill="#b45309" stroke="#291506" strokeWidth="1.8" />
    )}
  </svg>
);

const CARD_ICON_FILL: Record<CardColor, { fill: string; inner: string; stroke: string }> = {
  territory: { fill: '#1b6e3d', inner: '#34a862', stroke: '#1c1208' },
  character: { fill: '#1b4f8a', inner: '#3b82f6', stroke: '#1c1208' },
  building: { fill: '#b4690e', inner: '#eab308', stroke: '#1c1208' },
  venture: { fill: '#5b2185', inner: '#9333ea', stroke: '#1c1208' },
};

// 對齊原版桌遊：代表「特定顏色發展卡」（如「拿黃卡時點數 +2」、「每張綠卡給分」）的彩色卡牌圖示，取代易誤解的城堡造型
export const TowerMiniIcon: React.FC<
  IconProps & { color: CardColor; label?: string }
> = ({ color, size = 18, className = '', label }) => {
  const palette = CARD_ICON_FILL[color];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 48"
      className={`shrink-0 overflow-visible drop-shadow-[0_1.5px_1px_rgba(0,0,0,0.38)] ${className}`}
    >
      <rect
        x="7"
        y="4"
        width="30"
        height="40"
        rx="4"
        fill={palette.fill}
        stroke={palette.stroke}
        strokeWidth="2.8"
      />
      <rect
        x="11"
        y="8"
        width="22"
        height="32"
        rx="2"
        fill={palette.inner}
        stroke="#f5e6c4"
        strokeWidth="1.6"
      />
      {label !== undefined && (
        <text
          x="22"
          y="30"
          textAnchor="middle"
          fill="#fffdf5"
          fontSize="18"
          fontWeight="900"
          style={NUM_STROKE_STYLE}
        >
          {label}
        </text>
      )}
    </svg>
  );
};

// 原版桌遊經典圖示：免費高塔行動（四色條紋卡＝任一高塔，單色卡＝指定高塔；右下疊加米白點數骰塊數字）
export const BonusTowerActionIcon: React.FC<{
  allowedColors: CardColor[];
  baseValue: number;
  size?: number;
  className?: string;
}> = ({ allowedColors, baseValue, size = 36, className = '' }) => {
  const isAnyColor = allowedColors.length === 0 || allowedColors.length >= 4;
  // 對齊實體桌遊圖 1 順序：綠 → 黃 → 紫 → 藍
  const stripeColors: CardColor[] = isAnyColor
    ? ['territory', 'building', 'venture', 'character']
    : allowedColors;
  const bandHeight = 24 / stripeColors.length;

  const COLOR_BAND_HEX: Record<CardColor, string> = {
    territory: '#22a055',
    character: '#2563eb',
    building: '#eab308',
    venture: '#7e22ce',
  };

  return (
    <svg
      width={Math.round(size * 1.08)}
      height={size}
      viewBox="0 0 48 44"
      className={`shrink-0 overflow-visible drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.42)] ${className}`}
      aria-label={
        isAnyColor
          ? `免費執行點數 ${baseValue} 任一高塔行動`
          : `免費執行點數 ${baseValue} 指定高塔行動`
      }
    >
      {/* 左上：直式發展卡剪影（白邊＋深棕外框） */}
      <rect
        x="3.5"
        y="2"
        width="23"
        height="32"
        rx="3"
        fill="#fffdf5"
        stroke="#24150a"
        strokeWidth="2.3"
      />
      {/* 卡片內部色塊（不指定色＝四色橫條；指定色＝對應單色） */}
      <g>
        {stripeColors.map((c, idx) => (
          <rect
            key={`${c}-${idx}`}
            x="6.5"
            y={5 + idx * bandHeight}
            width="17"
            height={bandHeight + 0.3}
            fill={COLOR_BAND_HEX[c]}
          />
        ))}
        <rect
          x="6.5"
          y="5"
          width="17"
          height="24"
          fill="none"
          stroke="#24150a"
          strokeWidth="0.9"
          opacity="0.45"
        />
      </g>

      {/* 右下重疊：圓角立體米白行動點數骰塊（以清晰數字取代小骰點） */}
      <rect
        x="19.5"
        y="16.5"
        width="24.5"
        height="24.5"
        rx="5.5"
        fill="#d6c6a8"
        stroke="#2b170a"
        strokeWidth="2.2"
      />
      <rect
        x="19.5"
        y="15"
        width="23"
        height="23"
        rx="5"
        fill="#f7f1e3"
        stroke="#2b170a"
        strokeWidth="2"
      />
      <circle cx="31" cy="26.5" r="8.8" fill="#fffdf7" opacity="0.85" />
      <text
        x="31"
        y="32.2"
        textAnchor="middle"
        fill="#2b170a"
        fontSize="16.5"
        fontWeight="900"
      >
        {baseValue}
      </text>
    </svg>
  );
};

// 無外框大圖示資源群（數字直接融合於實體物件，徹底去除網頁膠囊框！）
export const ResourceBundleIcons: React.FC<{
  bundle?: ResourceBundle;
  size?: number;
  signed?: boolean;
  emptyText?: string;
  compact?: boolean;
  onParchment?: boolean;
}> = ({
  bundle,
  size = 24,
  signed = false,
  emptyText = '',
  compact = false,
}) => {
  if (!bundle) {
    return emptyText ? (
      <span className="text-[11px] opacity-65 font-semibold">{emptyText}</span>
    ) : null;
  }
  const entries = Object.entries(bundle).filter(
    ([, v]) => typeof v === 'number' && v !== 0
  );
  if (entries.length === 0) {
    return emptyText ? (
      <span className="text-[11px] opacity-65 font-semibold">{emptyText}</span>
    ) : null;
  }

  return (
    <span className={`inline-flex flex-wrap items-center ${compact ? 'gap-1' : 'gap-2'}`}>
      {entries.map(([key, val]) => {
        const res = key as ResourceType;
        const n = val as number;
        const displayVal = signed ? (n > 0 ? `+${n}` : `${n}`) : n;
        return (
          <span
            key={res}
            title={`${RESOURCE_LABELS[res]} ${displayVal}`}
            className="inline-flex items-center"
          >
            <ResourceIcon type={res} size={size} value={displayVal} />
          </span>
        );
      })}
    </span>
  );
};

// 立體 6 面骰子
const PIP_POSITIONS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

const DIE_VISUAL_STYLE: Record<
  ColoredDie,
  { face: string; border: string; pip: string; shadow: string }
> = {
  black: {
    face: 'from-zinc-700 via-zinc-900 to-black',
    border: 'border-[#18120c]',
    pip: '#f5f0e6',
    shadow: 'shadow-[0_3px_0_#1a1008]',
  },
  white: {
    face: 'from-[#fffdf7] via-[#f2eadb] to-[#d9ccb2]',
    border: 'border-[#5a4129]',
    pip: '#23160d',
    shadow: 'shadow-[0_3px_0_#6b5036]',
  },
  orange: {
    face: 'from-orange-400 via-orange-600 to-orange-700',
    border: 'border-[#4a1d06]',
    pip: '#fffbeb',
    shadow: 'shadow-[0_3px_0_#5e2408]',
  },
};

export const Die3D: React.FC<{
  color: ColoredDie;
  value: number;
  size?: number;
}> = ({ color, value, size = 32 }) => {
  const st = DIE_VISUAL_STYLE[color];
  const pips = PIP_POSITIONS[Math.min(6, Math.max(1, value))] ?? PIP_POSITIONS[1];

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative rounded-lg bg-gradient-to-br border-2 ${st.face} ${st.border} ${st.shadow} flex items-center justify-center select-none`}
      title={`${color === 'black' ? '黑骰' : color === 'white' ? '白骰' : '橘骰'}：${value}`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full">
        {pips.map(([cx, cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r="10.5" fill={st.pip} />
        ))}
      </svg>
    </div>
  );
};

// 3D 等角立體木質圓柱家族棋子（還原原版實體桌遊：整顆棋身為玩家家族色，頂面嵌骰子色圓盤與點數）
const PLAYER_PAWN_PALETTE: Record<
  PlayerColor,
  {
    topRim: string;
    side: string;
    sideDark: string;
    highlight: string;
    stroke: string;
    glow: string;
  }
> = {
  red: {
    topRim: '#ef4444',
    side: '#dc2626',
    sideDark: '#991b1b',
    highlight: '#fca5a5',
    stroke: '#450a0a',
    glow: 'rgba(239,68,68,0.52)',
  },
  blue: {
    topRim: '#3b82f6',
    side: '#2563eb',
    sideDark: '#1d4ed8',
    highlight: '#93c5fd',
    stroke: '#172554',
    glow: 'rgba(59,130,246,0.52)',
  },
  green: {
    topRim: '#22c55e',
    side: '#16a34a',
    sideDark: '#15803d',
    highlight: '#86efac',
    stroke: '#052e16',
    glow: 'rgba(34,197,94,0.52)',
  },
  yellow: {
    topRim: '#fde047',
    side: '#eab308',
    sideDark: '#a16207',
    highlight: '#fef9c3',
    stroke: '#422006',
    glow: 'rgba(250,204,21,0.55)',
  },
  pink: {
    topRim: '#f472b6',
    side: '#d9468f',
    sideDark: '#9d174d',
    highlight: '#fbcfe8',
    stroke: '#500724',
    glow: 'rgba(217,70,143,0.55)',
  },
};

const NEUTRAL_WOOD_PALETTE = {
  topRim: '#e6cb99',
  side: '#c6a066',
  sideDark: '#8f6b3a',
  highlight: '#f7e7c8',
  stroke: '#38220f',
};

const DIE_CAP_THEME: Record<
  DieColor,
  { cap: string; capStroke: string; pip: string }
> = {
  black: {
    cap: '#24211f',
    capStroke: '#090705',
    pip: '#ffffff',
  },
  white: {
    cap: '#fdf9ef',
    capStroke: '#3b2616',
    pip: '#1f140c',
  },
  orange: {
    cap: '#ea580c',
    capStroke: '#431407',
    pip: '#fffbeb',
  },
  neutral: {
    cap: '#efe0be',
    capStroke: '#5c3c1b',
    pip: '#2b170a',
  },
  brown: {
    cap: '#6b4226',
    capStroke: '#2b1508',
    pip: '#fde68a',
  },
};

const TOP_ELLIPSE_PIPS: Record<number, [number, number][]> = {
  0: [],
  1: [[29, 17.5]],
  2: [
    [23.5, 15.2],
    [34.5, 19.8],
  ],
  3: [
    [22.5, 15],
    [29, 17.5],
    [35.5, 20],
  ],
  4: [
    [23.5, 14.8],
    [34.5, 14.8],
    [23.5, 20.2],
    [34.5, 20.2],
  ],
  5: [
    [23, 14.6],
    [35, 14.6],
    [29, 17.5],
    [23, 20.4],
    [35, 20.4],
  ],
  6: [
    [22.5, 14.6],
    [29, 14.6],
    [35.5, 14.6],
    [22.5, 20.4],
    [29, 20.4],
    [35.5, 20.4],
  ],
};

export const FamilyPawn: React.FC<{
  playerColor: PlayerColor;
  workerColor: DieColor;
  value: number;
  size?: 'sm' | 'md' | 'lg';
  selected?: boolean;
  ghost?: boolean;
  dragging?: boolean;
  label?: string;
}> = ({
  playerColor,
  workerColor,
  value,
  size = 'md',
  selected = false,
  ghost = false,
  dragging = false,
  label,
}) => {
  const playerPal = PLAYER_PAWN_PALETTE[playerColor];
  const isNeutral = workerColor === 'neutral';
  const bodyPal = isNeutral ? NEUTRAL_WOOD_PALETTE : playerPal;
  const dieCap = DIE_CAP_THEME[workerColor];

  const width = size === 'sm' ? 46 : size === 'lg' ? 68 : 58;
  const height = Math.round(width * 0.96);
  const clampedValue = Math.max(0, Math.min(6, value));
  const pips = TOP_ELLIPSE_PIPS[clampedValue] ?? [];
  const showNumberOverlay = value > 6 || isNeutral;

  return (
    <div
      className={`relative inline-flex flex-col items-center select-none transition-transform ${
        dragging
          ? 'scale-115 -translate-y-1 drop-shadow-[0_14px_14px_rgba(0,0,0,0.65)]'
          : selected
          ? '-translate-y-1 drop-shadow-[0_6px_8px_rgba(34,197,94,0.65)]'
          : 'drop-shadow-[0_3px_2.5px_rgba(0,0,0,0.55)]'
      } ${ghost ? 'opacity-75 animate-pulse' : ''}`}
      title={label}
    >
      <svg width={width} height={height} viewBox="0 0 58 56">
        {/* 底座玩家色柔和光環（讓放到深色高塔或行動格時一眼辨識歸屬） */}
        <ellipse
          cx="29"
          cy="43.5"
          rx="23.5"
          ry="9.5"
          fill={playerPal.glow}
          opacity={selected || dragging ? 0.65 : 0.4}
        />

        {(selected || dragging) && (
          <ellipse
            cx="29"
            cy="43.5"
            rx="25.5"
            ry="10.5"
            fill="rgba(52,211,153,0.18)"
            stroke="#4ade80"
            strokeWidth="2"
            strokeDasharray="4 3"
          />
        )}

        {/* 主體 3D 立體木柱（有色成員整顆為玩家色；中立成員上半原木＋下半寬玩家色底座） */}
        <path
          d="M8 18 V37 A21 11.5 0 0 0 50 37 V18 Z"
          fill={bodyPal.side}
          stroke={bodyPal.stroke}
          strokeWidth="2.3"
          strokeLinejoin="round"
        />

        {/* 中立成員專屬：加粗高飽和玩家色下半腰帶（50% 柱高），兼顧辨認中立與玩家歸屬 */}
        {isNeutral && (
          <path
            d="M8.8 27.5 A20.5 11 0 0 0 49.2 27.5 V36.8 A20.5 11 0 0 1 8.8 36.8 Z"
            fill={playerPal.side}
            stroke={playerPal.stroke}
            strokeWidth="1.5"
          />
        )}

        {/* 右側立體陰影面 */}
        <path
          d="M29 29.5 A21 11.5 0 0 0 50 18 V37 A21 11.5 0 0 1 29 48.5 Z"
          fill={isNeutral ? '#000000' : bodyPal.sideDark}
          opacity={isNeutral ? 0.22 : 0.55}
        />

        {/* 左側烤漆木紋高光條 */}
        <path
          d="M12.5 23.5 V38.5"
          stroke={bodyPal.highlight}
          strokeWidth="2.6"
          strokeLinecap="round"
          opacity="0.55"
        />

        {/* 頂面外環：厚實玩家家族色（中立則為原木外圈＋玩家色內環） */}
        <ellipse
          cx="29"
          cy="18"
          rx="21"
          ry="11.5"
          fill={bodyPal.topRim}
          stroke={bodyPal.stroke}
          strokeWidth="2.3"
        />

        {isNeutral && (
          <ellipse
            cx="29"
            cy="17.8"
            rx="16.8"
            ry="9.2"
            fill={playerPal.topRim}
            stroke={playerPal.stroke}
            strokeWidth="1.4"
          />
        )}

        {/* 頂面中央：骰子色圓形貼紙與點數（黑／白／橘／中立原木） */}
        <ellipse
          cx="29"
          cy="17.5"
          rx={isNeutral ? 12.2 : 14.5}
          ry={isNeutral ? 6.6 : 7.8}
          fill={dieCap.cap}
          stroke={dieCap.capStroke}
          strokeWidth="1.8"
        />

        {!showNumberOverlay ? (
          pips.map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="2.15" fill={dieCap.pip} />
          ))
        ) : (
          <text
            x="29"
            y="21.2"
            textAnchor="middle"
            fill={dieCap.pip}
            fontSize="12"
            fontWeight="900"
          >
            {value}
          </text>
        )}
      </svg>
    </div>
  );
};

/**
 * 《文藝復興家族》特殊標記原創 SVG 圖示（深炭灰金屬圓幣 ＋ 銀灰鑰匙孔紋章，對應 PDF 第 15/17 頁）
 */
export const SpecialTokenIcon: React.FC<{
  size?: number;
  count?: number;
  className?: string;
}> = ({ size = 24, count, className = '' }) => (
  <span
    className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
    style={{ width: size, height: size }}
  >
    <svg viewBox="0 0 32 32" width={size} height={size} className="drop-shadow-sm">
      <circle cx="16" cy="16" r="14.5" fill="#2c2a29" stroke="#d4af37" strokeWidth="1.8" />
      <circle cx="16" cy="16" r="11.2" fill="#3f3b38" stroke="#9ca3af" strokeWidth="1" />
      {/* 文藝復興鑰匙孔紋章輪廓 */}
      <circle cx="16" cy="12.5" r="4" fill="#d1d5db" stroke="#1c1917" strokeWidth="1.2" />
      <path
        d="M13.6 15.6 L18.4 15.6 L19.8 23.2 L12.2 23.2 Z"
        fill="#d1d5db"
        stroke="#1c1917"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="12.5" r="1.5" fill="#1c1917" />
    </svg>
    {count !== undefined && (
      <span
        className="absolute -bottom-0.5 -right-1 font-black leading-none text-white"
        style={{
          fontSize: Math.max(10, Math.round(size * 0.44)),
          textShadow: '0 1px 2px #000, 0 0 3px #000',
        }}
      >
        {count}
      </span>
    )}
  </span>
);

/**
 * 《文藝復興家族》家族紋章盾旗原創 SVG（依各家族代表雙色繪製燕尾旗幟）
 */
export const FamilyCrestIcon: React.FC<{
  accentColor: string;
  secondaryColor: string;
  size?: number;
  className?: string;
}> = ({ accentColor, secondaryColor, size = 22, className = '' }) => (
  <svg
    viewBox="0 0 28 32"
    width={size}
    height={Math.round(size * 1.14)}
    className={`shrink-0 drop-shadow-sm ${className}`}
  >
    <path
      d="M4 3 H24 V27 L14 22 L4 27 Z"
      fill={accentColor}
      stroke="#2b170a"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path d="M14 4 L22 12 L14 20 L6 12 Z" fill={secondaryColor} opacity="0.92" />
    <circle cx="14" cy="12" r="3" fill={accentColor} stroke="#fffbeb" strokeWidth="1" />
  </svg>
);

/**
 * 《文藝復興家族》領袖卡迷你原創 SVG 圖示（深棕冠頂羊皮紙卡＋金色皇冠，支援 draw / free / played / ignore_req）
 */
export const LeaderCardMiniIcon: React.FC<{
  size?: number;
  badge?: string;
  mode?: 'default' | 'draw' | 'free' | 'ignore_req';
  className?: string;
}> = ({ size = 26, badge, mode = 'default', className = '' }) => {
  const w = Math.round(size * 0.82);
  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: w, height: size }}
    >
      <svg
        viewBox="0 0 28 34"
        width={w}
        height={size}
        className="overflow-visible drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.4)]"
        aria-label="領袖卡"
      >
        <rect
          x="2"
          y="2"
          width="24"
          height="30"
          rx="3.5"
          fill="#f6ebd0"
          stroke={mode === 'free' ? '#d97706' : '#3a2210'}
          strokeWidth="2.2"
        />
        <rect x="3.2" y="3.2" width="21.6" height="8.5" rx="2" fill="#5c361a" />
        {/* 金色皇冠 */}
        <path
          d="M7 22 L8.5 14.5 L12 18 L14 13 L16 18 L19.5 14.5 L21 22 Z"
          fill="#facc15"
          stroke="#451a03"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <rect x="7" y="23" width="14" height="2.4" rx="1" fill="#b45309" />
        {mode === 'free' && (
          <g transform="translate(15, -3)">
            <circle cx="6" cy="6" r="6" fill="#16a34a" stroke="#fffbeb" strokeWidth="1.5" />
            <path
              d="M3.5 6.2 L5.3 8 L8.8 4.2"
              fill="none"
              stroke="#ffffff"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}
        {mode === 'ignore_req' && (
          <g transform="translate(13, 18)">
            <circle cx="7" cy="7" r="7.5" fill="#dc2626" stroke="#fffbeb" strokeWidth="1.5" />
            <text
              x="7"
              y="10.2"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="9.5"
              fontWeight="900"
            >
              -1
            </text>
          </g>
        )}
        {mode === 'draw' && (
          <g transform="translate(14, -3)">
            <circle cx="6.5" cy="6.5" r="6.5" fill="#2563eb" stroke="#fffbeb" strokeWidth="1.5" />
            <path
              d="M6.5 3.5 V9.5 M3.5 6.5 H9.5"
              stroke="#ffffff"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
        )}
      </svg>
      {badge && (
        <span
          className="absolute -bottom-1 -right-1 font-black leading-none text-white"
          style={{
            fontSize: Math.max(10, Math.round(size * 0.42)),
            textShadow: '0 1px 2px #000, 0 0 3px #000',
          }}
        >
          {badge}
        </span>
      )}
    </span>
  );
};

/**
 * 《文藝復興家族》上限條件標示器（MAX ≤N 或 0 禁止斜線，用於新領袖打出條件）
 */
export const MaxLimitWrap: React.FC<{
  maxValue: number;
  children: React.ReactNode;
  title?: string;
}> = ({ maxValue, children, title }) => (
  <span
    className="relative inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border border-[#b91c1c]/80 bg-[#fee2e2]/80 shadow-inner"
    title={title ?? `上限最多 ${maxValue}`}
  >
    <span className="text-[10px] font-black leading-none text-[#991b1b] tracking-tight">
      {maxValue === 0 ? '0' : `≤${maxValue}`}
    </span>
    <span className="inline-flex items-center gap-0.5">{children}</span>
  </span>
);

/**
 * 《文藝復興家族》四色扇形全發展卡圖示（用於「總發展卡數 N」與「從基礎棄牌堆免費拿卡」）
 * 若指定 onlyColor（如 #132 僅限投資卡），則顯示該專屬顏色的單色發展卡＋迴轉箭頭
 */
const SINGLE_CARD_FILL: Record<CardColor, { fill: string; stroke: string }> = {
  territory: { fill: '#2d7a46', stroke: '#182b1d' },
  character: { fill: '#2563a6', stroke: '#132540' },
  building: { fill: '#c9881b', stroke: '#452806' },
  venture: { fill: '#6e3299', stroke: '#2c1042' },
};

export const AllColorsCardIcon: React.FC<{
  size?: number;
  count?: number;
  discarded?: boolean;
  onlyColor?: CardColor;
  className?: string;
}> = ({ size = 26, count, discarded = false, onlyColor, className = '' }) => (
  <span
    className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
    style={{ width: Math.round(size * 1.15), height: size }}
  >
    <svg
      viewBox="0 0 40 34"
      width={Math.round(size * 1.15)}
      height={size}
      className="overflow-visible drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.4)]"
      aria-label={discarded ? '基礎棄牌堆發展卡' : '任意顏色發展卡'}
    >
      {onlyColor ? (
        <rect
          x="10"
          y="4"
          width="18"
          height="26"
          rx="2.5"
          fill={SINGLE_CARD_FILL[onlyColor].fill}
          stroke={SINGLE_CARD_FILL[onlyColor].stroke}
          strokeWidth="2"
        />
      ) : (
        <>
          <rect x="2" y="7" width="13" height="20" rx="2" fill="#2d7a46" stroke="#182b1d" strokeWidth="1.6" transform="rotate(-14 8 17)" />
          <rect x="9" y="5" width="13" height="20" rx="2" fill="#2563a6" stroke="#132540" strokeWidth="1.6" transform="rotate(-5 15 15)" />
          <rect x="17" y="5" width="13" height="20" rx="2" fill="#c9881b" stroke="#452806" strokeWidth="1.6" transform="rotate(6 23 15)" />
          <rect x="24" y="7" width="13" height="20" rx="2" fill="#6e3299" stroke="#2c1042" strokeWidth="1.6" transform="rotate(15 30 17)" />
        </>
      )}
      {count !== undefined && (
        <text
          x="20"
          y="23"
          textAnchor="middle"
          fill="#fffdf5"
          fontSize="16"
          fontWeight="900"
          style={NUM_STROKE_STYLE}
        >
          {count}
        </text>
      )}
      {discarded && (
        <g transform="translate(22, 16)">
          <circle cx="8" cy="8" r="8" fill="#1e293b" stroke="#fde68a" strokeWidth="1.5" />
          <path
            d="M4.5 9.5 C4.5 6 7 4.5 10.5 5.5 M9 3.5 L11.5 5.8 L8.8 7.6"
            fill="none"
            stroke="#fde047"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  </span>
);

/**
 * 《文藝復興家族》第 5 座特殊高塔免塔稅原創 SVG 圖示（#126 秘塔守門人）
 */
export const SpecialTowerNoTaxIcon: React.FC<{ size?: number }> = ({ size = 26 }) => (
  <svg
    viewBox="0 0 42 32"
    width={Math.round(size * 1.3)}
    height={size}
    className="shrink-0 overflow-visible drop-shadow-sm"
    aria-label="第 5 特殊高塔免付 3 金錢塔稅"
  >
    {/* 第 5 座灰石高塔輪廓 */}
    <path
      d="M4 29 V9 H6 V6 H9 V9 H12 V6 H15 V9 H17 V29 Z"
      fill="#57534e"
      stroke="#1c1917"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <text x="10.5" y="23" textAnchor="middle" fill="#fde68a" fontSize="11" fontWeight="900">
      5
    </text>
    {/* 劃掉的 3 金錢 */}
    <circle cx="30" cy="17" r="9.5" fill="#eab308" stroke="#451a03" strokeWidth="1.8" />
    <text x="30" y="21.2" textAnchor="middle" fill="#451a03" fontSize="12" fontWeight="900">
      3
    </text>
    <line x1="21.5" y1="25.5" x2="38.5" y2="8.5" stroke="#dc2626" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

/**
 * 《文藝復興家族》標記置於卡片／市集連動原創 SVG 圖示（#101/#106/#116/#128）
 */
export const SlottedTokenIcon: React.FC<{
  size?: number;
  variant?: 'activate' | 'market';
}> = ({ size = 26, variant = 'activate' }) => (
  <span className="inline-flex items-center gap-0.5 shrink-0">
    {variant === 'market' && (
      <svg
        viewBox="0 0 32 28"
        width={Math.round(size * 1.05)}
        height={Math.round(size * 0.92)}
        className="shrink-0 drop-shadow-sm"
        aria-label="市集"
      >
        {/* 紅白條紋市集遮棚 */}
        <path
          d="M3 11 L7 4 H25 L29 11 Z"
          fill="#dc2626"
          stroke="#3b1212"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M11 4 L10 11 M16 4 V11 M21 4 L22 11" stroke="#fef3c7" strokeWidth="2.4" />
        <rect x="6" y="11" width="20" height="14" rx="1.5" fill="#f5e6c4" stroke="#3b2312" strokeWidth="1.8" />
        <rect x="11" y="15" width="10" height="10" fill="#92400e" />
      </svg>
    )}
    <span className="inline-flex items-center justify-center p-0.5 rounded-md border-2 border-dashed border-[#b45309] bg-[#fef3c7]/80">
      <SpecialTokenIcon size={Math.max(18, size - 4)} />
    </span>
  </span>
);

/**
 * 《文藝復興家族》軍事軌躍升第 1 名原創 SVG 圖示（#139）
 */
export const MilitaryFirstIcon: React.FC<{ size?: number }> = ({ size = 26 }) => (
  <svg
    viewBox="0 0 42 32"
    width={Math.round(size * 1.3)}
    height={size}
    className="shrink-0 overflow-visible drop-shadow-sm"
    aria-label="軍事軌躍升至第 1 名"
  >
    <path
      d="M12 4 L21 8 V16.5 C21 22.5 17 26.5 12 29 C7 26.5 3 22.5 3 16.5 V8 Z"
      fill="#16a34a"
      stroke="#14532d"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M23 18 H32 M29 13 L34 18 L29 23"
      fill="none"
      stroke="#b45309"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <text
      x="35"
      y="14"
      textAnchor="middle"
      fill="#fef08a"
      fontSize="12"
      fontWeight="900"
      style={NUM_STROKE_STYLE}
    >
      1°
    </text>
  </svg>
);

/**
 * 《文藝復興家族》額外免費啟動另 1 張建築／領地卡圖示（#114/#140/#144）
 */
export const ExtraCardActivateIcon: React.FC<{
  size?: number;
  targetColor: 'building' | 'territory' | 'building_or_territory';
  count?: number;
}> = ({ size = 24, targetColor, count = 1 }) => (
  <span className="inline-flex items-center gap-0.5 shrink-0">
    {targetColor === 'building_or_territory' ? (
      <>
        <TowerMiniIcon color="building" size={size} />
        <span className="text-[11px] font-black text-[#6b4423]">/</span>
        <TowerMiniIcon color="territory" size={size} />
      </>
    ) : (
      <TowerMiniIcon color={targetColor} size={size} />
    )}
    <ImmediateLightningIcon size={Math.max(14, size - 4)} />
    {count > 1 && (
      <span className="text-[11px] font-black text-[#7c2d12]">×{count}</span>
    )}
  </span>
);
