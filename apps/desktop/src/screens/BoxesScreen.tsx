import { rng } from '@recherish/engine';
import { grainTexture, TILE_WORLD, useWood, woodLevels } from '@recherish/table';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fault } from '../app/faults.ts';
import { choose, counted, keepForTheNext, keptForTheNext, onDrag } from '../app/fromPC.ts';
import { thumbName } from '../app/smallCopies.ts';
import { type BoxSummary, keptOnPC, smallCopy } from '../app/storage.ts';
import { useApp } from '../app/store.ts';
import { About } from '../ui/About.tsx';
import { Gear, GearEnd, type ToRead } from '../ui/Gear.tsx';
import { GettingPhotos } from '../ui/GettingPhotos.tsx';
import { CantReach } from './CantReach.tsx';
import { Lid } from './Lid.tsx';
import { BOX, colorFor, NEW_BOX_COLOR, ShoeBox, seedOf } from './ShoeBox.tsx';
import { WHEN_IT_OPENS } from './useAdding.ts';
import '../styles/boxes.css';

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

interface Shelf {
  spots: Spot[];
  width: number;
  depth: number;
}

/** Boxes stand in rows, the newest at the front; the empty new box waits at the end. */
function arrange(keys: string[], rows: number): Shelf {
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

/** As large as the window allows, smaller when there are more boxes than fit. */
function scaleOf(shelf: Shelf, viewport: { width: number; height: number }): number {
  const leaning = Math.cos((TILT_DEG * Math.PI) / 180);
  return Math.min(
    viewport.width / 820,
    viewport.height / 690,
    (viewport.width * 0.84) / shelf.width,
    (viewport.height * 0.66) / (shelf.depth * leaning + BOX.height * 2.2),
  );
}

/** In as many rows as show the boxes largest: side by side in a wide window, deeper in a tall one. */
function fitShelf(keys: string[], viewport: { width: number; height: number }) {
  let best: { shelf: Shelf; scale: number } | undefined;
  for (let rows = 1; rows <= keys.length; rows++) {
    const shelf = arrange(keys, rows);
    const scale = scaleOf(shelf, viewport);
    if (!best || scale > best.scale * 1.02) best = { shelf, scale };
  }
  return best as { shelf: Shelf; scale: number };
}

/** On a lid: how many photos, or how many movies if those are all there is. Nothing on an empty box. */
const whatIsIn = ({ photoCount, movieCount }: BoxSummary) =>
  counted(photoCount, photoCount ? 0 : movieCount) || undefined;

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
        const url =
          (await smallCopy(b.id, thumbName(b.coverAssetId, 480)).catch(() => null)) ??
          (await smallCopy(b.id, thumbName(b.coverAssetId, 160)).catch(() => null));
        if (!url) continue;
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
/** How often it is looked again, by itself, for a box that can't be reached. */
const LOOK_AGAIN_MS = 10_000;

export function BoxesScreen() {
  const { boxes, refreshBoxes, openBox, newBox, bringing, bringIn, light, cantReach, leaveIt } =
    useApp();
  const [lidOpen, setLidOpen] = useState(false);
  const closeLid = useCallback(() => setLidOpen(false), []);
  const [opening, setOpening] = useState<string | null>(null);
  /** The sheet of paper they are reading. */
  const [reading, setReading] = useState<ToRead | null>(null);
  const closeSheet = useCallback(() => setReading(null), []);
  const wood = useWood();
  const covers = useCovers(boxes);
  const viewport = useViewport();
  const openTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    void refreshBoxes();
  }, [refreshBoxes]);
  useEffect(() => () => clearTimeout(openTimer.current), []);
  // The slip doesn't wait here for them while they are at the table.
  useEffect(() => leaveIt, [leaveIt]);

  // A stick is put in again, or the drive wakes up: the box is there without anybody asking.
  const someAway = boxes.some((b) => b.away);
  useEffect(() => {
    if (!someAway) return;
    const look = () => void refreshBoxes().catch((err) => fault('shelf', err));
    const timer = setInterval(look, LOOK_AGAIN_MS);
    window.addEventListener('focus', look);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', look);
    };
  }, [someAway, refreshBoxes]);

  // A box folder from a stick or another PC, dropped on the shelf (S8).
  const [dropping, setDropping] = useState(false);
  const busy = lidOpen || opening !== null || reading !== null;
  /** What is dropped now is for the box that is about to open. */
  const aboutToOpen = lidOpen || opening !== null;
  useEffect(() => {
    if (!keptOnPC) return;
    // No box opened after all.
    if (!aboutToOpen) for (const { held } of keptForTheNext()) void bringIn(held);
    return onDrag(({ over, held, sounds = 0 }) => {
      setDropping(over);
      if (held === undefined) return;
      if (!aboutToOpen) return void bringIn(held);
      keepForTheNext({ held, sounds });
      useApp.getState().setProblem(WHEN_IT_OPENS);
    });
  }, [aboutToOpen, bringIn]);
  /** The same with Windows' own chooser, for whoever has never dropped a folder anywhere. */
  const [choosing, setChoosing] = useState(false);
  const bring = async () => {
    setChoosing(true);
    try {
      const held = await choose('folders');
      if (held !== null) await bringIn(held, true);
    } catch (err) {
      fault('bringIn', err);
    } finally {
      setChoosing(false);
    }
  };

  const { shelf, scale } = useMemo(
    () => fitShelf([...boxes.map((b) => b.id), NEW], viewport),
    [boxes, viewport],
  );

  const tileW = TILE_WORLD.width * WOOD_SCALE;
  const tileH = TILE_WORLD.height * WOOD_SCALE;
  const dpr = window.devicePixelRatio || 1;
  const level = wood.levels[woodLevels(wood, tileW * scale * 1.35 * dpr).fine];
  // The app opens here, a moment before the wood is painted: it comes into focus over a rough one.
  const [rough, setRough] = useState(wood.ready ? undefined : level);
  if (rough !== undefined && !wood.ready && rough !== level) setRough(level);
  // Only as much table as the window can see, from the near edge to where it fades out.
  const table = {
    left: -2400 / scale,
    top: -1700 / scale,
    width: 4800 / scale,
    height: 3100 / scale,
    backgroundSize: `${tileW}px ${tileH}px`,
  };

  const byId = new Map(boxes.map((b) => [b.id, b]));
  const open = (id: string) => {
    if (opening) return;
    // The lid stays on one that can't be reached: nobody may think that it is empty.
    if (byId.get(id)?.away) return void openBox(id);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) {
      void openBox(id);
      return;
    }
    setOpening(id);
    // One that can't be opened is put down again, or none of the others could be taken up.
    openTimer.current = setTimeout(() => void openBox(id).then(() => setOpening(null)), 430);
  };

  const pressed = cantReach && byId.get(cantReach.id);
  // It is back by itself: there is nothing left to say. (Looking again, the slip opens the box itself.)
  const isBack = cantReach !== null && !cantReach.looking && !pressed?.away;
  useEffect(() => {
    if (isBack) leaveIt();
  }, [isBack, leaveIt]);

  return (
    <div className={`boxes-screen boxes-screen--${light}${lidOpen ? ' boxes-screen--lid' : ''}`}>
      <div
        className="desk"
        aria-hidden={lidOpen}
        // In a big window the boxes are bigger, and seen from as much further away: never stretched.
        style={{ perspective: Math.max(2100, 1615 * scale) }}
      >
        <div
          className="desk-plane"
          style={{ transform: `rotateX(${TILT_DEG}deg) scale3d(${scale}, ${scale}, ${scale})` }}
        >
          {rough !== undefined ? (
            <div className="desk-wood" style={{ ...table, backgroundImage: `url(${rough})` }} />
          ) : null}
          {wood.ready ? (
            <div
              className={`desk-wood${rough !== undefined ? ' desk-wood--arriving' : ''}`}
              style={{ ...table, backgroundImage: `url(${level})` }}
              onAnimationEnd={() => setRough(undefined)}
            />
          ) : null}
          {shelf.spots.map((spot) => {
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
                away={b.away !== undefined}
                note={b.away ? 'Can’t be reached' : whatIsIn(b)}
                peek={covers.get(b.id)}
                peekTurns={b.coverTurns}
                full={whatIsIn(b) !== undefined}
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
      <div className="boxes-corner">
        {keptOnPC ? (
          <button
            type="button"
            className="boxes-bring"
            disabled={busy || choosing || bringing}
            onClick={() => void bring()}
          >
            Bring box
          </button>
        ) : null}
        <Gear words="Settings">{(close) => <GearEnd close={close} onRead={setReading} />}</Gear>
      </div>
      {pressed?.away && !opening && !lidOpen ? (
        <CantReach key={pressed.id} box={{ ...pressed, away: pressed.away }} />
      ) : null}
      {dropping ? (
        <div className="drop-glow">{aboutToOpen ? WHEN_IT_OPENS : 'Drop a box here'}</div>
      ) : null}
      {bringing ? (
        <div className="incoming" role="status">
          <p className="incoming-line">Copying the box…</p>
        </div>
      ) : null}
      {lidOpen ? (
        <Lid color={NEW_BOX_COLOR.lid} done="Open box" onDone={newBox} onCancel={closeLid} />
      ) : null}
      {reading === 'photos' ? <GettingPhotos onClose={closeSheet} /> : null}
      {reading === 'about' ? <About onClose={closeSheet} /> : null}
    </div>
  );
}
