import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  BookOpen,
  Church,
  Coins,
  Crown,
  Dices,
  HelpCircle,
  LayoutGrid,
  Library,
  Scale,
  Search,
  Shield,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { ALL_CARDS_WITH_EXPANSIONS } from '../../engine/cards';
import { ALL_EXCOMMUNICATION_TILES } from '../../engine/excommunications';
import { ALL_FAMILY_TILES } from '../../engine/familyTiles';
import { ALL_LEADERS_WITH_PAZZI } from '../../engine/leaders';
import { ALL_PERSONAL_BONUS_TILES } from '../../engine/personalBonusTiles';
import { SPECIAL_TOKENS } from '../../engine/specialTokens';
import {
  CHARACTER_ENDGAME_VP,
  FAITH_TRACK_VP,
  TERRITORY_ENDGAME_VP,
} from '../../engine/reducers';
import { TERRITORY_MILITARY_REQUIREMENTS } from '../../engine/validators';
import type { CardColor, Period, ResourceType } from '../../engine/types';
import { CardVisual } from './CardVisual';
import { ColoredRuleText } from './ColoredRuleText';
import {
  AllColorsCardIcon,
  BonusTowerActionIcon,
  DifferentPrivilegesIcon,
  FamilyCrestIcon,
  FamilyPawn,
  HarvestIcon,
  ImmediateLightningIcon,
  LeaderCardMiniIcon,
  MaxLimitWrap,
  MilitaryFirstIcon,
  PrivilegeIcon,
  ProductionIcon,
  ResourceIcon,
  SlottedTokenIcon,
  SpecialTokenIcon,
  SpecialTowerNoTaxIcon,
  TowerMiniIcon,
} from './icons/GameIcons';
import { LeaderRequirementVisual } from './SetupDraftOverlay';
import { SpecialTokenEffectVisual } from './SpecialTokenTray';

export type RulebookTabId = 'icons' | 'rules' | 'compendium' | 'faq';
type CompendiumCategory =
  | 'dev'
  | 'leaders'
  | 'families'
  | 'tokens'
  | 'excomm'
  | 'tiles';
type CompendiumSourceFilter = 'all' | 'base' | 'hor' | 'pazzi' | 'ks';

const CompendiumSectionDivider: React.FC<{
  title: string;
  count: number;
  isHor?: boolean;
  tone?: 'base' | 'hor' | 'pazzi' | 'ks';
}> = ({ title, count, isHor = false, tone }) => {
  const resolvedTone = tone ?? (isHor ? 'hor' : 'base');
  const lineCls =
    resolvedTone === 'hor'
      ? 'bg-[#7c3aed]/50'
      : resolvedTone === 'pazzi'
      ? 'bg-[#991b1b]/50'
      : resolvedTone === 'ks'
      ? 'bg-[#b45309]/50'
      : 'bg-[#bfa06e]';
  const badgeCls =
    resolvedTone === 'hor'
      ? 'bg-[#581c87] border-[#2e1065] text-[#fef08a]'
      : resolvedTone === 'pazzi'
      ? 'bg-[#8c1d18] border-[#450a0a] text-[#fde68a]'
      : resolvedTone === 'ks'
      ? 'bg-[#92400e] border-[#451a03] text-[#fef3c7]'
      : 'bg-[#efe0bd] border-[#9e7c4c] text-[#4a2e19]';
  return (
    <div className="flex items-center gap-2 py-1">
      <div className={`h-[1px] flex-1 ${lineCls}`} />
      <span
        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${badgeCls}`}
      >
        {title} · {count}
      </span>
      <div className={`h-[1px] flex-1 ${lineCls}`} />
    </div>
  );
};

interface RulebookDrawerProps {
  open: boolean;
  onClose: () => void;
  initialTab?: RulebookTabId;
  placement?: 'in-game' | 'lobby';
}

const COLOR_FILTERS: { id: 'all' | CardColor; label: string; badgeClass: string }[] = [
  { id: 'all', label: '全部', badgeClass: 'bg-[#4a2e19] text-[#fde68a]' },
  { id: 'territory', label: '領地', badgeClass: 'bg-[#1d663b] text-[#dcfce7]' },
  { id: 'character', label: '角色', badgeClass: 'bg-[#1c4f87] text-[#dbeafe]' },
  { id: 'building', label: '建築', badgeClass: 'bg-[#a66812] text-[#fef3c7]' },
  { id: 'venture', label: '投資', badgeClass: 'bg-[#57227d] text-[#f3e8ff]' },
];

export const RulebookDrawer: React.FC<RulebookDrawerProps> = ({
  open,
  onClose,
  initialTab = 'icons',
  placement = 'in-game',
}) => {
  const [tab, setTab] = useState<RulebookTabId>(initialTab);
  const [category, setCategory] = useState<CompendiumCategory>('dev');
  const [sourceFilter, setSourceFilter] =
    useState<CompendiumSourceFilter>('all');
  const [devColor, setDevColor] = useState<'all' | CardColor>('all');
  const [periodFilter, setPeriodFilter] = useState<'all' | Period>('all');
  const [leaderTiming, setLeaderTiming] = useState<
    'all' | 'permanent' | 'once_per_round' | 'action_space' | 'immediate'
  >('all');
  const [query, setQuery] = useState<string>('');

  // 若外部指定新的開啟分頁（例如首頁直接點「卡片圖鑑」），同步切換
  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  const trimmedQuery = query.trim().toLowerCase();

  const filteredDevCards = useMemo(() => {
    return ALL_CARDS_WITH_EXPANSIONS.filter((c) => {
      const cardSrc: 'base' | 'hor' | 'pazzi' | 'ks' = c.isSpecialCard
        ? 'hor'
        : c.source === 'pazzi'
        ? 'pazzi'
        : c.source === 'ks'
        ? 'ks'
        : 'base';
      if (sourceFilter !== 'all' && cardSrc !== sourceFilter) return false;
      if (devColor !== 'all' && c.color !== devColor) return false;
      if (periodFilter !== 'all' && c.period !== periodFilter) return false;
      if (trimmedQuery) {
        const numTag = c.officialNumber
          ? `#${c.officialNumber} ${c.officialNumber}`
          : c.ksCode
          ? c.ksCode
          : '';
        const hay = `${c.name} ${numTag} ${c.description}`.toLowerCase();
        if (!hay.includes(trimmedQuery)) return false;
      }
      return true;
    });
  }, [sourceFilter, devColor, periodFilter, trimmedQuery]);

  const filteredLeaders = useMemo(() => {
    return ALL_LEADERS_WITH_PAZZI.filter((l) => {
      const ldrSrc: 'base' | 'hor' | 'pazzi' = l.isHor
        ? 'hor'
        : l.isPazzi
        ? 'pazzi'
        : 'base';
      if (sourceFilter !== 'all' && ldrSrc !== sourceFilter) return false;
      if (leaderTiming !== 'all' && l.timing !== leaderTiming) return false;
      if (trimmedQuery) {
        const hay = `${l.name} ${l.description}`.toLowerCase();
        if (!hay.includes(trimmedQuery)) return false;
      }
      return true;
    });
  }, [sourceFilter, leaderTiming, trimmedQuery]);

  const filteredFamilies = useMemo(() => {
    return ALL_FAMILY_TILES.filter((f) => {
      const famSrc: 'hor' | 'pazzi' = f.isPazzi ? 'pazzi' : 'hor';
      if (sourceFilter !== 'all' && famSrc !== sourceFilter) return false;
      if (trimmedQuery) {
        const hay = `${f.name} ${f.originalName} ${f.summary} ${f.description}`.toLowerCase();
        if (!hay.includes(trimmedQuery)) return false;
      }
      return true;
    });
  }, [sourceFilter, trimmedQuery]);

  const filteredSpecialTokens = useMemo(() => {
    const groups: {
      key: string;
      effect: (typeof SPECIAL_TOKENS)[number]['effect'];
      description: string;
      count: number;
      typeLabel: string;
    }[] = [];
    const byKey = new Map<string, (typeof groups)[number]>();

    for (const token of SPECIAL_TOKENS) {
      const typeLabel =
        token.effect.kind === 'choice_resources'
          ? '二選一'
          : token.effect.kind === 'bonus_harvest' ||
            token.effect.kind === 'bonus_production'
          ? '免費行動'
          : token.effect.kind === 'bonus_tower_action'
          ? '0 點高塔'
          : '資源／點數';
      const existing = byKey.get(token.description);
      if (existing) {
        existing.count += 1;
      } else {
        const entry = {
          key: token.id,
          effect: token.effect,
          description: token.description,
          count: 1,
          typeLabel,
        };
        byKey.set(token.description, entry);
        groups.push(entry);
      }
    }

    if (!trimmedQuery) return groups;
    return groups.filter((g) =>
      `${g.description} ${g.typeLabel}`.toLowerCase().includes(trimmedQuery)
    );
  }, [trimmedQuery]);

  const filteredExcomms = useMemo(() => {
    return ALL_EXCOMMUNICATION_TILES.filter((t) => {
      const isHor = t.id.startsWith('ex_hor_');
      if (sourceFilter === 'base' && isHor) return false;
      if (sourceFilter === 'hor' && !isHor) return false;
      if (periodFilter !== 'all' && t.period !== periodFilter) return false;
      if (trimmedQuery) {
        const hay = `${t.name} ${t.description}`.toLowerCase();
        if (!hay.includes(trimmedQuery)) return false;
      }
      return true;
    });
  }, [sourceFilter, periodFilter, trimmedQuery]);

  const filteredBonusTiles = useMemo(() => {
    return ALL_PERSONAL_BONUS_TILES.filter((t) => {
      const isHor = t.id === 'adv_tile_5';
      if (sourceFilter === 'base' && isHor) return false;
      if (sourceFilter === 'hor' && !isHor) return false;
      return true;
    });
  }, [sourceFilter]);

  const ICON_ITEMS: {
    icon: React.ReactNode;
    name: string;
    desc: string;
    isHor?: boolean;
  }[] = [
    {
      icon: <ResourceIcon type="wood" value={2} size={38} />,
      name: '木頭',
      desc: '基礎建材，主要用於興建建築卡與投資卡',
    },
    {
      icon: <ResourceIcon type="stone" value={3} size={38} />,
      name: '石頭',
      desc: '基礎建材，主要用於興建高階建築卡與防禦工事',
    },
    {
      icon: <ResourceIcon type="coin" value={4} size={38} />,
      name: '金錢',
      desc: '佛羅倫斯弗羅林金幣，用於購買角色／投資卡與支付 3 金錢塔稅',
    },
    {
      icon: <ResourceIcon type="servant" value={2} size={38} />,
      name: '僕人',
      desc: '執行任意行動前可花費僕人提升點數，預設 1 名僕人 +1 點（無上限）',
    },
    {
      icon: <ResourceIcon type="military" value={5} size={40} />,
      name: '軍事點數',
      desc: '拿取第 3～6 張領地卡需達 3 / 7 / 12 / 18 門檻（不消耗），遊戲結束前兩名另得 5 / 2 點勝利點數',
    },
    {
      icon: <ResourceIcon type="vp" value={5} size={40} />,
      name: '勝利點數',
      desc: '遊戲總分，6 輪結束總分最高者獲勝，平手由順位較前者勝',
    },
    {
      icon: <ResourceIcon type="vp" value={4} size={42} isEndgame />,
      name: '遊戲結束勝利點數',
      desc: '雙側金桂冠紅盾代表於 6 輪結束最終計分時才加上的勝利點數',
    },
    {
      icon: <ResourceIcon type="faith" value={3} size={38} />,
      name: '信仰點數',
      desc: '第 2 / 4 / 6 輪末教廷開示需達 3 / 4 / 5 門檻，支持教會可將信仰歸零換取對應勝利點數',
    },
    {
      icon: <ImmediateLightningIcon size={34} />,
      name: '立即效果',
      desc: '閃電符號右側的獎勵或連鎖行動，會在取得發展卡或放上高塔 3、4 樓當下立刻觸發一次',
    },
    {
      icon: <HarvestIcon value={5} size={42} />,
      name: '收成行動',
      desc: '發動個人板塊收成獎勵，以及所有啟動點數小於等於本次點數的領地卡',
    },
    {
      icon: <ProductionIcon value={5} size={42} />,
      name: '生產行動',
      desc: '發動個人板塊生產獎勵，以及所有啟動點數小於等於本次點數的建築卡（所有轉換同時結算，產出入暫存區）',
    },
    {
      icon: (
        <div className="flex items-center gap-0.5">
          <BonusTowerActionIcon allowedColors={[]} baseValue={4} size={30} />
          <BonusTowerActionIcon
            allowedColors={['building']}
            baseValue={6}
            size={30}
          />
        </div>
      ),
      name: '免費高塔行動',
      desc: '立即免費拿取 1 張高塔發展卡（無須派家族成員，仍須付卡費與 3 金錢塔稅，可花僕人加點），四色卡代表任一高塔，單色卡代表指定高塔，右下數字為本次行動點數',
    },
    {
      icon: <TowerMiniIcon color="building" size={38} label="+2" />,
      name: '特定顏色發展卡加點',
      desc: '拿取對應顏色高塔發展卡時，本次行動點數永久加值（部分角色卡另附費用折扣）',
    },
    {
      icon: <PrivilegeIcon size={38} />,
      name: '議會特權卷軸',
      desc: '5 選 1：1 木 1 石 ｜ 2 僕人 ｜ 2 金錢 ｜ 2 軍事點數 ｜ 1 信仰點數',
    },
    {
      icon: <DifferentPrivilegesIcon size={28} count={2} />,
      name: '不同種類議會特權',
      desc: '卷軸間標示「≠」時，必須挑選不同種類的獎勵，不可重複選擇同一項',
    },
    {
      icon: (
        <div className="flex items-center -space-x-2">
          <FamilyPawn playerColor="red" workerColor="orange" value={4} size="sm" />
          <FamilyPawn playerColor="blue" workerColor="neutral" value={0} size="sm" />
        </div>
      ),
      name: '家族成員棋子',
      desc: '木柱主色代表玩家家族，頂面圓盤代表對應骰子顏色與點數，無色中立棋子基礎點數恆為 0（不與己方有色成員衝突）',
    },
    {
      icon: <SpecialTokenIcon size={36} count={2} />,
      name: '特殊代幣',
      desc: '《文藝復興家族》新增的私密圓幣標記，輪到自己回合時可隨時棄置兌換正面資源、議會特權、免費收成／生產或 0 點高塔行動',
      isHor: true,
    },
    {
      icon: (
        <div className="flex items-center gap-1">
          <LeaderCardMiniIcon size={32} mode="draw" />
          <LeaderCardMiniIcon size={32} mode="free" />
        </div>
      ),
      name: '抽取／免費打出領袖卡',
      desc: '藍底「+」代表從剩餘領袖牌庫抽牌，綠底勾選代表無視所有打出條件直接免費打出 1 張手中領袖卡',
      isHor: true,
    },
    {
      icon: (
        <MaxLimitWrap maxValue={0}>
          <ResourceIcon type="faith" size={24} />
        </MaxLimitWrap>
      ),
      name: '上限條件',
      desc: '紅框標示「0」或「≤N」代表打出該領袖卡時，對應資源或發展卡不可超過指定上限',
      isHor: true,
    },
    {
      icon: <AllColorsCardIcon size={34} count={6} />,
      name: '合計發展卡／棄牌堆拿卡',
      desc: '四色扇形卡代表不限顏色的發展卡總數，右下附迴轉箭頭時代表從基礎棄牌堆免費拿取 1 張發展卡',
      isHor: true,
    },
    {
      icon: <SlottedTokenIcon size={30} variant="market" />,
      name: '置放標記連動',
      desc: '虛線框特殊代幣代表將 1 個標記長期置於此卡，每當啟動此卡或進入市集時額外觸發該標記獎勵',
      isHor: true,
    },
    {
      icon: <SpecialTowerNoTaxIcon size={30} />,
      name: '第 5 特殊高塔免塔稅',
      desc: '進入已有人佔據的第 5 座特殊高塔時免付 3 金錢塔稅',
      isHor: true,
    },
    {
      icon: <MilitaryFirstIcon size={30} />,
      name: '軍事軌躍升第 1 名',
      desc: '軍事點數立刻提升至與場上軍事最高者並列（若原已領先則不變）',
      isHor: true,
    },
  ];

  const drawerStyle: React.CSSProperties =
    placement === 'lobby'
      ? {
          top: '12px',
          bottom: '12px',
          right: '12px',
          width: '50vw',
          maxWidth: '740px',
          minWidth: 'min(480px, 92vw)',
        }
      : {
          top: 'calc(var(--topbar-h, 44px) + 8px)',
          bottom: '12px',
          right: '12px',
          width: '50vw',
          maxWidth: '740px',
          minWidth: 'min(480px, 92vw)',
        };

  return (
    <AnimatePresence>
      {open && (
        <>
          {placement === 'lobby' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
              className="fixed inset-0 z-40 bg-[#1a0e06]/65 backdrop-blur-[2px]"
            />
          )}

          <motion.aside
            initial={{ x: 420, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 420, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            style={drawerStyle}
            className="wood-tray fixed z-50 rounded-2xl p-1.5 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="parchment-scroll rounded-xl overflow-hidden flex-1 w-full min-w-0 flex flex-col min-h-0">
              {/* 深木標題列 */}
              <div className="bg-gradient-to-r from-[#3a2211] via-[#4f311b] to-[#321e0f] text-[#f7e7bf] px-4 py-2.5 border-b-2 border-[#241308] shadow-md flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2 font-black text-sm tracking-wide min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-[#241308]/80 border border-[#c9881b]/60 flex items-center justify-center shadow-inner shrink-0">
                    <BookOpen className="w-4 h-4 text-[#fde68a]" />
                  </span>
                  <span className="drop-shadow-sm truncate">輝煌的羅倫佐 · 完整說明書與圖鑑</span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1 rounded-lg bg-[#241308]/40 hover:bg-[#613c21] border border-transparent hover:border-[#c9881b]/50 text-[#f7e7bf] transition shrink-0"
                  title="關閉說明書"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 四分頁切換 */}
              <div className="grid grid-cols-4 bg-gradient-to-b from-[#ead9b5] to-[#dfc99c] border-b-2 border-[#a88652] p-1 gap-1 shrink-0 text-xs font-black shadow-inner">
                {(
                  [
                    { id: 'icons', label: '圖示字典', icon: Sparkles },
                    { id: 'rules', label: '完整規則', icon: Scale },
                    { id: 'compendium', label: '卡片圖鑑', icon: Library },
                    { id: 'faq', label: '常見問題', icon: HelpCircle },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`py-1.5 px-2 rounded-lg flex items-center justify-center gap-1.5 transition-all duration-150 ${active
                        ? 'bg-gradient-to-b from-[#4a2e19] to-[#321e0f] text-[#fde68a] shadow-md ring-1 ring-[#c9881b]/40'
                        : 'text-[#4a2e19] hover:bg-[#d5b882]/75'
                        }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* 分頁內容 */}
              <div className="p-3 overflow-y-auto overflow-x-hidden flex-1 min-h-0 space-y-3 text-xs text-[#2b170a]">
                {tab === 'icons' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {ICON_ITEMS.map((item) => (
                      <div
                        key={item.name}
                        className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] hover:border-[#a46b14] hover:shadow-md transition-all px-2.5 py-2 flex items-center gap-2.5 shadow-sm"
                      >
                        <div
                          style={{ width: '58px', height: '44px' }}
                          className="rounded-lg bg-[#efe0bd]/80 border border-[#d6be91] shadow-inner flex items-center justify-center shrink-0 overflow-hidden px-1"
                        >
                          <div style={{ transform: 'scale(0.74)' }} className="flex items-center justify-center shrink-0">
                            {item.icon}
                          </div>
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="font-black text-sm text-[#3a2210] tracking-tight leading-tight">
                              {item.name}
                            </div>
                            {item.isHor && (
                              <span className="px-1.5 py-0.5 rounded bg-[#581c87] text-[#fef08a] text-[10px] font-black shrink-0">
                                擴充
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-medium text-[#5c3f21] leading-relaxed">
                            <ColoredRuleText text={item.desc} />
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {tab === 'rules' && (
                  <div className="space-y-4">
                    {/* 快速章節導覽 */}
                    <div className="sticky top-0 z-10 -mx-3 -mt-3 px-3 py-2 bg-[#efe0bc]/95 backdrop-blur-md border-b border-[#bfa06e] shadow-sm flex items-center flex-wrap gap-1.5 text-xs  font-black">
                      {[
                        { id: 'rule-setup', label: '1. 開局與人數' },
                        { id: 'rule-flow', label: '2. 輪次與棋子' },
                        { id: 'rule-actions', label: '3. 五大行動區' },
                        { id: 'rule-vatican', label: '4. 教廷開示' },
                        { id: 'rule-scoring', label: '5. 輪末與計分' },
                        { id: 'rule-advanced', label: '6. 進階與領袖' },
                        { id: 'rule-hor', label: '7. 文藝復興家族', isHor: true },
                        { id: 'rule-pazzi', label: '8. 帕齊陰謀與 KS', isPazzi: true },
                      ].map((sec) => (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => {
                            document
                              .getElementById(sec.id)
                              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className={`px-3 py-1.5 rounded-full border shadow-sm transition-all ${
                            'isHor' in sec && sec.isHor
                              ? 'bg-[#f3e8ff] hover:bg-[#581c87] hover:text-[#fef08a] hover:border-[#2e1065] border-[#9333ea]/60 text-[#581c87]'
                              : 'bg-[#faf1dc] hover:bg-[#3b2414] hover:text-[#fde68a] hover:border-[#3b2414] border-[#bfa06e] text-[#4a2e19]'
                          }`}
                        >
                          {sec.label}
                        </button>
                      ))}
                    </div>

                    {/* 1. 遊戲目標、開局設置與人數差異 */}
                    <section
                      id="rule-setup"
                      className="rounded-2xl bg-gradient-to-b from-[#f6e8c7] to-[#f1dfba] border-2 border-[#a46b14] shadow-sm p-3.5 space-y-3 scroll-mt-14"
                    >
                      <div className="flex items-center gap-2.5 pb-2.5 border-b border-[#c9a86a] font-black text-sm text-[#5c2c0c]">
                        <span className="w-8 h-8 rounded-lg bg-[#b45309]/15 border border-[#b45309]/35 flex items-center justify-center shrink-0">
                          <Crown className="w-4 h-4 text-[#b45309]" />
                        </span>
                        <span>一、遊戲目標、開局設置與人數差異</span>
                      </div>

                      <p className="text-xs font-medium leading-relaxed text-[#3a2210]">
                        玩家扮演文藝復興時期佛羅倫斯名門望族的家主，透過派遣家族成員奪取領地、招募角色、興建建築、完成投資並獲得教廷青睞，歷經{' '}
                        <strong>3 個時期（每時期 2 輪，共 6 輪）</strong>後，<strong>勝利點數（VP）最高者獲勝</strong>
                      </p>

                      {/* 起始資源 */}
                      <div className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] shadow-sm p-4 space-y-3">
                        <div className="font-black text-sm text-[#5c2c0c] flex items-center gap-2">
                          <Coins className="w-4 h-4 text-[#b45309]" />
                          每位玩家開局資源與配件
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold text-[#3a2210]">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f3e6c8]/90 border border-[#d6be91] shadow-sm">
                            <ResourceIcon type="wood" value={2} size={26} /> 2 木頭
                          </span>
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f3e6c8]/90 border border-[#d6be91] shadow-sm">
                            <ResourceIcon type="stone" value={2} size={26} /> 2 石頭
                          </span>
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f3e6c8]/90 border border-[#d6be91] shadow-sm">
                            <ResourceIcon type="servant" value={3} size={26} /> 3 僕人
                          </span>
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#fef3c7]/80 border border-[#d97706]/40 shadow-sm">
                            <ResourceIcon type="coin" size={26} /> 依順位 5 / 6 / 7 / 8 金錢
                          </span>
                        </div>
                        <p className="text-xs font-medium leading-relaxed text-[#5c3f21]">
                          每位玩家擁有 <strong>4 枚家族成員</strong>（黑、白、橘 3 枚有色成員 ＋ 1 枚無色中立成員），並於開局隨機抽出 3 個時期各 1 片教會絕罰板塊公開展示；所有資源視為無限供應
                        </p>
                      </div>

                      {/* 2/3/4 人圖板差異 */}
                      <div className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] shadow-sm p-4 space-y-2.5">
                        <div className="font-black text-sm text-[#5c2c0c] flex items-center gap-2">
                          <Users className="w-4 h-4 text-[#1d4ed8]" />
                          2 / 3 / 4 人局圖板開放差異
                        </div>
                        <div className="overflow-x-auto rounded-lg border border-[#d6be91]">
                          <table className="w-full text-xs border-collapse">
                            <thead>
                              <tr className="bg-[#efe0bd]/80 border-b border-[#c7ab7a] text-[#5c3f21]">
                                <th className="py-2 px-3 text-left font-black">人數</th>
                                <th className="py-2 px-3 text-left font-black">收成／生產右側大拱門（-3 點）</th>
                                <th className="py-2 px-3 text-left font-black">市集開放格數</th>
                              </tr>
                            </thead>
                            <tbody className="font-medium text-[#3a2210] divide-y divide-[#e5d4b0]">
                              <tr className="bg-[#faf1dc]">
                                <td className="py-2.5 px-3 font-black">2 人</td>
                                <td className="py-2.5 px-3 text-[#991b1b] font-bold">關閉（僅左側單人格）</td>
                                <td className="py-2.5 px-3">僅前 2 格（5 金、5 僕）</td>
                              </tr>
                              <tr className="bg-[#f4e8cd]/55">
                                <td className="py-2.5 px-3 font-black">3 人</td>
                                <td className="py-2.5 px-3 text-[#166534] font-bold">開放（不限人數）</td>
                                <td className="py-2.5 px-3">僅前 2 格（5 金、5 僕）</td>
                              </tr>
                              <tr className="bg-[#faf1dc]">
                                <td className="py-2.5 px-3 font-black">4 人</td>
                                <td className="py-2.5 px-3 text-[#166534] font-bold">開放（不限人數）</td>
                                <td className="py-2.5 px-3 text-[#166534] font-bold">全 4 格開放</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* 基礎版 vs 進階版 */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] border-l-4 border-l-[#c9881b] shadow-sm p-4 space-y-2">
                          <div className="inline-flex items-center gap-2 font-black text-xs text-[#8c4b0f]">
                            <span className="px-2 py-0.5 rounded bg-[#c9881b] text-white text-xs">
                              基礎版
                            </span>
                            <span>新手推薦</span>
                          </div>
                          <ul className="list-disc list-inside text-xs font-medium leading-relaxed text-[#3a2210] space-y-1.5">
                            <li>所有玩家使用相同的基礎個人獎勵板塊（收成 1 木 1 石 1 僕／生產 2 金 1 軍）</li>
                            <li>不啟用領袖卡，隨機排定順位後直接進入第 1 輪</li>
                          </ul>
                        </div>

                        <div className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] border-l-4 border-l-[#7c2d12] shadow-sm p-4 space-y-2">
                          <div className="inline-flex items-center gap-2 font-black text-xs text-[#7c2d12]">
                            <span className="px-2 py-0.5 rounded bg-[#7c2d12] text-[#fde68a] text-xs">
                              進階版
                            </span>
                            <span>板塊挑選 ＋ 領袖輪抽</span>
                          </div>
                          <ul className="list-disc list-inside text-xs font-medium leading-relaxed text-[#3a2210] space-y-1.5">
                            <li>依<strong>反向順位</strong>輪流挑選 4 組非對稱進階個人獎勵板塊</li>
                            <li>20 張歷史領袖卡每人發 4 張，秘密留 1 傳右手邊完成輪抽（詳見第六節）</li>
                          </ul>
                        </div>
                      </div>
                    </section>

                    {/* 2. 輪次流程與家族成員規則（原版第 4 頁） */}
                    <section
                      id="rule-flow"
                      className="rounded-2xl bg-[#faf1dc] border border-[#c7ab7a] shadow-sm p-3.5 space-y-3 scroll-mt-14"
                    >
                      <div className="flex items-center gap-2.5 pb-2.5 border-b border-[#dcc496] font-black text-sm text-[#7c2d12]">
                        <span className="w-8 h-8 rounded-lg bg-[#7c2d12]/10 border border-[#7c2d12]/30 flex items-center justify-center shrink-0">
                          <Dices className="w-4 h-4 text-[#b45309]" />
                        </span>
                        <span>二、遊戲流程與家族成員規則</span>
                      </div>

                      <div className="rounded-xl bg-[#f3e6c8]/85 border border-[#d6be91] p-4 space-y-3 text-xs font-medium text-[#3a2210]">
                        <div className="font-black text-sm text-[#5c2c0c]">
                          每輪依序進行 4 個階段（3 個時期 × 2 輪 = 共 6 輪）：
                        </div>
                        <ol className="grid grid-cols-1 md:grid-cols-2 gap-2.5 leading-relaxed">
                          <li className="rounded-xl bg-[#faf1dc] border border-[#d6be91] p-3 flex items-start gap-2.5 shadow-sm">
                            <span className="w-6 h-6 rounded-full bg-[#3b2414] text-[#fde68a] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">1</span>
                            <span>
                              <strong>輪次準備</strong>：四座高塔補滿當期發展卡（共 16 張），由起始玩家（第 1 順位）擲白、黑、橘 3 顆骰子，決定本輪所有玩家對應有色成員的基礎點數
                            </span>
                          </li>
                          <li className="rounded-xl bg-[#faf1dc] border border-[#d6be91] p-3 flex items-start gap-2.5 shadow-sm">
                            <span className="w-6 h-6 rounded-full bg-[#3b2414] text-[#fde68a] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">2</span>
                            <span>
                              <strong>行動階段</strong>：依目前行動順位輪流派遣 1 枚家族成員至合法行動格並立刻結算效果，循環直到所有玩家的 4 枚家族成員全數派出（每人每輪 4 次行動）
                            </span>
                          </li>
                          <li className="rounded-xl bg-[#faf1dc] border border-[#d6be91] p-3 flex items-start gap-2.5 shadow-sm">
                            <span className="w-6 h-6 rounded-full bg-[#8c1d18] text-[#fde68a] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">3</span>
                            <span>
                              <strong>教廷開示</strong>：僅於<strong>第 2、4、6 輪</strong>（各時期結束時）進行，檢核信仰軌並決定支持教會換分或承受絕罰
                            </span>
                          </li>
                          <li className="rounded-xl bg-[#faf1dc] border border-[#d6be91] p-3 flex items-start gap-2.5 shadow-sm">
                            <span className="w-6 h-6 rounded-full bg-[#3b2414] text-[#fde68a] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">4</span>
                            <span>
                              <strong>輪末整理</strong>：移除高塔上所有剩餘未拿取的發展卡、依<strong>議會宮殿</strong>順序重排下一輪順位、收回所有家族成員（進階版並將翻面的領袖卡翻回正面）
                            </span>
                          </li>
                        </ol>
                      </div>

                      <div className="rounded-xl bg-[#f3e6c8]/60 border border-[#d6be91] p-4 space-y-2.5 text-xs font-medium leading-relaxed text-[#3a2210]">
                        <div className="font-black text-sm text-[#5c2c0c] flex items-center justify-between flex-wrap gap-2">
                          <span>家族成員點數、僕人加值與衝突限制</span>
                          <div className="flex items-center gap-2">
                            <FamilyPawn playerColor="red" workerColor="white" value={4} size="sm" />
                            <FamilyPawn playerColor="red" workerColor="neutral" value={0} size="sm" />
                          </div>
                        </div>
                        <ul className="list-disc list-inside space-y-1.5">
                          <li>
                            <strong>行動點數公式</strong>：
                            <code className="px-1.5 py-0.5 rounded bg-[#efe1be] text-[#5c2c0c] font-bold">
                              對應骰點 ＋ 卡片／領袖加值 ＋ 僕人加點
                            </code>
                            有色成員頂面的骰子符號決定本輪基礎點數
                          </li>
                          <li>
                            <strong>花費僕人 1:1 加點（無上限）</strong>：放置家族成員前，隨時可花費任意數量僕人以 <strong>1 名僕人 = +1 點</strong>提升點數（例：花費 3 名僕人可將點數 0 的無色成員提升至 3 點；若受第 2 時期絕罰「僕役加價」則須 2 名僕人 = +1 點）
                          </li>
                          <li>
                            <strong>無色中立家族成員</strong>：基礎點數恆為 <strong>0</strong>（頂面彩色底框僅供辨識歸屬），最大優勢是<strong>不計入同色衝突</strong>——可與自己的有色成員同時進入同一座高塔、收成區或生產區
                          </li>
                          <li>
                            <strong>同色衝突限制</strong>：同一座高塔、收成區、生產區內，不可同時存在 2 枚<strong>自己的有色家族成員</strong>（市集不同格與議會宮殿皆不限）
                          </li>
                        </ul>
                      </div>
                    </section>

                    {/* 3. 五大行動區完整規則（原版第 5–9 頁） */}
                    <section
                      id="rule-actions"
                      className="rounded-2xl bg-[#faf1dc] border border-[#c7ab7a] shadow-sm p-3.5 space-y-3 scroll-mt-14"
                    >
                      <div className="flex items-center gap-2.5 pb-2.5 border-b border-[#dcc496] font-black text-sm text-[#14532d]">
                        <span className="w-8 h-8 rounded-lg bg-[#166534]/15 border border-[#166534]/35 flex items-center justify-center shrink-0">
                          <LayoutGrid className="w-4 h-4 text-[#166534]" />
                        </span>
                        <span>三、五大行動區與四類發展卡完整規則</span>
                      </div>

                      {/* 3.1 四座高塔 */}
                      <div className="rounded-xl bg-[#f3e6c8]/70 border border-[#d6be91] p-4 space-y-3">
                        <div className="font-black text-sm text-[#5c2c0c]">
                          1. 發展卡高塔（4 座高塔 × 4 樓層 · 最低點數：1 / 3 / 5 / 7 點）
                        </div>

                        {/* 卡牌結構與共通規則 */}
                        <div className="rounded-lg bg-[#faf1dc] border border-[#c7ab7a] p-3 space-y-1.5 text-xs leading-relaxed">
                          <div className="font-black text-[#5c2c0c] flex items-center gap-1.5">
                            <ImmediateLightningIcon size={18} />
                            <span>發展卡結構與共通規則</span>
                          </div>
                          <ul className="list-disc list-inside space-y-1 text-[#3a2210]">
                            <li>
                              <strong>費用（左上角）</strong>：除領地卡免費外，其餘卡牌皆有費用；不論派成員或透過其他卡片立即效果免費拿取，皆須支付卡費（資源不足不可拿取）
                            </li>
                            <li>
                              <strong>立即效果（中段閃電旁）</strong>：拿取卡牌當下立刻結算一次，可能給予資源／點數，或觸發免派成員的額外拿卡／收成／生產行動
                            </li>
                            <li>
                              <strong>永久效果（下段）</strong>：依卡牌類型各自於收成、生產、特定行動或終局時觸發，若建築卡出現<strong>兩條轉換箭頭</strong>，每次啟動時必須<strong>二選一</strong>且最多執行一次
                            </li>
                          </ul>
                        </div>

                        {/* 四色發展卡詳解 */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          <div className="rounded-xl bg-[#e8f5e9] border border-[#86efac] border-l-4 border-l-[#1d663b] shadow-sm p-3.5 space-y-1.5">
                            <div className="font-black text-[#166534]">領地卡（綠 · 放個人板下排由左至右）</div>
                            <p className="text-xs  text-[#14532d] leading-relaxed">
                              免費拿取，前 2 格無條件開放，第 3～6 格須達{' '}
                              <strong>{TERRITORY_MILITARY_REQUIREMENTS.slice(2).join(' / ')} 軍事點數</strong>（不消耗，覆蓋後即可忽略該格門檻）<strong>收成</strong>時啟動永久效果，終局依總張數計分
                            </p>
                          </div>

                          <div className="rounded-xl bg-[#fef6e4] border border-[#fcd34d] border-l-4 border-l-[#a66812] shadow-sm p-3.5 space-y-1.5">
                            <div className="font-black text-[#92400e]">建築卡（黃 · 放個人板上排由左至右）</div>
                            <p className="text-xs  text-[#78350f] leading-relaxed">
                              消耗木、石、僕、金等資源興建<strong>生產</strong>時啟動永久效果，提供資源或轉換（如 1 木換 3 分／3 木換 7 分、每張角色卡得 1 分、4 金換 3 木 3 石、1 木或 1 石換 2 信仰）
                            </p>
                          </div>

                          <div className="rounded-xl bg-[#e8f1fb] border border-[#93c5fd] border-l-4 border-l-[#1c4f87] shadow-sm p-3.5 space-y-1.5">
                            <div className="font-black text-[#1d4ed8]">角色卡（藍 · 排列於個人板右下方）</div>
                            <p className="text-xs  text-[#1e3a8a] leading-relaxed">
                              僅消耗金錢立即效果可觸發免派成員的額外行動（照常適用塔稅、樓層獎勵與僕人加點）或 3 個不同議會特權；永久效果常給予特定行動加點、費用折扣（部分具負面效果：無法領取 3、4 樓高塔獎勵），終局依總張數計分
                            </p>
                          </div>

                          <div className="rounded-xl bg-[#f3e8ff] border border-[#d8b4fe] border-l-4 border-l-[#57227d] shadow-sm p-3.5 space-y-1.5">
                            <div className="font-black text-[#6b21a8]">投資卡（紫 · 排列於個人板右上方）</div>
                            <p className="text-xs  text-[#581c87] leading-relaxed">
                              消耗資源或軍事點數，部分具<strong>雙重費用</strong>可二選一（例：「需求 4 軍事／支付 2 軍事」代表須至少有 4 軍事並實際扣回 2 格，或改付另一側資源）永久效果一律於<strong>終局計分</strong>時加上桂冠 VP
                            </p>
                          </div>
                        </div>

                        {/* 高塔放置規則與步驟回顧 */}
                        <ul className="list-disc list-inside text-xs font-medium text-[#3a2210] space-y-1.5 leading-relaxed">
                          <li>
                            <strong>樓層點數與順序</strong>：1F = <strong>1+</strong>、2F = <strong>3+</strong>、3F = <strong>5+</strong>、4F = <strong>7+</strong>（因骰子最大 6，上 4 樓須至少花費 1 名僕人或透過卡片加值）<strong>無樓層拿取順序限制</strong>
                          </li>
                          <li>
                            <strong>3 金錢塔稅</strong>：若該座高塔任何樓層已有任一家族成員（無論敵我、有色或無色），放置前須額外支付 <strong>3 金錢</strong>給公共供應區
                          </li>
                          <li>
                            <strong>3 樓／4 樓立即獎勵</strong>：
                            <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs ">
                              <span className="px-3 py-1.5 rounded-lg bg-[#dcfce7] border border-[#86efac] text-[#14532d] font-bold shadow-sm">
                                綠塔（領地）：3F +1木 / 4F +2木
                              </span>
                              <span className="px-3 py-1.5 rounded-lg bg-[#dbeafe] border border-[#93c5fd] text-[#1e3a8a] font-bold shadow-sm">
                                藍塔（角色）：3F +1石 / 4F +2石
                              </span>
                              <span className="px-3 py-1.5 rounded-lg bg-[#fef3c7] border border-[#fcd34d] text-[#78350f] font-bold shadow-sm">
                                黃塔（建築）：3F +1軍 / 4F +2軍
                              </span>
                              <span className="px-3 py-1.5 rounded-lg bg-[#f3e8ff] border border-[#d8b4fe] text-[#581c87] font-bold shadow-sm">
                                紫塔（投資）：3F +1金 / 4F +2金
                              </span>
                            </div>
                            <span className="block mt-1 text-xs text-[#6d4c2a]">
                              ※ 樓層獎勵立刻領取，<strong>可用於支付該發展卡本身費用</strong>，但<strong>不可用於支付 3 金錢塔稅</strong>
                            </span>
                          </li>
                          <li>
                            <strong>同塔上限與每色上限</strong>：同一座高塔不可放 2 枚自己的有色成員（但可用<strong>無色中立成員</strong>或<strong>卡片額外行動</strong>同輪同塔拿 2 張卡）；個人圖板每種顏色最多持有 <strong>6 張</strong>
                          </li>
                        </ul>

                        <div className="rounded-xl bg-[#efe0bd]/90 border border-[#bfa06e] p-3 text-xs  font-bold text-[#5c2c0c] flex flex-wrap items-center gap-1.5 shadow-inner">
                          <span className="font-black mr-0.5">高塔結算順序：</span>
                          <span className="px-2 py-0.5 rounded-md bg-[#faf1dc] border border-[#c7ab7a] shadow-sm">① 放棋達樓層點數</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#8c5a2b] shrink-0" />
                          <span className="px-2 py-0.5 rounded-md bg-[#faf1dc] border border-[#c7ab7a] shadow-sm">② 塔內有人付 3 金塔稅</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#8c5a2b] shrink-0" />
                          <span className="px-2 py-0.5 rounded-md bg-[#faf1dc] border border-[#c7ab7a] shadow-sm">③ 領 3/4 樓獎勵</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#8c5a2b] shrink-0" />
                          <span className="px-2 py-0.5 rounded-md bg-[#faf1dc] border border-[#c7ab7a] shadow-sm">④ 付卡費／驗軍事</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#8c5a2b] shrink-0" />
                          <span className="px-2 py-0.5 rounded-md bg-[#faf1dc] border border-[#c7ab7a] shadow-sm">⑤ 置於個人圖板</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#8c5a2b] shrink-0" />
                          <span className="px-2 py-0.5 rounded-md bg-[#faf1dc] border border-[#c7ab7a] shadow-sm">⑥ 結算立即效果</span>
                        </div>
                      </div>

                      {/* 3.2 收成與生產 + 官方範例 */}
                      <div className="rounded-xl bg-[#f3e6c8]/70 border border-[#d6be91] p-4 space-y-2.5">
                        <div className="font-black text-sm text-[#14532d] flex items-center gap-2">
                          <HarvestIcon size={24} />
                          <span>2. 收成區（Harvest）與 3. 生產區（Production）</span>
                          <ProductionIcon size={24} />
                        </div>
                        <ul className="list-disc list-inside text-xs font-medium text-[#3a2210] space-y-1.5 leading-relaxed">
                          <li>
                            <strong>左側小格（點數 1+）</strong>：限放 1 枚成員、無懲罰<strong>右側大格（3～4 人局開放）</strong>：不限人數，但本次行動點數 <strong>-3</strong>（扣減後最終點數仍須 ≥ 1）
                          </li>
                          <li>
                            <strong>同區限制</strong>：不可在同一區域（收成或生產）的兩格內放 2 枚自己的有色成員，但可放「<strong>1 枚有色 ＋ 1 枚無色中立</strong>」
                          </li>
                          <li>
                            <strong>個人獎勵板塊</strong>：啟動點數固定為 <strong>1</strong>，因此每次執行收成或生產時<strong>必定觸發</strong>
                          </li>
                          <li>
                            <strong>收成</strong>：發動個人獎勵板塊收成獎勵 ＋ 所有「啟動點數 ≤ 本次行動點數」的領地卡
                          </li>
                          <li>
                            <strong>生產（同時結算原則）</strong>：發動個人獎勵板塊生產獎勵 ＋ 所有「啟動點數 ≤ 本次行動點數」的建築卡所有欲用於轉換效果的資源必須在<strong>啟動生產前就已在個人資源庫中</strong>，不可用個人板塊或他張建築本次剛產出的資源去啟動另一張建築
                          </li>
                        </ul>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-xs ">
                          <div className="rounded-xl bg-[#e8f5e9] border border-[#86efac] border-l-4 border-l-[#166534] shadow-sm p-3.5 space-y-1 text-[#14532d]">
                            <div className="font-black">收成範例</div>
                            <p className="leading-relaxed">
                              將點數 3 的成員放左側收成格，花 2 名僕人提升至 <strong>5 點</strong>：觸發個人板塊（1木1石1僕）、森林（3木）、莊園（2軍2僕）與大理石採石場（1勝2石）；修道院因啟動點數為 6（高於 5）而不觸發
                            </p>
                          </div>
                          <div className="rounded-xl bg-[#fef6e4] border border-[#fcd34d] border-l-4 border-l-[#b45309] shadow-sm p-3.5 space-y-1 text-[#78350f]">
                            <div className="font-black">生產範例</div>
                            <p className="leading-relaxed">
                              將點數 6 的成員放右側生產大格（-3 後為 <strong>3 點</strong>）：不花僕人僅開個人獎勵與金庫；花 1 僕（4 點）加開木匠工坊；花 2 僕（5 點）再加開堡壘但個人獎勵或木匠剛產出的金錢<strong>不可</strong>立刻拿去給金庫花費
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* 3.3 市集與議會宮殿 */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        <div className="rounded-xl bg-[#f3e6c8]/75 border border-[#d6be91] border-t-4 border-t-[#991b1b] shadow-sm p-4 space-y-2.5">
                          <div className="font-black text-sm text-[#991b1b]">
                            4. 市集（點數 1+ · 每格限 1 人）
                          </div>
                          <p className="text-xs font-bold text-[#6d4c2a]">
                            不限制同色（同一玩家可在不同市集格放置多枚有色成員）：
                          </p>
                          <ul className="list-disc list-inside text-xs font-medium text-[#3a2210] space-y-1 leading-relaxed">
                            <li>格 1：<strong>+5 金錢</strong></li>
                            <li>格 2：<strong>+5 僕人</strong></li>
                            <li>格 3（僅 4 人局）：<strong>+3 軍事點數、+2 金錢</strong></li>
                            <li>格 4（僅 4 人局）：<strong>2 個不同種類議會特權</strong>（不可重複選同一項）</li>
                          </ul>
                        </div>

                        <div className="rounded-xl bg-[#f3e6c8]/75 border border-[#d6be91] border-t-4 border-t-[#6b21a8] shadow-sm p-4 space-y-2.5">
                          <div className="font-black text-sm text-[#6b21a8]">
                            5. 議會宮殿（點數 1+ · 不限人數與同色）
                          </div>
                          <ul className="list-disc list-inside text-xs font-medium text-[#3a2210] space-y-1.5 leading-relaxed">
                            <li>成員須<strong>由左至右</strong>擺放，同一玩家可重複放入多枚成員</li>
                            <li>立即獲得 <strong>1 個議會特權</strong>與 <strong>+1 金錢</strong></li>
                            <li>輪末依議會宮殿由左至右的順序重排下一輪順位（含無色中立成員）</li>
                          </ul>
                          <div className="rounded-lg bg-[#faf1dc] border border-[#bfa06e] p-2.5 space-y-1.5">
                            <div className="text-xs font-black text-[#5c2c0c] flex items-center gap-1.5">
                              <PrivilegeIcon size={20} />
                              <span>議會特權（5 選 1）：</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#3a2210]">
                              <span className="px-2.5 py-1 rounded-md bg-[#efe0bd] border border-[#c7ab7a] shadow-sm">1 木 ＋ 1 石</span>
                              <span className="px-2.5 py-1 rounded-md bg-[#efe0bd] border border-[#c7ab7a] shadow-sm">2 僕人</span>
                              <span className="px-2.5 py-1 rounded-md bg-[#efe0bd] border border-[#c7ab7a] shadow-sm">2 金錢</span>
                              <span className="px-2.5 py-1 rounded-md bg-[#efe0bd] border border-[#c7ab7a] shadow-sm">2 軍事</span>
                              <span className="px-2.5 py-1 rounded-md bg-[#efe0bd] border border-[#c7ab7a] shadow-sm">1 信仰</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* 4. 教廷開示與完整信仰軌對照表（原版第 10 頁） */}
                    <section
                      id="rule-vatican"
                      className="rounded-2xl bg-[#faf1dc] border border-[#c7ab7a] shadow-sm p-3.5 space-y-3 scroll-mt-14"
                    >
                      <div className="flex items-center gap-2.5 pb-2.5 border-b border-[#dcc496] font-black text-sm text-[#8c1d18]">
                        <span className="w-8 h-8 rounded-lg bg-[#991b1b]/15 border border-[#991b1b]/35 flex items-center justify-center shrink-0">
                          <Church className="w-4 h-4 text-[#991b1b]" />
                        </span>
                        <span>四、教廷開示（第 2、4、6 輪末）與信仰軌對照表</span>
                      </div>

                      <ul className="list-disc list-inside text-xs font-medium leading-relaxed text-[#3a2210] space-y-1.5">
                        <li>
                          第 1 / 2 / 3 時期末（第 2 / 4 / 6 輪）信仰門檻依序為 <strong>3 / 4 / 5 信仰點數</strong>
                        </li>
                        <li>
                          <strong>未達門檻</strong>：無法支持教會，強制放上絕罰方塊承受當期教會絕罰（持續至遊戲結束），<strong>信仰標記留在原格不歸零</strong>
                        </li>
                        <li>
                          <strong>已達門檻</strong>：可自由選擇「<strong>支持教會</strong>」（花費所有信仰點數<strong>歸零</strong>，依下表領取對應勝利點數；搭配領袖「教宗西斯篤四世」再 +5 VP）或「<strong>拒絕支持</strong>」（保留現有信仰供後續衝高分，但承受當期絕罰）
                        </li>
                        <li>
                          <strong className="text-[#991b1b]">第 6 輪末特別規定</strong>：第 6 輪（第 3 時期）結束時，信仰不足 5 點的玩家在<strong>承受第 3 時期絕罰之後</strong>，<strong>仍可領取其目前信仰軌所在格對應的勝利點數</strong>，再將標記移回 0 格
                        </li>
                      </ul>

                      <div className="rounded-xl bg-[#f3e6c8]/85 border border-[#d6be91] border-l-4 border-l-[#b45309] p-3.5 text-xs  text-[#3a2210] leading-relaxed shadow-sm">
                        <strong>範例</strong>：第 2 輪末，紅方有 2 信仰（未達 3 點門檻），承受第 1 時期絕罰並將標記留在 2 格；綠方有 3 信仰（達標），若拒絕支持則受絕罰並保留 3 信仰，若支持教會則得 3 勝利點數並將信仰歸零
                      </div>

                      {/* 完整 0~15 信仰軌對照表 */}
                      <div className="rounded-xl bg-[#f3e6c8] border border-[#bfa06e] p-3 space-y-2">
                        <div className="text-xs  font-black text-[#6d4c2a] flex items-center justify-between flex-wrap gap-2">
                          <span>信仰軌對照表（信仰點數 → 勝利點數）</span>
                          <span className="text-[#991b1b]">紅框為時期 1 / 2 / 3 門檻</span>
                        </div>
                        <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5 text-center text-xs">
                          {FAITH_TRACK_VP.map((vp, fp) => {
                            const isThreshold = fp === 3 || fp === 4 || fp === 5;
                            const isTop = fp === 15;
                            return (
                              <div
                                key={fp}
                                className={`rounded-lg border px-1.5 py-2 transition-transform hover:-translate-y-0.5 ${isTop
                                  ? 'bg-[#fef3c7] border-[#d97706] shadow-sm ring-1 ring-[#d97706]/30'
                                  : isThreshold
                                    ? 'bg-[#fee2e2] border-[#dc2626] shadow-sm'
                                    : 'bg-[#faf1dc] border-[#d6be91]'
                                  }`}
                              >
                                <div
                                  className={`font-bold text-xs ${isThreshold ? 'text-[#991b1b]' : 'text-[#6d4c2a]'
                                    }`}
                                >
                                  {fp === 15 ? '15+' : fp} 信
                                </div>
                                <div
                                  className={`font-black text-xs ${isTop ? 'text-[#b45309]' : 'text-[#2b170a]'
                                    }`}
                                >
                                  {vp} 分
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </section>

                    {/* 5. 輪末整理、終局計分與平手判定（原版第 11 頁） */}
                    <section
                      id="rule-scoring"
                      className="rounded-2xl bg-[#faf1dc] border border-[#c7ab7a] shadow-sm p-3.5 space-y-3 scroll-mt-14"
                    >
                      <div className="flex items-center gap-2.5 pb-2.5 border-b border-[#dcc496] font-black text-sm text-[#57227d]">
                        <span className="w-8 h-8 rounded-lg bg-[#ca8a04]/15 border border-[#ca8a04]/40 flex items-center justify-center shrink-0">
                          <Trophy className="w-4 h-4 text-[#ca8a04]" />
                        </span>
                        <span>五、輪末整理、終局計分與平手判定</span>
                      </div>

                      <div className="rounded-xl bg-[#f3e6c8]/85 border border-[#d6be91] p-4 space-y-2.5 text-xs">
                        <div className="font-black text-[#5c2c0c]">輪末整理 3 步驟：</div>
                        <ol className="space-y-2 font-medium text-[#3a2210] leading-relaxed">
                          <li className="flex items-start gap-2.5">
                            <span className="w-5 h-5 rounded-full bg-[#4a2e19] text-[#fde68a] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">1</span>
                            <span>移除主圖板上所有剩餘未拿取的發展卡（本局不再使用）</span>
                          </li>
                          <li className="flex items-start gap-2.5">
                            <span className="w-5 h-5 rounded-full bg-[#4a2e19] text-[#fde68a] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">2</span>
                            <span>
                              <strong>重排行動順位</strong>：依議會宮殿由左至右的成員順序重排順位軌（無色中立成員亦計入；同一玩家多次進入僅採其最左側首次）；未進入議會宮殿者維持原本相對順序排在後方；若無人進入則順位不變
                            </span>
                          </li>
                          <li className="flex items-start gap-2.5">
                            <span className="w-5 h-5 rounded-full bg-[#4a2e19] text-[#fde68a] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">3</span>
                            <span>所有玩家將家族成員收回個人圖板（進階版同時將翻面的領袖卡翻回正面）</span>
                          </li>
                        </ol>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl bg-[#e6f3e8] border border-[#86efac] border-l-4 border-l-[#1d663b] shadow-sm p-3.5 space-y-2">
                          <div className="font-black text-[#166534]">征服領地（綠卡 · 0–2 張得 0 分）</div>
                          <div className="flex flex-wrap gap-1.5 font-bold text-[#14532d] tabular-nums text-xs ">
                            {[3, 4, 5, 6].map((n) => (
                              <span key={n} className="px-2 py-0.5 rounded-md bg-white/70 border border-[#86efac]">
                                {n}張：+{TERRITORY_ENDGAME_VP[n]}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="rounded-xl bg-[#e6effa] border border-[#93c5fd] border-l-4 border-l-[#1c4f87] shadow-sm p-3.5 space-y-2">
                          <div className="font-black text-[#1d4ed8]">招募角色（藍卡）</div>
                          <div className="flex flex-wrap gap-1.5 font-bold text-[#1e3a8a] tabular-nums text-xs ">
                            {[1, 2, 3, 4, 5, 6].map((n) => (
                              <span key={n} className="px-2 py-0.5 rounded-md bg-white/70 border border-[#93c5fd]">
                                {n}張：+{CHARACTER_ENDGAME_VP[n]}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <ul className="list-disc list-inside text-xs font-medium leading-relaxed text-[#3a2210] space-y-1.5">
                        <li>
                          <strong>投資成就（紫卡）</strong>：加總所有持有投資卡右下角的桂冠終局勝利點數
                        </li>
                        <li>
                          <strong>軍事排名</strong>：軍事軌第 1 名 <strong>+5 VP</strong>、第 2 名 <strong>+2 VP</strong>；若第 1 名多人平手，所有平手者皆得 +5 VP 且<strong>無人獲得第 2 名獎勵</strong>；若第 2 名多人平手，皆得 +2 VP
                        </li>
                        <li>
                          <strong>剩餘資源</strong>：個人圖板剩餘的木頭 ＋ 石頭 ＋ 金錢 ＋ 僕人加總，<strong>每 5 個換 +1 VP</strong>（無條件捨去）
                        </li>
                        <li>
                          <strong>第 3 時期絕罰</strong>：依絕罰板塊取消指定色卡牌計分，或依既有 VP／軍事／建築木石／剩餘資源扣除勝利點數
                        </li>
                      </ul>

                      <div className="rounded-xl bg-gradient-to-r from-[#fef3c7] to-[#fde68a]/60 border border-[#d97706] shadow-sm p-3.5 flex items-start gap-2.5 text-xs font-bold text-[#78350f] leading-relaxed">
                        <Shield className="w-5 h-5 shrink-0 mt-0.5 text-[#b45309]" />
                        <span>
                          <strong>平手判定（不並列）</strong>：若最終總分相同，由<strong>第 6 輪結束後行動順位較靠前的玩家獲勝</strong>（議會宮殿順位決定勝負）
                        </span>
                      </div>
                    </section>

                    {/* 6. 進階規則與領袖行動（原版第 12 頁） */}
                    <section
                      id="rule-advanced"
                      className="rounded-2xl bg-gradient-to-b from-[#f6e8c7] to-[#f1dfba] border-2 border-[#7c2d12] shadow-sm p-3.5 space-y-3 scroll-mt-14"
                    >
                      <div className="flex items-center gap-2.5 pb-2.5 border-b border-[#c9a86a] font-black text-sm text-[#7c2d12]">
                        <span className="w-8 h-8 rounded-lg bg-[#7c2d12]/15 border border-[#7c2d12]/35 flex items-center justify-center shrink-0">
                          <Award className="w-4 h-4 text-[#7c2d12]" />
                        </span>
                        <span>六、進階規則：個人獎勵板塊挑選與領袖卡</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                        <div className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] shadow-sm p-4 space-y-2">
                          <div className="font-black text-[#5c2c0c]">進階開局設置</div>
                          <ol className="list-decimal list-inside space-y-1.5 font-medium text-[#3a2210] leading-relaxed">
                            <li>
                              <strong>挑選進階獎勵板塊</strong>：將 4 片個人獎勵板塊<strong>進階面朝上</strong>置於桌面，依<strong>反向順位</strong>輪流挑選 1 片置於個人圖板旁
                            </li>
                            <li>
                              <strong>領袖卡輪抽（Drafting）</strong>：將 20 張領袖卡洗勻，每人發 4 張；秘密選留 1 張後將剩餘傳給<strong>右手邊</strong>玩家，重複輪抽直到每人手中皆有 4 張
                            </li>
                          </ol>
                        </div>

                        <div className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] shadow-sm p-4 space-y-2">
                          <div className="font-black text-[#5c2c0c]">領袖卡條件與能力類型</div>
                          <ul className="list-disc list-inside space-y-1.5 font-medium text-[#3a2210] leading-relaxed">
                            <li>
                              <strong>打出條件非費用</strong>：印於卡牌上方，<strong>不需要支付或消耗</strong>，只需在打出當下滿足即可（打出後即使失去部分條件也無妨）
                            </li>
                            <li>
                              <strong>每輪一次能力</strong>：須主動啟動，每輪限用 1 次，使用後翻面朝下
                            </li>
                            <li>
                              <strong>永久能力</strong>：於特定情境下自動生效，每輪可多次觸發
                            </li>
                          </ul>
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] shadow-sm p-4 space-y-3 text-xs">
                        <div className="font-black text-sm text-[#7c2d12]">
                          三種領袖行動（輪到自己回合時，放棋前後隨時可執行任意次數，不消耗家族成員）：
                        </div>
                        <ol className="grid grid-cols-1 md:grid-cols-3 gap-2.5 font-medium text-[#3a2210] leading-relaxed">
                          <li className="rounded-xl bg-[#f3e6c8]/80 border border-[#d6be91] p-3 flex flex-col gap-1.5">
                            <span className="w-6 h-6 rounded-full bg-[#7c2d12] text-[#fde68a] text-xs font-black flex items-center justify-center">1</span>
                            <span>
                              <strong>棄置領袖卡</strong>：棄掉手中 1 張領袖卡，立刻獲得 <strong>1 個議會特權</strong>（同回合可多次執行）
                            </span>
                          </li>
                          <li className="rounded-xl bg-[#f3e6c8]/80 border border-[#d6be91] p-3 flex flex-col gap-1.5">
                            <span className="w-6 h-6 rounded-full bg-[#7c2d12] text-[#fde68a] text-xs font-black flex items-center justify-center">2</span>
                            <span>
                              <strong>打出領袖卡</strong>：滿足條件時將手中領袖卡正面朝上打出，置於個人圖板旁（同回合可多次執行）
                            </span>
                          </li>
                          <li className="rounded-xl bg-[#f3e6c8]/80 border border-[#d6be91] p-3 flex flex-col gap-1.5">
                            <span className="w-6 h-6 rounded-full bg-[#7c2d12] text-[#fde68a] text-xs font-black flex items-center justify-center">3</span>
                            <span>
                              <strong>啟動「每輪一次」能力</strong>：將已打出的領袖卡<strong>翻面朝下</strong>並結算其能力（每輪可啟動多張不同領袖）
                            </span>
                          </li>
                        </ol>
                        <p className="text-xs font-bold text-[#6d4c2a] bg-[#efe0bd]/70 border border-[#d6be91] rounded-lg px-3 py-2">
                          ※ 輪末整理時，所有翻面朝下的領袖卡會自動翻回正面朝上，於下一輪重新啟用
                        </p>
                      </div>
                    </section>

                    {/* 7. 《文藝復興家族》擴充完整規則（原版第 15–20 頁） */}
                    <section
                      id="rule-hor"
                      className="rounded-2xl bg-gradient-to-b from-[#f5ecfb] to-[#efe3f7] border-2 border-[#581c87] shadow-sm p-3.5 space-y-3 scroll-mt-14"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#c084fc]/60 font-black text-sm text-[#581c87]">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-lg bg-[#581c87]/15 border border-[#581c87]/35 flex items-center justify-center shrink-0">
                            <Sparkles className="w-4 h-4 text-[#581c87]" />
                          </span>
                          <span>七、《文藝復興家族》擴充完整規則</span>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-[#581c87] text-[#fef08a] text-[10px] font-black shrink-0">
                          擴充
                        </span>
                      </div>

                      {/* 7.1 開局變更與 5 人局 */}
                      <div className="rounded-xl bg-[#faf5ff] border border-[#d8b4fe] shadow-sm p-4 space-y-2.5">
                        <div className="font-black text-sm text-[#581c87]">
                          1. 開局設置變更與 5 人對局
                        </div>
                        <ul className="list-disc list-inside text-xs font-medium leading-relaxed text-[#3b1c5a] space-y-1.5">
                          <li>
                            <strong>支援 2～5 人對局</strong>：新增第 5 席<strong>粉紅玩家</strong>，5 人局主圖板行動格全開（與 4 人局相同）；擴充局強制啟用進階規則（公開 5 片進階個人獎勵板塊依反向順位挑選，並可選擇使用基礎 20／擴充 20／混合 40 張領袖卡進行輪抽）
                          </li>
                          <li>
                            <strong>起始資源重構</strong>：取消基礎版開局的 2 木 2 石 3 僕（改由下方「家族拍賣」決定）；第 1～5 順位改依序領取 <strong>0 / 1 / 2 / 3 / 4 金錢</strong>
                          </li>
                          <li>
                            <strong>議會特權升級為 6 選 1</strong>：議會宮殿兌換列新增第 6 選項——「<strong>抽取 1 個特殊代幣</strong>」
                          </li>
                          <li>
                            <strong>3 片新絕罰板塊</strong>：每時期各新增 1 片（時期 I 徽記沒收、時期 II 封鎖秘塔、時期 III 過度擴張罰金），與基礎 21 片混勻後各時期 8 選 1
                          </li>
                        </ul>
                      </div>

                      {/* 7.2 家族板塊開局拍賣 */}
                      <div className="rounded-xl bg-[#faf5ff] border border-[#d8b4fe] shadow-sm p-4 space-y-2.5">
                        <div className="font-black text-sm text-[#581c87]">
                          2. 10 大家族板塊與開局拍賣
                        </div>
                        <ul className="list-disc list-inside text-xs font-medium leading-relaxed text-[#3b1c5a] space-y-1.5">
                          <li>
                            開局依玩家人數隨機抽出等量<strong>家族板塊</strong>與<strong>拍賣板塊</strong>（1 對 1 隨機配對）。每片拍賣板塊由下至上共 6 列，越往上起始資源越少，最頂列為鎖定格。若抽中<strong>斯福爾扎</strong>，拍賣前會先從領袖牌庫翻開 2 張領袖卡公開置於其旁
                          </li>
                          <li>
                            <strong>連鎖出價規則</strong>：依行動順位輪流放置標記——空板塊可任選 1 列；若看中已有人出價的板塊，必須改放<strong>更高一列</strong>，並將原出價者擠出，由被擠出者<strong>立刻重新出價</strong>（可選擇同板塊更高列或改投他塊）。最頂列一旦有人佔據即鎖定，不可再被擠出
                          </li>
                          <li>
                            當所有玩家各佔 1 片拍賣板塊時拍賣結束，各自領取對應列的起始資源與該家族專屬能力（詳見「卡片圖鑑 → 家族板塊」）
                          </li>
                        </ul>
                      </div>

                      {/* 7.3 第 5 座特殊高塔與適應板塊 */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl bg-[#faf5ff] border border-[#d8b4fe] border-l-4 border-l-[#6b21a8] shadow-sm p-3.5 space-y-1.5">
                          <div className="font-black text-sm text-[#581c87]">
                            3. 第 5 座特殊高塔與 48 張特殊發展卡
                          </div>
                          <ul className="list-disc list-inside font-medium text-[#3b1c5a] space-y-1 leading-relaxed">
                            <li>
                              每時期隨機從特殊卡抽 8 張組成牌庫（每輪補 4 張、不限顏色混疊），其餘移除
                            </li>
                            <li>
                              遵循 <strong>1 / 3 / 5 / 7 點</strong>、同色衝突與 <strong>3 金錢塔稅</strong>；3 樓立即獎勵 <strong>+1 特殊代幣</strong>、4 樓 <strong>+2 特殊代幣</strong>（可付該卡費，不可付塔稅）
                            </li>
                            <li>
                              拿取後依卡色放回個人板對應色區，遵循每色 6 張上限（梅迪奇角色卡 8 張）與軍事門檻
                            </li>
                            <li>
                              輪末剩餘特殊卡移出遊戲，<strong>不進入基礎棄牌堆</strong>（棄牌堆拿卡效果僅能拿基礎 4 塔棄牌）
                            </li>
                          </ul>
                        </div>

                        <div className="rounded-xl bg-[#faf5ff] border border-[#d8b4fe] border-l-4 border-l-[#0369a1] shadow-sm p-3.5 space-y-1.5">
                          <div className="font-black text-sm text-[#075985]">
                            4. 適應板塊（Adaptation Tile）
                          </div>
                          <ul className="list-disc list-inside font-medium text-[#1e3a5f] space-y-1 leading-relaxed">
                            <li>
                              開局由未選中之特殊卡隨機抽 1 張決定起始覆蓋的基礎高塔（綠／藍／黃／紫），<strong>永不移至第 5 座特殊高塔</strong>
                            </li>
                            <li>
                              <strong>2～4 人局</strong>覆蓋後最低點數改為 <strong>5 / 6 / 7 / 8</strong>；<strong>5 人局</strong>改為 <strong>1 / 2 / 4 / 6</strong>
                            </li>
                            <li>
                              被適應板塊覆蓋之高塔 <strong>1～4 樓皆無立即獎勵</strong>，且免費高塔行動亦須滿足覆蓋後的點數門檻
                            </li>
                            <li>
                              每輪末整理時向右移 1 座基礎塔（綠 → 藍 → 黃 → 紫 → 綠循環）
                            </li>
                          </ul>
                        </div>
                      </div>

                      {/* 7.4 特殊代幣與新領袖 */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl bg-[#faf5ff] border border-[#d8b4fe] shadow-sm p-3.5 space-y-1.5">
                          <div className="font-black text-sm text-[#581c87] flex items-center gap-1.5">
                            <SpecialTokenIcon size={20} />
                            <span>5. 特殊代幣（30 個）</span>
                          </div>
                          <ul className="list-disc list-inside font-medium text-[#3b1c5a] space-y-1 leading-relaxed">
                            <li>
                              正面朝下洗勻成供應堆（抽空自動洗回棄堆）；持有之代幣正面為<strong>私密資訊</strong>
                            </li>
                            <li>
                              輪到自己回合時（放棋前後皆可、不消耗主行動）可隨時棄置兌換正面效果（資源、二選一、3 點收成／生產或 0 點免費高塔行動）
                            </li>
                            <li>
                              部分特殊卡允許將 1 個代幣正面<strong>鑲嵌</strong>於卡上，每次啟動該卡或進入市集時額外觸發其效果（鑲嵌後不可再棄置或用於支付費用）
                            </li>
                            <li>
                              遊戲結束時未兌換的特殊代幣<strong>本身不計分</strong>，請務必於第 6 輪末前全數兌換
                            </li>
                          </ul>
                        </div>

                        <div className="rounded-xl bg-[#faf5ff] border border-[#d8b4fe] shadow-sm p-3.5 space-y-1.5">
                          <div className="font-black text-sm text-[#581c87] flex items-center gap-1.5">
                            <Crown className="w-4 h-4 text-[#7c3aed]" />
                            <span>6. 20 位新領袖與新能力</span>
                          </div>
                          <ul className="list-disc list-inside font-medium text-[#3b1c5a] space-y-1 leading-relaxed">
                            <li>
                              <strong>上限條件（紅框 0 / ≤N）</strong>：打出該領袖當下，指定資源或卡牌數量不可超過上限（打出後超過無妨）
                            </li>
                            <li>
                              <strong>專屬行動格能力（6 位領袖）</strong>：打出後於卡面開放專屬行動格，<strong>僅持有者</strong>可派家族成員進入並結算效果，輪末隨棋子回收清空
                            </li>
                            <li>
                              <strong>立即觸發能力</strong>：瓦迪斯瓦夫七世打出當下立即無視所有條件免費打出另 1 張手中領袖卡
                            </li>
                          </ul>
                        </div>
                      </div>
                    </section>

                    {/* 8. 《帕齊陰謀》與 Kickstarter 促銷卡完整規則（原版第 21–24 頁） */}
                    <section id="rule-pazzi" className="space-y-3 scroll-mt-2">
                      <div className="flex items-center justify-between gap-2 border-b-2 border-[#991b1b]/50 pb-1.5">
                        <h3 className="text-sm font-black text-[#7f1d1d] flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-[#991b1b]" />
                          <span>八、《帕齊陰謀》與 Kickstarter 促銷卡規則</span>
                        </h3>
                        <span className="px-2 py-0.5 rounded-full bg-[#8c1d18] text-[#fde68a] text-[10px] font-black">
                          24+24 新卡 · 4 領袖 · 2 家族
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl bg-[#fef2f2] border border-[#fca5a5] shadow-sm p-3.5 space-y-1.5">
                          <div className="font-black text-sm text-[#7f1d1d]">
                            1. 牌庫混洗與擴充相容性
                          </div>
                          <ul className="list-disc list-inside font-medium text-[#450a0a] space-y-1 leading-relaxed">
                            <li>
                              將基礎 96 張與啟用的《帕齊陰謀》（24 張）／KS 促銷卡（24 張）依<strong>顏色 × 時期</strong>分成 12 小疊各自洗勻，每疊抽 <strong>8 張</strong>組成 4 座基礎高塔牌庫
                            </li>
                            <li>
                              與《文藝復興家族》同時遊玩時，帕齊與 KS 卡<strong>不會混入第 5 座特殊高塔</strong>，且 #168 免費高塔行動不可選擇第 5 塔
                            </li>
                            <li>
                              4 位帕齊新領袖混入領袖輪抽池；2 片新家族板塊僅於同時啟用《文藝復興家族》時加入拍賣池（10 → 12 片）
                            </li>
                          </ul>
                        </div>

                        <div className="rounded-xl bg-[#fef2f2] border border-[#fca5a5] shadow-sm p-3.5 space-y-1.5">
                          <div className="font-black text-sm text-[#7f1d1d]">
                            2. 跨玩家互動與資源不足防呆
                          </div>
                          <ul className="list-disc list-inside font-medium text-[#450a0a] space-y-1 leading-relaxed">
                            <li>
                              <strong>#155／#156（棄卡）</strong>：所有對手依順位自選棄 1 張指定色卡（無符合卡則自動跳過；已打領袖不受影響）
                            </li>
                            <li>
                              <strong>#158／#160（勒索）</strong>：發起者先全額支付每對手 1 勝／1 軍，接著對手自選給 2 金／2 僕或 3 勝（資源不足 2 則強制付 3 勝）
                            </li>
                            <li>
                              <strong>#163／#165／#167（進貢）</strong>：費用為每位對手 1／2／3 軍事點數（馬拉泰斯塔免消耗），對手自選進貢等量木／石／金／僕
                            </li>
                            <li>
                              觸發跨玩家互動後，本回合將自動鎖定復原（Undo）功能以防窺探對手選擇
                            </li>
                          </ul>
                        </div>

                        <div className="rounded-xl bg-[#fef2f2] border border-[#fca5a5] shadow-sm p-3.5 space-y-1.5">
                          <div className="font-black text-sm text-[#7f1d1d]">
                            3. 2 片新家族板塊與維斯孔蒂代幣
                          </div>
                          <ul className="list-disc list-inside font-medium text-[#450a0a] space-y-1 leading-relaxed">
                            <li>
                              <strong>德拉·斯卡拉</strong>：議會特權不可選信仰但每個特權自動額外 +1 信仰；回合內可無限次以 1 信仰換 1 金 1 僕 1 軍
                            </li>
                            <li>
                              <strong>維斯孔蒂</strong>：拍賣前公開 2 張領袖卡（得標後加入手牌）並領 5 枚代幣（2 金、1 木 1 勝、1 石 1 勝、1 信、1 軍 1 僕），每次打領袖啟動 1 枚並<strong>累進領取所有已啟動代幣獎勵</strong>（第 6 張起全觸發）
                            </li>
                          </ul>
                        </div>

                        <div className="rounded-xl bg-[#fef2f2] border border-[#fca5a5] shadow-sm p-3.5 space-y-1.5">
                          <div className="font-black text-sm text-[#7f1d1d]">
                            4. 4 位新領袖重點
                          </div>
                          <ul className="list-disc list-inside font-medium text-[#450a0a] space-y-1 leading-relaxed">
                            <li>
                              <strong>拉斐爾·桑齊奧</strong>：每輪一次 1 勝換 3 金，或 1 金換 3 勝
                            </li>
                            <li>
                              <strong>查理八世</strong>：永久每花費 1 名僕人，行動點數 +2
                            </li>
                            <li>
                              <strong>尼可洛·馬基維利</strong>：任何來源獲得勝利點數時額外 +1 勝利點數
                            </li>
                            <li>
                              <strong>雅各布·薩爾維亞蒂</strong>：每次獲得議會特權時額外獲得 1 個不同種類特權
                            </li>
                          </ul>
                        </div>
                      </div>
                    </section>
                  </div>
                )}

                {tab === 'compendium' && (
                  <div className="space-y-3">
                    {/* 圖鑑分類切頁 ＋ 來源篩選（全部／基礎版／家族擴充） */}
                    <div className="space-y-2 bg-[#efe0bd] border border-[#bfa06e] rounded-xl p-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              {
                                id: 'dev',
                                label: `發展卡 · ${ALL_CARDS_WITH_EXPANSIONS.length}`,
                                icon: LayoutGrid,
                              },
                              {
                                id: 'leaders',
                                label: `領袖卡 · ${ALL_LEADERS_WITH_PAZZI.length}`,
                                icon: Crown,
                              },
                              {
                                id: 'families',
                                label: `家族板塊 · ${ALL_FAMILY_TILES.length}`,
                                icon: Shield,
                              },
                              {
                                id: 'tokens',
                                label: `特殊代幣 · ${SPECIAL_TOKENS.length}`,
                                icon: Coins,
                              },
                              {
                                id: 'excomm',
                                label: `絕罰板塊 · ${ALL_EXCOMMUNICATION_TILES.length}`,
                                icon: Church,
                              },
                              {
                                id: 'tiles',
                                label: `獎勵板塊 · ${ALL_PERSONAL_BONUS_TILES.length}`,
                                icon: Sparkles,
                              },
                            ] as const
                          ).map((cat) => {
                            const Icon = cat.icon;
                            const active = category === cat.id;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => {
                                  setCategory(cat.id);
                                  setQuery('');
                                }}
                                className={`px-2.5 py-1.5 rounded-lg border text-xs font-black inline-flex items-center gap-1 transition ${active
                                  ? 'bg-[#3b2414] border-[#241308] text-[#fde68a] shadow'
                                  : 'bg-[#faf1dc] border-[#bfa06e] text-[#4a2e19] hover:bg-[#f2e2be]'
                                  }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                                <span>{cat.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        {category !== 'tiles' && (
                          <div className="relative flex-1 min-w-[160px] max-w-[230px]">
                            <Search className="w-3.5 h-3.5 text-[#7c5c39] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={query}
                              onChange={(e) => setQuery(e.target.value)}
                              placeholder="搜尋卡名、卡號或效果…"
                              className="w-full pl-8 pr-2.5 py-1 rounded-lg bg-[#fbf3df] border border-[#9e7c4c] focus:border-[#3b2414] focus:outline-none text-xs font-bold text-[#2b170a]"
                            />
                          </div>
                        )}
                      </div>

                      {category !== 'tokens' && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#d8be90]">
                          <span className="text-[10px] font-black text-[#6d4c2a]">
                            版本篩選：
                          </span>
                          {(
                            [
                              { id: 'all', label: '全部版本', show: true },
                              {
                                id: 'base',
                                label: '基礎版',
                                show: category !== 'families',
                              },
                              { id: 'hor', label: '家族擴充', show: true },
                              {
                                id: 'pazzi',
                                label: '帕齊陰謀',
                                show:
                                  category === 'dev' ||
                                  category === 'leaders' ||
                                  category === 'families',
                              },
                              {
                                id: 'ks',
                                label: 'KS 促銷卡',
                                show: category === 'dev',
                              },
                            ] as const
                          )
                            .filter((src) => src.show)
                            .map((src) => (
                              <button
                                key={src.id}
                                type="button"
                                onClick={() => setSourceFilter(src.id)}
                                className={`px-2 py-0.5 rounded-md text-xs font-black border transition ${
                                  sourceFilter === src.id
                                    ? src.id === 'hor'
                                      ? 'bg-[#581c87] border-[#2e1065] text-[#fef08a]'
                                      : src.id === 'pazzi'
                                      ? 'bg-[#8c1d18] border-[#450a0a] text-[#fde68a]'
                                      : src.id === 'ks'
                                      ? 'bg-[#92400e] border-[#451a03] text-[#fef3c7]'
                                      : 'bg-[#3b2414] border-[#241308] text-[#fde68a]'
                                    : 'bg-[#faf1dc] border-[#bfa06e] text-[#4a2e19] hover:bg-[#f2e2be]'
                                }`}
                              >
                                {src.label}
                              </button>
                            ))}
                        </div>
                      )}
                    </div>

                    {/* 1. 96 張發展卡完整圖鑑 */}
                    {category === 'dev' && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1">
                            {COLOR_FILTERS.map((cf) => (
                              <button
                                key={cf.id}
                                type="button"
                                onClick={() => setDevColor(cf.id)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-black border transition ${devColor === cf.id
                                  ? `${cf.badgeClass} border-[#241308] shadow`
                                  : 'bg-[#faf1dc] border-[#bfa06e] text-[#4a2e19] hover:bg-[#efe0bd]'
                                  }`}
                              >
                                {cf.label}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-1">
                            {(['all', 1, 2, 3] as const).map((p) => (
                              <button
                                key={String(p)}
                                type="button"
                                onClick={() => setPeriodFilter(p)}
                                className={`px-2 py-1 rounded-lg text-xs font-black border transition ${periodFilter === p
                                  ? 'bg-[#7c2d12] border-[#3b1506] text-[#fde68a]'
                                  : 'bg-[#faf1dc] border-[#bfa06e] text-[#4a2e19] hover:bg-[#efe0bd]'
                                  }`}
                              >
                                {p === 'all' ? '全時期' : `時期 ${p}`}
                              </button>
                            ))}
                            <span className="ml-1 text-xs font-black text-[#6d4c2a]">
                              共 {filteredDevCards.length} 張
                            </span>
                          </div>
                        </div>

                        {filteredDevCards.length === 0 ? (
                          <div className="rounded-xl bg-[#efe0bd] border border-dashed border-[#a68352] py-8 text-center font-bold text-[#6d4c2a]">
                            找不到符合條件的發展卡
                          </div>
                        ) : (() => {
                          const baseCards = filteredDevCards.filter(
                            (c) => !c.isSpecialCard && c.source !== 'pazzi' && c.source !== 'ks'
                          );
                          const horCards = filteredDevCards.filter((c) => c.isSpecialCard);
                          const pazziCards = filteredDevCards.filter((c) => c.source === 'pazzi');
                          const ksCards = filteredDevCards.filter((c) => c.source === 'ks');
                          const sections = [
                            { key: 'base', title: '基礎版發展卡（#1–#96）', cards: baseCards, tone: 'base' as const },
                            { key: 'hor', title: '《文藝復興家族》特殊發展卡（#97–#144）', cards: horCards, tone: 'hor' as const },
                            { key: 'pazzi', title: '《帕齊陰謀》新發展卡（#145–#168）', cards: pazziCards, tone: 'pazzi' as const },
                            { key: 'ks', title: 'Kickstarter 促銷發展卡（KS1–KS24）', cards: ksCards, tone: 'ks' as const },
                          ].filter((s) => s.cards.length > 0);
                          const showDividers = sourceFilter === 'all' && sections.length > 1;
                          return (
                            <div className="space-y-3">
                              {sections.map((sec) => (
                                <div key={sec.key} className="space-y-2">
                                  {showDividers && (
                                    <CompendiumSectionDivider
                                      title={sec.title}
                                      count={sec.cards.length}
                                      tone={sec.tone}
                                    />
                                  )}
                                  <div className="flex flex-wrap justify-center items-start gap-2.5">
                                    {sec.cards.map((card) => (
                                      <CardVisual
                                        key={card.id}
                                        card={card}
                                        variant="inspector"
                                        constrainHeight={false}
                                        compactInspector
                                      />
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {/* 2. 20 張歷史領袖卡完整圖鑑 */}
                    {category === 'leaders' && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(
                              [
                                { id: 'all', label: '全部領袖' },
                                { id: 'permanent', label: '永久能力' },
                                { id: 'once_per_round', label: '每輪一次' },
                                { id: 'action_space', label: '專屬行動格' },
                                { id: 'immediate', label: '立即觸發' },
                              ] as const
                            ).map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => setLeaderTiming(t.id)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-black border transition ${leaderTiming === t.id
                                  ? 'bg-[#7c2d12] border-[#3b1506] text-[#fde68a]'
                                  : 'bg-[#faf1dc] border-[#bfa06e] text-[#4a2e19] hover:bg-[#efe0bd]'
                                  }`}
                              >
                                {t.label}
                              </button>
                            ))}
                          </div>
                          <span className="text-xs font-black text-[#6d4c2a]">
                            共 {filteredLeaders.length} 張
                          </span>
                        </div>

                        {(() => {
                          const baseLeaders = filteredLeaders.filter(
                            (l) => !l.isHor && !l.isPazzi
                          );
                          const horLeaders = filteredLeaders.filter((l) => l.isHor);
                          const pazziLeaders = filteredLeaders.filter((l) => l.isPazzi);
                          const leaderSections = [
                            { key: 'base', title: '基礎版歷史領袖', items: baseLeaders, tone: 'base' as const },
                            { key: 'hor', title: '《文藝復興家族》新領袖', items: horLeaders, tone: 'hor' as const },
                            { key: 'pazzi', title: '《帕齊陰謀》新領袖', items: pazziLeaders, tone: 'pazzi' as const },
                          ].filter((s) => s.items.length > 0);
                          const showDividers =
                            sourceFilter === 'all' && leaderSections.length > 1;
                          const renderLeaderCard = (
                            leader: (typeof ALL_LEADERS_WITH_PAZZI)[number]
                          ) => {
                            const effectText =
                              leader.description.split(/\s*｜\s*/)[1] ??
                              leader.description;
                            const timingMeta =
                              leader.timing === 'permanent'
                                ? { cls: 'bg-[#7c2d12] text-[#fde68a]', label: '永久' }
                                : leader.timing === 'action_space'
                                ? { cls: 'bg-[#581c87] text-[#fef08a]', label: '行動格' }
                                : leader.timing === 'immediate'
                                ? { cls: 'bg-[#0369a1] text-[#e0f2fe]', label: '立即' }
                                : { cls: 'bg-[#1e6038] text-[#d9f99d]', label: '每輪一次' };
                            return (
                              <div
                                key={leader.id}
                                className="parchment-card rounded-xl overflow-hidden flex flex-col"
                              >
                                <div className="bg-gradient-to-r from-[#4a2e19] via-[#6b4122] to-[#4a2e19] text-[#fff6df] px-3 py-1.5 border-b border-[#2b170a] flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 font-black text-sm truncate">
                                    <Crown className="w-3.5 h-3.5 text-[#facc15] shrink-0" />
                                    {leader.name}
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {leader.isHor && (
                                      <span className="px-1.5 py-0.5 rounded bg-[#581c87] text-[#fef08a] text-[10px] font-black">
                                        擴充
                                      </span>
                                    )}
                                    {leader.isPazzi && (
                                      <span className="px-1.5 py-0.5 rounded bg-[#8c1d18] text-[#fde68a] text-[10px] font-black">
                                        帕齊
                                      </span>
                                    )}
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-black ${timingMeta.cls}`}
                                    >
                                      {timingMeta.label}
                                    </span>
                                  </div>
                                </div>
                                <div className="p-2.5 space-y-2 flex-1 flex flex-col justify-between">
                                  <div className="rounded-lg bg-[#efe0bd] border border-[#c5a673] px-2.5 py-1 flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-extrabold text-[#6b451c] shrink-0">
                                      打出條件
                                    </span>
                                    <LeaderRequirementVisual
                                      req={leader.requirement}
                                    />
                                  </div>
                                  <p className="text-xs font-bold text-[#2b170a] leading-relaxed">
                                    <ColoredRuleText text={effectText} />
                                  </p>
                                </div>
                              </div>
                            );
                          };
                          return (
                            <div className="space-y-3">
                              {leaderSections.map((sec) => (
                                <div key={sec.key} className="space-y-2">
                                  {showDividers && (
                                    <CompendiumSectionDivider
                                      title={sec.title}
                                      count={sec.items.length}
                                      tone={sec.tone}
                                    />
                                  )}
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    {sec.items.map(renderLeaderCard)}
                                  </div>
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {/* 2b. 12 片家族板塊圖鑑（《文藝復興家族》10 片 ＋ 《帕齊陰謀》2 片） */}
                    {category === 'families' && (() => {
                      const horFams = filteredFamilies.filter((f) => !f.isPazzi);
                      const pazziFams = filteredFamilies.filter((f) => f.isPazzi);
                      const famSections = [
                        { key: 'hor', title: '《文藝復興家族》10 大家族板塊', items: horFams, tone: 'hor' as const },
                        { key: 'pazzi', title: '《帕齊陰謀》2 片新家族板塊', items: pazziFams, tone: 'pazzi' as const },
                      ].filter((s) => s.items.length > 0);
                      const showDividers = sourceFilter === 'all' && famSections.length > 1;
                      return (
                        <div className="space-y-3">
                          {famSections.map((sec) => (
                            <div key={sec.key} className="space-y-2">
                              {showDividers && (
                                <CompendiumSectionDivider
                                  title={sec.title}
                                  count={sec.items.length}
                                  tone={sec.tone}
                                />
                              )}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {sec.items.map((fam) => (
                                  <div
                                    key={fam.id}
                                    className="parchment-card rounded-xl overflow-hidden flex flex-col"
                                  >
                                    <div
                                      className={`text-[#fff6df] px-3 py-1.5 border-b border-[#2b170a] flex items-center justify-between gap-2 ${
                                        fam.isPazzi
                                          ? 'bg-gradient-to-r from-[#5c120e] via-[#8c1d18] to-[#5c120e]'
                                          : 'bg-gradient-to-r from-[#3b1c5a] via-[#581c87] to-[#3b1c5a]'
                                      }`}
                                    >
                                      <span className="inline-flex items-center gap-1.5 font-black text-sm truncate">
                                        <FamilyCrestIcon
                                          accentColor={fam.accentColor}
                                          secondaryColor={fam.secondaryColor}
                                          size={18}
                                        />
                                        {fam.name}
                                      </span>
                                      <span className="text-[10px] font-bold text-[#fef3c7] shrink-0">
                                        {fam.originalName}
                                      </span>
                                    </div>
                                    <p className="p-2.5 text-xs font-bold text-[#2b170a] leading-relaxed">
                                      <ColoredRuleText text={fam.description} />
                                    </p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}

                    {/* 2c. 30 個特殊代幣效果圖鑑（《文藝復興家族》擴充） */}
                    {category === 'tokens' && (
                      <div className="space-y-3">
                        <CompendiumSectionDivider
                          title="《文藝復興家族》特殊代幣效果"
                          count={filteredSpecialTokens.reduce(
                            (sum, g) => sum + g.count,
                            0
                          )}
                          isHor
                        />
                        <div className="rounded-xl bg-[#f5ecfb] border border-[#c084fc] px-3 py-2 text-xs font-medium text-[#3b1c5a] leading-relaxed">
                          共 <strong>{SPECIAL_TOKENS.length}</strong> 個特殊代幣（24 種效果），輪到自己回合時可隨時棄置兌換正面獎勵；0 點高塔行動可花僕人與套用角色卡加值（仍須付卡費與塔稅）。遊戲結束時未兌換代幣本身不計分。
                        </div>
                        {filteredSpecialTokens.length === 0 ? (
                          <div className="rounded-xl bg-[#efe0bd] border border-dashed border-[#a68352] py-8 text-center font-bold text-[#6d4c2a]">
                            找不到符合條件的特殊代幣
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {filteredSpecialTokens.map((group) => (
                              <div
                                key={group.key}
                                className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] hover:border-[#7c3aed] hover:shadow-md transition-all px-2.5 py-2 flex items-center gap-2.5 shadow-sm"
                              >
                                <div className="min-w-[68px] h-[44px] rounded-lg bg-[#efe0bd]/85 border border-[#d6be91] shadow-inner flex items-center justify-center shrink-0 px-1.5">
                                  <SpecialTokenEffectVisual
                                    effect={group.effect}
                                  />
                                </div>
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex items-start justify-between gap-1.5">
                                    <span className="text-[10px] font-black text-[#6d4c2a] px-1.5 py-0.5 rounded bg-[#efe0bd] border border-[#d6be91]">
                                      {group.typeLabel}
                                    </span>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <span className="px-1.5 py-0.5 rounded bg-[#581c87] text-[#fef08a] text-[10px] font-black">
                                        擴充
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[10px] font-black tabular-nums ${
                                          group.count > 1
                                            ? 'bg-[#7c2d12] text-[#fde68a]'
                                            : 'bg-[#e6d3ab] text-[#4a2e19]'
                                        }`}
                                      >
                                        ×{group.count}
                                      </span>
                                    </div>
                                  </div>
                                  <p className="text-xs font-bold text-[#2b170a] leading-snug">
                                    <ColoredRuleText text={group.description} />
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 3. 21 片教廷絕罰板塊完整圖鑑 */}
                    {category === 'excomm' && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {(['all', 1, 2, 3] as const).map((p) => (
                              <button
                                key={String(p)}
                                type="button"
                                onClick={() => setPeriodFilter(p)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-black border transition ${periodFilter === p
                                  ? 'bg-[#8c1d18] border-[#450a0a] text-[#fde68a]'
                                  : 'bg-[#faf1dc] border-[#bfa06e] text-[#4a2e19] hover:bg-[#efe0bd]'
                                  }`}
                              >
                                {p === 'all' ? '全時期' : `第 ${p} 時期`}
                              </button>
                            ))}
                          </div>
                          <span className="text-xs font-black text-[#6d4c2a]">
                            共 {filteredExcomms.length} 片
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {filteredExcomms.map((tile) => {
                            const isHor = tile.id.startsWith('ex_hor_');
                            return (
                              <div
                                key={tile.id}
                                className="rounded-xl overflow-hidden border-2 border-[#7f1d1d] bg-[#fdf3ee] shadow-sm"
                              >
                                <div className="bg-gradient-to-r from-[#5e1212] via-[#8c1d18] to-[#5e1212] text-[#fff4d4] px-3 py-1.5 flex items-center justify-between gap-2">
                                  <span className="font-black text-sm truncate">
                                    {tile.name}
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {isHor && (
                                      <span className="px-1.5 py-0.5 rounded bg-[#581c87] text-[#fef08a] text-[10px] font-black">
                                        擴充
                                      </span>
                                    )}
                                    <span className="px-1.5 py-0.5 rounded bg-[#3b0b08] border border-[#facc15]/60 text-[#fde68a] text-[10px] font-black">
                                      時期 {tile.period} · 門檻 {tile.period + 2} 信仰
                                    </span>
                                  </div>
                                </div>
                                <p className="p-2.5 text-xs font-bold text-[#3a2210] leading-relaxed">
                                  <ColoredRuleText text={tile.description} />
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* 4. 個人獎勵板塊圖鑑（1 基礎 + 4 進階 + 1 擴充） */}
                    {category === 'tiles' && (
                      <div className="grid grid-cols-2 gap-2.5">
                        {filteredBonusTiles.map((tile) => {
                          const harvestItems = Object.entries(
                            tile.harvestGain
                          ).filter(([, v]) => v && v > 0) as [
                            ResourceType,
                            number,
                          ][];
                          const prodItems = Object.entries(
                            tile.productionGain
                          ).filter(([, v]) => v && v > 0) as [
                            ResourceType,
                            number,
                          ][];

                          const isHor = tile.id === 'adv_tile_5';
                          return (
                            <div
                              key={tile.id}
                              className="parchment-card rounded-xl p-3 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2 border-b border-[#bfa06e] pb-1.5">
                                <span className="font-black text-sm text-[#2b170a] truncate">
                                  {tile.name}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  {isHor && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#581c87] text-[#fef08a] text-[10px] font-black">
                                      擴充
                                    </span>
                                  )}
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-black ${tile.isAdvanced
                                      ? 'bg-[#7c2d12] text-[#fde68a]'
                                      : 'bg-[#c9881b] text-white'
                                      }`}
                                  >
                                    {tile.isAdvanced ? '進階版' : '基礎版'}
                                  </span>
                                </div>
                              </div>

                              <div className="rounded-lg border border-[#23633a]/60 bg-[#e4efe0] p-2 flex items-center justify-between gap-2">
                                <HarvestIcon size={34} />
                                <div className="flex items-center gap-1.5">
                                  {harvestItems.map(([res, val]) => (
                                    <ResourceIcon
                                      key={res}
                                      type={res}
                                      value={val}
                                      size={28}
                                    />
                                  ))}
                                </div>
                              </div>

                              <div className="rounded-lg border border-[#945e14]/60 bg-[#f6e8cb] p-2 flex items-center justify-between gap-2">
                                <ProductionIcon size={34} />
                                <div className="flex items-center gap-1.5">
                                  {prodItems.map(([res, val]) => (
                                    <ResourceIcon
                                      key={res}
                                      type={res}
                                      value={val}
                                      size={28}
                                    />
                                  ))}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'faq' && (
                  <div className="space-y-3">
                    {[
                      {
                        tag: '生產結算',
                        q: '為什麼生產時建築 A 產出的金錢不能馬上給建築 B 用？',
                        a: '依原版規則，所有建築卡視為「同時啟動」，欲用於轉換的資源必須在啟動生產前就已在個人資源庫中個人獎勵板塊與建築本次產出的資源會先放進暫存區，直到所有建築轉換都選擇完畢後才統一併入個人資源庫',
                      },
                      {
                        tag: '高塔與費用',
                        q: '角色卡折扣或 3、4 樓獎勵的金錢可以折抵 3 金錢塔稅嗎？',
                        a: '不行卡片折扣與 3、4 樓高塔獎勵皆僅能用來支付發展卡本身的費用；只要高塔內已有任一成員，進入仍須先以現有金錢支付 3 金錢塔稅（除非已打出領袖「菲利波·布魯內萊斯基」免除塔稅）',
                      },
                      {
                        tag: '中立成員',
                        q: '無色中立家族成員（半原木棋子）會觸發 3 金錢塔稅嗎？',
                        a: '會！中立成員雖然不受「同區不可放兩枚己方有色成員」的限制，但進入已有人的高塔依然要付 3 金錢塔稅，且中立成員進塔後也會讓後續進塔的人需要付塔稅',
                      },
                      {
                        tag: '連鎖行動',
                        q: '卡片觸發的「免費高塔行動」需要付卡費、塔稅嗎？可以加僕人嗎？',
                        a: '免費高塔行動只是省下派遣家族成員，仍須支付卡牌費用，若目標高塔已有人也仍須支付 3 金錢塔稅，同樣可以花費僕人提升點數，若拿到 3、4 樓一樣可領取樓層獎勵（但不會放棋子到塔上，也不受同色衝突限制）',
                      },
                      {
                        tag: '軍事點數',
                        q: '領地卡的軍事門檻會消耗軍事點數嗎？和投資卡有什麼不同？',
                        a: '領地卡不會消耗！持有第 3～6 張領地卡只需軍事達 3 / 7 / 12 / 18 門檻即可（放置覆蓋後即忽略該格門檻）；只有紫色投資卡上明確標示的軍事付款才會實際扣除軍事點數',
                      },
                      {
                        tag: '教廷開示',
                        q: '第 6 輪末信仰不足 5 點，承受第 3 時期絕罰後還能拿到信仰軌的分數嗎？',
                        a: '可以！第 6 輪結束時信仰不足的玩家在承受第 3 時期絕罰後，仍可領取目前信仰軌所在格對應的勝利點數，再將標記歸零',
                      },
                      {
                        tag: '絕罰規則',
                        q: '第 2 時期「遲緩受罰」（跳過首回合）實際怎麼運作？',
                        a: '受此絕罰的玩家在每輪輪到自己第 1 次行動時會暫時跳過，改由其他玩家先行，待全場其餘玩家都放完 4 枚家族成員後，再於該輪末尾補行那 1 次行動（總行動數仍為 4 次）',
                      },
                      {
                        tag: '絕罰規則',
                        q: '如果同時擁有「聖麗塔（基礎資源翻倍）」與第 1 時期減產絕罰，怎麼結算？',
                        a: '依官方 FAQ：先套用第 1 時期減產絕罰（每次獲得各少 1），再由聖麗塔將剩餘獲得的基礎資源（木／石／金／僕）翻倍',
                      },
                      {
                        tag: '終局計分',
                        q: '軍事排名平手，或最終總分平手時怎麼判定？',
                        a: '軍事第 1 名多人平手時，平手者各得 +5 VP 且取消第 2 名獎勵；第 2 名平手則平手者各得 +2 VP最終總分平手不並列，由第 6 輪結束後行動順位（議會宮殿重排結果）較靠前者獲勝',
                      },
                      {
                        tag: '進階領袖',
                        q: '領袖卡什麼時候可以打出、啟動或棄置？打出條件會消耗資源嗎？',
                        a: '輪到你的行動回合且沒有待處理連鎖時，可於放棋前後執行任意次數領袖行動打出條件僅為檢核門檻，不會消耗資源或卡牌（打出後失去條件也無妨）；棄置手牌領袖卡會立即獲得 1 個議會特權',
                      },
                      {
                        tag: '進階領袖',
                        q: '領袖「羅倫佐·德·梅迪奇」複製別人的領袖能力有限制嗎？',
                        a: '打出時可選擇場上任一位其他玩家已打出的領袖並永久複製其能力（每輪一次或永久效果皆可複製），一旦選定複製對象即永久鎖定，無法於後續輪次更換',
                      },
                      {
                        tag: '家族拍賣',
                        isHor: true,
                        q: '家族板塊開局拍賣時，被別人加價擠出來會輪到誰？最頂格可以再被擠嗎？',
                        a: '被擠出的玩家會立刻成為下一位出價者（插隊立刻重標），可選擇同一片拍賣板塊更高的列或改投其他板塊；一旦有人佔據最頂列（第 6 列）即立刻鎖定，其他玩家不可再出價擠出',
                      },
                      {
                        tag: '適應板塊',
                        isHor: true,
                        q: '適應板塊會移動到第 5 座特殊高塔嗎？被覆蓋的高塔還有 3、4 樓獎勵嗎？',
                        a: '不會！適應板塊只會在 4 座基礎高塔（綠 → 藍 → 黃 → 紫 → 綠）間每輪末向右循環移動，永不覆蓋第 5 座特殊高塔。被覆蓋的高塔 1～4 樓皆沒有立即獎勵，且免費高塔行動同樣須滿足覆蓋後的點數（2–4 人局為 5/6/7/8、5 人局為 1/2/4/6）',
                      },
                      {
                        tag: '特殊代幣',
                        isHor: true,
                        q: '特殊代幣什麼時候可以兌換？遊戲結束沒用完會換成分數嗎？鑲嵌在卡片上的代幣可以拆下來嗎？',
                        a: '輪到自己回合時（放棋前後皆可、不消耗主行動）可隨時棄置兌換；0 點免費高塔行動代幣可搭配僕人與角色卡加值（仍須付卡費與塔稅）。遊戲結束時未兌換的特殊代幣本身不計分，也不列入剩餘資源 5:1 換分；已正面鑲嵌在特殊發展卡上的代幣不可再拆下棄置，也不可用來支付費用或計入領袖打出條件',
                      },
                      {
                        tag: '特殊高塔',
                        isHor: true,
                        q: '「從棄牌堆免費拿卡」可以拿第 5 座特殊高塔棄掉的特殊發展卡嗎？',
                        a: '不行！輪末未拿取的特殊發展卡會直接移出遊戲、不進入基礎棄牌堆，因此該效果只能從基礎 4 座高塔的棄牌堆中挑選（領地卡仍須滿足軍事門檻與每色張數上限，並正常結算立即效果）',
                      },
                      {
                        tag: '家族能力',
                        isHor: true,
                        q: '科隆納家族的第 5 枚棕色棋子會觸發同色衝突或 3 金錢塔稅嗎？會受骰子加減影響嗎？',
                        a: '棕色棋子基礎點數固定為 3，既非有色成員也非無色中立：不會觸發同塔／同區己方有色衝突，也不受有色骰子加減（神恩消退、盧克雷齊亞、伊爾莫羅）或中立加成（西吉斯蒙多）影響，但仍可花僕人與套用角色卡行動加值，進入已有人的高塔依然須付 3 金錢塔稅',
                      },
                      {
                        tag: '家族能力',
                        isHor: true,
                        q: '梅迪奇家族最多可以拿幾張角色卡？第 7、8 張終局怎麼計分？',
                        a: '梅迪奇家族將角色卡持有上限由 6 張放寬至 8 張，終局計分延續階梯公式：第 7 張共得 28 勝利點數、第 8 張共得 36 勝利點數（若受時期 III 擴充絕罰「過度擴張罰金」，超過第 4 張的第 5～8 張每張同樣扣 5 分）',
                      },
                      {
                        tag: '擴充領袖',
                        isHor: true,
                        q: '領袖的「專屬行動格」對手可以用嗎？羅倫佐·德·梅迪奇複製行動格領袖時怎麼運作？',
                        a: '專屬行動格僅限該領袖持有者派遣自己的家族成員進入（對手不可使用）；若羅倫佐·德·梅迪奇複製了行動格領袖，羅倫佐本身即成為該專屬行動格供羅倫佐持有者使用',
                      },
                      {
                        tag: '擴充領袖',
                        isHor: true,
                        q: '擁有「馬丁·路德」免疫絕罰時，教廷開示還能領信仰分數嗎？對德拉羅維雷的絕罰 -5 分有效嗎？',
                        a: '可以！教廷開示時若信仰達門檻仍可自由選擇支持教會歸零換分；若選擇拒絕或信仰不足則完全免疫絕罰（不放絕罰方塊、且若身為德拉羅維雷家族也不會觸發絕罰扣 5 分懲罰）',
                      },
                    ].map((item, idx) => (
                      <div
                        key={idx}
                        className={`rounded-xl bg-[#faf1dc] border shadow-sm hover:shadow-md transition-shadow p-4 space-y-2 border-l-4 ${
                          'isHor' in item && item.isHor
                            ? 'border-[#c084fc] border-l-[#581c87]'
                            : 'border-[#c7ab7a] border-l-[#a46b14]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 font-black text-sm text-[#5c2c0c] leading-snug">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span className="px-2.5 py-0.5 rounded-full bg-[#e6d3ab] border border-[#bfa06e] text-xs text-[#5c2c0c] shrink-0 mt-0.5">
                              {item.tag}
                            </span>
                            <span>Q：{item.q}</span>
                          </div>
                          {'isHor' in item && item.isHor && (
                            <span className="px-1.5 py-0.5 rounded bg-[#581c87] text-[#fef08a] text-[10px] font-black shrink-0 mt-0.5">
                              擴充
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-medium text-[#3a2210] leading-relaxed pl-2 border-l-2 border-[#e5d4b0]">
                          A：{item.a}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};