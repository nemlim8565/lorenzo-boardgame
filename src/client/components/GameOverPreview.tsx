/**
 * [DEV_PREVIEW_ONLY] 開發模式專用：終局結算儀式預覽與假資料劇本。
 * 僅於 `import.meta.env.DEV` 啟用，不會出現在正式建置（`npm run build`）畫面中。
 * 封板若要移除，請搜尋 `[DEV_PREVIEW_ONLY]` 一併清理。
 */
import React, { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import type { PlayerScoreBreakdown } from '../../engine/types';
import {
  GameOverCeremony,
  type CeremonyPlayerMeta,
} from './GameOverCeremony';

interface PreviewScenario {
  id: string;
  label: string;
  myPlayerID: string;
  players: Record<string, CeremonyPlayerMeta>;
  finalScores: PlayerScoreBreakdown[];
}

function buildScenario(
  id: string,
  label: string,
  myPlayerID: string,
  players: Record<string, CeremonyPlayerMeta>,
  rawRows: Omit<PlayerScoreBreakdown, 'rank' | 'inGameVp' | 'totalVp'>[]
): PreviewScenario {
  const computed: PlayerScoreBreakdown[] = rawRows.map((r) => {
    const inGameVp = r.baseInGameVp + r.period3FaithVp;
    const totalVp =
      inGameVp +
      r.territoryVp +
      r.characterVp +
      r.ventureVp +
      r.militaryVp +
      r.resourceVp +
      r.excommunicationPenaltyVp;
    return {
      ...r,
      inGameVp,
      totalVp,
      rank: 0,
    };
  });

  computed.sort((a, b) => {
    if (b.totalVp !== a.totalVp) return b.totalVp - a.totalVp;
    return a.turnOrderIndex - b.turnOrderIndex;
  });
  computed.forEach((entry, idx) => {
    entry.rank = idx + 1;
  });

  return { id, label, myPlayerID, players, finalScores: computed };
}

const PREVIEW_SCENARIOS: PreviewScenario[] = [
  // 劇本 A：信仰 30 分逆轉奪冠
  buildScenario(
    'faith-comeback',
    '劇本 A · 信仰 30 分逆轉奪冠',
    'p3',
    {
      p1: { id: 'p1', name: '梅第奇家族', color: 'red' },
      p2: { id: 'p2', name: '斯特羅齊', color: 'blue' },
      p3: { id: 'p3', name: '巴爾迪（你）', color: 'green' },
      p4: { id: 'p4', name: '帕齊家族', color: 'yellow' },
    },
    [
      {
        playerId: 'p1',
        playerName: '梅第奇家族',
        turnOrderIndex: 0,
        baseInGameVp: 52,
        resourceVp: 3,
        militaryVp: 5,
        territoryVp: 10,
        characterVp: 10,
        ventureVp: 12,
        period3FaithVp: 5,
        excommunicationPenaltyVp: 0,
      },
      {
        playerId: 'p2',
        playerName: '斯特羅齊',
        turnOrderIndex: 1,
        baseInGameVp: 46,
        resourceVp: 4,
        militaryVp: 2,
        territoryVp: 4,
        characterVp: 15,
        ventureVp: 18,
        period3FaithVp: 6,
        excommunicationPenaltyVp: 0,
      },
      {
        playerId: 'p3',
        playerName: '巴爾迪（你）',
        turnOrderIndex: 2,
        baseInGameVp: 36,
        resourceVp: 2,
        militaryVp: 0,
        territoryVp: 4,
        characterVp: 6,
        ventureVp: 26,
        period3FaithVp: 30, // 壓軸 +30 VP 直接衝上第一！
        excommunicationPenaltyVp: 0,
      },
      {
        playerId: 'p4',
        playerName: '帕齊家族',
        turnOrderIndex: 3,
        baseInGameVp: 41,
        resourceVp: 1,
        militaryVp: 0,
        territoryVp: 20,
        characterVp: 3,
        ventureVp: 8,
        period3FaithVp: 9,
        excommunicationPenaltyVp: 0,
      },
    ]
  ),

  // 劇本 B：第 3 時期絕罰大翻盤
  buildScenario(
    'excomm-collapse',
    '劇本 B · 第 3 時期絕罰大翻盤',
    'p2',
    {
      p1: { id: 'p1', name: '阿爾比齊', color: 'red' },
      p2: { id: 'p2', name: '魯切萊（你）', color: 'blue' },
      p3: { id: 'p3', name: '薩爾維亞蒂', color: 'green' },
      p4: { id: 'p4', name: '托爾納布奧尼', color: 'yellow' },
    },
    [
      {
        playerId: 'p1',
        playerName: '阿爾比齊',
        turnOrderIndex: 0,
        baseInGameVp: 68,
        resourceVp: 4,
        militaryVp: 5,
        territoryVp: 0,
        characterVp: 10,
        ventureVp: 16,
        period3FaithVp: 0,
        excommunicationPenaltyVp: -18,
        excommunicatedCategories: { territory: 20 },
      },
      {
        playerId: 'p2',
        playerName: '魯切萊（你）',
        turnOrderIndex: 1,
        baseInGameVp: 44,
        resourceVp: 2,
        militaryVp: 2,
        territoryVp: 10,
        characterVp: 10,
        ventureVp: 14,
        period3FaithVp: 13,
        excommunicationPenaltyVp: 0,
      },
      {
        playerId: 'p3',
        playerName: '薩爾維亞蒂',
        turnOrderIndex: 2,
        baseInGameVp: 49,
        resourceVp: 3,
        militaryVp: 0,
        territoryVp: 4,
        characterVp: 15,
        ventureVp: 11,
        period3FaithVp: 11,
        excommunicationPenaltyVp: 0,
      },
      {
        playerId: 'p4',
        playerName: '托爾納布奧尼',
        turnOrderIndex: 3,
        baseInGameVp: 42,
        resourceVp: 2,
        militaryVp: 0,
        territoryVp: 1,
        characterVp: 6,
        ventureVp: 19,
        period3FaithVp: 0,
        excommunicationPenaltyVp: -8,
      },
    ]
  ),

  // 劇本 C：平手順位決勝
  buildScenario(
    'tie-breaker',
    '劇本 C · 平手順位決勝',
    'p1',
    {
      p1: { id: 'p1', name: '羅倫佐（你）', color: 'red' },
      p2: { id: 'p2', name: '朱利亞諾', color: 'blue' },
      p3: { id: 'p3', name: '波利齊亞諾', color: 'yellow' },
    },
    [
      {
        playerId: 'p1',
        playerName: '羅倫佐（你）',
        turnOrderIndex: 0, // 順位領先勝出
        baseInGameVp: 40,
        resourceVp: 2,
        militaryVp: 5,
        territoryVp: 10,
        characterVp: 6,
        ventureVp: 15,
        period3FaithVp: 12,
        excommunicationPenaltyVp: 0,
      },
      {
        playerId: 'p2',
        playerName: '朱利亞諾',
        turnOrderIndex: 1,
        baseInGameVp: 38,
        resourceVp: 3,
        militaryVp: 5,
        territoryVp: 4,
        characterVp: 10,
        ventureVp: 13,
        period3FaithVp: 17,
        excommunicationPenaltyVp: 0,
      },
      {
        playerId: 'p3',
        playerName: '波利齊亞諾',
        turnOrderIndex: 2,
        baseInGameVp: 45,
        resourceVp: 1,
        militaryVp: 0,
        territoryVp: 4,
        characterVp: 15,
        ventureVp: 9,
        period3FaithVp: 7,
        excommunicationPenaltyVp: 0,
      },
    ]
  ),
];

export const GameOverPreview: React.FC<{ onExit: () => void }> = ({
  onExit,
}) => {
  const [scenarioId, setScenarioId] = useState<string>(PREVIEW_SCENARIOS[0].id);
  const scenario =
    PREVIEW_SCENARIOS.find((s) => s.id === scenarioId) ?? PREVIEW_SCENARIOS[0];

  const previewBanner = (
    <div className="bg-[#1e120a] border-b border-[#b4833e] px-4 py-2 flex items-center justify-between flex-wrap gap-2">
      <div className="inline-flex items-center gap-1.5 text-[11px] font-black text-[#fde68a]">
        <FlaskConical className="w-3.5 h-3.5 text-[#f59e0b]" />
        DEV 結算演出預覽
      </div>
      <div className="flex items-center flex-wrap gap-1.5">
        {PREVIEW_SCENARIOS.map((sc) => (
          <button
            key={sc.id}
            type="button"
            onClick={() => setScenarioId(sc.id)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-black transition ${
              sc.id === scenario.id
                ? 'bg-[#f59e0b] text-[#2b170a] shadow'
                : 'bg-[#3b2414] text-[#f3dfb8] hover:bg-[#52321c]'
            }`}
          >
            {sc.label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <GameOverCeremony
      finalScores={scenario.finalScores}
      players={scenario.players}
      myPlayerID={scenario.myPlayerID}
      onLeave={onExit}
      previewBanner={previewBanner}
    />
  );
};
