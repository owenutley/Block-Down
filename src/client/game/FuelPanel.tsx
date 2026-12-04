import { useEffect, useState } from 'react';
import { Rocket } from '../components/RocketSprite';

type MissionStatus = { mission: number; goal: number; fuel: number; full: boolean };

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
};

const PUMP_AFTER_MS = 1100;

/** The win card's rocket: fuel pumps in while the solve is recorded, then the level rises. */
export const FuelPanel = ({ start, end, pending, added, note }: FuelPanelProps) => {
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
  const title = pending
    ? 'Delivering your fuel cell…'
    : added && end?.full
      ? 'You filled the tank! Launch is set.'
      : added
        ? '+1 fuel cell delivered'
        : note;
  return (
    <div className="fuel-panel" aria-live="polite">
      <Rocket fill={fill} pumping={pending || topping} />
      <div>
        <b>{title}</b>
        <span>
          Mission {shown.mission} · {shown.fuel.toLocaleString()} / {shown.goal.toLocaleString()} fuel cells
        </span>
        <div className="fuel-bar">
          <i style={{ width: `${Math.round(fill * 100)}%` }} />
        </div>
      </div>
    </div>
  );
};
