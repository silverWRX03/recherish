/**
 * "Shorten" on the table: the strip of the home movie in the hand (`SceneStrip.tsx`). All that changes is `videoPart`
 * and `silent` on the print, and "Another scene" lays a second print of the movie beside it.
 */
import {
  anotherScene,
  chooseScene,
  hasAnother,
  isLeftOut,
  soundOff,
  UNSURE,
} from '@recherish/autobuilder';
import type { MoviePart, Placement, Size } from '@recherish/engine';
import type { Node, Pose, Project } from '@recherish/schema';
import type { HandTool, TableProps } from '@recherish/table';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MediaCache } from '../app/media.ts';
import { useApp } from '../app/store.ts';
import { type MovieNode, SceneStrip } from './SceneStrip.tsx';
import { overStrip } from './views.ts';

/** In a shorter movie there is nothing to choose. */
const LEAST_MOVIE_SEC = 2;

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
  /** Under the print in the hand: "Shorten", for a home movie in a part of the story. */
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
export function canChoose(project: Project, node: Node | undefined): node is MovieNode {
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
      canChoose(project, n) ? [{ label: 'Shorten', onPress: () => setAsked(n.id) }] : [],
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
        <OnTable
          key={node.id}
          project={project}
          media={media}
          node={node}
          partSec={partSec}
          onShown={setShown}
          onAnother={setNext}
          onDone={around.putDown}
        />
      ) : null,
  };
}

function OnTable({
  project,
  media,
  node,
  partSec,
  onShown,
  onAnother,
  onDone,
}: {
  project: Project;
  media: MediaCache;
  node: MovieNode;
  partSec: number;
  onShown: (scene: TableProps['scene']) => void;
  onAnother: (nodeId: string) => void;
  onDone: () => void;
}) {
  const commit = useApp((s) => s.commit);
  const nodeId = node.id;
  const change = useCallback(
    (label: string, how: (p: Project) => Project, mergeKey?: string) => {
      const p = useApp.getState().project;
      if (p) commit(label, () => how(p), mergeKey);
    },
    [commit],
  );
  const onScene = useCallback(
    (part: MoviePart | undefined, byKey: boolean) =>
      change('Shorten', (p) => chooseScene(p, nodeId, part), byKey ? `scene:${nodeId}` : undefined),
    [change, nodeId],
  );
  const another = () => {
    const p = useApp.getState().project;
    const there = p && anotherScene(p, nodeId, partSec);
    if (!there) return;
    commit('Another scene', () => there.project);
    onAnother(there.nodeId);
  };
  return (
    <SceneStrip
      project={project}
      media={media}
      node={node}
      plays={nodeId}
      partSec={partSec}
      onShown={onShown}
      onScene={onScene}
      onSound={() => change('Sound off', (p) => soundOff(p, nodeId))}
      more={
        hasAnother(project, nodeId, partSec) ? [{ label: 'Another scene', onPress: another }] : []
      }
      onDone={onDone}
    />
  );
}
