import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * 同一オリジンBGMおよびウェルカム音声統合コンテキスト。
 * ローカル静的バンドル音源を優先使用し、ページ読込時および画面の任意のタッチ／クリック時に
 * 自動再生・確実なアンロックを行う。ウェルカム音声再生中はBGMを20%へダッキングし、終了後に100%へ復帰する。
 */
const LOCAL_BGM_URL = `${import.meta.env.BASE_URL}assets/kuro-bgm.mp3`;
const API_BGM_URL = '/api/v1/kuro-bgm';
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
  const userActivatedRef = useRef(false);
  const welcomePlayingRef = useRef(false);
  const welcomeFinishedRef = useRef(false);
  const bgFallbackStepRef = useRef(0);

  const [isMuted, setIsMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioUnavailable, setAudioUnavailable] = useState(false);

  const unlockAudioRef = useRef<(fromUserGesture: boolean) => void>(() => {});

  useEffect(() => {
    const bgAudio = new Audio(LOCAL_BGM_URL);
    bgAudio.loop = true;
    bgAudio.preload = 'auto';
    bgAudio.muted = false;
    bgAudio.volume = BG_DUCKED_VOLUME;

    const welcomeAudio = new Audio(WELCOME_VOICE_URL);
    welcomeAudio.loop = false;
    welcomeAudio.preload = 'auto';
    welcomeAudio.muted = false;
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
      welcomePlayingRef.current = false;
      welcomeFinishedRef.current = true;
      if (mutedRef.current) return;
      rampBgVolume(BG_FULL_VOLUME);
      if (bgAudio.paused && userActivatedRef.current) {
        bgAudio.play().catch(() => {
          // BGM再生が未解禁なら次回タッチで即座に再開する
        });
      }
    }

    function tryStartAudio(fromUserGesture: boolean) {
      if (mutedRef.current) return;

      bgAudio.muted = false;
      welcomeAudio.muted = false;

      if (fromUserGesture) {
        userActivatedRef.current = true;
      }

      const shouldPlayWelcome = !welcomeFinishedRef.current && !welcomePlayingRef.current;
      const targetVol =
        shouldPlayWelcome || welcomePlayingRef.current ? BG_DUCKED_VOLUME : BG_FULL_VOLUME;

      if (rampTimerRef.current === null) {
        bgAudio.volume = targetVol;
      }

      if (bgAudio.paused) {
        bgAudio
          .play()
          .then(() => {
            setAudioUnavailable(false);
            setIsPlaying(true);
            userActivatedRef.current = true;
          })
          .catch((err: unknown) => {
            const name = err instanceof Error ? err.name : '';
            // NotAllowedError / AbortError は単なるブラウザの自動再生待機でありミュート扱いにしない
            if (name !== 'NotAllowedError' && name !== 'AbortError') {
              setIsPlaying(false);
            }
          });
      }

      if (shouldPlayWelcome) {
        welcomeAudio.volume = WELCOME_VOLUME;
        welcomeAudio
          .play()
          .then(() => {
            welcomePlayingRef.current = true;
            userActivatedRef.current = true;
            bgAudio.volume = BG_DUCKED_VOLUME;
          })
          .catch((err: unknown) => {
            const name = err instanceof Error ? err.name : '';
            // 自動再生ブロック時は完了扱いにせず、次のタッチ／クリックで確実に鳴らす
            if (name === 'NotAllowedError' || name === 'AbortError') {
              welcomePlayingRef.current = false;
              if (!fromUserGesture && !bgAudio.paused) {
                bgAudio.volume = BG_FULL_VOLUME;
              }
              return;
            }
            restoreBgAfterWelcome();
          });
      }
    }

    unlockAudioRef.current = tryStartAudio;

    const onBgError = () => {
      if (bgFallbackStepRef.current === 0) {
        bgFallbackStepRef.current = 1;
        bgAudio.src = API_BGM_URL;
        bgAudio.load();
        if (userActivatedRef.current && !mutedRef.current) {
          bgAudio.play().catch(() => {});
        }
        return;
      }
      if (bgFallbackStepRef.current === 1) {
        bgFallbackStepRef.current = 2;
        bgAudio.src = FALLBACK_DRIVE_BGM_URL;
        bgAudio.load();
        if (userActivatedRef.current && !mutedRef.current) {
          bgAudio.play().catch(() => {});
        }
        return;
      }
      setAudioUnavailable(true);
      setIsPlaying(false);
    };

    const onBgCanPlay = () => {
      setAudioUnavailable(false);
      if (userActivatedRef.current && !mutedRef.current && bgAudio.paused) {
        bgAudio.play().catch(() => {});
      }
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

    const onAnyWebsiteInteraction = (event: Event) => {
      if (mutedRef.current) return;
      if (
        event.target instanceof Element &&
        event.target.closest('[data-kuro-audio-toggle="true"]')
      ) {
        return;
      }
      if (!welcomeFinishedRef.current && !welcomePlayingRef.current) {
        tryStartAudio(true);
        return;
      }
      if (bgAudio.paused) {
        tryStartAudio(true);
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !mutedRef.current && userActivatedRef.current) {
        if (bgAudio.paused) {
          bgAudio.play().catch(() => {});
        }
      }
    };

    bgAudio.addEventListener('error', onBgError);
    bgAudio.addEventListener('canplay', onBgCanPlay);
    bgAudio.addEventListener('play', onBgPlay);
    bgAudio.addEventListener('pause', onBgPause);

    welcomeAudio.addEventListener('ended', onWelcomeEnded);
    welcomeAudio.addEventListener('error', onWelcomeError);

    // モバイル(touchend/click)とデスクトップ(pointerdown/click/keydown)の両方で確実に解禁する
    const gestureEvents: (keyof WindowEventMap)[] = [
      'pointerdown',
      'touchend',
      'click',
      'keydown',
    ];
    for (const evt of gestureEvents) {
      window.addEventListener(evt, onAnyWebsiteInteraction, { passive: true, capture: true });
    }
    document.addEventListener('visibilitychange', onVisibilityChange);

    // ブラウザが初回読込時の自動再生を許可している場合は即座に再生開始を試みる
    tryStartAudio(false);

    return () => {
      clearRamp();
      for (const evt of gestureEvents) {
        window.removeEventListener(evt, onAnyWebsiteInteraction, true);
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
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
    if (!bgAudio || !welcomeAudio) return;

    // まだ再生が始まっていない状態で押された場合はミュートせず再生を開始する
    if (!isMuted && bgAudio.paused && !welcomePlayingRef.current) {
      mutedRef.current = false;
      setIsMuted(false);
      setAudioUnavailable(false);
      unlockAudioRef.current(true);
      return;
    }

    const nextMuted = !isMuted;
    mutedRef.current = nextMuted;
    setIsMuted(nextMuted);

    bgAudio.muted = nextMuted;
    welcomeAudio.muted = nextMuted;

    if (nextMuted) {
      bgAudio.pause();
      welcomeAudio.pause();
    } else {
      setAudioUnavailable(false);
      unlockAudioRef.current(true);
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
