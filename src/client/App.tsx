import React, { Component, useEffect, useMemo, useState } from 'react';
import { LobbyClient } from 'boardgame.io/client';
import { SocketIO } from 'boardgame.io/multiplayer';
import { Client } from 'boardgame.io/react';
import {
  AlertTriangle,
  BookOpen,
  Crown,
  Eye,
  KeyRound,
  Library,
  LogIn,
  PlusCircle,
  RefreshCw,
  Users,
} from 'lucide-react';
import type { GamePhase } from '../engine/types';
import { LORENZO_GAME_NAME, LorenzoGame } from '../game/lorenzoGame';
import { LorenzoBoard } from './Board';
// [DEV_PREVIEW_ONLY] 開發預覽元件（正式建置不會顯示）
import { GameOverPreview } from './components/GameOverPreview';
import { LorenzoLogo } from './components/LorenzoLogo';
import {
  RulebookDrawer,
  type RulebookTabId,
} from './components/RulebookDrawer';

interface ActiveSession {
  matchID: string;
  playerID?: string;
  credentials?: string;
  playerName: string;
  isSpectator?: boolean;
}

const SESSION_KEY = 'lorenzo_active_session_v1';
const MATCH_SESSIONS_KEY = 'lorenzo_match_sessions_v1';

function loadMatchSessionBackup(matchID: string): ActiveSession | null {
  try {
    const raw = localStorage.getItem(MATCH_SESSIONS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, ActiveSession>;
    return map[matchID] ?? null;
  } catch {
    return null;
  }
}

function saveMatchSessionBackup(next: ActiveSession): void {
  if (next.isSpectator || !next.playerID || !next.credentials) return;
  try {
    const raw = localStorage.getItem(MATCH_SESSIONS_KEY);
    const map: Record<string, ActiveSession> = raw
      ? (JSON.parse(raw) as Record<string, ActiveSession>)
      : {};
    map[next.matchID] = next;
    const keys = Object.keys(map);
    if (keys.length > 10) {
      for (const oldKey of keys.slice(0, keys.length - 10)) {
        delete map[oldKey];
      }
    }
    localStorage.setItem(MATCH_SESSIONS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function removeMatchSessionBackup(matchID: string): void {
  try {
    const raw = localStorage.getItem(MATCH_SESSIONS_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, ActiveSession>;
    if (matchID in map) {
      delete map[matchID];
      localStorage.setItem(MATCH_SESSIONS_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore storage errors
  }
}

function getServerUrl(): string {
  const envUrl = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (envUrl) return envUrl;
  if (import.meta.env.PROD && typeof window !== 'undefined') {
    // 正式環境走同源反向代理（Caddy / Nginx 轉發 /games、/socket.io、/api 至本機 8000）
    return window.location.origin;
  }
  const host =
    typeof window !== 'undefined' ? window.location.hostname : 'localhost';
  return `http://${host}:8000`;
}

function loadSavedSession(): ActiveSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ActiveSession;
  } catch {
    return null;
  }
}

interface ErrorBoundaryProps {
  onReset: () => void;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

class BoardErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-[100dvh] bg-stone-950 text-stone-100 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-stone-900 border border-rose-500/70 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-rose-300 font-bold text-lg">
              <AlertTriangle className="w-5 h-5" />
              遊戲畫面發生錯誤
            </div>
            <p className="text-xs text-rose-200 bg-rose-950/60 border border-rose-800 rounded-lg p-3 font-mono break-all">
              {this.state.error.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ error: null });
                this.props.onReset();
              }}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-sm transition"
            >
              返回大廳
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  const serverUrl = useMemo(() => getServerUrl(), []);
  const lobbyClient = useMemo(
    () => new LobbyClient({ server: serverUrl }),
    [serverUrl]
  );

  const [session, setSession] = useState<ActiveSession | null>(null);
  const [validatingSession, setValidatingSession] = useState<boolean>(true);
  const [playerName, setPlayerName] = useState<string>(
    () => loadSavedSession()?.playerName ?? ''
  );
  const [numPlayers, setNumPlayers] = useState<number>(4);
  const [useAdvancedRules, setUseAdvancedRules] = useState<boolean>(true);
  const [useHousesOfRenaissance, setUseHousesOfRenaissance] =
    useState<boolean>(false);
  const [usePazziConspiracy, setUsePazziConspiracy] = useState<boolean>(false);
  const [useKickstarterCards, setUseKickstarterCards] = useState<boolean>(false);
  const [joinMatchId, setJoinMatchId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('join')?.trim() ?? '';
  });
  const [busy, setBusy] = useState<boolean>(false);
  const [lobbyError, setLobbyError] = useState<string>('');
  const [fullRoomMatchId, setFullRoomMatchId] = useState<string | null>(null);
  const [homeRulebookOpen, setHomeRulebookOpen] = useState<boolean>(false);
  // [DEV_PREVIEW_ONLY] 開發模式專用結算預覽開關（正式版恆為 false）
  const [previewGameOver, setPreviewGameOver] = useState<boolean>(() => {
    if (!import.meta.env.DEV || typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('preview') === 'gameover';
  });
  const [homeRulebookTab, setHomeRulebookTab] =
    useState<RulebookTabId>('rules');

  // 啟動時先向伺服器確認舊工作階段是否仍有效，避免伺服器重啟後連到幽靈房間造成座位衝突
  useEffect(() => {
    let cancelled = false;
    const saved = loadSavedSession();
    if (!saved) {
      setValidatingSession(false);
      return;
    }

    (async () => {
      try {
        const match = await lobbyClient.getMatch(LORENZO_GAME_NAME, saved.matchID);
        if (saved.isSpectator) {
          if (!cancelled) {
            setSession(saved);
          }
          return;
        }
        const seat = match.players.find((p) => String(p.id) === saved.playerID);
        if (!cancelled && seat && seat.name) {
          setSession(saved);
        } else {
          sessionStorage.removeItem(SESSION_KEY);
        }
      } catch {
        sessionStorage.removeItem(SESSION_KEY);
      } finally {
        if (!cancelled) {
          setValidatingSession(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [lobbyClient]);

  const handleLeave = (phase?: GamePhase) => {
    const current = session;
    sessionStorage.removeItem(SESSION_KEY);
    setSession(null);
    if (
      !current ||
      current.isSpectator ||
      !current.playerID ||
      !current.credentials
    ) {
      return;
    }

    if (phase === 'GAME_OVER') {
      removeMatchSessionBackup(current.matchID);
      return;
    }

    if (phase === 'LOBBY') {
      // 等待大廳主動離開：釋放席位並清除本房重連備份
      removeMatchSessionBackup(current.matchID);
      lobbyClient
        .leaveMatch(LORENZO_GAME_NAME, current.matchID, {
          playerID: current.playerID,
          credentials: current.credentials,
        })
        .catch(() => {
          // ignore leave errors
        });
      return;
    }

    // 對局進行中主動離開：絕不釋放席位（防頂號），保留 localStorage 憑證供原玩家隨時重連，並立即交由 AI 接管
    fetch(`${serverUrl}/api/matches/${encodeURIComponent(current.matchID)}/abandon`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerID: current.playerID,
        credentials: current.credentials,
      }),
    }).catch(() => {
      // 若網路請求失敗，Server 端 3 分鐘斷線寬限計時器仍會接手
    });
  };

  const GameClient = useMemo(() => {
    const ConnectingView: React.FC = () => (
      <div className="min-h-[100dvh] bg-stone-950 text-stone-100 flex items-center justify-center p-4">
        <div className="rounded-2xl bg-stone-900 border border-stone-700 px-8 py-6 text-center space-y-4 shadow-xl">
          <RefreshCw className="w-7 h-7 text-amber-400 animate-spin mx-auto" />
          <div className="text-sm font-semibold text-stone-200">
            正在連線至遊戲房間…
          </div>
          <p className="text-xs text-stone-400">
            若伺服器曾重新啟動導致舊房號失效，可點擊下方返回大廳重新開房。
          </p>
          <button
            type="button"
            onClick={() => {
              sessionStorage.removeItem(SESSION_KEY);
              window.location.reload();
            }}
            className="px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-xs text-stone-200 transition"
          >
            取消並返回大廳
          </button>
        </div>
      </div>
    );

    return Client({
      game: LorenzoGame,
      board: LorenzoBoard,
      loading: ConnectingView,
      multiplayer: SocketIO({ server: serverUrl }),
      debug: false,
    });
  }, [serverUrl]);

  const saveAndEnter = (next: ActiveSession) => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    saveMatchSessionBackup(next);
    setSession(next);
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = playerName.trim() || '房主';
    setBusy(true);
    setLobbyError('');
    setFullRoomMatchId(null);
    try {
      const { matchID } = await lobbyClient.createMatch(LORENZO_GAME_NAME, {
        numPlayers,
        setupData: {
          useAdvancedRules: useAdvancedRules || useHousesOfRenaissance || numPlayers === 5,
          useHousesOfRenaissance: useHousesOfRenaissance || numPlayers === 5,
          usePazziConspiracy,
          useKickstarterCards,
          startInLobby: true,
        },
      });
      const { playerCredentials } = await lobbyClient.joinMatch(
        LORENZO_GAME_NAME,
        matchID,
        {
          playerID: '0',
          playerName: trimmedName,
        }
      );

      saveAndEnter({
        matchID,
        playerID: '0',
        credentials: playerCredentials,
        playerName: trimmedName,
      });
    } catch (err) {
      setLobbyError(
        `建立房間失敗，請確認後端伺服器 (${serverUrl}) 已啟動。詳細：${
          err instanceof Error ? err.message : String(err)
        }`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = joinMatchId.trim();
    if (!targetId) {
      setLobbyError('請輸入房間代碼');
      setFullRoomMatchId(null);
      return;
    }
    const trimmedName = playerName.trim() || '訪客玩家';
    setBusy(true);
    setLobbyError('');
    setFullRoomMatchId(null);
    try {
      // 1. 先查詢房間狀態：防頂號（對局已開始不可佔席）＋ 支援原玩家憑 localStorage 憑證無縫重連取回席位
      const statusRes = await fetch(
        `${serverUrl}/api/matches/${encodeURIComponent(targetId)}/status`
      );
      if (statusRes.status === 404) {
        setLobbyError('找不到此房間代碼，請確認房號是否正確');
        return;
      }
      if (!statusRes.ok) {
        throw new Error(`無法查詢房間狀態 (HTTP ${statusRes.status})`);
      }
      const status = (await statusRes.json()) as {
        ok: boolean;
        phase: GamePhase;
        seats: { id: string; name: string | null }[];
      };

      const savedForMatch = loadMatchSessionBackup(targetId);

      if (status.phase !== 'LOBBY') {
        if (
          savedForMatch &&
          savedForMatch.playerID &&
          savedForMatch.credentials &&
          status.seats.some((s) => s.id === savedForMatch.playerID)
        ) {
          saveAndEnter(savedForMatch);
          return;
        }
        setFullRoomMatchId(targetId);
        setLobbyError(
          '該房間對局已開始，無法以新身份入座；你可以改以「觀戰」模式旁觀此對局。'
        );
        return;
      }

      // 若原玩家在 LOBBY 意外關閉分頁，且原席位仍保留著自己的名字，直接重連回原席位
      if (
        savedForMatch &&
        savedForMatch.playerID &&
        savedForMatch.credentials &&
        status.seats.some(
          (s) =>
            s.id === savedForMatch.playerID &&
            s.name === savedForMatch.playerName
        )
      ) {
        saveAndEnter(savedForMatch);
        return;
      }

      const match = await lobbyClient.getMatch(LORENZO_GAME_NAME, targetId);
      const openSeat = match.players.find((p) => !p.name);
      if (!openSeat) {
        setFullRoomMatchId(targetId);
        setLobbyError('該房間已滿員，無法入座；你可以改以「觀戰」模式旁觀此對局。');
        return;
      }
      const seatId = String(openSeat.id);
      const { playerCredentials } = await lobbyClient.joinMatch(
        LORENZO_GAME_NAME,
        targetId,
        {
          playerID: seatId,
          playerName: trimmedName,
        }
      );
      saveAndEnter({
        matchID: targetId,
        playerID: seatId,
        credentials: playerCredentials,
        playerName: trimmedName,
        isSpectator: false,
      });
    } catch (err) {
      setLobbyError(
        `加入房間失敗，請確認房號是否正確且伺服器 (${serverUrl}) 運作中。詳細：${
          err instanceof Error ? err.message : String(err)
        }`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSpectateRoom = async (explicitMatchId?: string) => {
    const targetId = (explicitMatchId ?? joinMatchId).trim();
    if (!targetId) {
      setLobbyError('請輸入房間代碼以觀戰');
      setFullRoomMatchId(null);
      return;
    }
    const trimmedName = playerName.trim() || '觀戰者';
    setBusy(true);
    setLobbyError('');
    setFullRoomMatchId(null);
    try {
      // 先向 Lobby API 確認房間存在，避免連入不存在的房號而自動建立空對局
      await lobbyClient.getMatch(LORENZO_GAME_NAME, targetId);
      saveAndEnter({
        matchID: targetId,
        playerName: trimmedName,
        isSpectator: true,
      });
    } catch (err) {
      setLobbyError(
        `進入觀戰失敗，請確認房號是否正確且伺服器 (${serverUrl}) 運作中。詳細：${
          err instanceof Error ? err.message : String(err)
        }`
      );
    } finally {
      setBusy(false);
    }
  };

  // [DEV_PREVIEW_ONLY] 開發模式專用結算預覽畫面
  if (import.meta.env.DEV && previewGameOver) {
    return (
      <div className="min-h-[100dvh] relative bg-[#1a0e06]">
        <div
          className="fixed inset-0 bg-cover bg-center bg-no-repeat pixel-art opacity-45"
          style={{ backgroundImage: "url('/assets/home_hero_florence.jpg')" }}
        />
        <GameOverPreview
          onExit={() => {
            setPreviewGameOver(false);
            if (typeof window !== 'undefined') {
              const url = new URL(window.location.href);
              if (url.searchParams.get('preview') === 'gameover') {
                url.searchParams.delete('preview');
                window.history.replaceState({}, '', url.toString());
              }
            }
          }}
        />
      </div>
    );
  }

  if (validatingSession) {
    return (
      <div className="min-h-[100dvh] bg-stone-950 text-stone-100 flex items-center justify-center p-4">
        <div className="flex items-center gap-2.5 text-sm text-stone-300">
          <RefreshCw className="w-5 h-5 text-amber-400 animate-spin" />
          檢查房間連線狀態…
        </div>
      </div>
    );
  }

  if (session) {
    return (
      <BoardErrorBoundary onReset={handleLeave}>
        <GameClient
          matchID={session.matchID}
          playerID={session.isSpectator ? undefined : session.playerID}
          credentials={session.isSpectator ? undefined : session.credentials}
          playerDisplayName={session.playerName}
          isSpectator={Boolean(session.isSpectator)}
          serverUrl={serverUrl}
          hostCredentials={session.isSpectator ? undefined : session.credentials}
          onSwitchSession={(next) => saveAndEnter(next)}
          onLeave={handleLeave}
        />
      </BoardErrorBoundary>
    );
  }

  return (
    <div className="min-h-[100dvh] relative text-amber-50 flex items-center justify-center py-2.5 px-4 overflow-x-hidden overflow-y-auto bg-[#1a0e06]">
      {/* 32-bit 文藝復興像素風佛羅倫斯黃金夕陽全景底圖 */}
      <div
        className="fixed inset-0 bg-cover bg-center bg-no-repeat pixel-art scale-[1.01] brightness-[1.08]"
        style={{ backgroundImage: "url('/assets/home_hero_florence.jpg')" }}
      />
      {/* 輕柔暖金暗角遮罩，保留明亮黃金夕陽氛圍並維持前景對比 */}
      <div className="fixed inset-0 bg-gradient-to-b from-[#241207]/15 via-transparent to-[#1c0d05]/30 pointer-events-none" />
      <div className="fixed inset-3 border border-[#f5d084]/25 rounded-lg pointer-events-none" />

      <div className="relative z-10 max-w-xl w-full space-y-3 my-auto">
        {/* 文藝復興紋章 Logo 與規則入口 */}
        <div className="text-center space-y-2.5">
          <h1 className="sr-only">輝煌的羅倫佐 Lorenzo il Magnifico</h1>
          <LorenzoLogo className="w-full" />

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setHomeRulebookTab('rules');
                setHomeRulebookOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-gradient-to-b from-[#432613] to-[#281509] hover:from-[#573219] hover:to-[#351c0d] border-2 border-[#e5c17b] text-[#fff2c6] text-xs font-black inline-flex items-center gap-1.5 shadow-[0_6px_16px_rgba(12,5,2,0.75)] transition"
            >
              <BookOpen className="w-4 h-4 text-[#f7cf68]" />
              規則說明書
            </button>
            <button
              type="button"
              onClick={() => {
                setHomeRulebookTab('compendium');
                setHomeRulebookOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-gradient-to-b from-[#6e3814] to-[#47220a] hover:from-[#85461b] hover:to-[#5a2b0d] border-2 border-[#f0ce86] text-[#fff6dc] text-xs font-black inline-flex items-center gap-1.5 shadow-[0_6px_16px_rgba(12,5,2,0.75)] transition"
            >
              <Library className="w-4 h-4 text-[#fde68a]" />
              完整卡片圖鑑
            </button>
          </div>
        </div>

        <div className="wood-tray rounded-2xl p-2 shadow-[0_20px_50px_rgba(8,3,1,0.82)]">
          <div className="parchment-scroll bg-[#f7ebd0]/95 backdrop-blur-sm rounded-xl p-4 sm:p-5 space-y-3.5">
          {/* 玩家名稱 */}
          <div className="space-y-1.5">
            <label className="block text-sm font-extrabold text-[#3a2210]">
              玩家名稱
            </label>
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="輸入你的暱稱（例如：羅倫佐）"
              className="w-full rounded-xl bg-[#fbf3df] border-2 border-[#7c5a34] focus:border-[#3b2414] focus:outline-none px-4 py-2.5 text-sm font-bold text-[#2b170a]"
            />
          </div>

          {lobbyError && (
            <div className="rounded-xl bg-rose-100 border-2 border-rose-700 px-4 py-2.5 text-xs font-bold text-rose-900 flex flex-wrap items-center justify-between gap-2">
              <span>{lobbyError}</span>
              {fullRoomMatchId && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSpectateRoom(fullRoomMatchId)}
                  className="px-3 py-1 rounded-lg bg-[#5b21b6] hover:bg-[#4c1d95] disabled:opacity-50 border border-[#2e1065] text-white text-xs font-extrabold inline-flex items-center gap-1 transition shadow-sm shrink-0"
                >
                  <Eye className="w-3.5 h-3.5" />
                  立即觀戰
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 建立房間 */}
            <form
              onSubmit={handleCreateRoom}
              className="rounded-xl bg-[#f8eed6] border-2 border-[#9e7c4c] p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-2 font-extrabold text-[#78460f] text-sm leading-5 h-5">
                  <PlusCircle className="w-4 h-4 shrink-0" />
                  建立新房間
                </div>

                <div className="space-y-1.5">
                  <label className="h-4 leading-4 text-xs font-bold text-[#614223] flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    遊玩人數
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {[2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => {
                          setNumPlayers(n);
                          if (n === 5) {
                            setUseHousesOfRenaissance(true);
                            setUseAdvancedRules(true);
                          }
                        }}
                        className={`h-10 rounded-lg border-2 text-sm font-extrabold transition flex items-center justify-center ${
                          numPlayers === n
                            ? 'bg-[#c9881b] text-white border-[#4a2b06]'
                            : 'bg-[#efe0bd] text-[#3a2210] border-[#9e7c4c] hover:bg-[#e5d0a1]'
                        }`}
                      >
                        {n} 人
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="h-4 leading-4 text-xs font-bold text-[#614223] flex items-center gap-1">
                    <Crown className="w-3.5 h-3.5 shrink-0 text-[#a46b14]" />
                    遊戲模式與擴充
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      disabled={numPlayers === 5}
                      onClick={() => {
                        setUseAdvancedRules(false);
                        setUseHousesOfRenaissance(false);
                      }}
                      className={`py-1.5 px-1.5 rounded-lg border-2 text-xs font-extrabold transition disabled:opacity-45 ${
                        !useAdvancedRules && !useHousesOfRenaissance
                          ? 'bg-[#c9881b] text-white border-[#4a2b06]'
                          : 'bg-[#efe0bd] text-[#3a2210] border-[#9e7c4c] hover:bg-[#e5d0a1]'
                      }`}
                    >
                      基礎版
                    </button>
                    <button
                      type="button"
                      disabled={numPlayers === 5}
                      onClick={() => {
                        setUseAdvancedRules(true);
                        setUseHousesOfRenaissance(false);
                      }}
                      className={`py-1.5 px-1.5 rounded-lg border-2 text-xs font-extrabold transition disabled:opacity-45 ${
                        useAdvancedRules && !useHousesOfRenaissance
                          ? 'bg-[#7c2d12] text-[#fde68a] border-[#3b1506]'
                          : 'bg-[#efe0bd] text-[#3a2210] border-[#9e7c4c] hover:bg-[#e5d0a1]'
                      }`}
                    >
                      進階版
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUseAdvancedRules(true);
                        setUseHousesOfRenaissance(true);
                      }}
                      className={`py-1.5 px-1.5 rounded-lg border-2 text-xs font-extrabold transition ${
                        useHousesOfRenaissance
                          ? 'bg-[#581c87] text-[#fef08a] border-[#2e1065]'
                          : 'bg-[#efe0bd] text-[#3a2210] border-[#9e7c4c] hover:bg-[#e5d0a1]'
                      }`}
                    >
                      家族擴充
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setUsePazziConspiracy((v) => !v)}
                      className={`py-1.5 px-1.5 rounded-lg border-2 text-[11px] font-extrabold transition ${
                        usePazziConspiracy
                          ? 'bg-[#8c1d18] text-[#fde68a] border-[#450a0a]'
                          : 'bg-[#efe0bd] text-[#3a2210] border-[#9e7c4c] hover:bg-[#e5d0a1]'
                      }`}
                    >
                      {usePazziConspiracy ? '✓ ' : ''}帕齊陰謀
                    </button>
                    <button
                      type="button"
                      onClick={() => setUseKickstarterCards((v) => !v)}
                      className={`py-1.5 px-1.5 rounded-lg border-2 text-[11px] font-extrabold transition ${
                        useKickstarterCards
                          ? 'bg-[#92400e] text-[#fde68a] border-[#451a03]'
                          : 'bg-[#efe0bd] text-[#3a2210] border-[#9e7c4c] hover:bg-[#e5d0a1]'
                      }`}
                    >
                      {useKickstarterCards ? '✓ ' : ''}KS 促銷卡
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-[#1e7a44] hover:bg-[#196638] disabled:opacity-50 border-2 border-[#113d22] text-white font-extrabold text-sm transition flex items-center justify-center gap-1.5 shadow"
              >
                {busy && <RefreshCw className="w-4 h-4 animate-spin" />}
                建立並進入房間
              </button>
            </form>

            {/* 加入房間 */}
            <form
              onSubmit={handleJoinRoom}
              className="rounded-xl bg-[#f8eed6] border-2 border-[#9e7c4c] p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-2 font-extrabold text-[#1d4d82] text-sm leading-5 h-5">
                  <LogIn className="w-4 h-4 shrink-0" />
                  加入現有房間
                </div>
                <div className="space-y-1.5">
                  <label className="h-4 leading-4 text-xs font-bold text-[#614223] flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5 shrink-0" />
                    房間代碼
                  </label>
                  <input
                    type="text"
                    value={joinMatchId}
                    onChange={(e) => {
                      setJoinMatchId(e.target.value);
                      if (fullRoomMatchId) setFullRoomMatchId(null);
                    }}
                    placeholder="貼上房主分享的房號"
                    className="w-full h-10 rounded-lg bg-[#fbf3df] border-2 border-[#7c5a34] focus:border-[#1d4d82] focus:outline-none px-3 text-sm font-mono font-bold text-[#2b170a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="col-span-3 py-2.5 rounded-xl bg-[#1d5fa7] hover:bg-[#174d8a] disabled:opacity-50 border-2 border-[#0e2d52] text-white font-extrabold text-sm transition flex items-center justify-center gap-1.5 shadow"
                >
                  {busy && <RefreshCw className="w-4 h-4 animate-spin" />}
                  加入房間
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSpectateRoom()}
                  className="col-span-2 py-2.5 rounded-xl bg-[#5b21b6] hover:bg-[#4c1d95] disabled:opacity-50 border-2 border-[#2e1065] text-[#f5f3ff] font-extrabold text-sm transition flex items-center justify-center gap-1.5 shadow"
                  title="以觀戰模式進入房間，不佔玩家席位"
                >
                  <Eye className="w-4 h-4 shrink-0" />
                  觀戰
                </button>
              </div>
            </form>
          </div>
          </div>
        </div>
      </div>

      {/* 首頁直接瀏覽完整說明書、基礎／進階模式比較與全卡片圖鑑 */}
      <RulebookDrawer
        open={homeRulebookOpen}
        onClose={() => setHomeRulebookOpen(false)}
        initialTab={homeRulebookTab}
        placement="lobby"
      />
    </div>
  );
};

export default App;
