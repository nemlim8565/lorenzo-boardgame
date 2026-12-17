import { useEffect, useRef, useState, type RefObject } from 'react';

export type TrayDensity = 'comfortable' | 'compact' | 'ultra';

/**
 * 依視窗高度與寬度動態決定底部玩家資源 Bar 的精簡程度：
 * - comfortable：大螢幕（>= 820px 高且 >= 1440px 寬）維持原版寬鬆尺寸
 * - compact：主流 13.6"–14" 筆電（600px–819px 高）適度收斂高度，騰出主舞台空間
 * - ultra：極低視窗高度（< 600px 高，例如瀏覽器開多層工具列或 125%+ 縮放）壓到最薄單列
 */
export function useTrayDensity(): TrayDensity {
  const compute = (): TrayDensity => {
    if (typeof window === 'undefined') return 'compact';
    const h = window.innerHeight;
    const w = window.innerWidth;
    if (h < 600) return 'ultra';
    if (h >= 820 && w >= 1440) return 'comfortable';
    return 'compact';
  };

  const [density, setDensity] = useState<TrayDensity>(compute);

  useEffect(() => {
    const onResize = () => {
      const next = compute();
      setDensity((prev) => (prev === next ? prev : next));
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return density;
}

/**
 * 量測主遊戲舞台的可視寬高與實際內容自然高度（offsetHeight，不受 CSS transform 影響），
 * 並以視窗尺寸為基準鎖定防抖動（deadband），避免對戰期間開啟抽屜、AI 行動、
 * 棋子落位或頂底狀態徽章切換時造成主畫面微幅放大／縮小跳動。
 */
export function useStageScale(
  viewportRef: RefObject<HTMLElement | null>,
  contentRef: RefObject<HTMLElement | null>,
  designWidth = 1560,
  fallbackHeight = 880
): { scale: number; contentHeight: number } {
  const [metrics, setMetrics] = useState({
    scale: 1,
    contentHeight: fallbackHeight,
  });

  const lastWindowSizeRef = useRef({ w: 0, h: 0 });
  const lockedNaturalHRef = useRef(fallbackHeight);

  useEffect(() => {
    const vp = viewportRef.current;
    const content = contentRef.current;
    if (!vp) return;

    const update = (forceRecompute = false) => {
      const { width: availW, height: availH } = vp.getBoundingClientRect();
      if (availW <= 0 || availH <= 0) return;

      const winW = window.innerWidth;
      const winH = window.innerHeight;
      const windowChanged =
        forceRecompute ||
        Math.abs(winW - lastWindowSizeRef.current.w) >= 8 ||
        Math.abs(winH - lastWindowSizeRef.current.h) >= 8;

      const measuredH = Math.max(content?.offsetHeight ?? fallbackHeight, 760);

      if (windowChanged) {
        lastWindowSizeRef.current = { w: winW, h: winH };
        lockedNaturalHRef.current = measuredH;
      } else {
        // 視窗沒變時，忽略 16px 以內的微小內容高度變動（例如棋子或塔稅徽章出現）
        if (measuredH > lockedNaturalHRef.current + 16) {
          lockedNaturalHRef.current = measuredH;
        }
      }

      const naturalH = lockedNaturalHRef.current;
      const nextScale = Math.max(
        0.45,
        Number(
          Math.min(1, (availW - 8) / designWidth, (availH - 4) / naturalH).toFixed(4)
        )
      );

      setMetrics((prev) => {
        // 視窗尺寸未改變且縮放差異極小（< 1.5%）時，維持原比例不跳動
        if (
          !windowChanged &&
          Math.abs(prev.scale - nextScale) < 0.015 &&
          prev.contentHeight === naturalH
        ) {
          return prev;
        }
        if (prev.scale === nextScale && prev.contentHeight === naturalH) {
          return prev;
        }
        return { scale: nextScale, contentHeight: naturalH };
      });
    };

    update(true);
    const onResize = () => update(true);
    const ro = new ResizeObserver(() => update(false));
    ro.observe(vp);
    if (content) ro.observe(content);
    window.addEventListener('resize', onResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [viewportRef, contentRef, designWidth, fallbackHeight]);

  return metrics;
}

/**
 * 即時量測頂部列與底部個人托盤高度，供 CSS 變數 --topbar-h / --tray-h 使用，
 * 讓所有浮動抽屜與確認面板自動貼齊安全區，不寫死像素距離。
 */
export function useLayoutChromeHeights(
  topBarRef: RefObject<HTMLElement | null>,
  trayRef: RefObject<HTMLElement | null>,
  topBarVisible: boolean
): { topBarHeight: number; trayHeight: number } {
  const [heights, setHeights] = useState({ topBarHeight: 40, trayHeight: 74 });

  useEffect(() => {
    const update = () => {
      const topH = topBarVisible
        ? Math.round(topBarRef.current?.getBoundingClientRect().height ?? 0)
        : 0;
      const trayH = Math.round(
        trayRef.current?.getBoundingClientRect().height ?? 74
      );
      setHeights((prev) =>
        prev.topBarHeight === topH && prev.trayHeight === trayH
          ? prev
          : { topBarHeight: topH, trayHeight: trayH }
      );
    };

    update();
    const ro = new ResizeObserver(update);
    if (topBarRef.current) ro.observe(topBarRef.current);
    if (trayRef.current) ro.observe(trayRef.current);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [topBarRef, trayRef, topBarVisible]);

  return heights;
}
