import React, { useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  Copy,
  Crown,
  Eye,
  Link2,
  LogOut,
  ScrollText,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GameState } from '../../engine/types';
import type { TrayDensity } from '../hooks/useStageScale';
import { isSoundMuted, playSoftWoodTap, setSoundMuted } from '../sound';
import { Die3D } from './icons/GameIcons';

interface TopBarProps {
  G: GameState;
  matchID: string;
  density?: TrayDensity;
  stageWidthPx?: number;
  isConnected: boolean;
  isSpectator?: boolean;
  spectatorCount?: number;
  showOpponentPanel?: boolean;
  showInfoDrawer: boolean;
  showRulebook: boolean;
  onToggleOpponentPanel?: () => void;
  onToggleInfoDrawer: () => void;
  onToggleRulebook: () => void;
  onLeave: () => void;
}

const SPECIAL_PHASE_LABEL: Partial<Record<GameState['phase'], string>> = {
  LOBBY: '等待加入',
  SETUP_DRAFT: '開局輪抽',
  VATICAN_REPORT: '教廷開示',
  GAME_OVER: '遊戲結束',
};

export const TopBar: React.FC<TopBarProps> = ({
  G,
  matchID,
  density = 'compact',
  stageWidthPx,
  isConnected,
  isSpectator = false,
  spectatorCount = 0,
  showOpponentPanel = false,
  showInfoDrawer,
  showRulebook,
  onToggleOpponentPanel,
  onToggleInfoDrawer,
  onToggleRulebook,
  onLeave,
}) => {
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());

  const specialPhase = SPECIAL_PHASE_LABEL[G.phase];

  const activeBot = (() => {
    if (G.phase === 'LOBBY' || G.phase === 'GAME_OVER') return null;
    if (G.phase === 'SETUP_DRAFT' && G.setupDraft) {
      if (G.setupDraft.stage === 'BONUS_TILE') {
        const pid =
          G.setupDraft.bonusTileOrder[G.setupDraft.bonusTileTurnIndex];
        const p = pid ? G.players[pid] : undefined;
        return p?.isBot ? p : null;
      }
      if (G.setupDraft.stage === 'LEADERS') {
        const thinkingBotId = G.turnOrder.find(
          (id) =>
            G.players[id]?.isBot &&
            G.setupDraft?.leaderPendingPicks[id] === null
        );
        return thinkingBotId ? G.players[thinkingBotId] : null;
      }
      return null;
    }
    const activeId =
      G.pendingActions.length > 0
        ? G.pendingActions[0].playerId
        : G.phase === 'ACTION'
        ? G.turnOrder[G.currentPlayerIndex]
        : null;
    const activePlayer = activeId ? G.players[activeId] : undefined;
    return activePlayer?.isBot ? activePlayer : null;
  })();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(matchID);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyInviteLink = async () => {
    try {
      const url = new URL(window.location.href);
      url.search = '';
      url.searchParams.set('join', matchID);
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
    if (!next) {
      playSoftWoodTap();
    }
  };

  return (
    <header className="relative z-30 px-2 pt-0.5 pb-0 pointer-events-none">
      {/* 精簡文藝復興羊皮紙頂部卷軸（骰子已移至左上欄、移除行動階段／縮放／P1） */}
      <div
        style={{
          maxWidth: stageWidthPx ? `${Math.max(stageWidthPx, 860)}px` : '1240px',
        }}
        className="pointer-events-auto w-full mx-auto flex items-center justify-center"
      >
        {/* 左卷軸捲耳 */}
        <div
          className={`hidden sm:block w-3 rounded-l-md bg-gradient-to-r from-[#b9955e] via-[#ebd7ab] to-[#c7a36a] border-2 border-r-0 border-[#3b2414] shadow-md shrink-0 ${
            density === 'ultra' ? 'h-7' : density === 'compact' ? 'h-8' : 'h-9'
          }`}
        />

        <div
          className={`parchment-scroll flex-1 rounded-lg sm:rounded-none flex flex-wrap items-center justify-between ${
            density === 'ultra'
              ? 'px-2 py-0.5 gap-1'
              : density === 'compact'
              ? 'px-2.5 py-0.5 gap-1.5'
              : 'px-3 py-1 gap-2'
          }`}
        >
          {/* 左段：時期 / 輪次 / 特殊階段提醒 */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#3b2414] text-[#f7e7bf] border border-[#8f6738] shadow-sm">
              <Crown className="w-3.5 h-3.5 text-[#facc15]" />
              <span className="font-extrabold text-xs tracking-wide">
                時期 {G.period} · 第 {G.round}/6 輪
              </span>
            </div>

            {(G.phase === 'ACTION' || G.phase === 'VATICAN_REPORT') && (
              <div
                className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#e8d6b2] border border-[#8f6738]/80 shadow-inner"
                title={`本輪骰數：黑 ${G.dice.black} / 白 ${G.dice.white} / 橘 ${G.dice.orange}`}
              >
                <Die3D color="black" value={G.dice.black} size={22} />
                <Die3D color="white" value={G.dice.white} size={22} />
                <Die3D color="orange" value={G.dice.orange} size={22} />
              </div>
            )}

            {specialPhase && (
              <span className="px-2 py-0.5 rounded bg-[#8c1d18] text-[#fff2d6] text-[11px] font-extrabold">
                {specialPhase}
              </span>
            )}

            {(G.round === 2 || G.round === 4 || G.round === 6) &&
              G.phase === 'ACTION' && (
                <span className="px-2 py-0.5 rounded bg-[#8c1d18] text-[#fff2d6] text-[11px] font-extrabold">
                  本輪教廷開示 · 需 {G.period + 2} 信仰
                </span>
              )}

            {isSpectator && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#5b21b6] border border-[#c4b5fd]/60 text-[#f5f3ff] text-[11px] font-extrabold shadow-sm">
                <Eye className="w-3.5 h-3.5 text-[#ddd6fe]" />
                觀戰模式
              </span>
            )}

            {(spectatorCount > 0 || isSpectator) && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ede9fe] border border-[#7c3aed]/60 text-[#4c1d95] text-[11px] font-extrabold"
                title={`目前有 ${spectatorCount} 位觀眾正在觀戰`}
              >
                <Eye className="w-3.5 h-3.5 text-[#6d28d9]" />
                <span>觀戰 {spectatorCount}</span>
              </span>
            )}

            {activeBot && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#4a2e19] border border-[#facc15] text-[#fef08a] text-[11px] font-extrabold shadow-sm">
                <Bot className="w-3.5 h-3.5 text-[#facc15] animate-pulse" />
                <span className="max-w-[140px] truncate">{activeBot.name} 思考中…</span>
              </span>
            )}

            {!isConnected && (
              <span className="px-2 py-0.5 rounded bg-rose-700 text-white text-[11px] font-extrabold animate-pulse">
                連線中斷
              </span>
            )}
          </div>

          {/* 右段：對手資訊 ＋ 說明書 ＋ 勢力與紀錄 ＋ 房號 ＋ 離開 */}
          <div className="flex items-center gap-1.5">
            {onToggleOpponentPanel && (
              <button
                type="button"
                onClick={onToggleOpponentPanel}
                className={`flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-extrabold transition ${
                  showOpponentPanel
                    ? 'bg-[#3b2414] border-[#24140a] text-[#fde68a]'
                    : 'bg-[#e6d3ab] hover:bg-[#dbc18c] border-[#7c5a34] text-[#3a2210]'
                }`}
                title="展開／收合左側對手發展卡、資源與領袖面板"
              >
                <Users className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">
                  {isSpectator ? '全場資訊' : '對手資訊'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleRulebook}
              className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-extrabold transition ${
                showRulebook
                  ? 'bg-[#3b2414] border-[#24140a] text-[#fde68a]'
                  : 'bg-[#e6d3ab] hover:bg-[#dbc18c] border-[#7c5a34] text-[#3a2210]'
              }`}
              title="圖示字典與遊戲說明書"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">說明書</span>
            </button>

            <button
              type="button"
              onClick={onToggleInfoDrawer}
              className={`flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-extrabold transition ${
                showInfoDrawer
                  ? 'bg-[#3b2414] border-[#24140a] text-[#fde68a]'
                  : 'bg-[#e6d3ab] hover:bg-[#dbc18c] border-[#7c5a34] text-[#3a2210]'
              }`}
              title="展開／收合場上勢力與行動紀錄"
            >
              <ScrollText className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">行動紀錄</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              className={`p-1 rounded border text-[#3a2210] transition ${
                muted
                  ? 'bg-[#d8c49e] border-[#7c5a34] opacity-75'
                  : 'bg-[#e6d3ab] hover:bg-[#dbc18c] border-[#7c5a34]'
              }`}
              title={muted ? '目前靜音（點擊開啟輕量木棋提示音）' : '點擊靜音提示音'}
            >
              {muted ? (
                <VolumeX className="w-3.5 h-3.5 text-[#7f1d1d]" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#3a2210]" />
              )}
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1 px-2 py-1 rounded bg-[#e6d3ab] hover:bg-[#dbc18c] border border-[#7c5a34] text-[11px] font-extrabold text-[#3a2210]"
              title="點擊複製房號"
            >
              <code className="font-mono">{matchID}</code>
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#6d4b26]" />
              )}
            </button>

            <button
              type="button"
              onClick={handleCopyInviteLink}
              className={`p-1 rounded border transition ${
                copiedLink
                  ? 'bg-[#15803d] border-[#14532d] text-white'
                  : 'bg-[#e6d3ab] hover:bg-[#dbc18c] border-[#7c5a34] text-[#3a2210]'
              }`}
              title={copiedLink ? '已複製邀請連結' : '複製邀請連結（朋友點開自動帶入房號）'}
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Link2 className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onLeave}
              className="p-1 rounded bg-[#e6d3ab] hover:bg-rose-200 border border-[#7c5a34] text-[#3a2210]"
              title="離開房間"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 右卷軸捲耳 */}
        <div
          className={`hidden sm:block w-3 rounded-r-md bg-gradient-to-l from-[#b9955e] via-[#ebd7ab] to-[#c7a36a] border-2 border-l-0 border-[#3b2414] shadow-md shrink-0 ${
            density === 'ultra' ? 'h-7' : density === 'compact' ? 'h-8' : 'h-9'
          }`}
        />
      </div>
    </header>
  );
};
