/**
 * The strip of a home movie, and what its print shows while somebody shortens it: on the table (`useScenes.tsx`) and
 * while they watch (`Shorten.tsx`). The scene under the hand is a still; let go, it plays once, with its sound.
 */
import { LONGEST_SCENE_SEC, SHORTEST_SCENE_SEC } from '@recherish/autobuilder';
import { type MoviePart, moviePart } from '@recherish/engine';
import type { Node, Project } from '@recherish/schema';
import { type HandTool, type OnMovieElement, Strip, type TableProps } from '@recherish/table';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { MediaCache } from '../app/media.ts';
import { MovieStills } from '../app/stills.ts';

/** So long a finger rests before the print gets the sharp picture of that moment. */
const RESTS_MS = 110;
/** While the keys are used, one small step after another, the copy waits until they are done. */
const STEPS_MS = 900;
const LIMITS = { least: SHORTEST_SCENE_SEC, most: LONGEST_SCENE_SEC };
/** This near to the beginning and the end it is all of it. */
const ALL_SEC = 0.05;

export type MovieNode = Extract<Node, { kind: 'video' }>;

export function SceneStrip({
  project,
  media,
  node,
  plays,
  partSec,
  atOnce = false,
  onShown,
  onScene,
  onSound,
  more = [],
  onDone,
}: {
  project: Project;
  media: MediaCache;
  /** The home movie's print as it is now, or as somebody would have it. */
  node: MovieNode;
  /** The name by which the movie to play is asked for. */
  plays: string;
  /** How long a movie plays in this look when nobody has chosen its scene. */
  partSec: number;
  /** It plays as soon as the strip is there. */
  atOnce?: boolean;
  onShown: (scene: TableProps['scene']) => void;
  /** A scene was chosen, or none any more. `byKey`: more small steps may follow. */
  onScene: (part: MoviePart | undefined, byKey: boolean) => void;
  onSound: () => void;
  /** What else can be done with it here. */
  more?: readonly HandTool[];
  onDone: () => void;
}) {
  const nodeId = node.id;
  const asset = project.assets.find((a) => a.id === node.assetId);
  const long = asset?.durationSec ?? 0;
  const { startSec, endSec } = moviePart(node, asset, partSec);
  const scene = useMemo<MoviePart>(() => ({ startSec, endSec }), [startSec, endSec]);

  // Made in an effect, as React makes everything else twice in development and keeps one.
  const [stills, setStills] = useState<MovieStills | null>(null);
  const name = asset?.path.split('/').at(-1) ?? '';
  useEffect(() => {
    const mine = new MovieStills(project.projectId, name, long);
    setStills(mine);
    return () => mine.leave();
  }, [project.projectId, name, long]);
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
  const [turn, setTurn] = useState(atOnce ? 1 : 0);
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
      media.readyMovies([plays]);
    }, STEPS_MS);
    return () => clearTimeout(timer);
  }, [scene, media, plays]);

  /** The movie on the print, for the strip to say where in it it is. */
  const video = useRef<{ el: HTMLVideoElement; from: number } | null>(null);
  const onElement = useCallback<OnMovieElement>((_, el, from) => {
    video.current = el && { el, from };
  }, []);
  const playingAt = useCallback(() => {
    const { el, from } = video.current ?? {};
    return !el || el.paused || el.seeking ? null : el.currentTime + (from as number);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` says that there is another still.
  const still = useMemo(() => stills?.at(moment), [stills, moment, version]);
  useEffect(() => {
    const once = held === null && turn > 0 ? { part: scene, turn } : undefined;
    onShown({ nodeId, still, once, onElement });
  }, [nodeId, still, held, turn, scene, onShown, onElement]);

  const isAll = ({ startSec: from, endSec: to }: MoviePart) =>
    from <= ALL_SEC && to >= long - ALL_SEC;
  const all = isAll(scene);
  /** What it was before somebody had all of it: pressed again, that is back. */
  const before = useRef<MoviePart>(undefined);
  // The first dance may be the whole dance, but nobody watches two hours of tape at a party.
  const offersAll = long <= LONGEST_SCENE_SEC && !(all && node.videoPart === undefined);
  const tools: HandTool[] = [
    { label: 'Sound off', on: node.silent === true, onPress: onSound },
    ...(offersAll
      ? [
          {
            label: 'Whole video',
            on: all,
            onPress: () => {
              if (!all) before.current = node.videoPart;
              onScene(all ? before.current : { startSec: 0, endSec: long }, false);
            },
          },
        ]
      : []),
    ...more,
    { label: 'Done', onPress: onDone },
  ];
  const sideways = node.quarterTurns % 2 === 1;
  const shape = asset?.width && asset.height ? asset.width / asset.height : 4 / 3;
  if (!stills || !asset) return null;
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
      onAgain={() => setTurn((n) => n + 1)}
      playingAt={playingAt}
      tools={tools}
    />
  );
}

const never = () => () => undefined;
