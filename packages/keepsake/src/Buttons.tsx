import { placements } from '@recherish/engine';
import { Print } from '@recherish/table';
import type { Keepsake } from '@recherish/themes';
import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import type { Change } from './Player.tsx';
import type { Going, Way } from './useGoing.ts';
import type { SrcFor } from './useLastView.ts';

interface ButtonsProps {
  keepsake: Keepsake;
  going: Going;
  /** They can be seen, and pressed. */
  on: boolean;
  /** Somebody talks over the show: nothing here may be pressed. */
  asleep: boolean;
  playing: boolean;
  ended: boolean;
  /** Nobody has pressed Play yet: that is all it asks. */
  waits: boolean;
  /** When the camera comes to each part, in order; NaN for one it never comes to. */
  partTimes: readonly number[];
  onPlay: () => void;
  onAgain: () => void;
  close: { label: string; onClose: () => void } | undefined;
  /** What can be done with the photo it is paused at. */
  changes: readonly Change[];
  onChange: (change: Change, asked: number) => void;
  /** What else can be done with the whole show. */
  children?: ReactNode;
  srcFor: SrcFor;
}

/**
 * The buttons over a story that is being watched: they come when somebody asks for them, and go by themselves. At the
 * bottom is where one is in it, at the top what is about all of it, and between those its parts, while it is paused.
 */
export function Buttons(props: ButtonsProps) {
  const { keepsake, going, on, asleep, playing, ended, waits, partTimes } = props;
  const passes = going.passing !== null;
  const parts = useMemo(
    () => [...keepsake.project.chapters].sort((a, b) => a.order - b.order).map((c) => c.title),
    [keepsake.project.chapters],
  );
  const several = partTimes.filter(Number.isFinite).length > 1;
  return (
    <>
      <Passing keepsake={keepsake} going={going} srcFor={props.srcFor} />
      <div
        className={`player-chrome player-chrome--watch${on || passes ? ' player-chrome--on' : ''}`}
        inert={asleep}
      >
        <div className="player-top">
          {props.close ? (
            <button type="button" className="player-button" onClick={props.close.onClose}>
              {props.close.label}
            </button>
          ) : null}
          {several && !waits && (!playing || passes) ? (
            <Parts
              names={parts}
              times={partTimes}
              here={going.places[going.at]?.chapter ?? -1}
              onGo={going.to}
            />
          ) : null}
          <div className="player-more">{props.children}</div>
        </div>
        <div className="player-row">
          {waits ? null : <Step way={-1} going={going} />}
          {ended ? (
            <button type="button" className="player-button" onClick={props.onAgain}>
              Watch again
            </button>
          ) : (
            <button
              type="button"
              className="player-button player-button--play"
              onClick={props.onPlay}
            >
              {waits ? null : <Mark is={playing ? 'pause' : 'play'} />}
              {playing ? 'Pause' : 'Play'}
            </button>
          )}
          {waits ? null : <Step way={1} going={going} />}
        </div>
        {props.changes.length ? (
          <div className="player-changes">
            {props.changes.map((c) => (
              <button
                key={c.label}
                type="button"
                className="player-button"
                style={c.off ? { visibility: 'hidden' } : undefined}
                onClick={(e) => props.onChange(c, e.timeStamp)}
              >
                {c.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </>
  );
}

/** "Back" and "Next". Held down, the photos go by until it is let go of. */
function Step({ way, going }: { way: Way; going: Going }) {
  const { press, hold, letGo } = going;
  const down = useRef(false);
  /** They went by under it: what comes after that is no press. */
  const passed = useRef(false);
  const up = () => {
    if (!down.current) return;
    down.current = false;
    passed.current = letGo();
  };
  const end = way < 0 ? going.at <= 0 : going.at >= going.places.length - 1;
  return (
    <button
      type="button"
      className="player-button"
      aria-disabled={end}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        down.current = true;
        passed.current = false;
        hold(way);
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (!passed.current) press(way);
        passed.current = false;
      }}
    >
      {way < 0 ? <Mark is="back" /> : null}
      {way < 0 ? 'Back' : 'Next'}
      {way > 0 ? <Mark is="next" /> : null}
    </button>
  );
}

const MARKS = {
  back: 'M12.5 4 6.5 10l6 6',
  next: 'M7.5 4l6 6-6 6',
  pause: 'M7 4.5v11M13 4.5v11',
  play: 'M6.5 4.2v11.6l9.3-5.8z',
};

function Mark({ is }: { is: keyof typeof MARKS }) {
  return (
    <svg className={`player-mark player-mark--${is}`} viewBox="0 0 20 20" aria-hidden="true">
      <path d={MARKS[is]} />
    </svg>
  );
}

/** The parts of the story, to go to one of them. */
function Parts({
  names,
  times,
  here,
  onGo,
}: {
  names: readonly string[];
  times: readonly number[];
  here: number;
  onGo: (t: number) => void;
}) {
  const row = useRef<HTMLElement>(null);
  // Where one is stays in sight, also when there are more of them than fit.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `here` is what it is for.
  useEffect(() => {
    const [all, one] = [row.current, row.current?.querySelector<HTMLElement>('[aria-current]')];
    if (!all || !one) return;
    all.scrollTo({ left: one.offsetLeft - (all.clientWidth - one.offsetWidth) / 2 });
  }, [here]);
  return (
    <nav className="player-parts" aria-label="Parts of the story" ref={row}>
      {names.map((name, i) => {
        const t = times[i] ?? Number.NaN;
        return Number.isFinite(t) ? (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: two parts may have one name.
            key={i}
            type="button"
            className="player-button player-part"
            aria-current={i === here ? 'true' : undefined}
            onClick={() => onGo(t)}
          >
            {name}
          </button>
        ) : null;
      })}
    </nav>
  );
}

/** How large the photos go by, by the height of the window. */
const PASSING = 0.34;

/** While "Back" or "Next" is held down: the photo one would be at, as a small print. */
function Passing({ keepsake, going, srcFor }: Pick<ButtonsProps, 'keepsake' | 'going' | 'srcFor'>) {
  const { project } = keepsake;
  const all = useMemo(
    () => ({ at: placements(project), nodes: new Map(project.nodes.map((n) => [n.id, n])) }),
    [project],
  );
  if (going.passing === null) return null;
  const { nodeId } = going.places[going.passing] ?? {};
  const [node, place] = [all.nodes.get(nodeId ?? ''), all.at.get(nodeId ?? '')];
  if (!node || !place || node.kind === 'note') {
    const words =
      going.passing === 0
        ? 'The opening'
        : going.passing === going.places.length - 1
          ? 'The ending'
          : 'Growing up';
    return (
      <div className="player-passing" aria-hidden="true">
        <p className="player-passing-words">{words}</p>
      </div>
    );
  }
  const { width, height } = place.base;
  const high = (globalThis.innerHeight || 900) * PASSING;
  const scale = high / Math.max(width, height);
  return (
    <div className="player-passing" aria-hidden="true">
      <div style={{ width: width * scale, height: height * scale }}>
        <Print
          node={node}
          placement={{ ...place, x: width / 2, y: height / 2, scale: 1, rotationDeg: 0 }}
          src={srcFor(node.assetId, high * (globalThis.devicePixelRatio || 1), node.id)}
          lift={0}
          flip={0}
          animate={false}
          editable={false}
          dragging={false}
          arrival={undefined}
        />
      </div>
    </div>
  );
}
