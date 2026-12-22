import {
  changeLid,
  isLeftOut,
  LEFT_OUT,
  type Lid as LidWords,
  leaveOut,
  moveTo,
  putBack,
  putIn,
  retell,
  turnPrint,
} from '@recherish/autobuilder';
import {
  type Bounds,
  easingFor,
  fitPose,
  flyPath,
  type Placement,
  placements as placeAll,
  placementBounds,
  printPose,
  type Size,
  unionBounds,
} from '@recherish/engine';
import type { Back, Dress, Node, Pose, Project } from '@recherish/schema';
import { type Arrival, type HandTool, screenToWorld, Table } from '@recherish/table';
import {
  FAVORITES,
  type Favorite,
  lookFor,
  outfitOf,
  THEMES,
  themeFor,
  wearing,
} from '@recherish/themes';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { filesFromDrop, importFiles } from '../app/importer.ts';
import { arrangeStory, canSpell, revealWord } from '../app/letters.ts';
import { MediaCache } from '../app/media.ts';
import { useApp } from '../app/store.ts';
import { fillScreen, giveScreenBack } from '../app/wholeScreen.ts';
import { useStandIns } from '../dev/standIns.ts';
import { TopBar } from '../ui/TopBar.tsx';
import { Lid } from './Lid.tsx';
import { lidToWriteOn } from './ShoeBox.tsx';
import { Watch } from './Watch.tsx';

/** What they love, as the menu shows it: each name with the drawing that stands for it. */
const LOVES = FAVORITES.map(({ id, name, drawings }) => {
  const { strokes, fills } = drawings.set[drawings.sign] as Favorite['drawings']['set'][string];
  return { id, name, sign: { strokes, fills } };
});

/** Only what was chosen: what is left empty isn't kept in the box. */
function filledIn(dress: Dress): Dress {
  const full = (o: object) => Object.entries(o).filter(([, v]) => v !== undefined);
  return Object.fromEntries(
    full(dress)
      .map(([k, v]) => [k, v && typeof v === 'object' ? Object.fromEntries(full(v)) : v] as const)
      .filter(([, v]) => typeof v !== 'object' || Object.keys(v).length > 0),
  );
}

export function TableScreen({ project }: { project: Project }) {
  const { light, commit, undo, redo, closeBox, throwAwayBox, setProblem } = useApp();
  const media = useMemo(() => new MediaCache(project.projectId), [project.projectId]);
  const [mediaVersion, setMediaVersion] = useState(0);
  const [viewport, setViewport] = useState<Size | null>(null);
  const [camera, setCamera] = useState<Pose | null>(null);
  const [turned, setTurned] = useState<ReadonlySet<string>>(new Set());
  /** The photo in the hand shows its picture instead of its back. */
  const [faceUp, setFaceUp] = useState(false);
  /** Prints sliding to new places: one of them, or the whole table. */
  const [glide, setGlide] = useState<{ id: string } | 'all' | null>(null);
  const [lidOpen, setLidOpen] = useState(false);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const [arrivals, setArrivals] = useState<ReadonlyMap<string, Arrival>>(new Map());
  const [incoming, setIncoming] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [watching, setWatching] = useState(false);
  const flight = useRef(0);
  const photosInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);

  media.setProject(project);
  useEffect(() => media.subscribe(() => setMediaVersion(media.version)), [media]);
  useEffect(() => () => media.dispose(), [media]);
  // Development only: lets browser tests see the photos and movies still on their way, and hold
  // movies back. Set here, not as the cache is made: in development React makes it twice and keeps
  // one, and only the one it keeps gets here.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    window.__recherishMedia = media;
    return () => {
      if (window.__recherishMedia === media) delete window.__recherishMedia;
    };
  }, [media]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: warm once per box, not on every edit.
  useEffect(() => {
    // Photos, and the stills on home movies' prints.
    void media.warm(project.assets.filter((a) => a.type !== 'audio').map((a) => a.id));
  }, [media]);

  // Where every print sits; unchanged prints keep the same object so they don't redraw.
  const prevPlacements = useRef(new Map<string, Placement>());
  const placements = useMemo(() => {
    const fresh = placeAll(project);
    if (drag) {
      const p = fresh.get(drag.id);
      if (p) fresh.set(drag.id, { ...p, x: p.x + drag.dx, y: p.y + drag.dy });
    }
    const prev = prevPlacements.current;
    for (const [id, p] of fresh) {
      const old = prev.get(id);
      if (old && samePlacement(old, p)) fresh.set(id, old);
    }
    prevPlacements.current = fresh;
    return fresh;
  }, [project, drag]);

  const overview = useCallback((vp: Size): Pose => wholeTable(placements, vp), [placements]);

  // The first look at a box: the whole table.
  useEffect(() => {
    if (viewport && !camera) setCamera(overview(viewport));
  }, [viewport, camera, overview]);

  // Latest camera and window size, for callbacks that outlive the render they were made in.
  const cameraNow = useRef(camera);
  cameraNow.current = camera;
  const viewportNow = useRef(viewport);
  viewportNow.current = viewport;

  const flyTo = useCallback((to: Pose, ms = 1100) => {
    const from = cameraNow.current;
    const vp = viewportNow.current;
    if (!vp || !from) return;
    const id = ++flight.current;
    const path = flyPath(from, to, vp);
    const ease = easingFor('gentle');
    const start = performance.now();
    const dur = Math.max(ms, path.length * 520);
    const step = (now: number) => {
      if (flight.current !== id) return;
      const k = Math.min((now - start) / dur, 1);
      setCamera(path.at(ease(k)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, []);

  // Where the camera was before a photo was picked up, to put it back down there.
  const beforeTurn = useRef<Pose | null>(null);
  const placementsNow = useRef(placements);
  placementsNow.current = placements;

  const onCameraChange = useCallback((pose: Pose) => {
    flight.current += 1; // a hand on the table stops any camera flight
    beforeTurn.current = null;
    setCamera(pose);
  }, []);

  const glideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(glideTimer.current), []);
  const slide = useCallback((what: { id: string } | 'all') => {
    clearTimeout(glideTimer.current);
    setGlide(what);
    glideTimer.current = setTimeout(() => setGlide(null), what === 'all' ? 1700 : 1100);
  }, []);

  const putDown = useCallback(() => {
    setTurned((prev) => (prev.size ? new Set() : prev));
    setFaceUp(false);
    const back = beforeTurn.current;
    beforeTurn.current = null;
    if (back) flyTo(back, 900);
  }, [flyTo]);

  /**
   * Click a print: pick it up, close enough to see. A photo turns over to be written on; a home
   * movie plays in place, with its sound. Again: put it down.
   */
  const onToggleTurn = useCallback(
    (nodeId: string) => {
      if (turnedNow.current.has(nodeId)) {
        putDown();
        return;
      }
      const p = placementsNow.current.get(nodeId);
      const vp = viewportNow.current;
      const node = projectNow.current.nodes.find((n) => n.id === nodeId);
      if (!p || !vp || !node || node.kind === 'note') return;
      if (!turnedNow.current.size) beforeTurn.current = cameraNow.current;
      setTurned(new Set([nodeId]));
      setFaceUp(false);
      flyTo(inHand(p, vp), 900);
    },
    [flyTo, putDown],
  );
  const turnedNow = useRef(turned);
  turnedNow.current = turned;
  const projectNow = useRef(project);
  projectNow.current = project;

  // ---- Changes to the box ----------------------------------------------------------------------
  const dragNow = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const onDragNode = useCallback(
    (nodeId: string, dx: number, dy: number, done: boolean) => {
      const d = dragNow.current;
      if (!done) {
        flight.current += 1; // the view holds still, or the photo would slide out of the hand
        const next =
          d && d.id === nodeId
            ? { id: nodeId, dx: d.dx + dx, dy: d.dy + dy }
            : { id: nodeId, dx, dy };
        dragNow.current = next;
        setDrag(next);
        return;
      }
      dragNow.current = null;
      setDrag(null);
      if (!d) return;
      const p = projectNow.current;
      const node = p.nodes.find((n) => n.id === d.id);
      const placed = placeAll(p).get(d.id);
      if (!node || !placed) return;
      const at = { ...placed, x: placed.x + d.dx, y: placed.y + d.dy };
      if (node.kind === 'note') {
        // A card is only moved about: it stays with its pile.
        commit('Move a card', (draft) => {
          const n = draft.nodes.find((x) => x.id === d.id);
          if (!n) return;
          n.transform.x += d.dx;
          n.transform.y += d.dy;
          n.pinned = true;
        });
        return;
      }
      // Dropped on another pile, the print joins that pile and its chapter.
      const pile = pileUnder(p, d.id, at);
      const home = pile?.groupId ?? node.groupId;
      const label =
        home === node.groupId
          ? 'Move a photo'
          : home === LEFT_OUT
            ? 'Leave out'
            : isLeftOut(node)
              ? 'Put back'
              : 'Move to another pile';
      if (pile?.onCard) {
        // Dropped on the pile's card it would lie under it: it slides to a free place instead.
        slide({ id: d.id });
        commit(label, () => putIn(p, d.id, home));
      } else {
        commit(label, () => moveTo(p, d.id, home, at));
      }
    },
    [commit, slide],
  );

  /** Out of the story, or back into it: the print slides over to its pile. */
  const setAside = useCallback(
    (nodeId: string) => {
      const p = useApp.getState().project;
      const vp = viewportNow.current;
      const node = p?.nodes.find((n) => n.id === nodeId);
      if (!p || !vp || !node) return;
      const back = isLeftOut(node);
      const next = back ? putBack(p, nodeId) : leaveOut(p, nodeId);
      const lay = new Map(p.nodes.map((n) => [n.id, n.transform]));
      const others = next.nodes.some((n) => n.id !== nodeId && lay.get(n.id) !== n.transform);
      slide(others && back ? 'all' : { id: nodeId });
      const from = beforeTurn.current ?? cameraNow.current;
      beforeTurn.current = null;
      setTurned(new Set());
      setFaceUp(false);
      commit(back ? 'Put back' : 'Leave out', () => next);
      // Seen whole before, the table is seen whole again, with every pile on it.
      const whole = from && samePose(from, wholeTable(placeAll(p), vp));
      if (from) flyTo(whole ? wholeTable(placeAll(next), vp) : from, 900);
    },
    [commit, flyTo, slide],
  );

  /** A quarter turn, seen face up. */
  const turnPicture = useCallback(
    (nodeId: string) => {
      const p = useApp.getState().project;
      const vp = viewportNow.current;
      if (!p || !vp) return;
      const next = turnPrint(p, nodeId);
      setFaceUp(true);
      commit('Rotate', () => next);
      const placed = placeAll(next).get(nodeId);
      if (placed) flyTo(inHand(placed, vp), 700);
    },
    [commit, flyTo],
  );

  const handTools = useCallback(
    (node: Node): HandTool[] => [
      ...(node.kind === 'photo'
        ? [{ label: 'Turn over', onPress: () => setFaceUp((up) => !up) }]
        : []),
      { label: 'Rotate', onPress: () => turnPicture(node.id) },
      { label: isLeftOut(node) ? 'Put back' : 'Leave out', onPress: () => setAside(node.id) },
    ],
    [turnPicture, setAside],
  );

  const onBackChange = useCallback(
    (nodeId: string, back: Back) => {
      const p = projectNow.current;
      const node = p.nodes.find((n) => n.id === nodeId);
      if (!node || node.kind === 'note') return;
      const withBack: Project = {
        ...p,
        nodes: p.nodes.map((n) => (n.id === nodeId && n.kind !== 'note' ? { ...n, back } : n)),
      };
      // A note that joins or leaves the story changes where Watch stops; re-plan the stops.
      const changesStory = tellsInWatch(node.back) !== tellsInWatch(back);
      commit(
        'Write on the back',
        () => (changesStory ? retell(withBack) : withBack),
        `back:${nodeId}`,
      );
    },
    [commit],
  );

  // ---- Adding photos ----------------------------------------------------------------------------
  const addFiles = useCallback(
    async (files: File[]) => {
      if (busy || !files.length) return;
      setBusy(true);
      setIncoming([]);
      try {
        const base = useApp.getState().project ?? project;
        const known = new Set(
          base.assets.map((a) => a.contentHash).filter((h): h is string => Boolean(h)),
        );
        const result = await importFiles(base.projectId, files, known, media, (url) =>
          setIncoming((prev) => [...prev.slice(-36), url]),
        );
        if (result.assets.length) {
          const fresh = useApp.getState().project ?? base;
          const before = new Set(fresh.nodes.map((n) => n.id));
          const built = arrangeStory({ ...fresh, assets: [...fresh.assets, ...result.assets] });
          // The new prints fly out of the open box at the bottom of the screen.
          const vp = viewportNow.current;
          const cam = cameraNow.current;
          const from =
            cam && vp
              ? screenToWorld(vp.width / 2, vp.height - 90, cam, vp, cam.zoom)
              : { x: 0, y: 0 };
          const fresh2 = built.nodes.filter((n) => !before.has(n.id));
          const step = Math.min(14, 1500 / Math.max(fresh2.length, 1));
          setArrivals(
            new Map(
              fresh2.map((n, i) => [n.id, { x: from.x, y: from.y, delayMs: Math.round(i * step) }]),
            ),
          );
          if (before.size) slide('all');
          commit('Add photos', () => built);
          setTimeout(() => {
            const now = viewportNow.current;
            if (now) flyTo(wholeTable(placeAll(built), now), 1400);
          }, 250);
          setTimeout(() => setArrivals(new Map()), 3200);
        }
        if (result.notYet && result.moviesNotYet)
          setProblem('Some photos and movies couldn’t be added yet.');
        else if (result.notYet) setProblem('Some photos couldn’t be opened yet.');
        else if (result.moviesNotYet) setProblem('Some movies can’t be played yet.');
        else if (!result.assets.length && result.duplicates)
          setProblem('These are already in the box.');
      } catch (err) {
        console.error(err);
        setProblem('Those photos couldn’t be added. Try again?');
      } finally {
        setBusy(false);
        setTimeout(() => setIncoming([]), 900);
      }
    },
    [busy, project, media, commit, flyTo, slide, setProblem],
  );

  useStandIns(project, addFiles, busy);

  // ---- The keepsake's choices: the name made of photos, and the look ------------------------------
  // Both change only what Watch shows; the table stays as it is (Decided #19).
  const spelling = project.reveal.kind === 'name';
  const toggleSpell = useCallback(() => {
    const on = projectNow.current.reveal.kind !== 'name';
    commit(on ? 'Spell the name' : 'No name', (draft) => {
      draft.reveal = on ? { kind: 'name', at: 'opening' } : { kind: 'none', at: 'opening' };
    });
  }, [commit]);
  const look = themeFor(project.theme.themeId);
  const chooseLook = useCallback(
    (id: string) => {
      const next = themeFor(id);
      commit('Choose a look', (draft) => {
        draft.theme = { ...draft.theme, themeId: next.id, themeVersion: next.version };
      });
    },
    [commit],
  );

  const chooseFavorite = useCallback(
    (id: string | undefined) => {
      commit('Choose what they love', (draft) => {
        const { favoriteId: _was, ...theme } = draft.theme;
        draft.theme = id ? { ...theme, favoriteId: id } : theme;
        // Without one for the story, no part keeps its own either.
        if (!id) for (const c of draft.chapters) delete c.favoriteId;
      });
    },
    [commit],
  );
  const choosePartFavorite = useCallback(
    (chapterId: string, id: string | undefined) => {
      commit('Choose what they love', (draft) => {
        const c = draft.chapters.find((q) => q.id === chapterId);
        if (!c) return;
        if (id) c.favoriteId = id;
        else delete c.favoriteId;
      });
    },
    [commit],
  );

  /** Changes how what they love is dressed; what is left empty isn't kept. */
  const dressUp = useCallback(
    (label: string, change: (dress: Dress) => Dress) => {
      commit(label, (draft) => {
        const { dress, ...theme } = draft.theme;
        const next = filledIn(change({ ...dress }));
        draft.theme = Object.keys(next).length ? { ...theme, dress: next } : theme;
      });
    },
    [commit],
  );
  /** Each favorite in this box that has a team or someone drawn, dressed as it is now. */
  const { dress } = project.theme;
  const theirs = [
    ...new Set([project.theme.favoriteId, ...project.chapters.map((c) => c.favoriteId)]),
  ]
    .flatMap((id) => FAVORITES.find((f) => f.id === id) ?? [])
    .filter((f) => f.wears.team || f.wears.skin || f.wears.outfits)
    .map((f) => ({ sheet: wearing(f, dress), outfit: outfitOf(f, dress) }));

  // ---- The lid ----------------------------------------------------------------------------------
  const closeLid = useCallback(() => setLidOpen(false), []);
  const writeLid = useCallback(
    async (lid: LidWords) => {
      setLidOpen(false);
      const p = useApp.getState().project;
      if (!p || sameLid(p, lid)) return;
      let next = changeLid(p, lid);
      // The look made for the old day gives way to the one made for the new; one chosen by hand stays.
      if (p.theme.themeId === lookFor(p.meta.occasion).id) {
        const look = lookFor(lid.occasion);
        next = { ...next, theme: { ...next.theme, themeId: look.id, themeVersion: look.version } };
      }
      const sorted = p.meta.birthday !== lid.birthday && next.nodes.length > 0;
      if (sorted) slide('all');
      commit('Write on the lid', () => next);
      const vp = viewportNow.current;
      if (sorted && vp) flyTo(wholeTable(placeAll(next), vp), 1500);
    },
    [commit, flyTo, slide],
  );

  // ---- Watch ------------------------------------------------------------------------------------
  const watchingNow = useRef(false);
  const watch = useCallback(() => {
    setTurned(new Set());
    setFaceUp(false);
    watchingNow.current = true;
    setWatching(true);
    void fillScreen().then(() => {
      // Closed again before the screen was given: hand it straight back.
      if (!watchingNow.current) giveScreenBack();
    });
  }, []);
  const endWatch = useCallback(() => {
    watchingNow.current = false;
    giveScreenBack();
    setWatching(false);
  }, []);

  // ---- Keys -------------------------------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (watching || lidOpen) return;
      const typing = (e.target as HTMLElement).closest('input, textarea');
      if (typing) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (e.key === 'Escape') {
        putDown();
      } else if (e.key === 'Delete' && turnedNow.current.size) {
        // Never deleted: it goes to the pile of photos left out.
        const id = [...turnedNow.current][0] as string;
        if (!isLeftOut(projectNow.current.nodes.find((n) => n.id === id))) setAside(id);
      } else if (e.key === 'Home' && viewport) {
        flyTo(overview(viewport));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [watching, lidOpen, undo, redo, viewport, flyTo, overview, putDown, setAside]);

  const chapters = useMemo(
    () => [...project.chapters].sort((a, b) => a.order - b.order),
    [project.chapters],
  );
  const groupPose = (groupId: string): Pose | null => {
    if (!viewport) return null;
    const ids = project.nodes.filter((n) => n.groupId === groupId).map((n) => n.id);
    const b = unionBounds(
      ids
        .map((id) => placements.get(id))
        .filter((p): p is Placement => !!p)
        .map(placementBounds),
    );
    return b ? fitPose(b, viewport, 0.84) : null;
  };

  const empty = project.nodes.length === 0;
  const storyReady = project.camera.stops.length > 1;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: dropping photos anywhere is a shortcut; Add Photos does the same from the keyboard.
    <div
      className={`screen table-screen table-screen--${light}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDropping(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDropping(false);
        void filesFromDrop(e.dataTransfer.items).then(addFiles);
      }}
    >
      {camera && watching ? null : camera ? (
        <Table
          project={project}
          placements={placements}
          camera={camera}
          mode="edit"
          light={light}
          srcFor={media.srcFor}
          mediaVersion={mediaVersion}
          movieFor={media.movieFor}
          moviePartSec={look.motion.moviePart}
          turned={turned}
          faceUp={faceUp}
          handTools={handTools}
          glide={glide === 'all' && !drag}
          glideId={glide && glide !== 'all' && !drag ? glide.id : null}
          draggingId={drag?.id ?? null}
          arrivals={arrivals}
          onCameraChange={onCameraChange}
          onDragNode={onDragNode}
          onToggleTurn={onToggleTurn}
          onBackChange={onBackChange}
          onViewport={setViewport}
        />
      ) : (
        <Measure onSize={setViewport} />
      )}

      <TopBar
        onBoxes={closeBox}
        onChoosePhotos={() => photosInput.current?.click()}
        onChooseFolder={() => folderInput.current?.click()}
        onWatch={watch}
        canWatch={storyReady && !busy}
        spell={
          spelling || (canSpell(project) && !project.theme.favoriteId)
            ? { word: revealWord(project), on: spelling, toggle: toggleSpell }
            : undefined
        }
        look={{
          current: look.id,
          options: THEMES.map((t) => ({ id: t.id, name: t.name })),
          choose: chooseLook,
        }}
        loves={
          empty
            ? undefined
            : {
                current: project.theme.favoriteId,
                options: LOVES,
                choose: chooseFavorite,
                parts: [...project.chapters]
                  .sort((a, b) => a.order - b.order)
                  .map((c) => ({ id: c.id, title: c.title, own: c.favoriteId })),
                choosePart: choosePartFavorite,
              }
        }
        theirs={
          theirs.length
            ? {
                items: theirs,
                looks: { skin: dress?.skin, hair: dress?.hair, figure: dress?.figure },
                onTeam: (id, colors) =>
                  dressUp('Choose team colors', (d) => ({
                    ...d,
                    teams: { ...d.teams, [id]: colors },
                  })),
                onOutfit: (id, outfit) =>
                  dressUp('Choose a suit', (d) => ({
                    ...d,
                    outfits: { ...d.outfits, [id]: outfit },
                  })),
                onSkin: (skin) => dressUp('Choose skin', (d) => ({ ...d, skin })),
                onHair: (change) =>
                  dressUp('Choose hair', (d) => ({ ...d, hair: { ...d.hair, ...change } })),
                onFigure: (figure) => dressUp('Choose a figure', (d) => ({ ...d, figure })),
              }
            : undefined
        }
      />
      <button
        type="button"
        className="box-name"
        title="Open the lid"
        disabled={busy}
        onClick={() => {
          putDown();
          setLidOpen(true);
        }}
      >
        {project.meta.title}
      </button>

      {empty && !busy ? (
        <div className="empty">
          <p className="empty-line">Tip your photos onto the table.</p>
          <p className="empty-hint">Drop a folder here, or press Add Photos.</p>
        </div>
      ) : null}

      {chapters.length > 0 && !empty ? (
        // With a photo in the hand they step back: there is only the photo, and what to do with it.
        <nav className={`pills${turned.size ? ' pills--away' : ''}`} aria-label="Chapters">
          <button
            type="button"
            className="chip chip--on-wood"
            onClick={() => viewport && flyTo(overview(viewport))}
          >
            Whole table
          </button>
          {chapters.map((c) => (
            <button
              key={c.id}
              type="button"
              className="chip chip--on-wood"
              onClick={() => {
                const pose = groupPose(c.groupId);
                if (pose) flyTo(pose);
              }}
            >
              {c.title}
            </button>
          ))}
        </nav>
      ) : null}

      {busy || incoming.length ? (
        <div className={`incoming ${busy ? '' : 'incoming--done'}`} aria-live="polite">
          <div className="incoming-pile">
            {incoming.map((url, i) => (
              <img
                key={url}
                src={url}
                alt=""
                className="incoming-photo"
                style={{
                  ['--r' as string]: `${((i * 47) % 23) - 11}deg`,
                  ['--x' as string]: `${((i * 31) % 41) - 20}px`,
                }}
              />
            ))}
          </div>
          {busy ? <p className="incoming-line">Adding photos…</p> : null}
        </div>
      ) : null}

      {dropping ? <div className="drop-glow">Let go to add them</div> : null}

      <input
        ref={photosInput}
        type="file"
        accept="image/*,video/mp4,video/quicktime,.mp4,.m4v,.mov"
        multiple
        hidden
        onChange={(e) => {
          void addFiles([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInput}
        type="file"
        multiple
        hidden
        {...{ webkitdirectory: '' }}
        onChange={(e) => {
          void addFiles([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />

      {watching ? <Watch project={project} media={media} light={light} onClose={endWatch} /> : null}

      {lidOpen ? (
        <Lid
          color={lidToWriteOn(project.projectId)}
          written={project.meta}
          done="Done"
          onDone={writeLid}
          onCancel={closeLid}
          onThrowAway={throwAwayBox}
        />
      ) : null}
    </div>
  );
}

/** The whole table, a little air around it. */
function wholeTable(placements: ReadonlyMap<string, Placement>, vp: Size): Pose {
  const b = unionBounds([...placements.values()].map(placementBounds));
  return b ? fitPose(b, vp, 0.86) : { x: 0, y: 0, zoom: 1, rotationDeg: 0 };
}

/** A print held up to look at, with room under it for what can be done with it. */
function inHand(p: Placement, vp: Size): Pose {
  const pose = printPose(p, { width: vp.width, height: vp.height * 0.9 });
  return { ...pose, y: pose.y - (vp.height * 0.02) / pose.zoom };
}

function samePose(a: Pose, b: Pose): boolean {
  return (
    Math.abs(a.zoom / b.zoom - 1) < 0.02 &&
    Math.hypot(a.x - b.x, a.y - b.y) * b.zoom < 12 &&
    Math.abs(a.rotationDeg - b.rotationDeg) < 0.1
  );
}

function sameLid(p: Project, lid: LidWords): boolean {
  const { subjects, occasion, birthday } = p.meta;
  return (
    subjects.join('\n') === lid.subjects.join('\n') &&
    occasion === lid.occasion &&
    birthday === lid.birthday
  );
}

/**
 * The pile a print was dropped on: the chapter pile (or a pile beside the story) whose prints or
 * card lie under the drop, nearest first, and whether it was the card.
 */
function pileUnder(
  project: Project,
  nodeId: string,
  at: { x: number; y: number },
): { groupId: string; onCard: boolean } | undefined {
  const placed = placeAll(project);
  const holds = (p: Placement, pad: number) => within(placementBounds(p), at, pad);
  const card = project.nodes.find((n) => {
    const p = n.kind === 'note' ? placed.get(n.id) : undefined;
    return p !== undefined && holds(p, 0);
  });
  if (card) return { groupId: card.groupId, onCard: true };
  const piles = new Map<string, Placement[]>();
  for (const n of project.nodes) {
    const p = placed.get(n.id);
    if (n.id === nodeId || !p) continue;
    piles.set(n.groupId, [...(piles.get(n.groupId) ?? []), p]);
  }
  let best: { groupId: string; d: number } | undefined;
  for (const [groupId, all] of piles) {
    const b = unionBounds(all.map(placementBounds));
    if (!b || !within(b, at, 60)) continue;
    const d = Math.min(...all.map((p) => Math.hypot(p.x - at.x, p.y - at.y)));
    if (!best || d < best.d) best = { groupId, d };
  }
  return best && { groupId: best.groupId, onCard: false };
}

function within(b: Bounds, at: { x: number; y: number }, pad: number): boolean {
  return (
    at.x >= b.minX - pad && at.x <= b.maxX + pad && at.y >= b.minY - pad && at.y <= b.maxY + pad
  );
}

/** Whether a photo's back is turned over for everyone during Watch. */
function tellsInWatch(back: Back | undefined): boolean {
  return Boolean(back?.inStory && (back.note?.trim() || back.voiceAssetId));
}

function samePlacement(a: Placement, b: Placement): boolean {
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.scale === b.scale &&
    a.rotationDeg === b.rotationDeg &&
    a.base.width === b.base.width &&
    a.base.height === b.base.height
  );
}

function Measure({ onSize }: { onSize: (s: Size) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) onSize({ width: el.clientWidth, height: el.clientHeight });
  }, [onSize]);
  return <div ref={ref} style={{ position: 'absolute', inset: 0 }} />;
}
