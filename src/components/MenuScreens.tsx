import React, { useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  ChevronRight,
  FolderOpen,
  LogOut,
  MapPin,
  Play,
  RotateCcw,
  Save,
  Settings as SettingsIcon,
  Shield,
  Sliders,
  Trash2,
  Users,
  Volume2,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  CHAPTERS,
  CHARACTERS,
  CREDITS_SECTIONS,
  LOADING_TIPS,
  LOCATIONS,
} from '../game/data';
import type { SaveStore } from '../game/storage';
import type { GameSettings, GraphicsPreset, SaveSlotData } from '../game/types';

function formatPlaytime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

function formatDate(ts: number): string {
  const d = new Date(ts);
  return `${d.toLocaleDateString()} · ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

export function StartupScreen({ onStart, onSkip }: { onStart: () => void; onSkip: () => void }) {
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between safe-pad overflow-y-auto bg-gradient-to-t from-black/75 via-black/25 to-black/55">
      <div className="flex items-center justify-between gap-2 shrink-0">
        <span className="text-[11px] sm:text-xs tracking-[0.2em] text-[#e5be82] font-medium truncate">
          Part 1 of a Three-Part Trilogy
        </span>
        <button
          onClick={onSkip}
          className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium tracking-wider text-[#f3e6cf] border border-[#d6a259]/40 bg-[#14100c]/80 hover:bg-[#d6a259]/20 rounded transition-colors whitespace-nowrap shrink-0"
        >
          Skip Intro
        </button>
      </div>

      <div className="flex flex-col items-center text-center my-auto py-2 px-2 shrink-0">
        <div className="w-14 h-[1px] bg-[#d6a259]/80 mb-3" />
        <h1 className="font-display text-4xl sm:text-6xl md:text-7xl font-semibold tracking-[0.22em] text-[#f8eedb] drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)]">
          DUNE
        </h1>
        <p className="mt-1.5 text-xs sm:text-base md:text-lg tracking-[0.26em] text-[#e3b267] font-medium">
          THE FALL OF HOUSE ATREIDES
        </p>
        <div className="w-20 h-[1px] bg-[#d6a259]/50 my-3 sm:my-5" />
        <button
          onClick={onStart}
          className="min-h-[44px] px-7 py-2.5 bg-[#d6a259] hover:bg-[#e5b873] active:scale-[0.98] text-[#140f0a] font-semibold text-xs sm:text-sm tracking-[0.16em] rounded transition-all flex items-center gap-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.55)] whitespace-nowrap shrink-0"
        >
          <Play className="w-4 h-4 fill-current" />
          Enter Arrakis
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 text-[10px] sm:text-xs text-[#cbb89a] shrink-0">
        <span className="truncate">Arrakis Open-World Experience</span>
        <span className="whitespace-nowrap">3D Open World</span>
      </div>
    </div>
  );
}

export function MainMenuScreen({
  hasSave,
  latestSave,
  onNewGame,
  onContinue,
  onLoadGame,
  onSettings,
  onExtras,
  onCredits,
  onExitInfo,
}: {
  hasSave: boolean;
  latestSave: SaveSlotData | null;
  onNewGame: () => void;
  onContinue: () => void;
  onLoadGame: () => void;
  onSettings: () => void;
  onExtras: () => void;
  onCredits: () => void;
  onExitInfo: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between safe-pad overflow-y-auto bg-gradient-to-r from-[#0e0a07]/90 via-[#0e0a07]/48 to-transparent">
      <div className="shrink-0">
        <h1 className="font-display text-2xl sm:text-4xl md:text-5xl font-semibold tracking-[0.2em] text-[#f5ebd8]">
          DUNE
        </h1>
        <p className="text-[11px] sm:text-sm tracking-[0.24em] text-[#d6a259] mt-0.5">
          The Fall of House Atreides · Part 1
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-md sm:max-w-lg my-auto py-2">
        <button
          onClick={onNewGame}
          className="sm:col-span-2 min-h-[42px] px-4 py-2.5 flex items-center justify-between bg-[#d6a259] hover:bg-[#e5b873] text-[#140f0a] font-semibold text-xs sm:text-sm tracking-[0.12em] rounded transition-colors"
        >
          <span>Start Story</span>
          <Play className="w-4 h-4 fill-current" />
        </button>

        <button
          onClick={onContinue}
          disabled={!hasSave}
          className={`min-h-[42px] px-4 py-2 flex items-center justify-between border rounded text-xs sm:text-sm font-medium tracking-[0.08em] transition-colors ${
            hasSave
              ? 'bg-[#1a140f]/92 hover:bg-[#2b2118] border-[#664f36] text-[#f3e6cf]'
              : 'bg-[#14100c]/60 border-[#2e251c] text-[#786a59] cursor-not-allowed'
          }`}
        >
          <span className="truncate">
            Continue {latestSave ? `· Ch. ${latestSave.chapter}` : ''}
          </span>
          <ChevronRight className="w-4 h-4 shrink-0" />
        </button>

        <button
          onClick={onLoadGame}
          className="min-h-[42px] px-4 py-2 flex items-center justify-between bg-[#1a140f]/88 hover:bg-[#2b2118] border border-[#3d3124] rounded text-[#e8d9c0] text-xs sm:text-sm font-medium tracking-[0.08em] transition-colors"
        >
          <span>Load Game</span>
          <FolderOpen className="w-4 h-4 text-[#c2a47a] shrink-0" />
        </button>

        <button
          onClick={onSettings}
          className="min-h-[42px] px-4 py-2 flex items-center justify-between bg-[#1a140f]/88 hover:bg-[#2b2118] border border-[#3d3124] rounded text-[#e8d9c0] text-xs sm:text-sm font-medium tracking-[0.08em] transition-colors"
        >
          <span>Settings</span>
          <SettingsIcon className="w-4 h-4 text-[#c2a47a] shrink-0" />
        </button>

        <button
          onClick={onExtras}
          className="min-h-[42px] px-4 py-2 flex items-center justify-between bg-[#1a140f]/88 hover:bg-[#2b2118] border border-[#3d3124] rounded text-[#e8d9c0] text-xs sm:text-sm font-medium tracking-[0.08em] transition-colors"
        >
          <span>Extras & Lore</span>
          <BookOpen className="w-4 h-4 text-[#c2a47a] shrink-0" />
        </button>

        <button
          onClick={onCredits}
          className="min-h-[40px] px-4 py-2 flex items-center justify-between bg-[#1a140f]/88 hover:bg-[#2b2118] border border-[#3d3124] rounded text-[#d9c8ae] text-xs font-medium tracking-[0.08em] transition-colors"
        >
          <span>Credits</span>
        </button>
        <button
          onClick={onExitInfo}
          className="min-h-[40px] px-4 py-2 flex items-center justify-between bg-[#1a140f]/88 hover:bg-[#2b2118] border border-[#3d3124] rounded text-[#b5a38a] text-xs font-medium tracking-[0.08em] transition-colors"
        >
          <span>Exit</span>
          <LogOut className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 text-[10px] sm:text-xs text-[#cbb89a] shrink-0">
        <span className="truncate">Story Mode Only · Part 1</span>
        <span className="whitespace-nowrap">1P / 3P · 3D Open World</span>
      </div>
    </div>
  );
}

export function LoadingScreen({ progress, label, tipIndex }: { progress: number; label: string; tipIndex: number }) {
  const tip = LOADING_TIPS[tipIndex % LOADING_TIPS.length];
  return (
    <div className="fixed inset-0 z-50 bg-[#120d09] flex flex-col justify-between safe-pad overflow-y-auto">
      <div className="flex items-center justify-between shrink-0">
        <div>
          <h2 className="font-display text-lg sm:text-2xl tracking-[0.2em] text-[#f3e6cf]">DUNE</h2>
          <p className="text-[11px] sm:text-xs tracking-[0.22em] text-[#d6a259]">Preparing Arrakis</p>
        </div>
        <span className="font-mono tabular-nums text-base sm:text-lg font-semibold text-[#e8be7c]">{Math.round(progress)}%</span>
      </div>

      {/* Original SVG desert horizon & sandworm silhouette */}
      <div className="my-auto py-2 flex flex-col items-center gap-3 max-w-2xl mx-auto w-full">
        <svg viewBox="0 0 640 160" className="w-full h-24 sm:h-40 rounded border border-[#3a2d21] bg-[#1a130c]">
          <defs>
            <linearGradient id="duneSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3c2614" />
              <stop offset="65%" stopColor="#9c6230" />
              <stop offset="100%" stopColor="#d89752" />
            </linearGradient>
          </defs>
          <rect width="640" height="160" fill="url(#duneSky)" />
          <circle cx="485" cy="54" r="24" fill="#ffe1a8" opacity="0.82" />
          <path d="M0 112 Q160 86 320 118 T640 100 L640 160 L0 160 Z" fill="#6b4222" />
          <path
            d="M170 132 C195 62, 260 56, 286 118 L266 126 C248 84, 212 86, 192 136 Z"
            fill="#1b120b"
          />
          <circle cx="282" cy="118" r="11" fill="#120b06" stroke="#c28e50" strokeWidth="1.5" />
          <path d="M0 132 Q190 108 380 136 T640 124 L640 160 L0 160 Z" fill="#2a1a0f" />
        </svg>

        <div className="w-full">
          <div className="h-1.5 w-full bg-[#2c2117] rounded overflow-hidden">
            <div
              className="h-full bg-[#d6a259] transition-all duration-150"
              style={{ width: `${Math.min(100, Math.max(4, progress))}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-[#c7b396] truncate">{label}</p>
        </div>
      </div>

      <div className="border-t border-[#2e2318] pt-3 text-[11px] sm:text-sm text-[#d9c7ab] max-w-2xl shrink-0">
        <span className="text-[#d6a259] font-medium mr-2">Desert Guidance:</span>
        {tip}
      </div>
    </div>
  );
}

export function SettingsScreen({
  settings,
  onChange,
  onBack,
  onReset,
}: {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onBack: () => void;
  onReset: () => void;
}) {
  const [tab, setTab] = useState<'graphics' | 'display' | 'audio' | 'controls' | 'gameplay'>('graphics');

  const applyPreset = (preset: GraphicsPreset) => {
    const map: Record<GraphicsPreset, Partial<GameSettings>> = {
      low: { graphics: 'low', resolutionScale: 0.72, shadows: false, textureQuality: 'low', effects: false, drawDistance: 210 },
      medium: { graphics: 'medium', resolutionScale: 0.86, shadows: true, textureQuality: 'medium', effects: true, drawDistance: 280 },
      high: { graphics: 'high', resolutionScale: 1, shadows: true, textureQuality: 'high', effects: true, drawDistance: 360 },
      ultra: { graphics: 'ultra', resolutionScale: 1, shadows: true, textureQuality: 'high', effects: true, drawDistance: 440 },
    };
    onChange({ ...settings, ...map[preset] });
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#120d09]/96 flex flex-col p-4 sm:p-6 overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#3a2d21] pb-3 shrink-0">
        <button
          onClick={onBack}
          className="min-h-[42px] px-3 flex items-center gap-2 text-xs sm:text-sm font-medium text-[#e5be82] hover:text-[#f5d5a0] whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <h2 className="font-display text-lg sm:text-xl tracking-[0.16em] text-[#f3e6cf]">Settings</h2>
        <button
          onClick={onReset}
          className="min-h-[42px] px-3 flex items-center gap-1.5 text-xs text-[#b8a58a] hover:text-[#f3e6cf] whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      <div className="flex gap-1.5 py-3 overflow-x-auto shrink-0">
        {([
          { id: 'graphics', label: 'Graphics', icon: Sliders },
          { id: 'display', label: 'Display', icon: Shield },
          { id: 'audio', label: 'Audio', icon: Volume2 },
          { id: 'controls', label: 'Controls', icon: SettingsIcon },
          { id: 'gameplay', label: 'Gameplay', icon: BookOpen },
        ] as const).map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`min-h-[40px] px-4 py-2 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
              tab === id
                ? 'bg-[#d6a259] border-[#e6be7f] text-[#140f0a]'
                : 'bg-[#1a130e] border-[#382b1f] text-[#cfbda2] hover:bg-[#271d15]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto pr-1 max-w-3xl w-full mx-auto py-2 space-y-5">
        {tab === 'graphics' && (
          <>
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[#e5b669] tracking-wider">Graphics Preset</h3>
              <div className="grid grid-cols-4 gap-2">
                {(['low', 'medium', 'high', 'ultra'] as GraphicsPreset[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => applyPreset(p)}
                    className={`min-h-[44px] rounded border text-xs font-semibold capitalize transition-colors ${
                      settings.graphics === p
                        ? 'bg-[#d6a259] border-[#f0c784] text-[#140f0a]'
                        : 'bg-[#1a130e] border-[#3d2f22] text-[#d6c5ab] hover:bg-[#261c14]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </section>

            <SliderRow
              label="Resolution Scale"
              value={Math.round(settings.resolutionScale * 100)}
              min={60}
              max={100}
              suffix="%"
              onChange={(v) => onChange({ ...settings, resolutionScale: v / 100 })}
            />
            <SliderRow
              label="Draw Distance"
              value={settings.drawDistance}
              min={220}
              max={620}
              suffix="m"
              onChange={(v) => onChange({ ...settings, drawDistance: v })}
            />
            <ToggleRow
              label="Dynamic Shadows"
              desc="Real-time sun shadow maps on structures and characters"
              checked={settings.shadows}
              onChange={(v) => onChange({ ...settings, shadows: v })}
            />
            <ToggleRow
              label="Atmospheric Effects"
              desc="High-density sand particles and spice storm shimmer"
              checked={settings.effects}
              onChange={(v) => onChange({ ...settings, effects: v })}
            />
          </>
        )}

        {tab === 'display' && (
          <>
            <SliderRow
              label="Exposure Brightness"
              value={Math.round(settings.brightness * 100)}
              min={80}
              max={130}
              suffix="%"
              onChange={(v) => onChange({ ...settings, brightness: v / 100 })}
            />
            <ToggleRow
              label="Full-Screen Mode"
              desc="Expand game viewport to fill mobile landscape display"
              checked={settings.fullscreen}
              onChange={(v) => {
                onChange({ ...settings, fullscreen: v });
                try {
                  if (v && !document.fullscreenElement) {
                    void document.documentElement.requestFullscreen();
                  } else if (!v && document.fullscreenElement) {
                    void document.exitFullscreen();
                  }
                } catch {
                  // unsupported in restricted iframe
                }
              }}
            />
          </>
        )}

        {tab === 'audio' && (
          <>
            <SliderRow label="Master Volume" value={settings.masterVolume} min={0} max={100} suffix="%" onChange={(v) => onChange({ ...settings, masterVolume: v })} />
            <SliderRow label="Music & Desert Drone" value={settings.musicVolume} min={0} max={100} suffix="%" onChange={(v) => onChange({ ...settings, musicVolume: v })} />
            <SliderRow label="Sound Effects & Wind" value={settings.sfxVolume} min={0} max={100} suffix="%" onChange={(v) => onChange({ ...settings, sfxVolume: v })} />
            <SliderRow label="Dialogue Voice Tones" value={settings.dialogueVolume} min={0} max={100} suffix="%" onChange={(v) => onChange({ ...settings, dialogueVolume: v })} />
          </>
        )}

        {tab === 'controls' && (
          <>
            <SliderRow label="Touch Sensitivity" value={settings.touchSensitivity} min={20} max={100} suffix="%" onChange={(v) => onChange({ ...settings, touchSensitivity: v })} />
            <SliderRow label="Camera Look Sensitivity" value={settings.cameraSensitivity} min={20} max={100} suffix="%" onChange={(v) => onChange({ ...settings, cameraSensitivity: v })} />
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-[#e5b669] tracking-wider">Joystick Size</h3>
              <div className="grid grid-cols-3 gap-2">
                {(['small', 'medium', 'large'] as const).map((sz) => (
                  <button
                    key={sz}
                    onClick={() => onChange({ ...settings, joystickSize: sz })}
                    className={`min-h-[42px] rounded border text-xs font-medium capitalize ${
                      settings.joystickSize === sz
                        ? 'bg-[#d6a259] border-[#f0c784] text-[#140f0a]'
                        : 'bg-[#1a130e] border-[#3d2f22] text-[#d6c5ab]'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </section>
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-[#e5b669] tracking-wider">Button Layout</h3>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'standard', label: 'Standard' },
                  { id: 'compact', label: 'Compact' },
                  { id: 'left_handed', label: 'Left-Handed' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => onChange({ ...settings, buttonLayout: opt.id })}
                    className={`min-h-[42px] rounded border text-xs font-medium ${
                      settings.buttonLayout === opt.id
                        ? 'bg-[#d6a259] border-[#f0c784] text-[#140f0a]'
                        : 'bg-[#1a130e] border-[#3d2f22] text-[#d6c5ab]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {tab === 'gameplay' && (
          <>
            <section className="bg-[#1a130e] border border-[#4a3926] rounded p-3.5 space-y-1">
              <div className="text-xs font-semibold text-[#e5b669] tracking-wider">Game Mode: Story Mode Only</div>
              <p className="text-[11px] text-[#cbb89a]">
                Experience all 7 narrative chapters of Part 1 in Story Mode. Switch between First-Person (1P) and Third-Person (3P) view anytime using the HUD eye button or V key.
              </p>
            </section>
            <SliderRow
              label="Third-Person Camera Distance"
              value={Math.round(settings.cameraDistance)}
              min={7}
              max={15}
              suffix="m"
              onChange={(v) => onChange({ ...settings, cameraDistance: v })}
            />
            <ToggleRow
              label="Subtitles"
              desc="Show spoken lines during story scenes and nearby NPC dialogue"
              checked={settings.subtitles}
              onChange={(v) => onChange({ ...settings, subtitles: v })}
            />
          </>
        )}
      </div>

      <div className="border-t border-[#2e2318] pt-2.5 text-center text-xs text-[#a39076] shrink-0">
        All settings apply immediately and save automatically on this device.
      </div>
    </div>
  );
}

function SliderRow({ label, value, min, max, suffix, onChange }: { label: string; value: number; min: number; max: number; suffix: string; onChange: (v: number) => void }) {
  return (
    <div className="bg-[#18120d] border border-[#32261b] rounded p-3.5 space-y-2">
      <div className="flex items-center justify-between text-xs sm:text-sm">
        <span className="text-[#eadbc2] font-medium">{label}</span>
        <span className="font-mono tabular-nums text-[#e5b669]">{value}{suffix}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#d6a259] h-2 cursor-pointer"
      />
    </div>
  );
}

function ToggleRow({ label, desc, checked, onChange }: { label: string; desc: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="bg-[#18120d] border border-[#32261b] rounded p-3.5 flex items-center justify-between gap-4">
      <div>
        <div className="text-xs sm:text-sm font-medium text-[#eadbc2]">{label}</div>
        <div className="text-xs text-[#a8957a] mt-0.5">{desc}</div>
      </div>
      <button
        onClick={() => onChange(!checked)}
        aria-pressed={checked}
        className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${checked ? 'bg-[#d6a259]' : 'bg-[#36291e]'}`}
      >
        <div className={`w-5 h-5 rounded-full bg-[#140f0a] transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
      </button>
    </div>
  );
}

export function ExtrasScreen({
  unlockedAchievements,
  unlockedChapter,
  onBack,
}: {
  unlockedAchievements: string[];
  unlockedChapter: number;
  onBack: () => void;
}) {
  const [tab, setTab] = useState<'characters' | 'locations' | 'recap' | 'concepts' | 'achievements'>('characters');

  return (
    <div className="fixed inset-0 z-50 bg-[#120d09]/96 flex flex-col p-4 sm:p-6 overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#3a2d21] pb-3 shrink-0">
        <button onClick={onBack} className="min-h-[42px] px-3 flex items-center gap-2 text-xs sm:text-sm text-[#e5be82] font-medium whitespace-nowrap">
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <h2 className="font-display text-lg sm:text-xl tracking-[0.16em] text-[#f3e6cf]">Extras & Lore</h2>
        <span className="text-xs font-mono tabular-nums text-[#b8a386]">
          {unlockedAchievements.length}/{ACHIEVEMENTS.length} Awards
        </span>
      </div>

      <div className="flex gap-1.5 py-3 overflow-x-auto shrink-0">
        {([
          { id: 'characters', label: 'Characters', icon: Users },
          { id: 'locations', label: 'Locations', icon: MapPin },
          { id: 'recap', label: 'Story Recap', icon: BookOpen },
          { id: 'concepts', label: 'World Blueprints', icon: Shield },
          { id: 'achievements', label: 'Achievements', icon: Award },
        ] as const).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`min-h-[40px] px-4 py-2 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
              tab === t.id
                ? 'bg-[#d6a259] border-[#e6be7f] text-[#140f0a]'
                : 'bg-[#1a130e] border-[#382b1f] text-[#cfbda2] hover:bg-[#271d15]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 py-2 pr-1">
        {tab === 'characters' &&
          CHARACTERS.map((c) => (
            <div key={c.id} className="bg-[#19130e] border border-[#36291e] rounded p-4 flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded border border-[#594632] shrink-0" style={{ backgroundColor: c.primaryColor }}>
                  <div className="w-full h-2 mt-5" style={{ backgroundColor: c.accentColor }} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[#f3e6cf] truncate">{c.name}</h3>
                  <p className="text-xs text-[#c7a169] truncate">{c.title} · {c.faction}</p>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[#c6b59b]">{c.bio}</p>
            </div>
          ))}

        {tab === 'locations' &&
          LOCATIONS.map((loc) => (
            <div key={loc.id} className="bg-[#19130e] border border-[#36291e] rounded p-4 flex flex-col gap-1.5">
              <h3 className="text-sm font-semibold text-[#f3e6cf]">{loc.name}</h3>
              <p className="text-xs text-[#c7a169]">
                Unlocks Chapter {loc.unlockChapter} · Coordinates {loc.x}, {loc.z}
              </p>
              <p className="text-xs leading-relaxed text-[#c6b59b] mt-1">{loc.description}</p>
            </div>
          ))}

        {tab === 'recap' &&
          CHAPTERS.map((ch) => {
            const unlocked = ch.id <= unlockedChapter;
            return (
              <div key={ch.id} className="bg-[#19130e] border border-[#36291e] rounded p-4 flex flex-col gap-1.5">
                <h3 className="text-sm font-semibold text-[#f3e6cf]">{ch.title}</h3>
                <p className="text-xs text-[#c7a169]">{ch.subtitle} · {unlocked ? 'Unlocked' : 'Locked'}</p>
                <p className="text-xs leading-relaxed text-[#c6b59b] mt-1">{ch.summary}</p>
              </div>
            );
          })}

        {tab === 'concepts' && (
          <>
            <div className="bg-[#19130e] border border-[#36291e] rounded p-4 flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-[#f3e6cf]">Arrakeen Citadel Elevation</h3>
              <svg viewBox="0 0 280 120" className="w-full h-28 bg-[#120d09] rounded border border-[#2c2117]">
                <path d="M10 100 L270 100" stroke="#755a3b" strokeWidth="1" />
                <polygon points="90,100 106,40 174,40 190,100" fill="#2c2219" stroke="#d6a259" strokeWidth="1.2" />
                <polygon points="116,40 124,18 156,18 164,40" fill="#241b13" stroke="#d6a259" strokeWidth="1.2" />
                <rect x="44" y="64" width="22" height="36" fill="#211912" stroke="#8a6c48" strokeWidth="1" />
                <rect x="214" y="60" width="24" height="40" fill="#211912" stroke="#8a6c48" strokeWidth="1" />
              </svg>
              <p className="text-xs text-[#b7a388]">Original schematic of the brutalist battered walls built to deflect sandstorms.</p>
            </div>
            <div className="bg-[#19130e] border border-[#36291e] rounded p-4 flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-[#f3e6cf]">Atreides Ornithopter Frame</h3>
              <svg viewBox="0 0 280 120" className="w-full h-28 bg-[#120d09] rounded border border-[#2c2117]">
                <ellipse cx="140" cy="60" rx="22" ry="11" fill="#2a241d" stroke="#d6a259" strokeWidth="1.2" />
                <line x1="140" y1="60" x2="215" y2="60" stroke="#d6a259" strokeWidth="2" />
                <polygon points="215,50 228,60 215,70" fill="#2a241d" stroke="#d6a259" strokeWidth="1" />
                <line x1="130" y1="54" x2="62" y2="20" stroke="#e3b66f" strokeWidth="2.5" />
                <line x1="130" y1="66" x2="62" y2="100" stroke="#e3b66f" strokeWidth="2.5" />
                <line x1="148" y1="54" x2="100" y2="16" stroke="#a68149" strokeWidth="1.8" />
                <line x1="148" y1="66" x2="100" y2="104" stroke="#a68149" strokeWidth="1.8" />
              </svg>
              <p className="text-xs text-[#b7a388]">Four articulated dragonfly wings providing VTOL lift and rapid dune crossing.</p>
            </div>
            <div className="bg-[#19130e] border border-[#36291e] rounded p-4 flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-[#f3e6cf]">Shai-Hulud Maw Cross-Section</h3>
              <svg viewBox="0 0 280 120" className="w-full h-28 bg-[#120d09] rounded border border-[#2c2117]">
                <circle cx="140" cy="60" r="42" fill="#261b12" stroke="#d6a259" strokeWidth="2" />
                <circle cx="140" cy="60" r="30" fill="#140c07" stroke="#8f6737" strokeWidth="1" />
                {Array.from({ length: 16 }).map((_, i) => {
                  const a = (i / 16) * Math.PI * 2;
                  return (
                    <line
                      key={i}
                      x1={140 + Math.cos(a) * 34}
                      y1={60 + Math.sin(a) * 34}
                      x2={140 + Math.cos(a) * 20}
                      y2={60 + Math.sin(a) * 20}
                      stroke="#ebd7b4"
                      strokeWidth="1.6"
                    />
                  );
                })}
              </svg>
              <p className="text-xs text-[#b7a388]">Radial chitinous jaws modeled procedurally in 3D for deep-sand eruptions.</p>
            </div>
          </>
        )}

        {tab === 'achievements' &&
          ACHIEVEMENTS.map((a) => {
            const done = unlockedAchievements.includes(a.id);
            return (
              <div
                key={a.id}
                className={`border rounded p-4 flex items-start gap-3 ${
                  done ? 'bg-[#211a12] border-[#b58742]' : 'bg-[#17120e] border-[#2e241b] opacity-75'
                }`}
              >
                <Award className={`w-6 h-6 shrink-0 mt-0.5 ${done ? 'text-[#e8ba6b]' : 'text-[#615241]'}`} />
                <div>
                  <h3 className="text-sm font-semibold text-[#f3e6cf]">{a.title}</h3>
                  <p className="text-xs text-[#bda98c] mt-0.5">{a.description}</p>
                  <p className="text-xs mt-1.5 font-medium text-[#d6a259]">{done ? 'Unlocked' : 'Locked'}</p>
                </div>
              </div>
            );
          })}
      </div>
    </div>
  );
}

export function CreditsScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-[#120d09]/96 flex flex-col p-4 sm:p-6 overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#3a2d21] pb-3 shrink-0">
        <button onClick={onBack} className="min-h-[42px] px-3 flex items-center gap-2 text-xs sm:text-sm text-[#e5be82] font-medium">
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <h2 className="font-display text-lg sm:text-xl tracking-[0.16em] text-[#f3e6cf]">Credits</h2>
        <div className="w-16" />
      </div>

      <div className="flex-1 overflow-y-auto max-w-2xl w-full mx-auto py-6 space-y-6 text-center">
        {CREDITS_SECTIONS.map((s) => (
          <div key={s.heading} className="space-y-2 border-b border-[#2b2016] pb-5">
            <h3 className="text-xs font-semibold tracking-[0.2em] text-[#d6a259]">{s.heading}</h3>
            {s.lines.map((line, i) => (
              <p key={i} className="text-xs sm:text-sm text-[#dfd1ba] leading-relaxed">
                {line}
              </p>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SaveLoadModal({
  mode,
  saves,
  onSave,
  onLoad,
  onDelete,
  onClose,
}: {
  mode: 'save' | 'load';
  saves: SaveStore;
  onSave?: (slotId: string, label: string) => void;
  onLoad: (save: SaveSlotData) => void;
  onDelete: (slotId: string) => void;
  onClose: () => void;
}) {
  const slots: { id: string; label: string }[] = mode === 'load'
    ? [
        { id: 'auto', label: 'Autosave' },
        { id: 'slot1', label: 'Save Slot 1' },
        { id: 'slot2', label: 'Save Slot 2' },
        { id: 'slot3', label: 'Save Slot 3' },
      ]
    : [
        { id: 'slot1', label: 'Save Slot 1' },
        { id: 'slot2', label: 'Save Slot 2' },
        { id: 'slot3', label: 'Save Slot 3' },
      ];

  return (
    <div className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center safe-pad overflow-y-auto">
      <div className="bg-[#18120d] border border-[#59442e] rounded-lg max-w-lg w-full max-h-[92dvh] overflow-y-auto p-4 sm:p-6 flex flex-col gap-3 shadow-2xl my-auto">
        <div className="flex items-center justify-between border-b border-[#33271c] pb-3">
          <h2 className="font-display text-lg tracking-[0.14em] text-[#f3e6cf]">
            {mode === 'save' ? 'Save Game' : 'Load Game'}
          </h2>
          <button onClick={onClose} className="min-h-[38px] px-3 text-xs text-[#cbb89a] hover:text-white">
            Close
          </button>
        </div>

        <div className="space-y-2.5">
          {slots.map((slot) => {
            const existing = saves[slot.id];
            return (
              <div
                key={slot.id}
                className="bg-[#120d09] border border-[#32261b] rounded p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#f2e4cc]">{slot.label}</div>
                  {existing ? (
                    <div className="text-xs text-[#b5a184] truncate mt-0.5 font-mono tabular-nums">
                      Ch. {existing.chapter} · {existing.spice} spice · {formatPlaytime(existing.playtimeSeconds)} · {formatDate(existing.timestamp)}
                    </div>
                  ) : (
                    <div className="text-xs text-[#6f604e] mt-0.5">Empty slot</div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {mode === 'save' && onSave && (
                    <button
                      onClick={() => onSave(slot.id, slot.label)}
                      className="min-h-[40px] px-3.5 bg-[#d6a259] hover:bg-[#e5b873] text-[#140f0a] text-xs font-semibold rounded flex items-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save
                    </button>
                  )}
                  {mode === 'load' && existing && (
                    <button
                      onClick={() => onLoad(existing)}
                      className="min-h-[40px] px-3.5 bg-[#d6a259] hover:bg-[#e5b873] text-[#140f0a] text-xs font-semibold rounded"
                    >
                      Load
                    </button>
                  )}
                  {existing && (
                    <button
                      onClick={() => onDelete(slot.id)}
                      aria-label={`Delete ${slot.label}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center bg-[#241913] hover:bg-[#47241a] text-[#c78b73] rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function EndingScreen({
  spice,
  playtimeSeconds,
  collectiblesFound,
  onReturnMenu,
  onKeepExploring,
}: {
  spice: number;
  playtimeSeconds: number;
  collectiblesFound: number;
  onReturnMenu: () => void;
  onKeepExploring: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-between safe-pad overflow-y-auto bg-gradient-to-t from-black/88 via-black/35 to-black/60">
      <div className="text-center mt-1 shrink-0">
        <p className="text-[11px] tracking-[0.26em] text-[#e5be82]">Part One Complete</p>
        <h2 className="font-display text-2xl sm:text-5xl tracking-[0.18em] text-[#f8eedb] mt-1">
          A New Beginning
        </h2>
      </div>

      <div className="max-w-lg mx-auto text-center space-y-2.5 py-2 my-auto">
        <p className="text-xs sm:text-base leading-relaxed text-[#ede0c9]">
          Paul Atreides and Lady Jessica stand beneath the evening stars with Stilgar and Chani. House Atreides has fallen — yet among the Fremen, a different path across Arrakis begins.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-mono tabular-nums text-[#e5be82]">
          <span>Spice: {spice}</span>
          <span>Caches: {collectiblesFound}</span>
          <span>Time: {formatPlaytime(playtimeSeconds)}</span>
        </div>
        <p className="text-[11px] text-[#cbb89a]">
          To be continued in Part II: The Rise of Muad’Dib
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5 pb-1 shrink-0">
        <button
          onClick={onKeepExploring}
          className="min-h-[42px] px-5 bg-[#241c15] hover:bg-[#33271d] border border-[#6e553b] text-[#f3e6cf] text-xs sm:text-sm font-medium rounded"
        >
          Replay Story
        </button>
        <button
          onClick={onReturnMenu}
          className="min-h-[42px] px-5 bg-[#d6a259] hover:bg-[#e5b873] text-[#140f0a] text-xs sm:text-sm font-semibold rounded"
        >
          Return to Main Menu
        </button>
      </div>
    </div>
  );
}
