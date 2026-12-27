import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  Hand,
  Map as MapIcon,
  Pause,
  Plane,
  RotateCcw,
  RotateCw,
  Shield,
  Swords,
  Wind,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CHARACTERS, DIALOGUES, LOCATIONS, SIDE_QUESTS } from '../game/data';
import { WORLD_RADIUS } from '../game/terrain';
import type { ControlInputState, DialogueNode, GameSettings, HudSnapshot } from '../game/types';

export function GameHud({
  hud,
  settings,
  onInput,
  onLookDelta,
  onAttack,
  onDodge,
  onJump,
  onCrouch,
  onInteract,
  onToggleThopter,
  onToggleCockpit,
  onPause,
  onOpenMap,
  onRetry,
}: {
  hud: HudSnapshot;
  settings: GameSettings;
  onInput: (partial: Partial<ControlInputState>) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onAttack: () => void;
  onDodge: () => void;
  onJump: () => void;
  onCrouch: () => void;
  onInteract: () => void;
  onToggleThopter: () => void;
  onToggleCockpit: () => void;
  onPause: () => void;
  onOpenMap: () => void;
  onRetry: () => void;
}) {
  const joySizePx = settings.joystickSize === 'small' ? 98 : settings.joystickSize === 'large' ? 132 : 114;
  const knobSizePx = Math.round(joySizePx * 0.4);
  const leftHanded = settings.buttonLayout === 'left_handed';
  const compact = settings.buttonLayout === 'compact';

  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<[number, number]>([0, 0]);

  const lookPointerId = useRef<number | null>(null);
  const lastLook = useRef<[number, number]>([0, 0]);

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    joyPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    joyPointerId.current = null;
    setKnobOffset([0, 0]);
    onInput({ moveX: 0, moveY: 0 });
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobOffset([dx, dy]);
    const sens = 0.75 + (settings.touchSensitivity / 100) * 0.45;
    const nx = Math.max(-1, Math.min(1, (dx / maxR) * sens));
    const ny = Math.max(-1, Math.min(1, (-dy / maxR) * sens));
    onInput({ moveX: nx, moveY: ny });
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    lookPointerId.current = e.pointerId;
    lastLook.current = [e.clientX, e.clientY];
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lastLook.current[0];
    const dy = e.clientY - lastLook.current[1];
    lastLook.current = [e.clientX, e.clientY];
    onLookDelta(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current === e.pointerId) {
      lookPointerId.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const btnSize = compact ? 'w-11 h-11' : 'w-12 h-12';
  const primarySize = compact ? 'w-14 h-14' : 'w-16 h-16';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Full-viewport camera look drag surface (look left/right & up/down) */}
      <div
        className="absolute inset-0 pointer-events-auto touch-none"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
      />

      {/* Subtle First-Person center reticle */}
      {hud.firstPerson && !hud.isThopter && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#f6e6cb]/80 border border-[#1a130d]/70 pointer-events-none" />
      )}

      {/* Cockpit canopy framing overlay */}
      {hud.isThopter && hud.cockpitView && (
        <svg viewBox="0 0 1200 600" className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none">
          <path d="M0,0 L1200,0 L1200,600 L0,600 Z M90,90 L380,45 L820,45 L1110,90 L1145,445 L880,475 L320,475 L55,445 Z" fill="rgba(14,12,10,0.72)" fillRule="evenodd" />
          <line x1="380" y1="45" x2="320" y2="475" stroke="#2c2620" strokeWidth="6" />
          <line x1="820" y1="45" x2="880" y2="475" stroke="#2c2620" strokeWidth="6" />
          <rect x="440" y="495" width="320" height="44" rx="4" fill="rgba(18,14,10,0.88)" stroke="#d6a259" strokeWidth="1.2" />
          <text x="600" y="523" textAnchor="middle" fill="#e5be82" fontSize="16" fontFamily="monospace">
            ALT {hud.altitude}m   SPD {hud.speed}   {hud.zoneName.toUpperCase()}
          </text>
        </svg>
      )}

      {/* Damage screen flash */}
      {hud.damageFlash > 0.02 && (
        <div
          className="absolute inset-0 pointer-events-none bg-red-900/35"
          style={{ opacity: hud.damageFlash }}
        />
      )}

      {/* World-space objective waypoint pin */}
      {hud.objectiveOnScreen && (
        <div
          className="absolute -translate-x-1/2 -translate-y-full pointer-events-none flex flex-col items-center"
          style={{ left: `${hud.objectiveScreenX}%`, top: `${hud.objectiveScreenY}%` }}
        >
          <span className="px-2 py-0.5 text-[10px] font-mono tabular-nums bg-[#140f0a]/88 border border-[#d6a259]/70 text-[#f3d49c] rounded whitespace-nowrap">
            {hud.objectiveDistance}m
          </span>
          <div className="w-2.5 h-2.5 rotate-45 bg-[#d6a259] border border-[#140f0a] mt-0.5" />
        </div>
      )}

      {/* World-space enemy health bars */}
      {hud.enemyMarkers.map(
        (em) =>
          em.visible &&
          !em.isBoss && (
            <div
              key={em.id}
              className="absolute -translate-x-1/2 -translate-y-full pointer-events-none flex flex-col items-center gap-0.5"
              style={{ left: `${em.screenX}%`, top: `${em.screenY}%` }}
            >
              <span className="text-[10px] font-medium text-[#f5d2be] drop-shadow">{em.name}</span>
              <div className="w-16 h-1.5 bg-[#1b120c] border border-[#593326] rounded overflow-hidden">
                <div className="h-full bg-[#d45333]" style={{ width: `${(em.hp / em.maxHp) * 100}%` }} />
              </div>
            </div>
          ),
      )}

      {/* TOP COMPACT BAR */}
      <div className="absolute safe-inset-top safe-inset-left safe-inset-right flex items-start justify-between gap-2 pointer-events-none">
        {/* Left: Health / Water / Spice + Objective */}
        <div className="flex flex-col gap-1 max-w-[58vw] sm:max-w-xs min-w-0">
          <div className="flex items-center gap-2 bg-[#14100c]/88 border border-[#3e3123] px-2.5 py-1 rounded">
            <div className="flex flex-col gap-0.5 w-16 sm:w-20">
              <div className="flex justify-between text-[10px] font-mono tabular-nums text-[#ecdcc2]">
                <span>HP</span>
                <span>{hud.health}%</span>
              </div>
              <div className="h-1.5 bg-[#2a2017] rounded overflow-hidden">
                <div className="h-full bg-[#5da87a]" style={{ width: `${(hud.health / hud.maxHealth) * 100}%` }} />
              </div>
            </div>
            <div className="flex flex-col gap-1 w-16">
              <div className="flex justify-between text-[10px] font-mono tabular-nums text-[#a8daf0]">
                <span>H2O</span>
                <span>{hud.water}%</span>
              </div>
              <div className="h-1.5 bg-[#1c262b] rounded overflow-hidden">
                <div className="h-full bg-[#4ab8de]" style={{ width: `${hud.water}%` }} />
              </div>
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#e6b35c] pl-1 border-l border-[#3b2e21]">
              {hud.spice} SP
            </div>
          </div>

          <div className="bg-[#14100c]/84 border border-[#3e3123] px-3 py-1.5 rounded">
            <div className="flex items-center justify-between gap-2 text-[10px] text-[#d6a259]">
              <span className="truncate">Story · {hud.chapterTitle}</span>
              <span className="font-mono tabular-nums shrink-0">{hud.objectiveDistance}m</span>
            </div>
            <p className="text-xs text-[#f0e3cd] leading-snug mt-0.5 line-clamp-2">{hud.objectiveLabel}</p>
          </div>
        </div>

        {/* Center: Compass / Boss Bar / Warning */}
        <div className="hidden sm:flex flex-col items-center gap-1.5 min-w-[200px]">
          <div className="bg-[#14100c]/84 border border-[#3e3123] px-4 py-1 rounded flex items-center gap-2 text-[11px] text-[#e8d9be]">
            <Compass className="w-3.5 h-3.5 text-[#d6a259]" style={{ transform: `rotate(${(hud.objectiveBearing * 180) / Math.PI}deg)` }} />
            <span className="truncate max-w-[140px]">{hud.zoneName}</span>
            {hud.stormIntensity > 0.45 && (
              <span className="flex items-center gap-1 text-[#f09e54]">
                <Wind className="w-3 h-3" />
                Storm
              </span>
            )}
          </div>

          {hud.boss && (
            <div className="w-64 bg-[#14100c]/92 border border-[#8f3f29] px-3 py-1.5 rounded">
              <div className="flex justify-between text-[11px] text-[#f5d0bf] mb-1">
                <span>{hud.boss.name}</span>
                <span className="font-mono tabular-nums">{hud.boss.hp}/{hud.boss.maxHp}</span>
              </div>
              <div className="h-2 bg-[#2b1812] rounded overflow-hidden">
                <div className="h-full bg-[#d45333]" style={{ width: `${(hud.boss.hp / hud.boss.maxHp) * 100}%` }} />
              </div>
            </div>
          )}

          {hud.wormThreat > 25 && (
            <div className="bg-[#29170c]/92 border border-[#d47a32] px-3 py-1 rounded text-[11px] font-medium text-[#ffcb8a]">
              {hud.wormBreaching ? 'SHAI-HULUD BREACHING — Reach Rock!' : `Tremor Alert ${hud.wormThreat}%`}
            </div>
          )}
        </div>

        {/* Right: Map & Pause buttons */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            onClick={onOpenMap}
            aria-label="Open Map"
            className="min-h-[42px] min-w-[42px] px-3 bg-[#14100c]/90 hover:bg-[#261d15] border border-[#4a3a29] rounded text-[#e8d9be] flex items-center gap-1.5 text-xs font-medium"
          >
            <MapIcon className="w-4 h-4 text-[#d6a259]" />
            <span className="hidden md:inline">Map</span>
          </button>
          <button
            onClick={onPause}
            aria-label="Pause Game"
            className="min-h-[42px] min-w-[42px] bg-[#14100c]/90 hover:bg-[#261d15] border border-[#4a3a29] rounded text-[#e8d9be] flex items-center justify-center"
          >
            <Pause className="w-4 h-4 text-[#d6a259]" />
          </button>
        </div>
      </div>

      {/* Transient notification */}
      {hud.notification && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-[#17120c]/92 border border-[#806139] px-4 py-1.5 rounded text-xs font-medium text-[#f5e4c6] pointer-events-none whitespace-nowrap max-w-[90vw] truncate">
          {hud.notification}
        </div>
      )}

      {/* Dramatic non-blocking widescreen letterbox bars during duel clashes & finishers */}
      {hud.cinematicActive && !hud.chapterCard && (
        <>
          <div className="absolute top-0 left-0 right-0 h-[10dvh] bg-black/88 pointer-events-none transition-opacity duration-200" />
          <div className="absolute bottom-0 left-0 right-0 h-[10dvh] bg-black/88 pointer-events-none flex items-center justify-center">
            {hud.cinematicCaption && (
              <span className="font-display text-xs sm:text-sm tracking-[0.28em] text-[#f0be6e]">
                {hud.cinematicCaption}
              </span>
            )}
          </div>
        </>
      )}

      {/* Combo Chain Indicator during melee duels */}
      {hud.inCombat && (hud.comboStep ?? 0) > 0 && !hud.isThopter && (
        <div className="absolute top-1/2 right-4 -translate-y-1/2 pointer-events-none text-right">
          <div className="text-[10px] tracking-[0.2em] text-[#d6a259]">DUEL CHAIN</div>
          <div className="font-display text-xl text-[#f7e7c8]">{hud.comboStep} / 3</div>
        </div>
      )}

      {/* Chapter title intro banner */}
      {hud.chapterCard && (
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 text-center pointer-events-none px-6 py-4 bg-[#120d09]/82 border border-[#b58742]/60 rounded max-w-md w-[88vw]">
          <p className="text-[11px] tracking-[0.22em] text-[#d6a259]">{hud.chapterCard.subtitle}</p>
          <h3 className="font-display text-xl sm:text-2xl tracking-[0.12em] text-[#f7ecd8] mt-1">{hud.chapterCard.title}</h3>
          <p className="text-xs italic text-[#cbb89a] mt-2">{hud.chapterCard.quote}</p>
        </div>
      )}

      {/* Subtitle bar */}
      {hud.subtitleText && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 max-w-xl w-[88vw] bg-[#120d09]/90 border border-[#3d3022] px-4 py-2 rounded text-center text-xs sm:text-sm text-[#f3e6cf] pointer-events-none">
          {hud.subtitleText}
        </div>
      )}

      {/* Contextual Interact button centered above bottom controls */}
      {hud.nearbyInteractLabel && !hud.isThopter && (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            onClick={onInteract}
            className="min-h-[44px] px-5 bg-[#d6a259] hover:bg-[#e5b873] text-[#140f0a] text-xs font-semibold rounded shadow-lg flex items-center gap-2 whitespace-nowrap"
          >
            <Hand className="w-4 h-4" />
            {hud.nearbyInteractLabel}
          </button>
        </div>
      )}

      {/* BOTTOM TOUCH CONTROLS */}
      <div
        className={`absolute safe-inset-bottom safe-inset-left safe-inset-right flex items-end justify-between gap-2 pointer-events-none ${
          leftHanded ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        {/* Virtual Movement Joystick */}
        <div
          ref={joyRef}
          onPointerDown={handleJoyDown}
          onPointerMove={handleJoyMove}
          onPointerUp={handleJoyUp}
          onPointerCancel={handleJoyUp}
          className="pointer-events-auto touch-none rounded-full bg-[#14100c]/62 border border-[#70573a]/70 flex items-center justify-center relative shrink-0"
          style={{ width: joySizePx, height: joySizePx }}
        >
          <div
            className="rounded-full bg-[#d6a259]/85 border border-[#f5d59c] shadow-md pointer-events-none"
            style={{
              width: knobSizePx,
              height: knobSizePx,
              transform: `translate(${knobOffset[0]}px, ${knobOffset[1]}px)`,
            }}
          />
          <span className="absolute -top-5 text-[10px] text-[#cbb89a] pointer-events-none">
            {hud.isThopter ? 'Steer' : 'Move'}
          </span>
        </div>

        {/* Action Cluster */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          {/* Secondary utility row: Look Left/Right, POV toggle (1P/3P or Cockpit), and Thopter */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              onPointerDown={() => onInput({ turnLook: -1 })}
              onPointerUp={() => onInput({ turnLook: 0 })}
              onPointerCancel={() => onInput({ turnLook: 0 })}
              onPointerLeave={() => onInput({ turnLook: 0 })}
              aria-label="Look Left"
              className="w-10 h-10 rounded-full bg-[#14100c]/88 border border-[#4f3f2d] text-[#e8d9be] flex items-center justify-center active:bg-[#d6a259] active:text-[#140f0a]"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onPointerDown={() => onInput({ turnLook: 1 })}
              onPointerUp={() => onInput({ turnLook: 0 })}
              onPointerCancel={() => onInput({ turnLook: 0 })}
              onPointerLeave={() => onInput({ turnLook: 0 })}
              aria-label="Look Right"
              className="w-10 h-10 rounded-full bg-[#14100c]/88 border border-[#4f3f2d] text-[#e8d9be] flex items-center justify-center active:bg-[#d6a259] active:text-[#140f0a]"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            <button
              onClick={onToggleCockpit}
              className={`min-h-[40px] px-3 rounded-full border text-[11px] font-semibold flex items-center gap-1 ${
                (hud.isThopter ? hud.cockpitView : hud.firstPerson)
                  ? 'bg-[#d6a259] border-[#f3d49c] text-[#140f0a]'
                  : 'bg-[#14100c]/88 border-[#4f3f2d] text-[#e8d9be]'
              }`}
              aria-label="Toggle First-Person POV"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{hud.isThopter ? (hud.cockpitView ? 'Cockpit' : '3P Fly') : hud.firstPerson ? '1P' : '3P'}</span>
            </button>

            {hud.isThopter && (
              <>
                <button
                  onPointerDown={() => onInput({ ascend: -1 })}
                  onPointerUp={() => onInput({ ascend: 0 })}
                  onPointerCancel={() => onInput({ ascend: 0 })}
                  className={`${btnSize} rounded-full bg-[#14100c]/88 border border-[#4f3f2d] text-[#e8d9be] flex items-center justify-center active:bg-[#2c2218]`}
                  aria-label="Descend"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
                <button
                  onPointerDown={() => onInput({ ascend: 1 })}
                  onPointerUp={() => onInput({ ascend: 0 })}
                  onPointerCancel={() => onInput({ ascend: 0 })}
                  className={`${btnSize} rounded-full bg-[#14100c]/88 border border-[#4f3f2d] text-[#e8d9be] flex items-center justify-center active:bg-[#2c2218]`}
                  aria-label="Ascend"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              </>
            )}

            <button
              onClick={onToggleThopter}
              className={`min-h-[40px] px-3 rounded-full border text-[11px] font-semibold flex items-center gap-1.5 ${
                hud.isThopter
                  ? 'bg-[#4ab8de] border-[#96def5] text-[#0c1a20]'
                  : 'bg-[#14100c]/88 border-[#5a4630] text-[#ebd9bc]'
              }`}
            >
              <Plane className="w-3.5 h-3.5" />
              {hud.isThopter ? 'Exit' : 'Thopter'}
            </button>
          </div>

          {/* Primary combat & movement buttons */}
          {!hud.isThopter ? (
            <div className="flex flex-wrap justify-end items-center gap-1.5 sm:gap-2 max-w-[calc(100vw-130px)]">
              <button
                onClick={onCrouch}
                className={`${btnSize} rounded-full border text-[10px] font-semibold flex items-center justify-center ${
                  hud.isCrouching
                    ? 'bg-[#d6a259] border-[#f3d49c] text-[#140f0a]'
                    : 'bg-[#14100c]/88 border-[#4f3f2d] text-[#e2d2b8]'
                }`}
              >
                Low
              </button>
              <button
                onPointerDown={() => onInput({ sprint: true })}
                onPointerUp={() => onInput({ sprint: false })}
                onPointerCancel={() => onInput({ sprint: false })}
                className={`${btnSize} rounded-full bg-[#14100c]/88 border border-[#4f3f2d] text-[#e2d2b8] text-[10px] font-semibold flex items-center justify-center active:bg-[#d6a259] active:text-[#140f0a]`}
              >
                Run
              </button>
              <button
                onClick={onJump}
                className={`${btnSize} rounded-full bg-[#14100c]/88 border border-[#4f3f2d] text-[#e2d2b8] text-[10px] font-semibold flex items-center justify-center active:bg-[#2c2218]`}
              >
                Jump
              </button>
              <button
                onClick={onDodge}
                className={`${btnSize} rounded-full bg-[#14100c]/88 border border-[#4f3f2d] text-[#e2d2b8] text-[10px] font-semibold flex items-center justify-center active:bg-[#2c2218]`}
              >
                Dodge
              </button>
              <button
                onPointerDown={() => onInput({ block: true })}
                onPointerUp={() => onInput({ block: false })}
                onPointerCancel={() => onInput({ block: false })}
                aria-label="Block"
                className={`${btnSize} rounded-full border flex items-center justify-center ${
                  hud.isBlocking
                    ? 'bg-[#4ab8de] border-[#a5e3f7] text-[#0c1a20]'
                    : 'bg-[#14100c]/88 border-[#5a4630] text-[#b4e0f2]'
                }`}
              >
                <Shield className="w-5 h-5" />
              </button>
              <button
                onClick={onAttack}
                aria-label="Attack"
                className={`${primarySize} rounded-full bg-[#d6a259] hover:bg-[#e5b873] active:scale-95 border border-[#f5d59c] text-[#140f0a] flex items-center justify-center shadow-lg`}
              >
                <Swords className="w-6 h-6" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onPointerDown={() => onInput({ sprint: true })}
                onPointerUp={() => onInput({ sprint: false })}
                onPointerCancel={() => onInput({ sprint: false })}
                className="min-h-[48px] px-5 rounded-full bg-[#d6a259] text-[#140f0a] text-xs font-semibold active:scale-95"
              >
                Boost
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Defeat overlay */}
      {hud.isDead && (
        <div className="absolute inset-0 z-40 bg-black/80 flex items-center justify-center p-5 pointer-events-auto">
          <div className="bg-[#18120d] border border-[#8f3f29] rounded-lg max-w-sm w-full p-6 text-center space-y-4">
            <h3 className="font-display text-2xl tracking-[0.14em] text-[#f2ccb8]">Fallen on Arrakis</h3>
            <p className="text-xs text-[#cbb89a]">Retry from the beginning of the current chapter.</p>
            <button
              onClick={onRetry}
              className="w-full min-h-[46px] bg-[#d6a259] hover:bg-[#e5b873] text-[#140f0a] font-semibold text-sm rounded"
            >
              Restart Chapter
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function DialogueOverlay({
  dialogueId,
  npcId,
  onComplete,
}: {
  dialogueId: string;
  npcId: string;
  onComplete: (npcId: string, trustChanges: { npcId: string; amount: number }[], rewardSpice: number, rewardWater: number) => void;
}) {
  const seq = DIALOGUES[dialogueId];
  const [nodeId, setNodeId] = useState<string>(seq?.startNodeId ?? 'n1');
  const trustAccum = useRef<{ npcId: string; amount: number }[]>([]);
  const spiceAccum = useRef(0);
  const waterAccum = useRef(0);

  if (!seq) return null;
  const node: DialogueNode | undefined = seq.nodes[nodeId];
  if (!node) return null;

  const choose = (choiceIndex: number) => {
    const ch = node.choices?.[choiceIndex];
    if (!ch) return;
    if (ch.trustDelta) trustAccum.current.push(ch.trustDelta);
    if (ch.rewardSpice) spiceAccum.current += ch.rewardSpice;
    if (ch.rewardWater) waterAccum.current += ch.rewardWater;
    if (ch.nextNodeId && seq.nodes[ch.nextNodeId]) {
      setNodeId(ch.nextNodeId);
    } else {
      onComplete(npcId, trustAccum.current, spiceAccum.current, waterAccum.current);
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 p-4 sm:p-6 bg-gradient-to-t from-black/95 via-[#120d09]/92 to-transparent">
      <div className="max-w-2xl mx-auto bg-[#18120d] border border-[#b58742]/55 rounded-lg p-5 space-y-4 shadow-2xl">
        <div>
          <div className="text-xs font-semibold tracking-[0.12em] text-[#d6a259]">{node.speaker}</div>
          <div className="text-[11px] text-[#a39076]">{node.role}</div>
        </div>
        <p className="text-sm sm:text-base leading-relaxed text-[#f3e6cf]">{node.text}</p>

        {node.choices && node.choices.length > 0 ? (
          <div className="flex flex-col gap-2">
            {node.choices.map((ch, idx) => (
              <button
                key={idx}
                onClick={() => choose(idx)}
                className="min-h-[44px] px-4 py-2.5 text-left text-xs sm:text-sm bg-[#241b13] hover:bg-[#33261a] border border-[#59442e] hover:border-[#d6a259] rounded text-[#f0e2c8] transition-colors"
              >
                {ch.label}
              </button>
            ))}
          </div>
        ) : (
          <button
            onClick={() => onComplete(npcId, trustAccum.current, spiceAccum.current, waterAccum.current)}
            className="min-h-[44px] px-6 bg-[#d6a259] hover:bg-[#e5b873] text-[#140f0a] text-xs sm:text-sm font-semibold rounded"
          >
            Continue
          </button>
        )}
      </div>
    </div>
  );
}

export function InteractiveMapModal({
  hud,
  unlockedChapter,
  onFastTravel,
  onClose,
}: {
  hud: HudSnapshot;
  unlockedChapter: number;
  onFastTravel: (x: number, z: number, label: string) => void;
  onClose: () => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [pan, setPan] = useState<[number, number]>([0, 0]);
  const [selectedLocId, setSelectedLocId] = useState<string>(LOCATIONS[0].id);
  const dragStart = useRef<[number, number] | null>(null);

  const selectedLoc = LOCATIONS.find((l) => l.id === selectedLocId) ?? LOCATIONS[0];
  const mapScale = 180 / WORLD_RADIUS;
  const worldToSvg = (wx: number, wz: number): [number, number] => [200 + wx * mapScale, 200 + wz * mapScale];
  const [px, py] = worldToSvg(hud.playerX, hud.playerZ);

  return (
    <div className="fixed inset-0 z-50 bg-black/88 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-[#16110d] border border-[#59442e] rounded-lg max-w-4xl w-full h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#33271c]">
          <div>
            <h2 className="font-display text-base sm:text-lg tracking-[0.14em] text-[#f3e6cf]">Arrakis Tactical Map</h2>
            <p className="text-[11px] text-[#b5a184]">Expanded desert ({WORLD_RADIUS * 2}m across) · Drag to pan · Zoom and rotate</p>
          </div>
          <button onClick={onClose} className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#d9c7ab] hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          <div
            className="flex-1 relative bg-[#21170e] overflow-hidden cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              dragStart.current = [e.clientX - pan[0], e.clientY - pan[1]];
            }}
            onPointerMove={(e) => {
              if (!dragStart.current) return;
              setPan([e.clientX - dragStart.current[0], e.clientY - dragStart.current[1]]);
            }}
            onPointerUp={() => {
              dragStart.current = null;
            }}
            onPointerCancel={() => {
              dragStart.current = null;
            }}
          >
            <svg
              viewBox="0 0 400 400"
              className="w-full h-full"
              style={{
                transform: `translate(${pan[0]}px, ${pan[1]}px) scale(${zoom}) rotate(${rotation}deg)`,
                transition: dragStart.current ? 'none' : 'transform 120ms ease-out',
              }}
            >
              <circle cx="200" cy="200" r="184" fill="#3a2819" stroke="#856540" strokeWidth="2" />
              <circle cx="200" cy="200" r="126" fill="none" stroke="#5c422a" strokeWidth="1" strokeDasharray="4 4" />
              <ellipse cx="247" cy="160" rx="34" ry="28" fill="#6b4423" opacity="0.7" />
              <ellipse cx="140" cy="180" rx="30" ry="36" fill="#2d231c" opacity="0.8" />
              <ellipse cx="143" cy="128" rx="26" ry="20" fill="#24201c" opacity="0.85" />
              <ellipse cx="260" cy="230" rx="24" ry="20" fill="#2e241f" opacity="0.85" />
              <circle cx="200" cy="203" r="24" fill="#4f3e2c" stroke="#c49a5c" strokeWidth="1.2" />

              {/* Side quest caches */}
              {SIDE_QUESTS.filter((sq) => hud.activeCollectibleIds.includes(sq.id)).map((sq) => {
                const [cx, cy] = worldToSvg(sq.x, sq.z);
                return (
                  <rect
                    key={sq.id}
                    x={cx - 3.5}
                    y={cy - 3.5}
                    width="7"
                    height="7"
                    fill={sq.kind === 'water_cache' ? '#4db8dc' : '#ea9b3a'}
                  />
                );
              })}

              {/* Named NPCs */}
              {CHARACTERS.filter((c) => c.defaultPos).map((c) => {
                const [nx, ny] = worldToSvg(c.defaultPos![0], c.defaultPos![1]);
                return <circle key={c.id} cx={nx} cy={ny} r="3" fill={c.role === 'enemy' ? '#de5738' : '#73c7e3'} />;
              })}

              {/* Major Locations */}
              {LOCATIONS.map((loc) => {
                const [lx, ly] = worldToSvg(loc.x, loc.z);
                const selected = loc.id === selectedLocId;
                return (
                  <g
                    key={loc.id}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedLocId(loc.id);
                    }}
                  >
                    <circle cx={lx} cy={ly} r={selected ? 9 : 6.5} fill={selected ? '#d6a259' : '#261b12'} stroke="#e6bc7a" strokeWidth="1.5" />
                    <text x={lx} y={ly - 11} textAnchor="middle" fill="#f3e6cf" fontSize="9.5" fontWeight="600">
                      {loc.name.split(' ')[0]}
                    </text>
                  </g>
                );
              })}

              {/* Player arrow */}
              <g transform={`translate(${px}, ${py}) rotate(${(-hud.playerYaw * 180) / Math.PI})`}>
                <polygon points="0,-9 6,7 0,3 -6,7" fill="#5ce1ff" stroke="#0c1d24" strokeWidth="1.2" />
              </g>
            </svg>

            <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
              <button onClick={() => setZoom((z) => Math.min(2.2, z + 0.25))} className="min-h-[38px] min-w-[38px] bg-[#14100c]/90 border border-[#4a3a29] rounded flex items-center justify-center text-[#f0e2c8]">
                <ZoomIn className="w-4 h-4" />
              </button>
              <button onClick={() => setZoom((z) => Math.max(0.8, z - 0.25))} className="min-h-[38px] min-w-[38px] bg-[#14100c]/90 border border-[#4a3a29] rounded flex items-center justify-center text-[#f0e2c8]">
                <ZoomOut className="w-4 h-4" />
              </button>
              <button onClick={() => setRotation((r) => r - 25)} className="min-h-[38px] min-w-[38px] bg-[#14100c]/90 border border-[#4a3a29] rounded flex items-center justify-center text-[#f0e2c8]">
                <RotateCcw className="w-4 h-4" />
              </button>
              <button onClick={() => setRotation((r) => r + 25)} className="min-h-[38px] min-w-[38px] bg-[#14100c]/90 border border-[#4a3a29] rounded flex items-center justify-center text-[#f0e2c8]">
                <RotateCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="w-full md:w-72 border-t md:border-t-0 md:border-l border-[#33271c] p-4 flex flex-col justify-between gap-4 bg-[#140f0b]">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#f3e6cf]">{selectedLoc.name}</h3>
              <p className="text-xs text-[#d6a259]">
                Unlocks Chapter {selectedLoc.unlockChapter} · {selectedLoc.unlockChapter <= unlockedChapter ? 'Fast Travel Available' : 'Reach in Story'}
              </p>
              <p className="text-xs leading-relaxed text-[#c6b59b]">{selectedLoc.description}</p>
              <div className="pt-3 text-[11px] text-[#a39076] space-y-1">
                <div>Blue Arrow: Your Position ({Math.round(hud.playerX)}, {Math.round(hud.playerZ)})</div>
                <div>Gold Squares: Spice Caches · Cyan Squares: Water</div>
                <div>Blue Dots: Allies / NPCs · Red Dots: Hostiles</div>
              </div>
            </div>

            <button
              disabled={selectedLoc.unlockChapter > unlockedChapter}
              onClick={() => {
                onFastTravel(selectedLoc.x, selectedLoc.z, selectedLoc.name);
                onClose();
              }}
              className={`min-h-[44px] w-full rounded text-xs font-semibold transition-colors ${
                selectedLoc.unlockChapter <= unlockedChapter
                  ? 'bg-[#d6a259] hover:bg-[#e5b873] text-[#140f0a]'
                  : 'bg-[#261d15] text-[#6d5f4e] cursor-not-allowed'
              }`}
            >
              {selectedLoc.unlockChapter <= unlockedChapter ? 'Fast Travel Here' : 'Locked by Story Progress'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PauseModal({
  onResume,
  onSave,
  onLoad,
  onSettings,
  onRestart,
  onMainMenu,
}: {
  onResume: () => void;
  onSave: () => void;
  onLoad: () => void;
  onSettings: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}) {
  const [confirm, setConfirm] = useState<'restart' | 'menu' | null>(null);

  return (
    <div className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center safe-pad overflow-y-auto">
      <div className="bg-[#18120d] border border-[#59442e] rounded-lg max-w-md w-full max-h-[92dvh] overflow-y-auto p-4 sm:p-6 space-y-3 text-center shadow-2xl my-auto">
        <h2 className="font-display text-xl sm:text-2xl tracking-[0.16em] text-[#f3e6cf]">
          {confirm === 'restart' ? 'Restart Mission?' : confirm === 'menu' ? 'Return to Menu?' : 'Paused'}
        </h2>

        {confirm ? (
          <>
            <p className="text-xs leading-relaxed text-[#c6b59b]">
              {confirm === 'restart'
                ? 'Your current chapter progress will reset to its starting checkpoint.'
                : 'Any unsaved changes since your last save or autosave will be lost.'}
            </p>
            <div className="flex gap-2">
              <button onClick={() => setConfirm(null)} className="flex-1 min-h-[42px] bg-[#261d15] border border-[#4a3a29] rounded text-xs font-medium text-[#e8d9be]">
                Cancel
              </button>
              <button
                onClick={confirm === 'restart' ? onRestart : onMainMenu}
                className="flex-1 min-h-[42px] bg-[#d6a259] hover:bg-[#e5b873] rounded text-xs font-semibold text-[#140f0a]"
              >
                Confirm
              </button>
            </div>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button onClick={onResume} className="col-span-2 min-h-[44px] bg-[#d6a259] hover:bg-[#e5b873] text-[#140f0a] text-sm font-semibold rounded">
              Resume
            </button>
            <button onClick={onSave} className="min-h-[42px] bg-[#241b13] hover:bg-[#33261a] border border-[#4a3a29] text-[#f0e2c8] text-xs font-medium rounded">
              Save Game
            </button>
            <button onClick={onLoad} className="min-h-[42px] bg-[#241b13] hover:bg-[#33261a] border border-[#4a3a29] text-[#f0e2c8] text-xs font-medium rounded">
              Load Game
            </button>
            <button onClick={onSettings} className="min-h-[42px] bg-[#241b13] hover:bg-[#33261a] border border-[#4a3a29] text-[#f0e2c8] text-xs font-medium rounded">
              Settings
            </button>
            <button onClick={() => setConfirm('restart')} className="min-h-[42px] bg-[#241b13] hover:bg-[#33261a] border border-[#4a3a29] text-[#e5be82] text-xs font-medium rounded">
              Restart Mission
            </button>
            <button onClick={() => setConfirm('menu')} className="col-span-2 min-h-[42px] bg-[#1e1510] hover:bg-[#332018] border border-[#543429] text-[#ebb49a] text-xs font-medium rounded">
              Return to Main Menu
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
