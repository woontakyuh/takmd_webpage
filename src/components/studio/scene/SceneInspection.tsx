import { createContext, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Point } from './config';

export type SceneInspection = {
  readonly id: string;
  readonly collection?: boolean;
  readonly offsetX?: number;
  readonly offsetY?: number;
  readonly position: Point;
  readonly target: Point;
};

export type AwardSubject = 'KOSESS Best Shorts Award' | 'Award photo interaction';

type InspectionContext = {
  readonly awardSubject: AwardSubject | null;
  readonly setAwardSubject: (value: AwardSubject | null) => void;
  readonly inspection: SceneInspection | null;
  readonly setInspection: (value: SceneInspection | null) => void;
};

const Context = createContext<InspectionContext | null>(null);

export function SceneInspectionProvider({ children }: { readonly children: ReactNode }) {
  const [inspection, setInspection] = useState<SceneInspection | null>(null);
  const [awardSubject, setAwardSubject] = useState<AwardSubject | null>(null);
  const value = useMemo(() => ({ inspection, setInspection, awardSubject, setAwardSubject }), [inspection, awardSubject]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSceneInspection() {
  const value = useContext(Context);
  if (!value) throw new Error('Scene inspection requires its provider');
  return value;
}
