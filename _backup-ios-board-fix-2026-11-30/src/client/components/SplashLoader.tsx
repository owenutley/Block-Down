import { useState, useEffect } from 'react';
import loadingSplashImg from '../assets/loading-splash.jpg';
import { SentinelCharacter } from './SentinelCharacter';
import { PIXEL_CRYSTAL_BLOCKS, PIXEL_FLOOR_TILE } from './pixelArt25DSprites';
import { cn } from '../utils';

const DEFAULT_STATUS_MESSAGES = [
  'AWAKENING RUNE SENTINEL...',
  'ALIGNING OBSIDIAN GRID...',
  'CHARGING CRYSTAL CORES...',
  'UNSEALING DAILY CHAMBER...',
];

export type SplashLoaderProps = {
  message?: string;
  statusMessages?: string[];
  fullScreen?: boolean;
  compact?: boolean;
  className?: string;
  subText?: string;
  themeClass?: string;
  onDismiss?: () => void;
};

export const SplashLoader = ({
  message,
  statusMessages,
  fullScreen = false,
  compact = false,
  className,
  subText,
  themeClass,
  onDismiss,
}: SplashLoaderProps = {}) => {
  const activeMessages =
    statusMessages && statusMessages.length > 0
      ? statusMessages
      : message
        ? [message]
        : DEFAULT_STATUS_MESSAGES;

  const [msgIndex, setMsgIndex] = useState(0);
  const [showCancel, setShowCancel] = useState(false);

  useEffect(() => {
    if (!fullScreen || !onDismiss) return;
    const timer = setTimeout(() => {
      setShowCancel(true);
    }, 2000);
    return () => clearTimeout(timer);
  }, [fullScreen, onDismiss]);

  useEffect(() => {
    if (activeMessages.length <= 1) return;
    const timer = setInterval(() => {
      setMsgIndex((prev) => (prev + 1) % activeMessages.length);
    }, 1800);
    return () => clearInterval(timer);
  }, [activeMessages.length]);

  const currentMessage = message || activeMessages[msgIndex % activeMessages.length];

  const content = (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center gap-3.5 select-none animate-fadeIn',
        className
      )}
    >
      {/* Pixel-Art 2.5D Obsidian Mini-Board Loader */}
      <div
        className={cn(
          'relative flex items-center justify-center gap-3 px-5 py-4 bg-[#080c15]/90 border-2 border-cyan-400/45 shadow-[0_0_32px_rgba(34,211,238,0.22)]',
          compact && 'scale-90 -my-1'
        )}
      >
        {/* Obsidian Floor Strip */}
        <div className="relative flex items-center gap-2 px-3 py-2 bg-[#0b101b] border border-slate-700/80">
          <div className="relative w-10 h-10 flex items-center justify-center">
            <img
              src={PIXEL_FLOOR_TILE}
              alt=""
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover [image-rendering:pixelated]"
            />
            <SentinelCharacter
              facing="right"
              isMoving
              isPushing
              className="relative z-10 w-10 h-10 -translate-y-1"
            />
          </div>

          <div className="relative w-10 h-10 flex items-center justify-center">
            <img
              src={PIXEL_FLOOR_TILE}
              alt=""
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover [image-rendering:pixelated]"
            />
            <img
              src={PIXEL_CRYSTAL_BLOCKS.cyan}
              alt=""
              draggable={false}
              className="relative z-10 w-9 h-9 object-contain [image-rendering:pixelated] animate-pulse drop-shadow-[0_0_10px_rgba(34,211,238,0.8)]"
            />
          </div>

          <div className="relative w-10 h-10 flex items-center justify-center">
            <img
              src={PIXEL_FLOOR_TILE}
              alt=""
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover [image-rendering:pixelated]"
            />
            <div className="relative z-10 w-5 h-5 border-2 border-cyan-400 bg-cyan-400/20 animate-pulse" />
          </div>
        </div>
      </div>

      {/* Status Text */}
      <div className="flex flex-col items-center gap-1 text-center px-4">
        <p className="text-xs sm:text-sm font-mono font-bold tracking-widest uppercase text-cyan-200 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
          {currentMessage}
        </p>
        {subText && (
          <p className="text-[10px] font-mono tracking-widest uppercase text-amber-300/85">
            {subText}
          </p>
        )}
        {fullScreen && showCancel && onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="mt-2 px-3 py-1 border border-white/20 bg-black/60 hover:bg-black/80 text-[10px] font-mono uppercase tracking-wider text-zinc-300 cursor-pointer transition-colors"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  );

  if (!fullScreen) return content;

  return (
    <div
      className={cn(
        'fixed inset-0 z-[200] flex items-center justify-center bg-[#060911] overflow-hidden',
        themeClass
      )}
    >
      <img
        src={loadingSplashImg}
        alt="Pixel art Rune Sentinel charging a crystal rune in a dark obsidian chamber"
        draggable={false}
        className="absolute inset-0 w-full h-full object-cover [image-rendering:pixelated] opacity-55"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/75 pointer-events-none" />
      <div className="relative z-10">{content}</div>
    </div>
  );
};
