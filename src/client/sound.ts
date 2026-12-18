/**
 * 輕量木棋提示音（Web Audio API 即時合成，零音檔流量、極低音量避免驚嚇）
 * - 模擬溫潤木質棋子輕觸桌面的「篤（tok）」聲
 * - 峰值增益控制在 0.07 以內，並提供靜音偏好持久化
 */

/** 輪到你木棋提示音峰值音量（原為 0.065，提高約 50% 至 0.10；可依需求微調此數值） */
export const WOOD_TAP_PEAK_GAIN = 0.1;

const MUTE_STORAGE_KEY = 'lorenzo_sound_muted_v1';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {
      // 瀏覽器尚未取得互動授權時靜默忽略
    });
  }
  return sharedAudioCtx;
}

export function isSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

/**
 * 播放極輕柔的木棋落子聲（兩段短促低暖木敲，最大音量 0.065）
 */
export function playSoftWoodTap(): void {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    // 主木腔共鳴（溫潤中低頻，65ms 快速自然衰減）
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.055);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(720, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(WOOD_TAP_PEAK_GAIN, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.095);
  } catch {
    // 靜默忽略任何瀏覽器音訊限制
  }
}
