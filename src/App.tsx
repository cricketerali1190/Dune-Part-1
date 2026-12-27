import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Smartphone } from 'lucide-react';
import {
  DialogueOverlay,
  GameHud,
  InteractiveMapModal,
  PauseModal,
} from './components/HudAndOverlays';
import {
  CreditsScreen,
  EndingScreen,
  ExtrasScreen,
  LoadingScreen,
  MainMenuScreen,
  SaveLoadModal,
  SettingsScreen,
  StartupScreen,
} from './components/MenuScreens';
import { DEFAULT_SETTINGS, LOADING_TIPS } from './game/data';
import { ArrakisEngine } from './game/engine';
import {
  deleteSaveSlot,
  getLatestSave,
  loadAchievements,
  loadAllSaves,
  loadSettings,
  loadUnlockedChapter,
  saveAchievement,
  saveSettings,
  saveUnlockedChapter,
  writeSaveSlot,
  type SaveStore,
} from './game/storage';
import type { GameSettings, HudSnapshot, SaveSlotData, ScreenState } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ArrakisEngine | null>(null);

  const [screen, setScreen] = useState<ScreenState>('startup');
  const [previousScreen, setPreviousScreen] = useState<ScreenState>('main_menu');
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [saves, setSaves] = useState<SaveStore>(() => loadAllSaves());
  const [achievements, setAchievements] = useState<string[]>(() => loadAchievements());
  const [unlockedChapter, setUnlockedChapter] = useState<number>(() => loadUnlockedChapter());

  const [loadPct, setLoadPct] = useState(0);
  const [loadLabel, setLoadLabel] = useState('Preparing Arrakis...');
  const [tipIndex, setTipIndex] = useState(0);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState<'save' | 'load' | null>(null);
  const [showExitNote, setShowExitNote] = useState(false);
  const [activeDialogue, setActiveDialogue] = useState<{ dialogueId: string; npcId: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false,
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  // Initialize Three.js engine once on mount
  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new ArrakisEngine(mountRef.current, settings, {
      onHudUpdate: (snap) => setHud(snap),
      onAutoSave: (save) => {
        if (writeSaveSlot(save)) {
          setSaves(loadAllSaves());
        }
      },
      onUnlockAchievement: (id) => {
        const next = saveAchievement(id);
        setAchievements(next);
      },
      onOpenDialogue: (dialogueId, npcId) => {
        setActiveDialogue({ dialogueId, npcId });
      },
      onChapterAdvanced: (ch) => {
        saveUnlockedChapter(ch);
        setUnlockedChapter((prev) => Math.max(prev, ch));
      },
      onLoadProgress: (pct, label) => {
        setLoadPct(pct);
        setLoadLabel(label);
      },
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep engine synced with settings changes
  useEffect(() => {
    engineRef.current?.updateSettings(settings);
    saveSettings(settings);
  }, [settings]);

  // Track device orientation and enforce pause while held vertically
  useEffect(() => {
    const checkOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  useEffect(() => {
    if (screen !== 'playing') return;
    if (isPortrait) {
      engineRef.current?.setMode('paused');
    } else if (!isPaused && !showMap && !activeDialogue && !showSaveModal) {
      engineRef.current?.setMode('playing');
    }
  }, [isPortrait, screen, isPaused, showMap, activeDialogue, showSaveModal]);

  const requestLandscapeFullscreen = async () => {
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      const orientation = screenRefLock();
      if (orientation?.lock) {
        await orientation.lock('landscape');
      }
    } catch {
      // Browser may block programmatic lock; overlay instructs manual rotation
    }
  };

  function screenRefLock(): { lock?: (o: string) => Promise<void> } | undefined {
    return (window.screen as unknown as { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
  }

  // Global keyboard shortcuts for map & pause during gameplay
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (screen !== 'playing' || isPortrait) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (showMap) {
          setShowMap(false);
          if (!isPaused && !activeDialogue) engineRef.current?.setMode('playing');
        } else if (showSaveModal) {
          setShowSaveModal(null);
        } else if (!activeDialogue) {
          setIsPaused((prev) => {
            const next = !prev;
            engineRef.current?.setMode(next ? 'paused' : 'playing');
            return next;
          });
        }
      } else if (e.code === 'KeyM' && !activeDialogue && !isPaused) {
        setShowMap((prev) => {
          const next = !prev;
          engineRef.current?.setMode(next ? 'paused' : 'playing');
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, isPortrait, showMap, showSaveModal, activeDialogue, isPaused]);

  const enterPlayingWithLoading = (action: () => void) => {
    setTipIndex(Math.floor(Math.random() * LOADING_TIPS.length));
    setScreen('loading');
    setLoadPct(12);
    setLoadLabel('Loading terrain heightfield and regional structures...');
    window.setTimeout(() => {
      setLoadPct(45);
      setLoadLabel('Positioning characters, ornithopter, and atmospheric lighting...');
    }, 180);
    window.setTimeout(() => {
      setLoadPct(78);
      setLoadLabel('Synchronizing story objectives and sandworm seismic tracking...');
      action();
    }, 360);
    window.setTimeout(() => {
      setLoadPct(100);
      setLoadLabel('Ready.');
      setScreen('playing');
      setIsPaused(false);
      setShowMap(false);
      setActiveDialogue(null);
      engineRef.current?.setMode('playing');
    }, 560);
  };

  const handleNewGame = () => {
    engineRef.current?.playClick();
    enterPlayingWithLoading(() => {
      engineRef.current?.startNewGame();
    });
  };

  const handleContinue = () => {
    const latest = getLatestSave();
    if (!latest) return;
    engineRef.current?.playClick();
    enterPlayingWithLoading(() => {
      engineRef.current?.applySaveSnapshot(latest);
    });
  };

  const handleLoadSlot = (save: SaveSlotData) => {
    engineRef.current?.playClick();
    setShowSaveModal(null);
    enterPlayingWithLoading(() => {
      engineRef.current?.applySaveSnapshot(save);
    });
  };

  const handleSaveSlot = (slotId: string, label: string) => {
    if (!engineRef.current) return;
    const snap = engineRef.current.getSaveSnapshot(slotId, label);
    const ok = writeSaveSlot(snap);
    setSaves(loadAllSaves());
    showToast(ok ? `Saved to ${label}` : 'Could not save (storage unavailable)');
    engineRef.current.playClick();
  };

  const handleDeleteSlot = (slotId: string) => {
    deleteSaveSlot(slotId);
    setSaves(loadAllSaves());
    showToast('Save slot cleared');
  };

  const openSettings = (from: ScreenState) => {
    engineRef.current?.playClick();
    setPreviousScreen(from);
    if (from === 'playing') engineRef.current?.setMode('paused');
    setScreen('settings');
  };

  const closeSettings = () => {
    engineRef.current?.playClick();
    setScreen(previousScreen);
    if (previousScreen === 'playing' && !isPaused && !activeDialogue) {
      engineRef.current?.setMode('playing');
    }
  };

  const latestSave = getLatestSave();

  // Detect ending transition emitted from engine dialogue completion
  useEffect(() => {
    if (screen === 'playing' && hud?.endingReady) {
      setScreen('ending');
      engineRef.current?.setMode('ending');
    }
  }, [screen, hud?.endingReady]);

  return (
    <div className="fixed inset-0 w-full h-[100dvh] overflow-hidden bg-[#120d09] text-[#f3e6cf]">
      {/* Isolated live 3D Arrakis WebGL viewport (never torn down by React HUD updates) */}
      <div ref={mountRef} className="fixed inset-0 z-0 w-full h-full" />

      {/* Compulsory sideways landscape lock overlay */}
      <div className="landscape-lock fixed inset-0 z-[200] flex-col items-center justify-center gap-5 px-6 text-center bg-[#0f0b08]">
        <div className="w-16 h-16 rounded-2xl border border-[#d6a259]/50 bg-[#1b140e] flex items-center justify-center shadow-2xl">
          <Smartphone className="w-8 h-8 text-[#d6a259] rotate-90" />
        </div>
        <div className="space-y-2 max-w-xs">
          <h2 className="font-display text-xl font-semibold tracking-[0.14em] text-[#f8eedb]">
            ROTATE SIDEWAYS
          </h2>
          <p className="text-xs leading-relaxed text-[#cbb89a]">
            Dune: The Fall of House Atreides must be played in landscape mode. Turn your device sideways to continue.
          </p>
        </div>
        <button
          onClick={requestLandscapeFullscreen}
          className="min-h-[44px] px-5 py-2.5 bg-[#d6a259] hover:bg-[#e5b873] active:scale-[0.98] text-[#140f0a] font-semibold text-xs tracking-[0.12em] rounded flex items-center gap-2 transition-all shadow-xl"
        >
          <Maximize2 className="w-4 h-4 shrink-0" />
          Rotate to Landscape
        </button>
      </div>

      {/* Transient global toast */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[90] px-4 py-2 bg-[#1c150e] border border-[#d6a259] rounded text-xs font-medium text-[#f7e7c8] shadow-xl">
          {toast}
        </div>
      )}

      {screen === 'startup' && (
        <StartupScreen
          onStart={() => {
            engineRef.current?.playClick();
            setScreen('main_menu');
          }}
          onSkip={() => {
            engineRef.current?.playClick();
            setScreen('main_menu');
          }}
        />
      )}

      {screen === 'main_menu' && (
        <MainMenuScreen
          hasSave={Boolean(latestSave)}
          latestSave={latestSave}
          onNewGame={handleNewGame}
          onContinue={handleContinue}
          onLoadGame={() => {
            engineRef.current?.playClick();
            setSaves(loadAllSaves());
            setShowSaveModal('load');
          }}
          onSettings={() => openSettings('main_menu')}
          onExtras={() => {
            engineRef.current?.playClick();
            setPreviousScreen('main_menu');
            setScreen('extras');
          }}
          onCredits={() => {
            engineRef.current?.playClick();
            setPreviousScreen('main_menu');
            setScreen('credits');
          }}
          onExitInfo={() => {
            engineRef.current?.playClick();
            setShowExitNote(true);
          }}
        />
      )}

      {screen === 'loading' && (
        <LoadingScreen progress={loadPct} label={loadLabel} tipIndex={tipIndex} />
      )}

      {screen === 'settings' && (
        <SettingsScreen
          settings={settings}
          onChange={setSettings}
          onBack={closeSettings}
          onReset={() => {
            setSettings({ ...DEFAULT_SETTINGS });
            showToast('Settings reset to defaults');
          }}
        />
      )}

      {screen === 'extras' && (
        <ExtrasScreen
          unlockedAchievements={achievements}
          unlockedChapter={unlockedChapter}
          onBack={() => {
            engineRef.current?.playClick();
            setScreen(previousScreen);
          }}
        />
      )}

      {screen === 'credits' && (
        <CreditsScreen
          onBack={() => {
            engineRef.current?.playClick();
            setScreen(previousScreen);
          }}
        />
      )}

      {screen === 'playing' && hud && (
        <GameHud
          hud={hud}
          settings={settings}
          onInput={(p) => engineRef.current?.setControlInput(p)}
          onLookDelta={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
          onAttack={() => engineRef.current?.triggerAttack()}
          onDodge={() => engineRef.current?.triggerDodge()}
          onJump={() => engineRef.current?.triggerJump()}
          onCrouch={() => engineRef.current?.toggleCrouch()}
          onInteract={() => engineRef.current?.triggerInteract()}
          onToggleThopter={() => engineRef.current?.toggleThopter()}
          onToggleCockpit={() => engineRef.current?.toggleCockpitView()}
          onPause={() => {
            engineRef.current?.playClick();
            setIsPaused(true);
            engineRef.current?.setMode('paused');
          }}
          onOpenMap={() => {
            engineRef.current?.playClick();
            setShowMap(true);
            engineRef.current?.setMode('paused');
          }}
          onRetry={() => engineRef.current?.restartCurrentMission()}
        />
      )}

      {screen === 'playing' && activeDialogue && (
        <DialogueOverlay
          dialogueId={activeDialogue.dialogueId}
          npcId={activeDialogue.npcId}
          onComplete={(npcId, trustChanges, spiceReward, waterReward) => {
            setActiveDialogue(null);
            engineRef.current?.completeDialogueOutcome(npcId, trustChanges, spiceReward, waterReward);
          }}
        />
      )}

      {screen === 'playing' && showMap && hud && (
        <InteractiveMapModal
          hud={hud}
          unlockedChapter={unlockedChapter}
          onFastTravel={(x, z, label) => {
            engineRef.current?.fastTravel(x, z, label);
          }}
          onClose={() => {
            setShowMap(false);
            if (!isPaused && !activeDialogue) engineRef.current?.setMode('playing');
          }}
        />
      )}

      {screen === 'playing' && isPaused && !showSaveModal && (
        <PauseModal
          onResume={() => {
            engineRef.current?.playClick();
            setIsPaused(false);
            engineRef.current?.setMode('playing');
          }}
          onSave={() => {
            setSaves(loadAllSaves());
            setShowSaveModal('save');
          }}
          onLoad={() => {
            setSaves(loadAllSaves());
            setShowSaveModal('load');
          }}
          onSettings={() => openSettings('playing')}
          onRestart={() => {
            setIsPaused(false);
            engineRef.current?.restartCurrentMission();
            engineRef.current?.setMode('playing');
          }}
          onMainMenu={() => {
            setIsPaused(false);
            setShowMap(false);
            setActiveDialogue(null);
            setScreen('main_menu');
            engineRef.current?.setMode('menu');
          }}
        />
      )}

      {showSaveModal && (
        <SaveLoadModal
          mode={showSaveModal}
          saves={saves}
          onSave={handleSaveSlot}
          onLoad={handleLoadSlot}
          onDelete={handleDeleteSlot}
          onClose={() => setShowSaveModal(null)}
        />
      )}

      {screen === 'ending' && hud && (
        <EndingScreen
          spice={hud.spice}
          playtimeSeconds={hud.playtimeSeconds}
          collectiblesFound={hud.collectiblesFound}
          onKeepExploring={() => {
            handleNewGame();
          }}
          onReturnMenu={() => {
            setScreen('main_menu');
            engineRef.current?.setMode('menu');
          }}
        />
      )}

      {showExitNote && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#18120d] border border-[#59442e] rounded-lg max-w-sm w-full p-6 text-center space-y-4">
            <h3 className="font-display text-lg tracking-wider text-[#f3e6cf]">Exit Game</h3>
            <p className="text-xs leading-relaxed text-[#c6b59b]">
              Your progress and settings are saved locally. In a browser or mobile web app, close this tab to exit.
            </p>
            <button
              onClick={() => setShowExitNote(false)}
              className="min-h-[42px] px-6 bg-[#d6a259] hover:bg-[#e5b873] text-[#140f0a] text-xs font-semibold rounded"
            >
              Return to Menu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
