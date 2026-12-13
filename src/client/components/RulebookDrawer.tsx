import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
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
import { ALL_CARDS } from '../../engine/cards';
import { EXCOMMUNICATION_TILES } from '../../engine/excommunications';
import { ALL_LEADERS } from '../../engine/leaders';
import { ALL_PERSONAL_BONUS_TILES } from '../../engine/personalBonusTiles';
import {
  CHARACTER_ENDGAME_VP,
  FAITH_TRACK_VP,
  TERRITORY_ENDGAME_VP,
} from '../../engine/reducers';
import { TERRITORY_MILITARY_REQUIREMENTS } from '../../engine/validators';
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
      desc: '執行任意行動前可花費僕人提升點數，預設 1 名僕人 +1 點',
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
      desc: '發動個人板塊生產獎勵，以及所有啟動點數小於等於本次點數的建築卡（產出入暫存區）',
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
      desc: '立即免費拿取 1 張高塔發展卡（無須派家族成員，仍須付卡費與塔稅），四色卡代表任一高塔，單色卡代表指定高塔，右下數字為本次行動點數',
    },
    {
      icon: <TowerMiniIcon color="building" size={38} label="+2" />,
      name: '特定顏色發展卡加點',
      desc: '拿取對應顏色高塔發展卡時，本次行動點數永久加值',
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
      desc: '木柱主色代表玩家家族，頂面圓盤代表對應骰子顏色與點數，半原木棋子為中立成員（點數 0，不與己方有色成員衝突）',
    },
  ];

  const drawerWidthClass = 'w-[min(1020px,95vw)]';
  const positionClass =
    placement === 'lobby'
      ? 'top-4 bottom-4 right-4'
      : 'top-14 bottom-20 right-4';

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
            className={`wood-tray fixed ${positionClass} z-50 rounded-2xl p-1.5 shadow-2xl flex flex-col transition-[width] duration-200 ${drawerWidthClass}`}
          >
            <div className="parchment-scroll rounded-xl overflow-hidden flex-1 flex flex-col min-h-0">
              {/* 深木標題列 */}
              <div className="bg-gradient-to-b from-[#4a2e19] to-[#321e0f] text-[#f7e7bf] px-5 py-3 border-b-2 border-[#241308] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5 font-black text-base tracking-wide">
                  <BookOpen className="w-5 h-5 text-[#fde68a]" />
                  <span>輝煌的羅倫佐 · 說明書與完整圖鑑</span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-lg hover:bg-[#613c21] text-[#f7e7bf]"
                  title="關閉說明書"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 四分頁切換 */}
              <div className="grid grid-cols-4 bg-[#e6d3ab] border-b-2 border-[#a88652] p-1.5 gap-1.5 shrink-0 text-sm font-black">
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
                      className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition ${
                        active
                          ? 'bg-[#3b2414] text-[#fde68a] shadow'
                          : 'text-[#4a2e19] hover:bg-[#dac08c]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* 分頁內容 */}
              <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 text-sm text-[#2b170a]">
                {tab === 'icons' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {ICON_ITEMS.map((item) => (
                      <div
                        key={item.name}
                        className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] p-3 flex items-center gap-3"
                      >
                        <div className="w-16 flex items-center justify-center shrink-0">
                          {item.icon}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="font-black text-base text-[#3a2210]">
                            {item.name}
                          </div>
                          <p className="text-sm font-medium text-[#5c3f21] leading-relaxed">
                            {item.desc}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {tab === 'rules' && (
                  <div className="space-y-4">
                    {/* 快速章節導覽 */}
                    <div className="sticky top-0 z-10 -mx-4 sm:-mx-5 -mt-4 sm:-mt-5 px-4 sm:px-5 py-2.5 bg-[#efe0bc]/95 backdrop-blur-sm border-b border-[#bfa06e] flex items-center flex-wrap gap-2 text-xs sm:text-sm font-black">
                      {[
                        { id: 'rule-setup', label: '1. 開局與模式' },
                        { id: 'rule-flow', label: '2. 輪次與棋子' },
                        { id: 'rule-actions', label: '3. 五大行動區' },
                        { id: 'rule-vatican', label: '4. 教廷與信仰軌' },
                        { id: 'rule-scoring', label: '5. 終局計分與平手' },
                      ].map((sec) => (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => {
                            document
                              .getElementById(sec.id)
                              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#faf1dc] hover:bg-[#3b2414] hover:text-[#fde68a] border border-[#bfa06e] text-[#4a2e19] transition"
                        >
                          {sec.label}
                        </button>
                      ))}
                    </div>

                    {/* 1. 遊戲目標、開局設置與模式差異 */}
                    <section
                      id="rule-setup"
                      className="rounded-xl bg-[#f4e4bf] border-2 border-[#a46b14] p-4 sm:p-5 space-y-3.5 scroll-mt-14"
                    >
                      <div className="flex items-center gap-2 font-black text-lg text-[#5c2c0c]">
                        <Crown className="w-5 h-5 text-[#b45309]" />
                        <span>一、遊戲目標、開局設置與人數差異</span>
                      </div>

                      <p className="text-sm font-medium leading-relaxed text-[#3a2210]">
                        玩家扮演文藝復興時期佛羅倫斯名門望族的家主，透過派遣家族成員奪取領地、招募角色、興建建築、完成投資並獲得教廷青睞，歷經{' '}
                        <strong>3 個時期（共 6 輪）</strong>後，<strong>勝利點數（VP）最高者獲勝</strong>
                      </p>

                      {/* 起始資源 */}
                      <div className="rounded-xl bg-[#faf1dc] border border-[#bfa06e] p-3.5 space-y-2">
                        <div className="font-black text-base text-[#5c2c0c] flex items-center gap-2">
                          <Coins className="w-4 h-4 text-[#b45309]" />
                          每位玩家開局資源與配件
                        </div>
                        <div className="flex flex-wrap items-center gap-4 text-sm font-bold text-[#3a2210]">
                          <span className="inline-flex items-center gap-1.5">
                            <ResourceIcon type="wood" value={2} size={28} /> 2 木
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <ResourceIcon type="stone" value={2} size={28} /> 2 石
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <ResourceIcon type="servant" value={3} size={28} /> 3 僕
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <ResourceIcon type="coin" size={28} /> 依順位 5 / 6 / 7 / 8 金
                          </span>
                        </div>
                        <p className="text-sm font-medium leading-relaxed text-[#5c3f21]">
                          每位玩家擁有 <strong>4 枚家族成員</strong>（黑、白、橘 3 枚有色成員 ＋ 1 枚中立成員），並於開局隨機抽出 3 個時期各 1 片教會絕罰板塊公開展示
                        </p>
                      </div>

                      {/* 2/3/4 人圖板差異 */}
                      <div className="rounded-xl bg-[#faf1dc] border border-[#bfa06e] p-3.5 space-y-2">
                        <div className="font-black text-base text-[#5c2c0c] flex items-center gap-2">
                          <Users className="w-4 h-4 text-[#1d4ed8]" />
                          2 / 3 / 4 人局圖板開放差異
                        </div>
                        <table className="w-full text-sm border-collapse">
                          <thead>
                            <tr className="border-b-2 border-[#c7ab7a] text-[#6d4c2a]">
                              <th className="py-1.5 px-2 text-left">人數</th>
                              <th className="py-1.5 px-2 text-left">收成／生產右側大拱門（-3 點）</th>
                              <th className="py-1.5 px-2 text-left">市集開放格數</th>
                            </tr>
                          </thead>
                          <tbody className="font-medium text-[#3a2210]">
                            <tr className="border-b border-[#e5d4b0]">
                              <td className="py-2 px-2 font-black">2 人</td>
                              <td className="py-2 px-2 text-[#991b1b] font-bold">關閉（僅左側單人格）</td>
                              <td className="py-2 px-2">僅前 2 格（5金、5僕）</td>
                            </tr>
                            <tr className="border-b border-[#e5d4b0]">
                              <td className="py-2 px-2 font-black">3 人</td>
                              <td className="py-2 px-2 text-[#166534] font-bold">開放（不限人數）</td>
                              <td className="py-2 px-2">僅前 2 格（5金、5僕）</td>
                            </tr>
                            <tr>
                              <td className="py-2 px-2 font-black">4 人</td>
                              <td className="py-2 px-2 text-[#166534] font-bold">開放（不限人數）</td>
                              <td className="py-2 px-2 text-[#166534] font-bold">全 4 格開放</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      {/* 基礎版 vs 進階版 */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="rounded-xl bg-[#faf1dc] border border-[#bfa06e] p-3.5 space-y-2">
                          <div className="inline-flex items-center gap-2 font-black text-sm text-[#8c4b0f]">
                            <span className="px-2 py-0.5 rounded bg-[#c9881b] text-white text-xs">
                              基礎版
                            </span>
                            <span>新手推薦</span>
                          </div>
                          <ul className="list-disc list-inside text-sm font-medium leading-relaxed text-[#3a2210] space-y-1.5">
                            <li>所有玩家使用相同的基礎個人獎勵板塊（收成 1木1石1僕／生產 2金1軍）</li>
                            <li>不啟用領袖卡，隨機排定順位後直接進入第 1 輪</li>
                          </ul>
                        </div>

                        <div className="rounded-xl bg-[#faf1dc] border border-[#8c3d1e] p-3.5 space-y-2">
                          <div className="inline-flex items-center gap-2 font-black text-sm text-[#7c2d12]">
                            <span className="px-2 py-0.5 rounded bg-[#7c2d12] text-[#fde68a] text-xs">
                              進階版
                            </span>
                            <span>板塊挑選 ＋ 領袖輪抽</span>
                          </div>
                          <ul className="list-disc list-inside text-sm font-medium leading-relaxed text-[#3a2210] space-y-1.5">
                            <li>依<strong>反向順位</strong>輪流挑選 4 組非對稱個人獎勵板塊</li>
                            <li>20 張歷史領袖卡每人發 4 張，進行 4→3→2 私密輪抽</li>
                            <li>輪到自己行動時可於放棋前後打出達標領袖、啟動每輪一次能力，或棄牌換 1 個議會特權</li>
                          </ul>
                        </div>
                      </div>
                    </section>

                    {/* 2. 輪次流程與家族成員規則 */}
                    <section
                      id="rule-flow"
                      className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] p-4 sm:p-5 space-y-3 scroll-mt-14"
                    >
                      <div className="flex items-center gap-2 font-black text-lg text-[#7c2d12]">
                        <Dices className="w-5 h-5 text-[#b45309]" />
                        <span>二、輪次流程、家族成員與點數規則</span>
                      </div>

                      <div className="rounded-xl bg-[#f3e6c8] border border-[#d6be91] p-3.5 space-y-2 text-sm font-medium text-[#3a2210]">
                        <div className="font-black text-base text-[#5c2c0c]">每輪 4 步驟循環（共 3 時期 × 2 輪 = 6 輪）：</div>
                        <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                          <li><strong>輪次開始</strong>：四座高塔補滿當期發展卡（共 16 張），由首家擲黑、白、橘三顆骰子，決定所有玩家對應有色家族成員本輪的基礎點數</li>
                          <li><strong>行動階段</strong>：依行動順位輪流派遣 1 枚家族成員到合法行動格並結算效果，直到所有玩家的 4 枚成員皆派遣完畢（每人每輪 4 動）</li>
                          <li><strong>教廷開示</strong>（僅第 2、4、6 輪末）：檢核信仰軌並決定支持教會或承受絕罰</li>
                          <li><strong>輪末整理</strong>：清空高塔剩餘未拿取的卡牌、收回家族成員，並依<strong>議會宮殿</strong>順序重排下一輪順位</li>
                        </ol>
                      </div>

                      <div className="space-y-2 text-sm font-medium leading-relaxed text-[#3a2210]">
                        <div className="font-black text-base text-[#5c2c0c]">家族成員點數與限制：</div>
                        <ul className="list-disc list-inside space-y-1.5">
                          <li>
                            <strong>行動點數公式</strong>：<code className="px-1.5 py-0.5 rounded bg-[#efe1be] text-[#5c2c0c] font-bold">基礎骰點 + 卡片／領袖加值 + 僕人加成</code>，行動前可花費任意數量僕人加點，預設 <strong>1 名僕人 = +1 點</strong>（若受第 2 時期絕罰「僕人減效」則為 2 名僕人 = +1 點）
                          </li>
                          <li>
                            <strong>中立家族成員（半原木棋子）</strong>：基礎點數恆為 <strong>0</strong>（可靠僕人或卡片加值提升至 1 以上），最大優勢是<strong>不計入「同區不可放兩枚自己成員」限制</strong>——可與自己的有色成員進入同一座高塔、收成區或生產區
                          </li>
                          <li>
                            <strong>同色衝突限制</strong>：同一座高塔、收成區、生產區內，不可同時存在兩枚<strong>自己的有色成員</strong>（議會宮殿不限）
                          </li>
                        </ul>
                      </div>
                    </section>

                    {/* 3. 五大行動區完整規則 */}
                    <section
                      id="rule-actions"
                      className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] p-4 sm:p-5 space-y-3.5 scroll-mt-14"
                    >
                      <div className="flex items-center gap-2 font-black text-lg text-[#14532d]">
                        <LayoutGrid className="w-5 h-5 text-[#166534]" />
                        <span>三、五大行動區完整規則</span>
                      </div>

                      {/* 3.1 四座高塔 */}
                      <div className="rounded-xl bg-[#f3e6c8]/70 border border-[#d6be91] p-3.5 space-y-2.5">
                        <div className="font-black text-base text-[#5c2c0c]">
                          1. 四座高塔（拿取發展卡 · 1～4 樓門檻：1 / 3 / 5 / 7 點）
                        </div>
                        <ul className="list-disc list-inside text-sm font-medium text-[#3a2210] space-y-2 leading-relaxed">
                          <li>
                            <strong>3 金錢塔稅</strong>：若該座高塔任何樓層已有任一家族成員（不論敵我、不論有色或中立），進入時必須額外支付 <strong>3 金錢</strong>
                          </li>
                          <li>
                            <strong>立即樓層獎勵</strong>：派至 3 樓／4 樓可立刻獲得該樓獎勵（除非受第 2 時期絕罰封鎖）：
                            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs sm:text-sm">
                              <span className="px-2.5 py-1.5 rounded-lg bg-[#dcfce7] text-[#14532d] font-bold">
                                綠塔（領地）：3F +1木 / 4F +2木
                              </span>
                              <span className="px-2.5 py-1.5 rounded-lg bg-[#dbeafe] text-[#1e3a8a] font-bold">
                                藍塔（角色）：3F +1石 / 4F +2石
                              </span>
                              <span className="px-2.5 py-1.5 rounded-lg bg-[#fef3c7] text-[#78350f] font-bold">
                                黃塔（建築）：3F +1軍 / 4F +2軍
                              </span>
                              <span className="px-2.5 py-1.5 rounded-lg bg-[#f3e8ff] text-[#581c87] font-bold">
                                紫塔（投資）：3F +1金 / 4F +2金
                              </span>
                            </div>
                          </li>
                          <li>
                            <strong>個人板上限與四色特色</strong>（每色最多 <strong>6 張</strong>）：
                            <ul className="list-disc list-inside ml-4 mt-1.5 space-y-1.5 text-sm">
                              <li><strong className="text-[#166534]">領地（綠）</strong>：免費拿取，但拿第 3～6 張需軍事點數達 <strong>{TERRITORY_MILITARY_REQUIREMENTS.slice(2).join(' / ')}</strong>（不消耗），收成時觸發</li>
                              <li><strong className="text-[#1d4ed8]">角色（藍）</strong>：付金錢購買，提供強力永久加點／折扣或即時連鎖，終局依張數計分</li>
                              <li><strong className="text-[#92400e]">建築（黃）</strong>：付木／石等建材興建，生產時觸發資源轉換或直接產出</li>
                              <li><strong className="text-[#6b21a8]">投資（紫）</strong>：部分卡可於「資源費」與「軍事門檻＋扣減」間二選一支付，終局直接加卡面桂冠 VP</li>
                            </ul>
                          </li>
                        </ul>
                      </div>

                      {/* 3.2 收成與生產 */}
                      <div className="rounded-xl bg-[#f3e6c8]/70 border border-[#d6be91] p-3.5 space-y-2">
                        <div className="font-black text-base text-[#14532d]">
                          2. 收成區（Harvest）與 3. 生產區（Production）
                        </div>
                        <ul className="list-disc list-inside text-sm font-medium text-[#3a2210] space-y-1.5 leading-relaxed">
                          <li>
                            <strong>左側圓格（點數 1+）</strong>：單人專用、無扣點，<strong>右側大拱門（3～4 人局開放）</strong>：不限人數，但本次點數 <strong>-3</strong>（扣減後須仍 ≥ 1）
                          </li>
                          <li>
                            <strong>收成</strong>：發動個人獎勵板塊收成效果 ＋ 所有「啟動點數 ≤ 本次點數」的綠色領地卡
                          </li>
                          <li>
                            <strong>生產</strong>：發動個人獎勵板塊生產效果 ＋ 所有「啟動點數 ≤ 本次點數」的黃色建築卡，<strong>所有建築卡視為同時結算</strong>，產出的資源先進入暫存區，全部結算後才併入個人資源庫
                          </li>
                        </ul>
                      </div>

                      {/* 3.3 議會宮殿與市集 */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="rounded-xl bg-[#f3e6c8]/70 border border-[#d6be91] p-3.5 space-y-2">
                          <div className="font-black text-base text-[#6b21a8]">
                            4. 議會宮殿（點數 1+ · 不限人數）
                          </div>
                          <ul className="list-disc list-inside text-sm font-medium text-[#3a2210] space-y-1.5 leading-relaxed">
                            <li>立即獲得 <strong>+1 金錢</strong> 與 <strong>1 個議會特權</strong></li>
                            <li><strong>重排下一輪順位</strong>：依進入先後排在前列（同玩家多次進入僅採首次），未進入者維持原相對順位</li>
                            <li className="text-[#5c3f21]">
                              議會特權 5 選 1：1木1石 ｜ 2僕 ｜ 2金 ｜ 2軍 ｜ 1信仰
                            </li>
                          </ul>
                        </div>

                        <div className="rounded-xl bg-[#f3e6c8]/70 border border-[#d6be91] p-3.5 space-y-2">
                          <div className="font-black text-base text-[#991b1b]">
                            5. 市集（點數 1+ · 每格限 1 人）
                          </div>
                          <ul className="list-disc list-inside text-sm font-medium text-[#3a2210] space-y-1.5 leading-relaxed">
                            <li>格 1：<strong>+5 金錢</strong></li>
                            <li>格 2：<strong>+5 僕人</strong></li>
                            <li>格 3（4 人局）：<strong>+3 軍事、+2 金錢</strong></li>
                            <li>格 4（4 人局）：<strong>2 個不同種類議會特權</strong></li>
                          </ul>
                        </div>
                      </div>
                    </section>

                    {/* 4. 教廷開示與完整信仰軌對照表 */}
                    <section
                      id="rule-vatican"
                      className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] p-4 sm:p-5 space-y-3 scroll-mt-14"
                    >
                      <div className="flex items-center gap-2 font-black text-lg text-[#8c1d18]">
                        <Church className="w-5 h-5 text-[#991b1b]" />
                        <span>四、教廷開示（第 2、4、6 輪末）與信仰軌對照表</span>
                      </div>

                      <ul className="list-disc list-inside text-sm font-medium leading-relaxed text-[#3a2210] space-y-1.5">
                        <li>
                          第 1 / 2 / 3 時期末信仰門檻依序為 <strong>3 / 4 / 5 信仰點數</strong>
                        </li>
                        <li>
                          <strong>未達門檻</strong>：保留現有信仰，但強制承受該時期教會絕罰板塊
                        </li>
                        <li>
                          <strong>已達門檻</strong>：可自由選擇「<strong>支持教會</strong>」（將信仰點數<strong>歸零</strong>，並依下表領取對應勝利點數，可搭配領袖「西斯篤四世」再 +5 VP）或「<strong>拒絕支持</strong>」（保留信仰供後續衝高分，但承受當期絕罰）
                        </li>
                      </ul>

                      {/* 完整 0~15 信仰軌對照表 */}
                      <div className="rounded-xl bg-[#f3e6c8] border border-[#bfa06e] p-3 space-y-2">
                        <div className="text-xs sm:text-sm font-black text-[#6d4c2a] flex items-center justify-between flex-wrap gap-2">
                          <span>官方信仰軌對照表（信仰點數 → 勝利點數）</span>
                          <span className="text-[#991b1b]">紅框為時期 1/2/3 門檻</span>
                        </div>
                        <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5 text-center text-xs">
                          {FAITH_TRACK_VP.map((vp, fp) => {
                            const isThreshold = fp === 3 || fp === 4 || fp === 5;
                            const isTop = fp === 15;
                            return (
                              <div
                                key={fp}
                                className={`rounded-lg border px-1.5 py-1.5 ${
                                  isTop
                                    ? 'bg-[#fef3c7] border-[#d97706]'
                                    : isThreshold
                                      ? 'bg-[#fee2e2] border-[#dc2626]'
                                      : 'bg-[#faf1dc] border-[#d6be91]'
                                }`}
                              >
                                <div
                                  className={`font-bold text-xs ${
                                    isThreshold ? 'text-[#991b1b]' : 'text-[#6d4c2a]'
                                  }`}
                                >
                                  {fp === 15 ? '15+' : fp} 信
                                </div>
                                <div
                                  className={`font-black text-sm ${
                                    isTop ? 'text-[#b45309]' : 'text-[#2b170a]'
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

                    {/* 5. 遊戲結束、終局計分與平手規則 */}
                    <section
                      id="rule-scoring"
                      className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] p-4 sm:p-5 space-y-3 scroll-mt-14"
                    >
                      <div className="flex items-center gap-2 font-black text-lg text-[#57227d]">
                        <Trophy className="w-5 h-5 text-[#ca8a04]" />
                        <span>五、終局計分與平手判定</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                        <div className="rounded-xl bg-[#e6f3e8] border border-[#86efac] p-3 space-y-1.5">
                          <div className="font-black text-[#166534]">領地卡計分（綠卡）</div>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 font-bold text-[#14532d] tabular-nums">
                            {[3, 4, 5, 6].map((n) => (
                              <span key={n}>
                                {n}張：+{TERRITORY_ENDGAME_VP[n]}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="rounded-xl bg-[#e6effa] border border-[#93c5fd] p-3 space-y-1.5">
                          <div className="font-black text-[#1d4ed8]">角色卡計分（藍卡）</div>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 font-bold text-[#1e3a8a] tabular-nums">
                            {[1, 2, 3, 4, 5, 6].map((n) => (
                              <span key={n}>
                                {n}張：+{CHARACTER_ENDGAME_VP[n]}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <ul className="list-disc list-inside text-sm font-medium leading-relaxed text-[#3a2210] space-y-1.5">
                        <li>
                          <strong>投資卡（紫卡）</strong>：加總所有持有投資卡右下角的桂冠終局勝利點數
                        </li>
                        <li>
                          <strong>軍事排名</strong>：軍事軌第 1 名 <strong>+5 VP</strong>、第 2 名 <strong>+2 VP</strong>，若第 1 名多人平手，平手者皆得 +5 VP 且<strong>不發放第 2 名獎勵</strong>，若第 2 名多人平手，皆得 +2 VP
                        </li>
                        <li>
                          <strong>剩餘資源</strong>：木頭 ＋ 石頭 ＋ 僕人 ＋ 金錢總數，<strong>每 5 個換 +1 VP</strong>（無條件捨去）
                        </li>
                        <li>
                          <strong>第 3 時期絕罰</strong>：結算指定色卡牌不計分，或依 VP／軍事／建築木石／剩餘資源扣除勝利點數
                        </li>
                      </ul>

                      <div className="rounded-xl bg-[#fef3c7] border border-[#d97706] p-3 flex items-start gap-2.5 text-sm font-bold text-[#78350f] leading-relaxed">
                        <Shield className="w-5 h-5 shrink-0 mt-0.5 text-[#b45309]" />
                        <span>
                          <strong>平手規則（不並列）</strong>：若最終總分相同，由<strong>第 6 輪結束後行動順位較靠前的玩家獲勝</strong>（議會宮殿順位決定勝負）
                        </span>
                      </div>
                    </section>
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
                  <div className="space-y-3">
                    {[
                      {
                        tag: '生產結算',
                        q: '為什麼生產時建築 A 產出的金錢不能馬上給建築 B 用？',
                        a: '依原版規則，所有建築卡視為「同時啟動」，每張建築產出的資源會先放進「生產暫存區」，直到所有建築轉換都選擇完畢後，才統一併入個人資源庫',
                      },
                      {
                        tag: '高塔與費用',
                        q: '角色卡或領袖卡的費用折扣可以折抵 3 金錢塔稅嗎？',
                        a: '不行，卡片折扣僅能折抵發展卡本身的費用，只要高塔內已有任一成員，進入仍須支付 3 金錢塔稅（除非已打出領袖「菲利波·布魯內萊斯基」免除塔稅）',
                      },
                      {
                        tag: '中立成員',
                        q: '中立家族成員（半原木棋子）會觸發 3 金錢塔稅嗎？',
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
                        a: '領地卡不會消耗！持有第 3～6 張領地卡只需軍事達 3 / 7 / 12 / 18 門檻即可，只有紫色投資卡上明確標示「-N」的軍事付款才會實際扣除軍事點數',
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
                        a: '軍事第 1 名多人平手時，平手者各得 +5 VP 且取消第 2 名獎勵，第 2 名平手則平手者各得 +2 VP，最終總分平手不並列，由第 6 輪結束後行動順位（議會宮殿重排結果）較靠前者獲勝',
                      },
                      {
                        tag: '進階領袖',
                        q: '領袖卡什麼時候可以打出、啟動或棄置？棄置會獲得什麼？',
                        a: '輪到你的行動回合且沒有待處理連鎖時，可於放棋子前後執行任意次數領袖行動，棄置手牌領袖卡會立即獲得 1 個議會特權（選擇獎勵前可按「取消」收回手牌）',
                      },
                      {
                        tag: '進階領袖',
                        q: '領袖「羅倫佐·德·梅第奇」複製別人的領袖能力有限制嗎？',
                        a: '打出時可選擇場上任一位其他玩家已打出的領袖並永久複製其能力（每輪一次或永久效果皆可複製），一旦選定複製對象即永久鎖定，無法於後續輪次更換',
                      },
                    ].map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl bg-[#faf1dc] border border-[#c7ab7a] p-3.5 space-y-1.5"
                      >
                        <div className="flex items-start gap-2 font-black text-[15px] text-[#5c2c0c] leading-snug">
                          <span className="px-2 py-0.5 rounded-md bg-[#e6d3ab] border border-[#bfa06e] text-xs text-[#5c2c0c] shrink-0 mt-0.5">
                            {item.tag}
                          </span>
                          <span>Q：{item.q}</span>
                        </div>
                        <p className="text-sm font-medium text-[#3a2210] leading-relaxed pl-1">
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
