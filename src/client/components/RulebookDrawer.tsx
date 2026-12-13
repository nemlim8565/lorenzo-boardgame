import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  Church,
  Crown,
  HelpCircle,
  LayoutGrid,
  Library,
  Scale,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { ALL_CARDS } from '../../engine/cards';
import { EXCOMMUNICATION_TILES } from '../../engine/excommunications';
import { ALL_LEADERS } from '../../engine/leaders';
import { ALL_PERSONAL_BONUS_TILES } from '../../engine/personalBonusTiles';
import type { CardColor, Period, ResourceType } from '../../engine/types';
import { CardVisual } from './CardVisual';
import {
  BonusTowerActionIcon,
  DifferentPrivilegesIcon,
  FamilyPawn,
  HarvestIcon,
  ImmediateLightningIcon,
  PrivilegeIcon,
  ProductionIcon,
  ResourceIcon,
  TowerMiniIcon,
} from './icons/GameIcons';
import { LeaderRequirementVisual } from './SetupDraftOverlay';

export type RulebookTabId = 'icons' | 'rules' | 'compendium' | 'faq';
type CompendiumCategory = 'dev' | 'leaders' | 'excomm' | 'tiles';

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
  const [devColor, setDevColor] = useState<'all' | CardColor>('all');
  const [periodFilter, setPeriodFilter] = useState<'all' | Period>('all');
  const [leaderTiming, setLeaderTiming] = useState<
    'all' | 'permanent' | 'once_per_round'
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
    return ALL_CARDS.filter((c) => {
      if (devColor !== 'all' && c.color !== devColor) return false;
      if (periodFilter !== 'all' && c.period !== periodFilter) return false;
      if (trimmedQuery) {
        const numTag = c.officialNumber ? `#${c.officialNumber} ${c.officialNumber}` : '';
        const hay = `${c.name} ${numTag} ${c.description}`.toLowerCase();
        if (!hay.includes(trimmedQuery)) return false;
      }
      return true;
    });
  }, [devColor, periodFilter, trimmedQuery]);

  const filteredLeaders = useMemo(() => {
    return ALL_LEADERS.filter((l) => {
      if (leaderTiming !== 'all' && l.timing !== leaderTiming) return false;
      if (trimmedQuery) {
        const hay = `${l.name} ${l.description}`.toLowerCase();
        if (!hay.includes(trimmedQuery)) return false;
      }
      return true;
    });
  }, [leaderTiming, trimmedQuery]);

  const filteredExcomms = useMemo(() => {
    return EXCOMMUNICATION_TILES.filter((t) => {
      if (periodFilter !== 'all' && t.period !== periodFilter) return false;
      if (trimmedQuery) {
        const hay = `${t.name} ${t.description}`.toLowerCase();
        if (!hay.includes(trimmedQuery)) return false;
      }
      return true;
    });
  }, [periodFilter, trimmedQuery]);

  const ICON_ITEMS = [
    {
      icon: <ResourceIcon type="wood" value={2} size={38} />,
      name: '木頭',
      desc: '基礎建材，主要用於興建建築卡與投資卡。',
    },
    {
      icon: <ResourceIcon type="stone" value={3} size={38} />,
      name: '石頭',
      desc: '基礎建材，主要用於興建高階建築卡與防禦工事。',
    },
    {
      icon: <ResourceIcon type="coin" value={4} size={38} />,
      name: '金錢',
      desc: '佛羅倫斯弗羅林金幣，用於購買角色／投資卡與支付 3 金錢塔稅。',
    },
    {
      icon: <ResourceIcon type="servant" value={2} size={38} />,
      name: '僕人',
      desc: '執行任意行動前可花費僕人提升點數，預設 1 名僕人 +1 點。',
    },
    {
      icon: <ResourceIcon type="military" value={5} size={40} />,
      name: '軍事點數',
      desc: '拿取第 3～6 張領地卡需達 3 / 7 / 12 / 18 門檻（不消耗）；遊戲結束前兩名另得 5 / 2 點勝利點數。',
    },
    {
      icon: <ResourceIcon type="vp" value={5} size={40} />,
      name: '勝利點數',
      desc: '遊戲總分；6 輪結束總分最高者獲勝，平手由順位較前者勝。',
    },
    {
      icon: <ResourceIcon type="vp" value={4} size={42} isEndgame />,
      name: '遊戲結束勝利點數',
      desc: '雙側金桂冠紅盾代表於 6 輪結束最終計分時才加上的勝利點數。',
    },
    {
      icon: <ResourceIcon type="faith" value={3} size={38} />,
      name: '信仰點數',
      desc: '第 2 / 4 / 6 輪末教廷開示需達 3 / 4 / 5 門檻，支持教會可將信仰歸零換取對應勝利點數。',
    },
    {
      icon: <ImmediateLightningIcon size={34} />,
      name: '立即效果',
      desc: '閃電符號右側的獎勵或連鎖行動，會在取得發展卡或放上高塔 3、4 樓當下立刻觸發一次。',
    },
    {
      icon: <HarvestIcon value={5} size={42} />,
      name: '收成行動',
      desc: '發動個人板塊收成獎勵，以及所有啟動點數小於等於本次點數的領地卡。',
    },
    {
      icon: <ProductionIcon value={5} size={42} />,
      name: '生產行動',
      desc: '發動個人板塊生產獎勵，以及所有啟動點數小於等於本次點數的建築卡（產出入暫存區）。',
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
      desc: '立即免費拿取 1 張高塔發展卡（無須派家族成員，仍須付卡費與塔稅）；四色卡代表任一高塔，單色卡代表指定高塔，右下數字為本次行動點數。',
    },
    {
      icon: <TowerMiniIcon color="building" size={38} label="+2" />,
      name: '特定顏色發展卡加點',
      desc: '拿取對應顏色高塔發展卡時，本次行動點數永久加值。',
    },
    {
      icon: <PrivilegeIcon size={38} />,
      name: '議會特權卷軸',
      desc: '5 選 1：1 木 1 石 ｜ 2 僕人 ｜ 2 金錢 ｜ 2 軍事點數 ｜ 1 信仰點數。',
    },
    {
      icon: <DifferentPrivilegesIcon size={28} count={2} />,
      name: '不同種類議會特權',
      desc: '卷軸間標示「≠」時，必須挑選不同種類的獎勵，不可重複選擇同一項。',
    },
    {
      icon: (
        <div className="flex items-center -space-x-2">
          <FamilyPawn playerColor="red" workerColor="orange" value={4} size="sm" />
          <FamilyPawn playerColor="blue" workerColor="neutral" value={0} size="sm" />
        </div>
      ),
      name: '家族成員棋子',
      desc: '木柱主色代表玩家家族，頂面圓盤代表對應骰子顏色與點數；半原木棋子為中立成員（點數 0，不與己方有色成員衝突）。',
    },
  ];

  const isWide = tab === 'compendium';
  const positionClass =
    placement === 'lobby'
      ? 'top-4 bottom-4 right-3'
      : 'top-14 bottom-24 right-3';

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
            className={`wood-tray fixed ${positionClass} z-50 rounded-2xl p-1.5 shadow-2xl flex flex-col transition-[width] duration-200 ${
              isWide ? 'w-[min(880px,95vw)]' : 'w-[420px] max-w-[94vw]'
            }`}
          >
            <div className="parchment-scroll rounded-xl overflow-hidden flex-1 flex flex-col min-h-0">
              {/* 深木標題列 */}
              <div className="bg-gradient-to-b from-[#4a2e19] to-[#321e0f] text-[#f7e7bf] px-3.5 py-2.5 border-b-2 border-[#241308] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2 font-black text-xs tracking-wide">
                  <BookOpen className="w-4 h-4 text-[#fde68a]" />
                  <span>輝煌的羅倫佐 · 說明書與完整圖鑑</span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1 rounded hover:bg-[#613c21] text-[#f7e7bf]"
                  title="關閉說明書"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 四分頁切換 */}
              <div className="grid grid-cols-4 bg-[#e6d3ab] border-b-2 border-[#a88652] p-1 gap-1 shrink-0 text-[11px] font-black">
                {(
                  [
                    { id: 'icons', label: '圖示字典', icon: Sparkles },
                    { id: 'rules', label: '規則與模式', icon: Scale },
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
                      className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition ${
                        active
                          ? 'bg-[#3b2414] text-[#fde68a] shadow'
                          : 'text-[#4a2e19] hover:bg-[#dac08c]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* 分頁內容 */}
              <div className="p-3 overflow-y-auto flex-1 space-y-2.5 text-xs text-[#2b170a]">
                {tab === 'icons' && (
                  <div className="space-y-2">
                    {ICON_ITEMS.map((item) => (
                      <div
                        key={item.name}
                        className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] p-2 flex items-center gap-2.5"
                      >
                        <div className="w-14 flex items-center justify-center shrink-0">
                          {item.icon}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-black text-xs text-[#3a2210]">
                            {item.name}
                          </div>
                          <p className="text-[11px] font-semibold text-[#5c3f21] leading-snug">
                            {item.desc}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {tab === 'rules' && (
                  <div className="space-y-2.5">
                    {/* 普通版（基礎版）vs 進階版完整說明 */}
                    <div className="rounded-xl bg-[#f4e4bf] border-2 border-[#a46b14] p-3 space-y-2">
                      <div className="flex items-center gap-1.5 font-black text-sm text-[#5c2c0c]">
                        <Crown className="w-4 h-4 text-[#b45309]" />
                        <span>基礎版與進階版規則差異</span>
                      </div>

                      <div className="grid grid-cols-1 gap-2">
                        <div className="rounded-lg bg-[#faf1dc] border border-[#bfa06e] p-2.5 space-y-1">
                          <div className="inline-flex items-center gap-1.5 font-black text-xs text-[#8c4b0f]">
                            <span className="px-1.5 py-0.5 rounded bg-[#c9881b] text-white text-[10px]">
                              基礎版
                            </span>
                            <span>推薦新手入門 · 直接開局</span>
                          </div>
                          <ul className="list-disc list-inside text-[11px] font-semibold leading-relaxed text-[#3a2210] space-y-0.5">
                            <li>開局隨機抽籤行動順位並配發 5 / 6 / 7 / 8 初始金錢後，直接進入第 1 輪。</li>
                            <li>所有玩家使用相同的基礎個人獎勵板塊（收成 +1木 1石 1僕 ／ 生產 +2金 1軍）。</li>
                            <li>不啟用領袖卡系統，專注於高塔拿卡、收成生產引擎與教廷開示。</li>
                          </ul>
                        </div>

                        <div className="rounded-lg bg-[#faf1dc] border border-[#8c3d1e] p-2.5 space-y-1">
                          <div className="inline-flex items-center gap-1.5 font-black text-xs text-[#7c2d12]">
                            <span className="px-1.5 py-0.5 rounded bg-[#7c2d12] text-[#fde68a] text-[10px]">
                              進階版
                            </span>
                            <span>完整桌遊體驗 · 板塊挑選 ＋ 領袖輪抽</span>
                          </div>
                          <ul className="list-disc list-inside text-[11px] font-semibold leading-relaxed text-[#3a2210] space-y-0.5">
                            <li>
                              <strong>步驟 1 · 個人獎勵板塊挑選</strong>：隨機抽籤順位後，依<strong>反向順位</strong>輪流從 4 組差異化個人獎勵板塊中挑選 1 組。
                            </li>
                            <li>
                              <strong>步驟 2 · 領袖卡輪抽</strong>：從 20 張歷史領袖卡每人發 4 張，進行 3 輪 4→3→2 私密保留並傳給下家，最後第 4 張自動收入私密手牌。
                            </li>
                            <li>
                              <strong>步驟 3 · 行動回合領袖操作</strong>：輪到自己且無待處理連鎖時，可於放棋子前後自由打出達標領袖、啟動每輪一次能力，或棄置手牌領袖換取 1 個議會特權。
                            </li>
                          </ul>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] p-2.5 space-y-1">
                      <div className="font-black text-[#7c2d12]">
                        一、遊戲流程與輪次
                      </div>
                      <p className="text-[11px] font-semibold leading-relaxed text-[#3a2210]">
                        全場共 3 個時期、每時期 2 輪（共 6 輪）。每輪開始翻開四色發展卡並擲黑、白、橘三顆骰子，決定所有玩家對應有色家族成員的基礎點數；中立家族成員基礎點數恆為 0。
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] p-2.5 space-y-1">
                      <div className="font-black text-[#14532d]">
                        二、高塔與四大行動區
                      </div>
                      <ul className="list-disc list-inside text-[11px] font-semibold leading-relaxed text-[#3a2210] space-y-1">
                        <li>高塔已有任一成員時，再次進入須額外支付 3 金錢塔稅。</li>
                        <li>同座高塔、收成區、生產區不可放入兩枚自己的有色成員（中立成員不受限）。</li>
                        <li>收成與生產右側大拱門不限人數，但點數套用 -3 扣減（2 人局關閉）。</li>
                        <li>議會宮殿依進入先後重排下一輪行動順位。</li>
                      </ul>
                    </div>

                    <div className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] p-2.5 space-y-1">
                      <div className="font-black text-[#8c1d18]">
                        三、教廷開示（第 2、4、6 輪末）
                      </div>
                      <p className="text-[11px] font-semibold leading-relaxed text-[#3a2210]">
                        信仰門檻依序為 3、4、5。未達標者強制承受該時期絕罰；達標者可選擇支持教會（信仰歸零並領取信仰軌對應勝利點數）或拒絕支持（保留信仰但承受絕罰）。
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] p-2.5 space-y-1">
                      <div className="font-black text-[#57227d]">
                        四、遊戲結束最終計分
                      </div>
                      <ul className="list-disc list-inside text-[11px] font-semibold leading-relaxed text-[#3a2210] space-y-0.5">
                        <li>領地卡 3 / 4 / 5 / 6 張：1 / 4 / 10 / 20 點勝利點數。</li>
                        <li>角色卡 1 / 2 / 3 / 4 / 5 / 6 張：1 / 3 / 6 / 10 / 15 / 21 點勝利點數。</li>
                        <li>投資卡：加總所有持有投資卡之遊戲結束勝利點數。</li>
                        <li>軍事排名：第 1 名 +5 分、第 2 名 +2 分（第一平手則不發第二名）。</li>
                        <li>剩餘資源：木、石、僕、金總和每 5 個換 1 點勝利點數。</li>
                      </ul>
                    </div>
                  </div>
                )}

                {tab === 'compendium' && (
                  <div className="space-y-3">
                    {/* 圖鑑分類切頁 */}
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#efe0bd] border border-[#bfa06e] rounded-xl p-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            {
                              id: 'dev',
                              label: `發展卡 · ${ALL_CARDS.length}`,
                              icon: LayoutGrid,
                            },
                            {
                              id: 'leaders',
                              label: `領袖卡 · ${ALL_LEADERS.length}`,
                              icon: Crown,
                            },
                            {
                              id: 'excomm',
                              label: `絕罰板塊 · ${EXCOMMUNICATION_TILES.length}`,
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
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-black inline-flex items-center gap-1 transition ${
                                active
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
                        <div className="relative flex-1 min-w-[170px] max-w-[240px]">
                          <Search className="w-3.5 h-3.5 text-[#7c5c39] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="搜尋卡名或效果…"
                            className="w-full pl-8 pr-2.5 py-1 rounded-lg bg-[#fbf3df] border border-[#9e7c4c] focus:border-[#3b2414] focus:outline-none text-xs font-bold text-[#2b170a]"
                          />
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
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-black border transition ${
                                  devColor === cf.id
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
                                className={`px-2 py-1 rounded-lg text-[11px] font-black border transition ${
                                  periodFilter === p
                                    ? 'bg-[#7c2d12] border-[#3b1506] text-[#fde68a]'
                                    : 'bg-[#faf1dc] border-[#bfa06e] text-[#4a2e19] hover:bg-[#efe0bd]'
                                }`}
                              >
                                {p === 'all' ? '全時期' : `時期 ${p}`}
                              </button>
                            ))}
                            <span className="ml-1 text-[11px] font-black text-[#6d4c2a]">
                              共 {filteredDevCards.length} 張
                            </span>
                          </div>
                        </div>

                        {filteredDevCards.length === 0 ? (
                          <div className="rounded-xl bg-[#efe0bd] border border-dashed border-[#a68352] py-8 text-center font-bold text-[#6d4c2a]">
                            找不到符合條件的發展卡
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 justify-items-center">
                            {filteredDevCards.map((card) => (
                              <CardVisual
                                key={card.id}
                                card={card}
                                variant="inspector"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 2. 20 張歷史領袖卡完整圖鑑 */}
                    {category === 'leaders' && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {(
                              [
                                { id: 'all', label: '全部領袖' },
                                { id: 'permanent', label: '永久能力' },
                                { id: 'once_per_round', label: '每輪一次' },
                              ] as const
                            ).map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => setLeaderTiming(t.id)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-black border transition ${
                                  leaderTiming === t.id
                                    ? 'bg-[#7c2d12] border-[#3b1506] text-[#fde68a]'
                                    : 'bg-[#faf1dc] border-[#bfa06e] text-[#4a2e19] hover:bg-[#efe0bd]'
                                }`}
                              >
                                {t.label}
                              </button>
                            ))}
                          </div>
                          <span className="text-[11px] font-black text-[#6d4c2a]">
                            共 {filteredLeaders.length} 張
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {filteredLeaders.map((leader) => {
                            const effectText =
                              leader.description.split(/\s*｜\s*/)[1] ??
                              leader.description;
                            return (
                              <div
                                key={leader.id}
                                className="parchment-card rounded-xl overflow-hidden flex flex-col"
                              >
                                <div className="bg-gradient-to-r from-[#4a2e19] via-[#6b4122] to-[#4a2e19] text-[#fff6df] px-3 py-1.5 border-b border-[#2b170a] flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 font-black text-xs truncate">
                                    <Crown className="w-3.5 h-3.5 text-[#facc15] shrink-0" />
                                    {leader.name}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${
                                      leader.timing === 'permanent'
                                        ? 'bg-[#7c2d12] text-[#fde68a]'
                                        : 'bg-[#1e6038] text-[#d9f99d]'
                                    }`}
                                  >
                                    {leader.timing === 'permanent'
                                      ? '永久'
                                      : '每輪一次'}
                                  </span>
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
                                  <p className="text-[11.5px] font-bold text-[#2b170a] leading-relaxed">
                                    {effectText}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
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
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-black border transition ${
                                  periodFilter === p
                                    ? 'bg-[#8c1d18] border-[#450a0a] text-[#fde68a]'
                                    : 'bg-[#faf1dc] border-[#bfa06e] text-[#4a2e19] hover:bg-[#efe0bd]'
                                }`}
                              >
                                {p === 'all' ? '全時期' : `第 ${p} 時期`}
                              </button>
                            ))}
                          </div>
                          <span className="text-[11px] font-black text-[#6d4c2a]">
                            共 {filteredExcomms.length} 片
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {filteredExcomms.map((tile) => (
                            <div
                              key={tile.id}
                              className="rounded-xl overflow-hidden border-2 border-[#7f1d1d] bg-[#fdf3ee] shadow-sm"
                            >
                              <div className="bg-gradient-to-r from-[#5e1212] via-[#8c1d18] to-[#5e1212] text-[#fff4d4] px-3 py-1.5 flex items-center justify-between gap-2">
                                <span className="font-black text-xs">
                                  {tile.name}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-[#3b0b08] border border-[#facc15]/60 text-[#fde68a] text-[10px] font-black shrink-0">
                                  時期 {tile.period} · 門檻 {tile.period + 2} 信仰
                                </span>
                              </div>
                              <p className="p-2.5 text-[11.5px] font-bold text-[#3a2210] leading-relaxed">
                                {tile.description}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 4. 5 組個人獎勵板塊圖鑑（1 基礎 + 4 進階） */}
                    {category === 'tiles' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {ALL_PERSONAL_BONUS_TILES.map((tile) => {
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

                          return (
                            <div
                              key={tile.id}
                              className="parchment-card rounded-xl p-3 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2 border-b border-[#bfa06e] pb-1.5">
                                <span className="font-black text-sm text-[#2b170a]">
                                  {tile.name}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-black shrink-0 ${
                                    tile.isAdvanced
                                      ? 'bg-[#7c2d12] text-[#fde68a]'
                                      : 'bg-[#c9881b] text-white'
                                  }`}
                                >
                                  {tile.isAdvanced ? '進階版' : '基礎版'}
                                </span>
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
                  <div className="space-y-2">
                    {[
                      {
                        q: '為什麼生產時建築 A 產出的金錢不能馬上給建築 B 用？',
                        a: '依原版規則，所有建築卡視為同時啟動。產出的資源會先放進「生產暫存區」，全部建築轉換完畢後才一起併入資源庫。',
                      },
                      {
                        q: '角色卡或領袖卡的費用折扣可以折抵 3 金錢塔稅嗎？',
                        a: '不行。卡片折扣僅能折抵發展卡本身的費用，進入已有人的高塔時仍須付 3 金錢塔稅（除非打出領袖「菲利波·布魯內萊斯基」）。',
                      },
                      {
                        q: '領地卡的軍事門檻會消耗軍事點數嗎？',
                        a: '不會！持有第 3～6 張領地卡只需達到 3 / 7 / 12 / 18 門檻即可；只有紫色投資卡上明確標有「-N」的軍事付款才會扣除軍事點數。',
                      },
                      {
                        q: '領袖卡什麼時候可以打出、啟動或棄置？棄置會獲得什麼？',
                        a: '輪到你的行動回合且沒有待處理連鎖時，可執行任意次數領袖行動。棄置手牌領袖卡會立即獲得 1 個議會特權（選擇獎勵前可隨時按「取消」收回手牌，亦可按「隱藏視窗」檢視圖板）。',
                      },
                    ].map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] p-2.5 space-y-1"
                      >
                        <div className="font-black text-[#5c2c0c]">
                          Q：{item.q}
                        </div>
                        <p className="text-[11px] font-semibold text-[#3a2210] leading-relaxed">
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
