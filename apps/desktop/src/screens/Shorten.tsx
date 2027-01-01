/**
 * "Shorten" while somebody watches (docs/phases/phase-look-over.md, step 3): the home movie the story is paused at lies
 * there large, with its strip under it. Nothing in the box changes before "Done": a story is laid out anew for every
 * change, and here somebody drags a frame back and forth until it is right. Only when the window closes the box has it
 * without that.
 */
import { LONGEST_SCENE_SEC, sceneIn } from '@recherish/autobuilder';
import { baseSize, type MoviePart, moviePart } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import { Print, SAVE_NOW, type TableProps } from '@recherish/table';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type MediaCache, TRIED } from '../app/media.ts';
import { type MovieNode, SceneStrip } from './SceneStrip.tsx';
import './shorten.css';

/** What somebody would have of a home movie: a part of it, or what the look takes, and whether it is heard. */
export interface Shortened {
  videoPart: MoviePart | undefined;
  silent: boolean;
}

/** How much of the window the strip needs, in dots, and how much stays free beside the movie. */
const STRIP_HIGH = 272;
const FREE = 28;

export function Shorten({
  project,
  media,
  node: first,
  partSec,
  onDone,
}: {
  project: Project;
  media: MediaCache;
  node: MovieNode;
  partSec: number;
  /** `leaving`: there may be no time for anything after this, and the sheet stays as it is. */
  onDone: (how: Shortened, leaving?: boolean) => void;
}) {
  const [node, setNode] = useState(first);
  const asset = project.assets.find((a) => a.id === node.assetId);
  const long = Math.min(asset?.durationSec ?? 0, LONGEST_SCENE_SEC);
  const part = moviePart(node, asset, partSec);
  // Told at every drawing, as the box itself is: the print asks for the movie right after.
  media.tryOut(node.assetId, part);
  useEffect(() => () => media.tryOut(node.assetId, null), [media, node.assetId]);
  const [, setVersion] = useState(media.version);
  useEffect(() => media.subscribe(() => setVersion(media.version)), [media]);

  const [shown, setShown] = useState<TableProps['scene']>(undefined);
  const onScene = useCallback(
    (to: MoviePart | undefined) =>
      setNode(({ videoPart: _was, ...rest }) =>
        to && asset?.durationSec ? { ...rest, videoPart: sceneIn(asset.durationSec, to) } : rest,
      ),
    [asset?.durationSec],
  );
  const onSound = useCallback(
    () => setNode(({ silent, ...rest }) => (silent ? rest : { ...rest, silent: true })),
    [],
  );
  const done = useRef<(leaving?: boolean) => void>(() => undefined);
  done.current = (leaving) =>
    onDone({ videoPart: node.videoPart, silent: node.silent === true }, leaving);
  // The window closes, or the show does, with the sheet still open.
  useEffect(() => {
    const now = () => done.current(true);
    window.addEventListener(SAVE_NOW, now);
    return () => {
      window.removeEventListener(SAVE_NOW, now);
      now();
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      done.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const root = useRef<HTMLDivElement>(null);
  // Whoever goes on with the keys finds themselves here, and not under it.
  useEffect(() => root.current?.focus(), []);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const e = root.current as HTMLDivElement;
    const measure = () => setRoom({ width: e.clientWidth, height: e.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(e);
    return () => watch.disconnect();
  }, []);

  const base = useMemo(() => baseSize(node, asset), [node, asset]);
  const high = Math.max(room.height - STRIP_HIGH, room.height * 0.3);
  const fit = Math.min((high - 2 * FREE) / base.height, (room.width * 0.86) / base.width);
  const dots = Math.max(base.width, base.height) * fit * (globalThis.devicePixelRatio || 1);
  return (
    <div ref={root} className="shorten" role="dialog" aria-label="Shorten" tabIndex={-1}>
      {room.width && long ? (
        <div className="shorten-print" style={{ top: high / 2, transform: `scale(${fit})` }}>
          <Print
            node={node}
            placement={{ id: node.id, x: 0, y: 0, scale: 1, rotationDeg: 0, base }}
            src={media.srcFor(node.assetId, dots, TRIED)}
            lift={0}
            flip={0}
            animate={false}
            editable={false}
            dragging={false}
            arrival={undefined}
            movie={{
              file: media.movieFor(node.assetId, TRIED) ?? undefined,
              onFail: (assetId) => media.movieFailed(assetId, TRIED),
              silent: node.silent === true,
              ...shown,
            }}
          />
        </div>
      ) : null}
      <SceneStrip
        project={project}
        media={media}
        node={node}
        plays={TRIED}
        partSec={partSec}
        atOnce
        onShown={setShown}
        onScene={onScene}
        onSound={onSound}
        onDone={() => done.current()}
      />
    </div>
  );
}
