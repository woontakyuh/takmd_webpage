import { createContext, useContext, useMemo, useState, useEffect } from 'react';
import type { Swivel } from './eamesSwivel';
import type { ReactNode } from 'react';
import type { Point } from './config';

export type SceneInspection = {
  readonly id: string;
  readonly cellar?: 'wine' | 'spirits';
  readonly seat?: 'sofa' | 'eames';
  readonly swivel?: Swivel;
  readonly collection?: boolean;
  readonly onArrive?: () => void;
  readonly offsetX?: number;
  readonly offsetY?: number;
  readonly position: Point;
  readonly target: Point;
};

export type AwardSubject = 'KOSESS Best Shorts Award' | 'Award photo interaction';

type InspectionContext = {
  readonly listening: boolean;
  readonly setListening: (value: boolean) => void;
  readonly giReady: boolean;
  readonly setGiReady: (value: boolean) => void;
  readonly windowZoom: number;
  readonly setWindowZoom: (zoom: number) => void;
  readonly awardSubject: AwardSubject | null;
  readonly setAwardSubject: (value: AwardSubject | null) => void;
  readonly inspection: SceneInspection | null;
  readonly setInspection: (value: SceneInspection | null) => void;
};

const Context = createContext<InspectionContext | null>(null);

export function SceneInspectionProvider({ children }: { readonly children: ReactNode }) {
  const [listening, setListening] = useState(false);
  const [giReady, setGiReady] = useState(false);
  const [inspection, setInspection] = useState<SceneInspection | null>(null);
  const [awardSubject, setAwardSubject] = useState<AwardSubject | null>(null);
  const [windowZoom, setWindowZoom] = useState(1);
  useEffect(() => { if (inspection?.id !== 'window') setWindowZoom(1); }, [inspection]);
  const value = useMemo(() => ({ listening, setListening, giReady, setGiReady, inspection, setInspection, awardSubject, setAwardSubject, windowZoom, setWindowZoom }),
    [listening, giReady, inspection, awardSubject, windowZoom]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSceneInspection() {
  const value = useContext(Context);
  if (!value) throw new Error('Scene inspection requires its provider');
  return value;
}
