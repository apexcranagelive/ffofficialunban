import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * 同一オリジンBGMおよびウェルカム音声統合コンテキスト。
 * サイト上の任意のタッチ／クリック時にウェルカム音声を100%で1回再生し、
 * その間BGMを20%音量へダッキングして継続再生、音声終了後にBGMを100%へ自動復帰させる。
 */
const BGM_STREAM_URL = '/api/v1/kuro-bgm';
const FALLBACK_DRIVE_BGM_URL =
  'https://drive.google.com/uc?export=download&id=1_bgpLH_e6UgegqkprZ95PDYo3JJEOS4x';
const WELCOME_VOICE_URL = `${import.meta.env.BASE_URL}assets/aistudio/wellcome_voice_7db01973.mp3`;

const BG_DUCKED_VOLUME = 0.2;
const BG_FULL_VOLUME = 1.0;
const WELCOME_VOLUME = 1.0;

interface KuroAudioState {
  isMuted: boolean;
  isPlaying: boolean;
  audioUnavailable: boolean;
  toggleMute: () => void;
}

const KuroAudioContext = createContext<KuroAudioState | null>(null);

export function KuroAudioProvider({ children }: { children: ReactNode }) {
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);
  const welcomeAudioRef = useRef<HTMLAudioElement | null>(null);
  const rampTimerRef = useRef<number | null>(null);

  const mutedRef = useRef(false);
  const startedRef = useRef(false);
  const welcomeFinishedRef = useRef(false);
  const bgFallbackTriedRef = useRef(false);

  const [isMuted, setIsMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioUnavailable, setAudioUnavailable] = useState(false);

  useEffect(() => {
    const bgAudio = new Audio(BGM_STREAM_URL);
    bgAudio.loop = true;
    bgAudio.preload = 'auto';
    bgAudio.volume = BG_DUCKED_VOLUME;

    const welcomeAudio = new Audio(WELCOME_VOICE_URL);
    welcomeAudio.loop = false;
    welcomeAudio.preload = 'auto';
    welcomeAudio.volume = WELCOME_VOLUME;

    bgAudioRef.current = bgAudio;
    welcomeAudioRef.current = welcomeAudio;

    function clearRamp() {
      if (rampTimerRef.current !== null) {
        window.clearInterval(rampTimerRef.current);
        rampTimerRef.current = null;
      }
    }

    function rampBgVolume(targetVolume: number) {
      clearRamp();
      const startVol = bgAudio.volume;
      const steps = 12;
      let step = 0;

      rampTimerRef.current = window.setInterval(() => {
        step += 1;
        const progress = Math.min(1, step / steps);
        bgAudio.volume = Math.min(1, Math.max(0, startVol + (targetVolume - startVol) * progress));
        if (progress >= 1) {
          clearRamp();
        }
      }, 50);
    }

    function restoreBgAfterWelcome() {
      welcomeFinishedRef.current = true;
      if (mutedRef.current) return;
      rampBgVolume(BG_FULL_VOLUME);
      if (bgAudio.paused) {
        bgAudio.play().catch(() => {
          // BGM側の再生失敗時はUIブロックを行わない
        });
      }
    }

    const onBgError = () => {
      if (!bgFallbackTriedRef.current) {
        bgFallbackTriedRef.current = true;
        bgAudio.src = FALLBACK_DRIVE_BGM_URL;
        bgAudio.load();
        if (startedRef.current && !mutedRef.current) {
          bgAudio.play().catch(() => {
            setAudioUnavailable(true);
            setIsPlaying(false);
          });
        }
        return;
      }
      setAudioUnavailable(true);
      setIsPlaying(false);
    };
    const onBgCanPlay = () => {
      setAudioUnavailable(false);
    };
    const onBgPlay = () => {
      setAudioUnavailable(false);
      setIsPlaying(true);
    };
    const onBgPause = () => {
      setIsPlaying(false);
    };

    const onWelcomeEnded = () => {
      restoreBgAfterWelcome();
    };
    const onWelcomeError = () => {
      restoreBgAfterWelcome();
    };

    bgAudio.addEventListener('error', onBgError);
    bgAudio.addEventListener('canplay', onBgCanPlay);
    bgAudio.addEventListener('play', onBgPlay);
    bgAudio.addEventListener('pause', onBgPause);

    welcomeAudio.addEventListener('ended', onWelcomeEnded);
    welcomeAudio.addEventListener('error', onWelcomeError);

    function detachGestureListeners() {
      window.removeEventListener('pointerdown', onAnyWebsiteTouch, true);
      window.removeEventListener('touchstart', onAnyWebsiteTouch, true);
      window.removeEventListener('keydown', onAnyWebsiteTouch, true);
    }

    function onAnyWebsiteTouch() {
      if (startedRef.current || mutedRef.current) return;
      startedRef.current = true;

      bgAudio.volume = welcomeFinishedRef.current ? BG_FULL_VOLUME : BG_DUCKED_VOLUME;
      const bgPromise = bgAudio.play();

      if (!welcomeFinishedRef.current) {
        welcomeAudio.volume = WELCOME_VOLUME;
        const welcomePromise = welcomeAudio.play();
        welcomePromise.catch(() => {
          // ブラウザ制限や読込エラーで再生できない場合は即座にBGMをフル音量へ戻す
          restoreBgAfterWelcome();
        });
      }

      bgPromise
        .then(() => {
          detachGestureListeners();
        })
        .catch(() => {
          startedRef.current = false;
        });
    }

    window.addEventListener('pointerdown', onAnyWebsiteTouch, { passive: true, capture: true });
    window.addEventListener('touchstart', onAnyWebsiteTouch, { passive: true, capture: true });
    window.addEventListener('keydown', onAnyWebsiteTouch, { passive: true, capture: true });

    return () => {
      clearRamp();
      detachGestureListeners();
      bgAudio.removeEventListener('error', onBgError);
      bgAudio.removeEventListener('canplay', onBgCanPlay);
      bgAudio.removeEventListener('play', onBgPlay);
      bgAudio.removeEventListener('pause', onBgPause);
      welcomeAudio.removeEventListener('ended', onWelcomeEnded);
      welcomeAudio.removeEventListener('error', onWelcomeError);
      bgAudio.pause();
      bgAudio.src = '';
      welcomeAudio.pause();
      welcomeAudio.src = '';
    };
  }, []);

  function toggleMute() {
    const bgAudio = bgAudioRef.current;
    const welcomeAudio = welcomeAudioRef.current;
    const nextMuted = !isMuted;
    mutedRef.current = nextMuted;
    setIsMuted(nextMuted);

    if (!bgAudio || !welcomeAudio) return;
    bgAudio.muted = nextMuted;
    welcomeAudio.muted = nextMuted;

    if (nextMuted) {
      bgAudio.pause();
      welcomeAudio.pause();
    } else {
      startedRef.current = true;
      setAudioUnavailable(false);
      bgAudio.volume = welcomeFinishedRef.current ? BG_FULL_VOLUME : BG_DUCKED_VOLUME;
      bgAudio.play().catch(() => setAudioUnavailable(true));
      if (!welcomeFinishedRef.current) {
        welcomeAudio.volume = WELCOME_VOLUME;
        welcomeAudio.play().catch(() => {
          welcomeFinishedRef.current = true;
          bgAudio.volume = BG_FULL_VOLUME;
        });
      }
    }
  }

  return (
    <KuroAudioContext.Provider value={{ isMuted, isPlaying, audioUnavailable, toggleMute }}>
      {children}
    </KuroAudioContext.Provider>
  );
}

export function useKuroAudio() {
  const ctx = useContext(KuroAudioContext);
  if (!ctx) throw new Error('useKuroAudio must be used inside KuroAudioProvider');
  return ctx;
}
