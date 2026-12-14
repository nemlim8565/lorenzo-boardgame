import React, { Component, useEffect, useMemo, useState } from 'react';
import { LobbyClient } from 'boardgame.io/client';
import { SocketIO } from 'boardgame.io/multiplayer';
import { Client } from 'boardgame.io/react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Crown,
  Library,
  LogIn,
  PlusCircle,
  RefreshCw,
  Users,
} from 'lucide-react';
import { LORENZO_GAME_NAME, LorenzoGame } from '../game/lorenzoGame';
import { LorenzoBoard } from './Board';
import {
  RulebookDrawer,
  type RulebookTabId,
} from './components/RulebookDrawer';

interface ActiveSession {
  matchID: string;
  playerID: string;
  credentials: string;
  playerName: string;
}

const SESSION_KEY = 'lorenzo_active_session_v1';

function getServerUrl(): string {
  const envUrl = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (envUrl) return envUrl;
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
        <div className="min-h-screen bg-stone-950 text-stone-100 flex items-center justify-center p-4">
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
  const [numPlayers, setNumPlayers] = useState<number>(2);
  const [useAdvancedRules, setUseAdvancedRules] = useState<boolean>(true);
  const [joinMatchId, setJoinMatchId] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [lobbyError, setLobbyError] = useState<string>('');
  const [homeRulebookOpen, setHomeRulebookOpen] = useState<boolean>(false);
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

  const handleLeave = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setSession(null);
  };

  const GameClient = useMemo(() => {
    const ConnectingView: React.FC = () => (
      <div className="min-h-screen bg-stone-950 text-stone-100 flex items-center justify-center p-4">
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
    setSession(next);
  };

  const createAndJoinRoom = async (autoFillBots: boolean) => {
    const trimmedName = playerName.trim() || '房主';
    setBusy(true);
    setLobbyError('');
    try {
      const { matchID } = await lobbyClient.createMatch(LORENZO_GAME_NAME, {
        numPlayers,
        setupData: { useAdvancedRules, startInLobby: true },
      });
      const { playerCredentials } = await lobbyClient.joinMatch(
        LORENZO_GAME_NAME,
        matchID,
        {
          playerID: '0',
          playerName: trimmedName,
        }
      );

      if (autoFillBots) {
        const res = await fetch(`${serverUrl}/bot-api/matches/${matchID}/bots/fill`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-host-credentials': playerCredentials,
          },
          body: JSON.stringify({
            difficulty: 'standard',
            archetype: 'random',
            thinkDelayMs: 10000,
          }),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error ?? `補滿電腦失敗 (HTTP ${res.status})`);
        }
      }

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

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    await createAndJoinRoom(false);
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = joinMatchId.trim();
    if (!targetId) {
      setLobbyError('請輸入房間代碼');
      return;
    }
    const trimmedName = playerName.trim() || '訪客玩家';
    setBusy(true);
    setLobbyError('');
    try {
      const match = await lobbyClient.getMatch(LORENZO_GAME_NAME, targetId);
      const openSeat = match.players.find((p) => !p.name);
      if (!openSeat) {
        setLobbyError('該房間已滿員，無法加入');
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

  if (validatingSession) {
    return (
      <div className="min-h-screen bg-stone-950 text-stone-100 flex items-center justify-center p-4">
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
          playerID={session.playerID}
          credentials={session.credentials}
          playerDisplayName={session.playerName}
          serverUrl={serverUrl}
          hostCredentials={session.playerID === '0' ? session.credentials : undefined}
          onLeave={handleLeave}
        />
      </BoardErrorBoundary>
    );
  }

  return (
    <div className="min-h-screen tabletop-wood text-amber-50 flex items-center justify-center p-4">
      <div className="max-w-xl w-full space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-800 to-amber-950 border-2 border-amber-400/80 text-amber-300 shadow-2xl">
            <Crown className="w-8 h-8" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-amber-200 drop-shadow">
            輝煌的羅倫佐
          </h1>
          <p className="text-sm text-amber-200/80">
            Lorenzo il Magnifico · 96 張發展卡 · 21 片絕罰 · 20 張歷史領袖卡
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setHomeRulebookTab('rules');
                setHomeRulebookOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-[#3b2414]/95 hover:bg-[#54321a] border-2 border-[#d6b272] text-[#fde68a] text-xs font-black inline-flex items-center gap-1.5 shadow-lg transition"
            >
              <BookOpen className="w-4 h-4" />
              遊戲說明書與基礎／進階規則
            </button>
            <button
              type="button"
              onClick={() => {
                setHomeRulebookTab('compendium');
                setHomeRulebookOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-[#6b3c17]/95 hover:bg-[#82491b] border-2 border-[#e5c17b] text-[#fff4d4] text-xs font-black inline-flex items-center gap-1.5 shadow-lg transition"
            >
              <Library className="w-4 h-4" />
              完整卡片圖鑑
            </button>
          </div>
        </div>

        <div className="parchment-scroll rounded-2xl p-6 space-y-6">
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
            <div className="rounded-xl bg-rose-100 border-2 border-rose-700 px-4 py-2.5 text-xs font-bold text-rose-900">
              {lobbyError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 建立房間 */}
            <form
              onSubmit={handleCreateRoom}
              className="rounded-xl bg-[#f8eed6] border-2 border-[#9e7c4c] p-4 space-y-3"
            >
              <div className="flex items-center gap-2 font-extrabold text-[#78460f] text-sm">
                <PlusCircle className="w-4 h-4" />
                建立新房間
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#614223] flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  遊玩人數（2～4 人）
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[2, 3, 4].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setNumPlayers(n)}
                      className={`py-2 rounded-lg border-2 text-sm font-extrabold transition ${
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

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#614223] flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5 text-[#a46b14]" />
                  遊戲模式
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setUseAdvancedRules(false)}
                    className={`py-1.5 px-2 rounded-lg border-2 text-xs font-extrabold transition ${
                      !useAdvancedRules
                        ? 'bg-[#c9881b] text-white border-[#4a2b06]'
                        : 'bg-[#efe0bd] text-[#3a2210] border-[#9e7c4c] hover:bg-[#e5d0a1]'
                    }`}
                  >
                    基礎版
                  </button>
                  <button
                    type="button"
                    onClick={() => setUseAdvancedRules(true)}
                    className={`py-1.5 px-2 rounded-lg border-2 text-xs font-extrabold transition ${
                      useAdvancedRules
                        ? 'bg-[#7c2d12] text-[#fde68a] border-[#3b1506]'
                        : 'bg-[#efe0bd] text-[#3a2210] border-[#9e7c4c] hover:bg-[#e5d0a1]'
                    }`}
                  >
                    進階版
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-xl bg-[#1e7a44] hover:bg-[#196638] disabled:opacity-50 border-2 border-[#113d22] text-white font-extrabold text-sm transition flex items-center justify-center gap-1.5 shadow"
                >
                  {busy && <RefreshCw className="w-4 h-4 animate-spin" />}
                  建立並進入房間
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void createAndJoinRoom(true)}
                  className="w-full py-2 rounded-xl bg-[#3b2414] hover:bg-[#52321c] disabled:opacity-50 border-2 border-[#d6b272] text-[#fde68a] font-extrabold text-xs transition flex items-center justify-center gap-1.5 shadow"
                >
                  {busy ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Bot className="w-3.5 h-3.5" />
                  )}
                  建立並一鍵補滿電腦（單人開打）
                </button>
              </div>
            </form>

            {/* 加入房間 */}
            <form
              onSubmit={handleJoinRoom}
              className="rounded-xl bg-[#f8eed6] border-2 border-[#9e7c4c] p-4 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-2 font-extrabold text-[#1d4d82] text-sm">
                  <LogIn className="w-4 h-4" />
                  加入現有房間
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#614223]">
                    房間代碼
                  </label>
                  <input
                    type="text"
                    value={joinMatchId}
                    onChange={(e) => setJoinMatchId(e.target.value)}
                    placeholder="貼上房主分享的房號"
                    className="w-full rounded-lg bg-[#fbf3df] border-2 border-[#7c5a34] focus:border-[#1d4d82] focus:outline-none px-3 py-2 text-sm font-mono font-bold text-[#2b170a]"
                  />
                </div>
              </div>

              <div className="rounded-lg bg-[#efe0bd] border border-[#bfa06e] px-3 py-2 text-[11px] font-bold text-[#5c3917] leading-relaxed">
                遊玩人數與基礎／進階規則由房主設定，加入後會先進入等待大廳與房主同步。
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-[#1d5fa7] hover:bg-[#174d8a] disabled:opacity-50 border-2 border-[#0e2d52] text-white font-extrabold text-sm transition flex items-center justify-center gap-1.5 shadow"
              >
                {busy && <RefreshCw className="w-4 h-4 animate-spin" />}
                加入房間
              </button>
            </form>
          </div>

          <p className="text-[11px] text-[#6d4c2a] font-semibold text-center">
            提示：建立房間後複製上方卷軸「房號」，再開啟第 2～4 個瀏覽器分頁貼上加入即可多人連線試玩！
          </p>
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
