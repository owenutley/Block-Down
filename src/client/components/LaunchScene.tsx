import { useEffect, useRef, useState } from 'react';
import { Rocket } from './RocketSprite';
import { Asteroid } from './AsteroidSprite';
import type { PlanetLook } from '../../server/core/missionVote';

/**
 * The launch post's animation, played once: ignition on the asteroid, liftoff, cruise through the stars,
 * the destination rising into view, touchdown. CSS does the motion; this only steps the phases.
 */
type Phase = 'pad' | 'ascent' | 'cruise' | 'arrival' | 'landed';
const NEXT: Record<Exclude<Phase, 'landed'>, { next: Phase; ms: number }> = {
  pad: { next: 'ascent', ms: 1800 },
  ascent: { next: 'cruise', ms: 1700 },
  cruise: { next: 'arrival', ms: 2400 },
  arrival: { next: 'landed', ms: 2200 },
};

const caption = (phase: Phase, destination: string): string =>
  phase === 'pad' ? 'Ignition' : phase === 'ascent' ? 'Liftoff!' : phase === 'cruise' ? `En route to ${destination}` : phase === 'arrival' ? 'Final approach' : `Arrived at ${destination}`;

const prefersReducedMotion = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export const LaunchScene = ({ destination, look = 'ore' }: { destination: string; look?: PlanetLook }) => {
  const ref = useRef<HTMLDivElement>(null);
  // Reduced motion: show the arrival, which is the point, without the flight.
  const [phase, setPhase] = useState<Phase>(() => (prefersReducedMotion() ? 'landed' : 'pad'));
  const [started, setStarted] = useState(false);

  // Start the countdown once the post is on screen, so feed scrollers don't miss it.
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) {
      const t = setTimeout(() => setStarted(true), 0);
      return () => clearTimeout(t);
    }
    const io = new IntersectionObserver(([e]) => {
      if (e?.isIntersecting) {
        setStarted(true);
        io.disconnect();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!started || phase === 'landed') return;
    const step = NEXT[phase];
    const t = setTimeout(() => setPhase(step.next), step.ms);
    return () => clearTimeout(t);
  }, [started, phase]);

  return (
    <div className="launch">
      <div ref={ref} className={`launch-scene is-${phase}`} role="img" aria-label={`The community rocket launches and lands at ${destination}`}>
        <div className="ls-stars" />
        <div className={`ls-planet is-${look}`} />
        <div className="ls-ground">
          <Asteroid />
        </div>
        <div className="ls-rocket">
          <Rocket fill={1} engine={phase !== 'landed'} />
        </div>
      </div>
      <p className="ls-caption" aria-live="polite">
        {caption(phase, destination)}
      </p>
      {phase === 'landed' && (
        <button className="link-btn" onClick={() => setPhase('pad')}>
          Watch again
        </button>
      )}
    </div>
  );
};
