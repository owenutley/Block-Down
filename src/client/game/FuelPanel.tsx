import { useEffect, useState } from 'react';
import { Rocket } from '../components/RocketSprite';
import { Gold } from '../components/Icons';

type MissionStatus = {
  mission: number;
  goal: number;
  fuel: number;
  full: boolean;
  phase?: 'rocket' | 'planet';
  resourceSingular?: string;
  resourcePlural?: string;
};

export type FuelPanelProps = {
  /** The tank when the game opened. */
  start: MissionStatus;
  /** The tank after this solve, once the server answers. */
  end: MissionStatus | null;
  /** Waiting for the server, on a solve that will deliver fuel: fuel pumps meanwhile. */
  pending: boolean;
  added: boolean;
  /** Why this solve didn't add fuel (shown when it didn't). */
  note: string;
  /** The player's area gold: before this solve, and after it once the server answers. */
  goldStart: number;
  goldEnd: number | null;
  /** Gold this solve's ore deposits refined into. */
  goldAdded: number;
  /** Current area number. */
  goldArea: number;
};

const PUMP_AFTER_MS = 1100;

/** The win card's rocket: fuel pumps in while the solve is recorded, then the level rises. */
export const FuelPanel = ({ start, end, pending, added, note, goldStart, goldEnd, goldAdded, goldArea }: FuelPanelProps) => {
  const [shown, setShown] = useState(start);
  const [topping, setTopping] = useState(false);
  useEffect(() => {
    if (!end) return;
    const timers = [
      setTimeout(() => {
        setShown(end);
        setTopping(added);
      }, 150),
      setTimeout(() => setTopping(false), 150 + PUMP_AFTER_MS),
    ];
    return () => timers.forEach(clearTimeout);
  }, [end, added]);

  const fill = shown.goal > 0 ? shown.fuel / shown.goal : 0;
  const singular = shown.resourceSingular ?? 'fuel cell';
  const plural = shown.resourcePlural ?? 'fuel cells';
  const isPlanet = shown.phase === 'planet';
  const title = pending
    ? `Delivering your ${singular}…`
    : added && end?.full
      ? isPlanet
        ? 'Mission goal reached!'
        : 'You filled the tank! Launch is set.'
      : added
        ? `+1 ${singular} delivered`
        : note;
  return (
    <div className="fuel-panel" aria-live="polite">
      <Rocket fill={fill} pumping={pending || topping} />
      <div>
        <b>{title}</b>
        <span>
          Mission {shown.mission} · {shown.fuel.toLocaleString()} / {shown.goal.toLocaleString()} {plural}
        </span>
        <div className="fuel-bar">
          <i style={{ width: `${Math.round(fill * 100)}%` }} />
        </div>
        <span>
          {goldAdded > 0 && (
            <>
              <Gold amount={goldAdded} prefix="+" /> refined ·{' '}
            </>
          )}
          Area {goldArea} gold: {(shown === start ? goldStart : (goldEnd ?? goldStart)).toLocaleString()}
        </span>
      </div>
    </div>
  );
};
