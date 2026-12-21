import type { Placement } from '@recherish/engine';
import type { Back, Node } from '@recherish/schema';
import { memo, useEffect, useRef, useState } from 'react';

export interface Arrival {
  /** Where the print starts its trip, in world units (the box it was tipped out of). */
  x: number;
  y: number;
  delayMs: number;
}

export interface PrintProps {
  node: Node;
  placement: Placement;
  src: string | undefined;
  /** For chapter cards. */
  title?: string;
  subtitle?: string;
  lift: number;
  flip: number;
  /** Ease lift and flip with CSS (editing). Off in Watch, where every frame is computed. */
  animate: boolean;
  editable: boolean;
  dragging: boolean;
  arrival: Arrival | undefined;
  onBackChange?: (nodeId: string, back: Back) => void;
  onTurn?: (nodeId: string) => void;
}

const BORDER = 11;

function PrintImpl(props: PrintProps) {
  const { node, placement: p, lift, flip, animate, editable, dragging, arrival } = props;
  const { width: bw, height: bh } = p.base;
  const [arrived, setArrived] = useState(arrival === undefined);

  useEffect(() => {
    if (arrived) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setArrived(true)));
    return () => cancelAnimationFrame(id);
  }, [arrived]);

  const place = `translate(${p.x - bw / 2}px, ${p.y - bh / 2}px) rotate(${p.rotationDeg}deg) scale(${p.scale})`;
  const start =
    arrival && !arrived
      ? `translate(${arrival.x - bw / 2}px, ${arrival.y - bh / 2}px) rotate(${p.rotationDeg * 4}deg) scale(${p.scale * 0.55})`
      : undefined;

  const style: React.CSSProperties = {
    width: bw,
    height: bh,
    transform: start ?? place,
    opacity: start ? 0 : 1,
    transition:
      arrival && arrived
        ? `transform 900ms cubic-bezier(0.2, 0.7, 0.2, 1) ${arrival.delayMs}ms, opacity 300ms ease ${arrival.delayMs}ms`
        : undefined,
    // Lifted prints come up; chapter cards are never buried under a pile.
    zIndex: dragging || lift > 0.01 ? 10 : node.kind === 'note' ? 4 : undefined,
    ['--lift' as string]: String(Math.max(lift, dragging ? 1 : 0)),
  };

  const cls = [
    'print',
    `print--${node.kind === 'note' ? node.style : node.kind}`,
    animate ? 'print--animate' : '',
    editable ? 'print--editable' : '',
    dragging ? 'print--dragging' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cls} style={style} data-node-id={node.id}>
      <div className="print-lift">
        <div className="print-card" style={{ transform: `rotateY(${flip * 180}deg)` }}>
          <div
            className="print-face print-front"
            style={{ visibility: flip < 0.5 ? 'visible' : 'hidden' }}
          >
            {node.kind === 'note' ? (
              <NoteFace node={node} title={props.title} subtitle={props.subtitle} />
            ) : (
              <PhotoFace src={props.src} quarterTurns={node.quarterTurns} bw={bw} bh={bh} />
            )}
          </div>
          {node.kind !== 'note' && (
            <div
              className="print-face print-back"
              aria-hidden={flip < 0.5}
              style={{ visibility: flip < 0.5 ? 'hidden' : 'visible' }}
            >
              <BackFace
                node={node}
                editable={editable && flip > 0.5}
                onChange={props.onBackChange}
                onTurn={props.onTurn}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PhotoFace({
  src,
  quarterTurns,
  bw,
  bh,
}: {
  src: string | undefined;
  quarterTurns: number;
  bw: number;
  bh: number;
}) {
  const iw = bw - BORDER * 2;
  const ih = bh - BORDER * 2;
  const sideways = quarterTurns % 2 === 1;
  const imgStyle: React.CSSProperties = {
    width: sideways ? ih : iw,
    height: sideways ? iw : ih,
    transform: `translate(-50%, -50%) rotate(${quarterTurns * 90}deg)`,
  };
  return (
    <div className="print-photo" style={{ inset: BORDER }}>
      {src ? <img src={src} alt="" draggable={false} decoding="async" style={imgStyle} /> : null}
    </div>
  );
}

function NoteFace({
  node,
  title,
  subtitle,
}: {
  node: Extract<Node, { kind: 'note' }>;
  title: string | undefined;
  subtitle: string | undefined;
}) {
  if (node.style === 'chapter_card') {
    return (
      <div className="card-face">
        <div className="card-title">{title}</div>
        {subtitle ? <div className="card-subtitle">{subtitle}</div> : null}
      </div>
    );
  }
  return <div className="note-face">{node.text}</div>;
}

function BackFace({
  node,
  editable,
  onChange,
  onTurn,
}: {
  node: Exclude<Node, { kind: 'note' }>;
  editable: boolean;
  onChange: ((nodeId: string, back: Back) => void) | undefined;
  onTurn: ((nodeId: string) => void) | undefined;
}) {
  const back = node.back;
  const [draft, setDraft] = useState(back?.note ?? '');
  const ref = useRef<HTMLTextAreaElement>(null);

  // Take outside changes (Undo) only while not typing, so a save never eats new letters.
  useEffect(() => {
    if (document.activeElement !== ref.current) setDraft(back?.note ?? '');
  }, [back?.note]);
  useEffect(() => {
    const el = ref.current;
    if (!editable || !el) return;
    const focus = () => {
      if (document.activeElement !== el) el.focus({ preventScroll: true });
    };
    focus();
    if (document.activeElement === el) return;
    // Mid-turn, the back is not showing yet and cannot take the cursor: give it as it comes round.
    const face = el.closest('.print-face');
    face?.addEventListener('transitionend', focus);
    const late = window.setTimeout(focus, 450);
    return () => {
      face?.removeEventListener('transitionend', focus);
      window.clearTimeout(late);
    };
  }, [editable]);

  const save = (patch: Partial<Back> = {}, text = draft) => {
    const note = text.trim() ? text : undefined;
    const next: Back = {
      ...(note !== undefined ? { note } : {}),
      ...(back?.author ? { author: back.author } : {}),
      ...(back?.voiceAssetId ? { voiceAssetId: back.voiceAssetId } : {}),
      writtenAt: back?.writtenAt ?? new Date().toISOString().slice(0, 10),
      inStory: back?.inStory ?? true,
      ...patch,
    };
    const changed =
      next.note !== back?.note || next.inStory !== back?.inStory || next.author !== back?.author;
    if (changed) onChange?.(node.id, next);
  };

  // Save a moment after typing stops, and on the way out, so a note is never lost.
  const latest = useRef(save);
  latest.current = save;
  const pending = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: restarts the wait on every keystroke.
  useEffect(() => {
    if (!pending.current) return;
    const id = setTimeout(() => {
      pending.current = false;
      latest.current();
    }, 700);
    return () => clearTimeout(id);
  }, [draft]);
  useEffect(
    () => () => {
      if (pending.current) latest.current();
    },
    [],
  );

  if (!editable) {
    return (
      <div className="back-face">
        {back?.note ? (
          <p className="back-note" style={{ fontSize: noteSize(back.note) }}>
            {back.note}
          </p>
        ) : null}
        {back?.note && back.author ? <p className="back-author">{back.author}</p> : null}
      </div>
    );
  }

  const inStory = back?.inStory ?? true;
  return (
    <div className="back-face back-face--editing">
      <textarea
        ref={ref}
        className="back-input"
        value={draft}
        placeholder="What do you remember?"
        maxLength={4000}
        onChange={(e) => {
          pending.current = true;
          setDraft(e.target.value);
        }}
        onBlur={() => {
          pending.current = false;
          save();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            save();
            onTurn?.(node.id);
          }
        }}
      />
      <div className="back-actions" onPointerDown={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={`pill pill--quiet ${inStory ? 'pill--on' : ''}`}
          aria-pressed={inStory}
          title="Turn this photo over during Watch"
          onClick={() => save({ inStory: !inStory })}
        >
          In Watch
        </button>
        <button
          type="button"
          className="pill pill--quiet"
          onClick={() => {
            save();
            onTurn?.(node.id);
          }}
        >
          Turn over
        </button>
      </div>
    </div>
  );
}

/** Short notes are written larger, as people do; long ones smaller, so they still fit. */
export function noteSize(note: string): number {
  return Math.round(Math.min(Math.max(34 - note.length / 7, 17), 30));
}

export const Print = memo(PrintImpl);
