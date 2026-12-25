/**
 * A message on the back of a print: getting ready, talking, and hearing it again. It knows nothing of
 * microphones or files. It is told how things are, and says what was pressed.
 */
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

export type MessageTrouble =
  | 'no microphone'
  | 'not allowed'
  | 'not started'
  | 'gone'
  | 'full'
  /** It ended by itself, and what was said until then is kept. */
  | 'stopped'
  | 'not kept'
  | 'nothing heard'
  /** It is kept, and some of it never came. There is silence instead. */
  | 'a moment missing';

export interface MessageProps {
  /**
   * `asking`: the microphone isn't there yet. `ready`: it hears them, and nothing is kept. `talking`: every
   * word is kept. `keeping`: they are done, and it is on its way to the box. What is pressed then happens
   * as soon as it is there.
   */
  now: 'still' | 'asking' | 'ready' | 'talking' | 'keeping';
  /** A message lies on this back. It stays until another one is done. */
  has: boolean;
  /** What the button says that begins it. */
  asks?: string;
  /** What it says before they begin, once they can be heard. */
  before?: string;
  trouble?: MessageTrouble | undefined;
  /** Nothing has been heard for a while. */
  silent: boolean;
  /** How loud they are at this moment, 0..1. */
  level: () => number;
  /** While it is being heard: how far, 0..1. */
  played: (() => number) | null;
  /** "Leave a message", "Again" and "Try again": the microphone is asked for, and nothing is kept. */
  onReady: () => void;
  /** A recording they have already, from a file. */
  onAdd?: () => void;
  onStart: () => void;
  onDone: () => void;
  onNotNow: () => void;
  /** Hears it, or stops hearing it. */
  onListen: () => void;
  onRemove: () => void;
  onSettings: () => void;
}

interface Press {
  label: string;
  onPress: () => void;
  look: 'warm' | 'plain' | 'quiet';
  off?: boolean;
}

/** Louder than this is somebody's voice, and not the room. */
const HEARD = 0.15;

const WORDS: Record<MessageTrouble, string> = {
  'no microphone': 'No microphone found. Plug one in.',
  'not allowed': 'Windows has the microphone turned off.',
  'not started': 'The microphone didn’t start.',
  gone: 'The microphone is gone.',
  full: 'This PC is full.',
  stopped: 'It stopped by itself. What you said is here.',
  'not kept': 'The message couldn’t be kept.',
  'nothing heard': 'We didn’t hear anything.',
  'a moment missing': 'A moment is missing. Listen to it once.',
};

function wordsFor({ now, has, trouble, silent, before }: MessageProps, spoke: boolean): string {
  if (trouble) return WORDS[trouble];
  if (now !== 'ready' && now !== 'talking') return '';
  if (silent && !spoke) return 'We can’t hear anything yet.';
  // They may be swallowing hard. Or the microphone was switched off by hand, and they should know.
  if (now === 'talking' && silent) return 'It’s quiet just now. Take your time.';
  if (now === 'talking') return 'We’re listening. Take your time.';
  if (before) return before;
  return has ? 'The old one stays until you’re done.' : 'Say something. Nothing is kept yet.';
}

export function Message(props: MessageProps) {
  const { now, has, trouble, played } = props;
  const open = now === 'asking' || now === 'ready' || now === 'talking';
  const cant =
    trouble === 'no microphone' || trouble === 'not allowed' || trouble === 'not started';
  const notNow: Press = { label: 'Not now', onPress: props.onNotNow, look: 'quiet' };
  const presses = ((): Press[] => {
    if (trouble === 'not allowed') {
      return [{ label: 'Open Settings', onPress: props.onSettings, look: 'warm' }, notNow];
    }
    if (cant) return [{ label: 'Try again', onPress: props.onReady, look: 'warm' }, notNow];
    if (now === 'talking') return [{ label: 'Done', onPress: props.onDone, look: 'warm' }];
    if (open)
      return [
        { label: 'Start', onPress: props.onStart, look: 'warm', off: now === 'asking' },
        notNow,
      ];
    if (!has && now !== 'keeping')
      return [
        { label: props.asks ?? 'Leave a message', onPress: props.onReady, look: 'plain' },
        ...(props.onAdd
          ? [{ label: 'Add recording', onPress: props.onAdd, look: 'quiet' } as const]
          : []),
      ];
    return [
      { label: played ? 'Stop' : 'Listen', onPress: props.onListen, look: 'plain' },
      { label: 'Again', onPress: props.onReady, look: 'quiet' },
      { label: 'Remove', onPress: props.onRemove, look: 'quiet' },
    ];
  })();

  // What was pressed gives way to what comes next, and the hand on the keyboard goes along. Someone who
  // is writing is left alone.
  const all = useRef<HTMLDivElement>(null);
  const first = presses[0] as Press;
  const comes = first.label === 'Stop' ? 'Listen' : first.label;
  const came = useRef(comes);
  useLayoutEffect(() => {
    if (came.current === comes) return;
    came.current = comes;
    const at = document.activeElement;
    if (at && at !== document.body && !all.current?.contains(at)) return;
    all.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [comes]);

  // Whether they have been heard since the microphone came on.
  const spoke = useRef(false);
  if (now === 'asking' || !open) spoke.current = false;
  const { level } = props;
  const hears = useCallback(() => {
    const loud = level();
    if (loud > HEARD) spoke.current = true;
    return loud;
  }, [level]);

  const line = open ? 'live' : (has || now === 'keeping') && !cant ? 'kept' : null;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring a box and a legend of its own.
    <div
      ref={all}
      role="group"
      aria-label="Message"
      className={`message${open || cant ? ' message--open' : ''}`}
      data-now={now}
    >
      {line ? (
        <InkLine
          wet={now === 'talking'}
          level={line === 'live' ? hears : undefined}
          played={played}
        />
      ) : null}
      {/* While they talk it says nothing aloud: that would be in the message. */}
      <p
        className="message-words"
        aria-live={now === 'talking' && !props.silent ? 'off' : 'polite'}
      >
        {wordsFor(props, spoke.current)}
      </p>
      <div className="message-presses">
        {presses.map((p, i) => (
          <button
            // The first one is another button when it says something else, or a held key would press both.
            key={i ? p.label : comes}
            type="button"
            className={`message-press message-press--${p.look}`}
            aria-disabled={p.off || undefined}
            onKeyDown={(e) => {
              if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
            }}
            onClick={(e) => {
              // Some people press everything twice, and "Done" comes where "Start" was.
              if (!p.off && e.detail < 2) p.onPress();
            }}
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---- The line --------------------------------------------------------------------------------------

const WIDE = 240;
const HIGH = 24;
const STEP = 3;

/** A line drawn by hand: never quite straight, `loud` high, and `sec` along on its way. */
function drawn(loud: number, sec: number): string {
  let d = '';
  for (let x = 0; x <= WIDE; x += STEP) {
    const ends = Math.sin((Math.PI * x) / WIDE) ** 0.7;
    const wave = 0.62 * Math.sin(x * 0.13 - sec * 6.4) + 0.38 * Math.sin(x * 0.31 + sec * 4.1);
    const hand = 0.5 * Math.sin(x * 0.045 + 1) + 0.25 * Math.sin(x * 0.17);
    d += `${x ? 'L' : 'M'}${x} ${(HIGH / 2 + hand + ends * wave * loud * (HIGH / 2 - 2)).toFixed(2)}`;
  }
  return d;
}
/** A message lying there. The same for all of them: it is a sign, and no picture of the sound. */
const LYING = drawn(0.42, 0);

/**
 * The thin line that is their voice. In pencil while nothing is kept, in ink from "Start" on; then it lies
 * still, and is gone over once more, from left to right, as it is heard again.
 */
function InkLine({
  wet,
  level,
  played,
}: {
  wet: boolean;
  level: (() => number) | undefined;
  played: (() => number) | null;
}) {
  const live = useRef<SVGPathElement>(null);
  const over = useRef<SVGPathElement>(null);
  useEffect(() => {
    if (!level && !played) return;
    let frame = 0;
    const draw = (ms: number) => {
      if (level) live.current?.setAttribute('d', drawn(Math.min(1, level()), ms / 1000));
      if (played) over.current?.setAttribute('stroke-dashoffset', String(1 - played()));
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [level, played]);
  return (
    <svg
      className={`message-line${level ? '' : ' message-line--kept'}${wet ? ' message-line--wet' : ''}`}
      viewBox={`0 0 ${WIDE} ${HIGH}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path ref={live} d={level ? drawn(0, 0) : LYING} />
      {played ? (
        <path
          ref={over}
          className="message-line-heard"
          d={LYING}
          pathLength={1}
          strokeDasharray="1 1"
          strokeDashoffset={1}
        />
      ) : null}
    </svg>
  );
}
