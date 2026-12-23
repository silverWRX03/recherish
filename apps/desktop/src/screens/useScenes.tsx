/**
 * "Choose scene": the strip of the home movie in the hand, and what its print shows meanwhile. The scene
 * under the hand is a still; let go, it plays once, with its sound. All that changes is `videoPart` and
 * `silent` on the print, and "Another scene" lays a second print of the movie beside it.
 */
import {
  anotherScene,
  chooseScene,
  hasAnother,
  isLeftOut,
  LONGEST_SCENE_SEC,
  SHORTEST_SCENE_SEC,
  soundOff,
  UNSURE,
} from '@recherish/autobuilder';
import { type MoviePart, moviePart, type Placement, type Size } from '@recherish/engine';
import type { Asset, Node, Pose, Project } from '@recherish/schema';
import { type HandTool, Strip, type TableProps } from '@recherish/table';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { MediaCache } from '../app/media.ts';
import { MovieStills } from '../app/stills.ts';
import { useApp } from '../app/store.ts';
import { overStrip } from './views.ts';

/** So long a finger rests before the print gets the sharp picture of that moment. */
const RESTS_MS = 110;
/** While the keys are used, one small step after another, the copy waits until they are done. */
const STEPS_MS = 900;
/** In a shorter movie there is nothing to choose. */
const LEAST_MOVIE_SEC = 2;
const LIMITS = { least: SHORTEST_SCENE_SEC, most: LONGEST_SCENE_SEC };

type MovieNode = Extract<Node, { kind: 'video' }>;

interface Around {
  project: Project;
  media: MediaCache;
  /** The print in the hand, while it is face up. */
  inHand: string | undefined;
  /** How long a movie plays in this look when nobody has chosen its scene. */
  partSec: number;
  placements: ReadonlyMap<string, Placement>;
  viewport: Size | null;
  flyTo: (to: Pose, ms?: number) => void;
  pickUp: (nodeId: string) => void;
  putDown: () => void;
}

export interface Scenes {
  /** Under the print in the hand: "Choose scene", for a home movie in a part of the story. */
  tools: (node: Node) => HandTool[];
  /** The strip is there, and has its own words under it. */
  open: boolean;
  strip: React.ReactNode;
  /** What the table shows on the print meanwhile. */
  scene: TableProps['scene'];
  /** A key while the strip is there: true when it was for this, and for nothing else. */
  key: (e: KeyboardEvent) => boolean;
}

/** Whether a scene of it can be chosen: it is told in the story, and long enough. */
function canChoose(project: Project, node: Node | undefined): node is MovieNode {
  if (node?.kind !== 'video' || node.groupId === UNSURE || isLeftOut(node)) return false;
  const asset = project.assets.find((a) => a.id === node.assetId);
  return (asset?.durationSec ?? 0) >= LEAST_MOVIE_SEC;
}

export function useScenes(around: Around): Scenes {
  const { project, media, inHand, partSec, placements, viewport, flyTo, pickUp } = around;
  const [asked, setAsked] = useState<string | null>(null);
  // Whatever takes the movie out of the hand takes its strip along.
  const isOpen = asked !== null && asked === inHand;
  useEffect(() => {
    if (asked !== null && asked !== inHand) setAsked(null);
  }, [asked, inHand]);

  const found = isOpen ? project.nodes.find((n) => n.id === asked) : undefined;
  const node = canChoose(project, found) ? found : undefined;
  const asset = node && project.assets.find((a) => a.id === node.assetId);

  /** What the print shows: told by the strip, which knows what is under the hand. */
  const [shown, setShown] = useState<TableProps['scene']>(undefined);

  // The print makes room for the strip under it, and takes it back.
  const now = useRef({ placements, viewport });
  now.current = { placements, viewport };
  useEffect(() => {
    const { placements: lying, viewport: vp } = now.current;
    const p = asked === null ? undefined : lying.get(asked);
    if (p && vp) flyTo(overStrip(p, vp), 620);
    if (asked === null) setShown(undefined);
  }, [asked, flyTo]);

  // A second print is taken up as soon as it lies there.
  const [next, setNext] = useState<string | null>(null);
  useEffect(() => {
    if (next === null || !placements.has(next)) return;
    setNext(null);
    pickUp(next);
    setAsked(next);
  }, [next, placements, pickUp]);

  const tools = useCallback(
    (n: Node): HandTool[] =>
      canChoose(project, n) ? [{ label: 'Choose scene', onPress: () => setAsked(n.id) }] : [],
    [project],
  );
  const key = useCallback(
    (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !isOpen) return false;
      setAsked(null);
      return true;
    },
    [isOpen],
  );
  // Without the strip the print is as large again as it was in the hand.
  const wasOpen = useRef(isOpen);
  const back = useRef(pickUp);
  back.current = pickUp;
  useEffect(() => {
    if (wasOpen.current && !isOpen && inHand) back.current(inHand);
    wasOpen.current = isOpen;
  }, [isOpen, inHand]);

  return {
    tools,
    open: node !== undefined,
    scene: node ? shown : undefined,
    key,
    strip:
      node && asset ? (
        <SceneStrip
          key={node.id}
          project={project}
          media={media}
          node={node}
          asset={asset}
          partSec={partSec}
          onShown={setShown}
          onAnother={setNext}
          onDone={around.putDown}
        />
      ) : null,
  };
}

function SceneStrip({
  project,
  media,
  node,
  asset,
  partSec,
  onShown,
  onAnother,
  onDone,
}: {
  project: Project;
  media: MediaCache;
  node: MovieNode;
  asset: Asset;
  partSec: number;
  onShown: (scene: TableProps['scene']) => void;
  onAnother: (nodeId: string) => void;
  onDone: () => void;
}) {
  const commit = useApp((s) => s.commit);
  const long = asset.durationSec as number;
  const nodeId = node.id;
  const { startSec, endSec } = moviePart(node, asset, partSec);
  const scene = useMemo<MoviePart>(() => ({ startSec, endSec }), [startSec, endSec]);

  // Made in an effect, as React makes everything else twice in development and keeps one.
  const [stills, setStills] = useState<MovieStills | null>(null);
  useEffect(() => {
    const name = asset.path.split('/').at(-1) as string;
    const mine = new MovieStills(project.projectId, name, long);
    setStills(mine);
    return () => mine.leave();
  }, [project.projectId, asset.path, long]);
  const version = useSyncExternalStore(
    stills?.subscribe ?? never,
    useCallback(() => stills?.version ?? 0, [stills]),
  );

  /** The moment under the hand; null when nothing is held. */
  const [held, setHeld] = useState<number | null>(null);
  const moment = held ?? startSec;
  useEffect(() => {
    if (!stills) return;
    const timer = setTimeout(() => stills.sharpen(moment), held === null ? 0 : RESTS_MS);
    return () => clearTimeout(timer);
  }, [stills, moment, held]);

  // Every scene that is chosen plays once, and so does the one that Undo brings back.
  const [turn, setTurn] = useState(0);
  const seen = useRef(scene);
  useEffect(() => {
    if (held !== null || seen.current === scene) return;
    seen.current = scene;
    setTurn((n) => n + 1);
  }, [scene, held]);
  // Its copy is made while it lies there still, unless more small steps follow.
  const made = useRef(scene);
  useEffect(() => {
    if (made.current === scene) return;
    const timer = setTimeout(() => {
      made.current = scene;
      media.readyMovies([nodeId]);
    }, STEPS_MS);
    return () => clearTimeout(timer);
  }, [scene, media, nodeId]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` says that there is another still.
  const still = useMemo(() => stills?.at(moment), [stills, moment, version]);
  useEffect(() => {
    const once = held === null && turn > 0 ? { part: scene, turn } : undefined;
    onShown({ nodeId, still, once });
  }, [nodeId, still, held, turn, scene, onShown]);

  const change = useCallback(
    (label: string, how: (p: Project) => Project, mergeKey?: string) => {
      const p = useApp.getState().project;
      if (p) commit(label, () => how(p), mergeKey);
    },
    [commit],
  );
  const onScene = useCallback(
    (part: MoviePart, byKey: boolean) =>
      change(
        'Choose a scene',
        (p) => chooseScene(p, nodeId, part),
        byKey ? `scene:${nodeId}` : undefined,
      ),
    [change, nodeId],
  );
  const onAgain = useCallback(() => setTurn((n) => n + 1), []);
  const another = () => {
    const p = useApp.getState().project;
    const there = p && anotherScene(p, nodeId, partSec);
    if (!there) return;
    commit('Another scene', () => there.project);
    onAnother(there.nodeId);
  };

  const tools: HandTool[] = [
    {
      label: 'Sound off',
      on: node.silent === true,
      onPress: () => change('Sound off', (p) => soundOff(p, nodeId)),
    },
    ...(hasAnother(project, nodeId, partSec) ? [{ label: 'Another scene', onPress: another }] : []),
    { label: 'Done', onPress: onDone },
  ];
  const sideways = node.quarterTurns % 2 === 1;
  const shape = asset.width && asset.height ? asset.width / asset.height : 4 / 3;
  if (!stills) return null;
  return (
    <Strip
      long={long}
      scene={scene}
      chosen={node.videoPart !== undefined}
      limits={LIMITS}
      shape={sideways ? 1 / shape : shape}
      quarterTurns={node.quarterTurns}
      stillAt={stills.near}
      onWant={stills.want}
      onShow={setHeld}
      onScene={onScene}
      onAgain={onAgain}
      tools={tools}
    />
  );
}

const never = () => () => undefined;
