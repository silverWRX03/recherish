import { rng } from '@recherish/engine';
import type { Occasion } from '@recherish/schema';
import { grainTexture, TILE_WORLD, useWood, woodLevels } from '@recherish/table';
import { useEffect, useMemo, useRef, useState } from 'react';
import { thumbName } from '../app/media.ts';
import { type BoxSummary, getThumb } from '../app/storage.ts';
import { useApp } from '../app/store.ts';
import { cardboardTexture, tapeTexture, tornEdge } from './cardboard.ts';
import { BOX, colorFor, NEW_BOX_COLOR, ShoeBox, seedOf } from './ShoeBox.tsx';
import '../styles/boxes.css';

const OCCASIONS: { id: Occasion; label: string }[] = [
  { id: 'graduation', label: 'Graduation' },
  { id: 'birthday', label: 'Birthday' },
  { id: 'anniversary', label: 'Anniversary' },
  { id: 'retirement', label: 'Retirement' },
  { id: 'memorial', label: 'Memorial' },
  { id: 'family_trip', label: 'Family trip' },
  { id: 'custom', label: 'Something else' },
];

/**
 * Table pixels per unit of the family table's own wood: a print is 360 units and about 15 cm, and a
 * box about 34 cm, so the boards here are the same boards as on the table.
 */
const WOOD_SCALE = BOX.width / 805;
/** How far the table leans back from the window: the boxes are seen from a chair beside it. */
const TILT_DEG = 50;
const PITCH = { x: BOX.width + 96, y: BOX.depth + 200 };
/** Where each light casts the boxes' shadows on the table, in table pixels. */
const SHADOW = { day: { x: 66, y: -14 }, lamp: { x: 4, y: -8 } } as const;

interface Spot {
  key: string;
  x: number;
  y: number;
  rotationDeg: number;
}

/** Boxes stand in rows of up to three, the newest at the front; the empty new box waits at the end. */
function arrange(keys: string[]): { spots: Spot[]; width: number; depth: number } {
  const rows = Math.max(1, Math.ceil(keys.length / 3));
  const perRow = Math.ceil(keys.length / rows);
  const spots = keys.map((key, i) => {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, keys.length - row * perRow);
    const col = i % perRow;
    const r = rng(seedOf(key), 'spot');
    return {
      key,
      x: (col - (inRow - 1) / 2) * PITCH.x + (row % 2 ? PITCH.x * 0.18 : 0) + r.range(-18, 18),
      y: ((rows - 1) / 2 - row) * PITCH.y + r.range(-26, 26),
      rotationDeg: r.range(-5.5, 5.5),
    };
  });
  return {
    spots,
    width: (perRow - 1) * PITCH.x + BOX.width * 1.2 + (rows > 1 ? PITCH.x * 0.2 : 0),
    depth: (rows - 1) * PITCH.y + BOX.depth,
  };
}

/** The first photo in each box, to show caught under its lid. */
function useCovers(boxes: BoxSummary[]): ReadonlyMap<string, string> {
  const [covers, setCovers] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    let alive = true;
    const urls: string[] = [];
    void (async () => {
      const found = new Map<string, string>();
      for (const b of boxes) {
        if (!b.coverAssetId) continue;
        const file =
          (await getThumb(b.id, thumbName(b.coverAssetId, 480)).catch(() => null)) ??
          (await getThumb(b.id, thumbName(b.coverAssetId, 160)).catch(() => null));
        if (!file) continue;
        const url = URL.createObjectURL(file);
        urls.push(url);
        found.set(b.id, url);
      }
      if (alive) setCovers(found);
    })();
    return () => {
      alive = false;
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, [boxes]);
  return covers;
}

function useViewport() {
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight });
  useEffect(() => {
    const on = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return size;
}

const NEW = '\u0000new';

export function BoxesScreen() {
  const { boxes, refreshBoxes, openBox, light } = useApp();
  const [lidOpen, setLidOpen] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const wood = useWood();
  const covers = useCovers(boxes);
  const viewport = useViewport();
  const openTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    void refreshBoxes();
  }, [refreshBoxes]);
  useEffect(() => () => clearTimeout(openTimer.current), []);

  const layout = useMemo(() => arrange([...boxes.map((b) => b.id), NEW]), [boxes]);
  // As large as the window allows, smaller when there are more boxes than fit.
  const tilt = (TILT_DEG * Math.PI) / 180;
  const scale = Math.min(
    viewport.width / 1060,
    viewport.height / 690,
    (viewport.width * 0.84) / layout.width,
    (viewport.height * 0.62) / (layout.depth * Math.cos(tilt) + BOX.height * 2.4),
  );

  const tileW = TILE_WORLD.width * WOOD_SCALE;
  const tileH = TILE_WORLD.height * WOOD_SCALE;
  const dpr = window.devicePixelRatio || 1;
  const level = wood.levels[woodLevels(wood, tileW * scale * 1.35 * dpr).fine];

  const open = (id: string) => {
    if (opening) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) {
      void openBox(id);
      return;
    }
    setOpening(id);
    openTimer.current = setTimeout(() => void openBox(id), 430);
  };

  const byId = new Map(boxes.map((b) => [b.id, b]));

  return (
    <div className={`boxes-screen boxes-screen--${light}${lidOpen ? ' boxes-screen--lid' : ''}`}>
      <div className="desk" aria-hidden={lidOpen}>
        <div
          className="desk-plane"
          style={{ transform: `rotateX(${TILT_DEG}deg) scale3d(${scale}, ${scale}, ${scale})` }}
        >
          <div
            className="desk-wood"
            style={{
              // Only as much table as the window can see, from the near edge to where it fades out.
              left: -2400 / scale,
              top: -1700 / scale,
              width: 4800 / scale,
              height: 3100 / scale,
              backgroundImage: `url(${level})`,
              backgroundSize: `${tileW}px ${tileH}px`,
            }}
          />
          {layout.spots.map((spot) => {
            if (spot.key === NEW) {
              return (
                <ShoeBox
                  key={NEW}
                  id="new box"
                  name="New box"
                  full={false}
                  open
                  colors={NEW_BOX_COLOR}
                  x={spot.x}
                  y={spot.y}
                  rotationDeg={spot.rotationDeg}
                  shadow={SHADOW[light]}
                  onOpen={() => setLidOpen(true)}
                />
              );
            }
            const b = byId.get(spot.key);
            if (!b) return null;
            return (
              <ShoeBox
                key={b.id}
                id={b.id}
                name={b.title}
                note={
                  b.photoCount === 0
                    ? undefined
                    : b.photoCount === 1
                      ? '1 photo'
                      : `${b.photoCount} photos`
                }
                peek={covers.get(b.id)}
                full={b.photoCount > 0}
                opening={opening === b.id}
                colors={colorFor(b.id)}
                x={spot.x}
                y={spot.y}
                rotationDeg={spot.rotationDeg}
                shadow={SHADOW[light]}
                onOpen={() => open(b.id)}
              />
            );
          })}
        </div>
      </div>
      <div className="desk-far" />
      <div className="table-light" style={{ ['--grain' as string]: `url(${grainTexture()})` }} />
      <h1 className="boxes-heading">Your boxes</h1>
      {lidOpen ? <NewBoxLid onCancel={() => setLidOpen(false)} /> : null}
    </div>
  );
}

function NewBoxLid({ onCancel }: { onCancel: () => void }) {
  const newBox = useApp((s) => s.newBox);
  const [who, setWho] = useState('');
  const [birthday, setBirthday] = useState('');
  const [occasion, setOccasion] = useState<Occasion>('graduation');
  const [busy, setBusy] = useState(false);
  const names = splitNames(who);
  const torn = useMemo(
    () => [...tornEdge(0x11d, 'left', 7), ...tornEdge(0x11d, 'right', 7)].join(', '),
    [],
  );

  const open = async () => {
    if (!names.length || busy) return;
    setBusy(true);
    try {
      await newBox({ subjects: names, occasion, ...(birthday ? { birthday } : {}) });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="lid-scrim">
      <form
        className="lid"
        style={{
          backgroundColor: NEW_BOX_COLOR.lid,
          backgroundImage: `url(${cardboardTexture()})`,
        }}
        onSubmit={(e) => {
          e.preventDefault();
          void open();
        }}
      >
        <label className="lid-question" htmlFor="lid-who">
          Who is it for?
        </label>
        <div className="lid-tape">
          <div
            className="lid-tape-strip"
            style={{ clipPath: `polygon(${torn})`, backgroundImage: `url(${tapeTexture()})` }}
          />
          <input
            id="lid-who"
            className="lid-name"
            value={who}
            maxLength={160}
            autoComplete="off"
            spellCheck={false}
            // biome-ignore lint/a11y/noAutofocus: the lid asks one question; the cursor belongs there.
            autoFocus
            onChange={(e) => setWho(e.target.value)}
          />
        </div>
        <div className="lid-row">
          <span className="lid-label">For their</span>
          <fieldset className="lid-occasions" aria-label="Occasion">
            {OCCASIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                aria-pressed={occasion === o.id}
                className={`chip chip--board ${occasion === o.id ? 'chip--on' : ''}`}
                onClick={() => setOccasion(o.id)}
              >
                {o.label}
              </button>
            ))}
          </fieldset>
        </div>
        <div className="lid-row">
          <label className="lid-label" htmlFor="lid-birthday">
            Their birthday
          </label>
          <input
            id="lid-birthday"
            className="lid-date"
            type="date"
            value={birthday}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setBirthday(e.target.value)}
          />
          <span className="lid-hint">if you like</span>
        </div>
        <div className="lid-actions">
          <button type="button" className="button button--board" onClick={onCancel}>
            Not now
          </button>
          <button type="submit" className="button button--ink" disabled={!names.length || busy}>
            Open box
          </button>
        </div>
      </form>
    </div>
  );
}

/** "Mom and Dad", "Ana, Ben & Cy" → separate names. */
export function splitNames(text: string): string[] {
  return text
    .split(/\s*(?:,|&|\band\b)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8);
}
