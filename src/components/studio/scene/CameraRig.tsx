import { seatedView, type Swivel } from './eamesSwivel';
import { deskLift } from './motionDeskLayout';
import { constrainOrbit, measureOrbitVolumes, orbitLimits, translateView } from './orbitBounds';
import { useRenderTier, usePhone } from './Device';
import { ACADEMIC_OFFICE } from './roomEdition';
import { useArrangement, moveFocus } from '../arrangement';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Box3, MathUtils, Mesh, PerspectiveCamera, Vector2, Vector3 } from 'three';
import type { Camera, Object3D } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { StudioSceneProps } from '../types';
import { ROOM, FOCUS, overviewFov, focusFov, MOBILE_FOCUS, MOBILE_TOUR, MOTION, SIDE_READER_SPACE, TOUR, TEACHING_WALL_POSE, teachingWallFov } from './config';
import type { CameraPose } from './config';
import { cancelSceneSingleAction, zoomPoseForPoint } from './sceneGesture';
import { useSceneInspection } from './SceneInspection';
import { monitorReadingPose, monitorReadingFov } from './monitorReading';
import { isSceneKeyboardEvent, panCameraWithArrow, typing, walkVector } from './cameraKeyboard';
import { frontPose } from './CollectionInspectionLayout';
import { awardPairReadingFov, awardPairReadingLayout } from './awardPairReading';
import { surfboardReadingLayout, surfboardReadingPose } from './surfboardReading';
import { folioReadingPose, folioReadingView } from './folioFocus';
import { DESKTOP_ENTRY, MOBILE_ENTRY } from '../officeEntry';

type CameraRigProps = Pick<StudioSceneProps,
  'tvTeachingPath' | 'selected' | 'compact' | 'reducedMotion' | 'viewCommand' | 'roomReady' | 'bookshelfVisit' | 'entry' | 'onEntryComplete' | 'readingObject'> & { readonly reading: boolean };

type SavedPose = {
  readonly position: Vector3;
  readonly target: Vector3;
};

type TransitionKind = 'focus' | 'guide' | 'return' | 'inspect' | 'restore-inspection' | 'object' | 'restore-object' | 'intro';
type Transition = {
  readonly kind: TransitionKind;
  readonly translated?: boolean;
  lift?: { start: number; progress: number };
  readonly position: Vector3;
  readonly target: Vector3;
};

const CAMERA_TOLERANCE = 0.002;
const SHIFT_LIMIT = .46;
const KEY_ZOOM_SCALE = 1 / 1.12;
// Sheet reading on a phone: the object fills this share of the width, and the picture is shifted up by this share
// of the height so the object sits in the space above the sheet.
const SHEET_OBJECT_SHARE = 0.55;
const SHEET_SHIFT = 0.24;

function toTransition(kind: TransitionKind, pose: CameraPose): Transition {
  return {
    kind,
    position: new Vector3(...pose.position),
    target: new Vector3(...pose.target),
  };
}

function clearOrbitMomentum(camera: Camera, orbit: OrbitControlsImpl): void {
  const position = camera.position.clone();
  const target = orbit.target.clone();
  const damping = orbit.enableDamping;
  orbit.enableDamping = false;
  orbit.update();
  camera.position.copy(position);
  orbit.target.copy(target);
  orbit.update();
  orbit.enableDamping = damping;
  orbit.minPolarAngle = orbitLimits.minPolarAngle;
  orbit.maxPolarAngle = orbitLimits.maxPolarAngle;
}

function isSceneControl(object: Object3D): boolean {
  let current: Object3D | null = object;
  while (current) {
    if (current.userData.sceneControl === true) return true;
    current = current.parent;
  }
  return false;
}

function isVisibleSurface(object: Object3D): boolean {
  let current: Object3D | null = object;
  while (current) {
    if (!current.visible) return false;
    current = current.parent;
  }
  if (!(object instanceof Mesh)) return false;
  const materials = Array.isArray(object.material) ? object.material : [object.material];
  return materials.some(material => material.visible && material.colorWrite
    && (isSceneControl(object) || !material.transparent || material.opacity > 0.1));
}

export function CameraRig({ tvTeachingPath, selected, compact, reducedMotion, viewCommand, roomReady, bookshelfVisit, reading, entry, onEntryComplete, readingObject = null }: CameraRigProps) {
  const { editing, layout } = useArrangement();
  const { inspection, setInspection, awardSubject, setAwardSubject, windowZoom, giReady } = useSceneInspection();
  const screenFocused = selected === 'education' || selected === 'ai';
  const windowView = inspection?.id === 'window';
  const seat = inspection?.seat;
  const swivel = inspection?.swivel;
  const returningChair = useRef<Swivel | null>(null);
  const chairPivot = useRef<Object3D | undefined>(undefined);
  const cabinet = !!inspection?.cellar;
  const cameraLocked = cabinet || !!seat || windowView || !roomReady || editing || (reading && (selected === 'ai' || selected === 'research')) || Boolean(readingObject);
  const { camera, size, gl, raycaster, scene } = useThree();
  const phone = usePhone();
  const low = useRenderTier() === 'low';
  const shortWindow = low && !phone && size.height < 720;
  const controls = useRef<OrbitControlsImpl>(null);
  const transition = useRef<Transition | null>(null);
  const volumes = useRef<ReturnType<typeof measureOrbitVolumes> | undefined>(undefined);
  const lift = deskLift(scene);
  const lastLift = useRef(lift.offset);
  const correction = useMemo(() => new Vector3(), []);
  useLayoutEffect(() => {
    if (roomReady) { volumes.current = measureOrbitVolumes(scene); lastLift.current = lift.offset; }
  }, [roomReady, scene, layout]);
  const savedFreePose = useRef<SavedPose | null>(null);
  const inspectionReturnPose = useRef<SavedPose | null>(null);
  const objectReturnPose = useRef<SavedPose | null>(null);
  const previousObject = useRef(inspection);
  const windowStep = useRef(0);
  // A phone reads an object's content in a sheet over the lower half of the screen. The object itself is framed in
  // the upper half: seen from the room side, slightly above, close enough to fill about half the width.
  const sheetPose = useCallback((): CameraPose | null => {
    if (!readingObject) return null;
    const object = scene.getObjectByName(readingObject);
    if (!object) return null;
    const bounds = new Box3().setFromObject(object);
    if (bounds.isEmpty()) return null;
    const centre = bounds.getCenter(new Vector3());
    const radius = Math.max(0.12, bounds.getSize(new Vector3()).length() / 2);
    const inward = new Vector3(-centre.x, 0, -centre.z);
    if (inward.lengthSq() < 1e-6) inward.set(1, 0, 0);
    inward.normalize();
    const direction = new Vector3(inward.x, 0.5, inward.z).normalize();
    const aspect = size.width / Math.max(1, size.height);
    const halfWidthTangent = Math.tan(MathUtils.degToRad(focusFov(selected, compact, size.width, size.height) / 2)) * aspect;
    const distance = radius / (halfWidthTangent * SHEET_OBJECT_SHARE);
    const position = centre.clone().addScaledVector(direction, distance);
    return { position: [position.x, position.y, position.z], target: [centre.x, centre.y, centre.z], zoom: 1 };
  }, [readingObject, scene, size.width, size.height, selected, compact]);
  const focusPose = useCallback((): CameraPose => {
    if (selected === 'bjj' && !giReady) {
      return { position: [.55, 1.43, -.94], target: [-2.5, 1.36, -.94], zoom: 1 };
    }
    if (selected === 'award-photo' && ACADEMIC_OFFICE) {
      const name = awardSubject ?? 'Award photo interaction';
      const object = scene.getObjectByName(name);
      const face = object?.getObjectByName(name === 'Award photo interaction' ? 'digital-photo-screen' : 'Gold award satin body');
      if (object && face) {
        object.updateWorldMatrix(true, true);
        const bounds = new Box3().setFromObject(object, true);
        const { pairWidth, captionTop, offsetY } = awardPairReadingLayout(size.width, size.height);
        const frameHeight = 2 * (captionTop + offsetY - size.height / 2 - 16);
        return { ...frontPose(bounds, face.getWorldDirection(new Vector3()), size, pairWidth, frameHeight), zoom: 1 };
      }
    }
    return (selected === 'education' && tvTeachingPath ? TEACHING_WALL_POSE : null) || (compact && sheetPose()) || moveFocus(selected === 'ai' ? monitorReadingPose()
    : selected === 'research' ? reading ? folioReadingPose(size.width, size.height) : { position: [ROOM.folio.stowed.position[0], 1.32, ROOM.folio.stowed.position[2] - 1.08], target: [ROOM.folio.stowed.position[0], ROOM.folio.stowed.position[1] + .02, ROOM.folio.stowed.position[2]], zoom: 1 }
    : selected === 'surfing' ? surfboardReadingPose(size.width, size.height)
    : (compact ? MOBILE_FOCUS : FOCUS)[selected ?? 'research'], selected ?? 'research', layout, lift.offset);
  }, [selected, compact, layout, size.width, size.height, reading, sheetPose, tvTeachingPath, scene, awardSubject, giReady]);
  const activeView = useRef<0 | 1 | 2 | 3 | 4>(viewCommand.view);
  const lastViewSequence = useRef(viewCommand.sequence);
  useLayoutEffect(() => {
    if (roomReady) gl.domElement.dispatchEvent(new Event('office:motion'));
  }, [gl, viewCommand.sequence, inspection, selected, awardSubject, readingObject, tvTeachingPath, windowZoom]);
  const previousSelected = useRef(selected);
  const previousReading = useRef(reading);
  const previousAward = useRef(awardSubject);
  const previousTeaching = useRef(Boolean(tvTeachingPath));
  const userMoved = useRef(false);
  const desiredFov = seat ? 70 : windowView ? 2 * Math.atan(Math.min(Math.tan(91 * Math.PI / 360), .94 * size.height / size.width) / windowZoom) * 180 / Math.PI
    : (inspection?.collection || (ACADEMIC_OFFICE && selected === 'award-photo')) ? focusFov(null, compact, size.width, size.height)
    : ((selected === 'education' && tvTeachingPath) || (ACADEMIC_OFFICE && !selected && viewCommand.view === 2)) ? teachingWallFov(size.width, size.height)
      : selected === 'ai' ? monitorReadingFov(size.width, size.height)
      : selected === 'research' && reading ? folioReadingView(size.width, size.height).fov
      : selected === 'award-photo' ? awardPairReadingFov(size.width, size.height)
      : !selected && !inspection && viewCommand.view === 0 ? overviewFov(compact, size.width, size.height)
      : !inspection && !selected && viewCommand?.view === 1
        ? (compact ? 68 : 60)
        : focusFov(selected, compact, size.width, size.height);
  const targetFov = useRef(desiredFov);
  const level = !readingObject && (!inspection || windowView || !!seat) && (!selected || (selected === 'research' && !reading));
  const shift = useRef(0);
  // The framing of an exhibit must not consume the visitor's vertical travel.
  // Keep their previous free-view shift separate for the return journey.
  const detailShift = useRef(0);
  const viewShift = inspection || selected || readingObject ? detailShift : shift;
  const translated = useRef(false);
  // Inspecting the cabinet from a seat is nested. Preserve the actual head
  // direction, zoom and lens shift independently of the standing pose.
  const cabinetReturn = useRef<{ aim: Vector3; fov: number; shift: number; translated: boolean } | null>(null);
  useLayoutEffect(() => {
    if (cabinet && !cabinetReturn.current && controls.current) {
      cabinetReturn.current = { aim: controls.current.target.clone(), fov: targetFov.current,
        shift: detailShift.current, translated: translated.current };
    }
    detailShift.current = cabinet ? 0 : cabinetReturn.current?.shift ?? 0;
  }, [inspection, selected, readingObject, reading, viewCommand.sequence]);
  const priorLens = useRef<{ shift: number; fov: number; translated: boolean } | null>(null);
  useLayoutEffect(() => { shift.current = 0; }, [viewCommand.sequence]);
  const initialPose = useRef(entry === 'seated' || entry === 'capture'
    ? compact ? MOBILE_ENTRY : DESKTOP_ENTRY : (compact ? MOBILE_TOUR : TOUR)[viewCommand.view]);
  const scratch = useMemo(() => ({ pointer: new Vector2(), position: new Vector3(), target: new Vector3() }), []);

  const aimAt = useCallback((clientX: number, clientY: number) => {
    const bounds = gl.domElement.getBoundingClientRect();
    scratch.pointer.set(
      ((clientX - bounds.left) / bounds.width) * 2 - 1,
      -((clientY - bounds.top) / bounds.height) * 2 + 1,
    );
    raycaster.setFromCamera(scratch.pointer, camera);
  }, [camera, gl, raycaster, scratch]);

  const surfaceAt = useCallback((x: number, y: number) => {
    aimAt(x, y);
    return raycaster.intersectObjects(scene.children, true).find(hit => isVisibleSurface(hit.object));
  }, [aimAt, raycaster, scene]);

  const interrupt = useCallback(() => {
    if (!controls.current?.enabled) return;
    if (transition.current?.kind === 'return') savedFreePose.current = null;
    transition.current = null;
    userMoved.current = true;
    if (entry === 'seated' || entry === 'revealing') onEntryComplete();
  }, [entry, onEntryComplete]);

  const zoomInPlace = useCallback((scale: number) => {
    const orbit = controls.current;
    if (!orbit || !(camera instanceof PerspectiveCamera)) return;
    if (seat) {
      // A wide desktop already frames the river tighter than 24 degrees.
      // Reserve some additional zoom there without changing the entry shot.
      if (!transition.current) {
        targetFov.current = MathUtils.clamp(targetFov.current * scale, Math.min(24, desiredFov * .78), 70);
        gl.domElement.dispatchEvent(new Event('office:motion'));
      }
      return;
    }
    if (!orbit.enabled) return;
    interrupt();
    clearOrbitMomentum(camera, orbit);
    targetFov.current = MathUtils.clamp(targetFov.current * scale, desiredFov * .4, level ? Math.max(70, desiredFov) : desiredFov);
    gl.domElement.dispatchEvent(new Event('office:motion'));
  }, [camera, gl, desiredFov, interrupt, level, seat]);

  const finishTransition = useCallback((value: Transition, orbit: OrbitControlsImpl) => {
    camera.position.copy(value.position);
    orbit.target.copy(value.target);
    if (camera instanceof PerspectiveCamera) { camera.fov = targetFov.current; camera.updateProjectionMatrix(); }
    orbit.update();
    transition.current = null;
    if (value.kind === 'object') {
      inspection?.onArrive?.();
      inspection?.swivel?.arrive(performance.now());
    }
    if (value.kind === 'intro') onEntryComplete();
    if (value.kind === 'return') savedFreePose.current = null;
    if (value.kind === 'restore-inspection') inspectionReturnPose.current = null;
    if (value.kind === 'restore-object') objectReturnPose.current = null;
  }, [camera, inspection, onEntryComplete]);

  useLayoutEffect(() => {
    const orbit = controls.current;
    if (!orbit) return;
    camera.position.set(...initialPose.current.position);
    orbit.target.set(...initialPose.current.target);
    if (camera instanceof PerspectiveCamera) {
      camera.fov = targetFov.current;
      camera.updateProjectionMatrix();
    }
    orbit.update();
  }, [camera]);

  useEffect(() => {
    const canvas = gl.domElement;
    const handleWheel = (event: WheelEvent) => {
      if (!seat && !controls.current?.enabled) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? canvas.clientHeight : 1;
      const pixels = MathUtils.clamp(event.deltaY * unit * (event.ctrlKey ? 8 : 1), -160, 160);
      if (pixels !== 0) zoomInPlace(Math.exp(pixels * .0014));
    };
    canvas.addEventListener('wheel', handleWheel, { capture: true, passive: false });
    return () => {
      canvas.removeEventListener('wheel', handleWheel, true);
    };
  }, [gl, seat, zoomInPlace]);

  useEffect(() => {
    const orbit = controls.current;
    if (!orbit) return;
    let touchStart: { id: number; x: number; y: number } | null = null;
    let lastTap: { time: number; x: number; y: number } | null = null;
    let touchZoomTime = 0;
    const inspectAt = (x: number, y: number) => {
      if (cameraLocked) return;
      cancelSceneSingleAction(gl.domElement);
      const hit = surfaceAt(x, y);
      const point = hit?.point ?? raycaster.ray.at(camera.position.distanceTo(orbit.target), new Vector3());
      clearOrbitMomentum(camera, orbit);
      if (!inspectionReturnPose.current) inspectionReturnPose.current = { position: camera.position.clone(), target: orbit.target.clone() };
      window.dispatchEvent(new CustomEvent('office:zoomed', { detail: true }));
      const pose = zoomPoseForPoint(camera.position, point);
      transition.current = { kind: 'inspect', position: pose.position, target: pose.target };
      userMoved.current = true;
    };
    const restoreZoom = () => {
      const saved = inspectionReturnPose.current;
      if (!saved) return;
      transition.current = { kind: 'restore-inspection', position: saved.position.clone(), target: saved.target.clone() };
      window.dispatchEvent(new CustomEvent('office:zoomed', { detail: false }));
    };
    const escapeZoom = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.fullscreenElement && inspectionReturnPose.current) { event.preventDefault(); event.stopImmediatePropagation(); restoreZoom(); }
    };
    window.addEventListener('office:zoom-close', restoreZoom);
    window.addEventListener('keydown', escapeZoom, true);
    const handleDoubleClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey
        || performance.now() - touchZoomTime < 500) return;
      event.preventDefault();
      event.stopPropagation();
      inspectAt(event.clientX, event.clientY);
    };
    const touchDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      if (!event.isPrimary) { touchStart = null; lastTap = null; return; }
      touchStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
    };
    const touchMove = (event: PointerEvent) => {
      if (touchStart?.id === event.pointerId && Math.hypot(event.clientX - touchStart.x, event.clientY - touchStart.y) > 5) {
        touchStart = null; lastTap = null;
      }
    };
    const touchUp = (event: PointerEvent) => {
      if (event.pointerType !== 'touch' || !event.isPrimary || touchStart?.id !== event.pointerId) return;
      touchStart = null;
      const time = performance.now();
      if (lastTap && time - lastTap.time <= 320 && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) <= 18) {
        lastTap = null; touchZoomTime = time;
        inspectAt(event.clientX, event.clientY);
      } else lastTap = { time, x: event.clientX, y: event.clientY };
    };
    const cancelTouch = () => { touchStart = null; lastTap = null; };
    const canvas = gl.domElement;
    canvas.addEventListener('dblclick', handleDoubleClick, true);
    canvas.addEventListener('pointerdown', touchDown, true);
    canvas.addEventListener('pointermove', touchMove, true);
    canvas.addEventListener('pointerup', touchUp);
    canvas.addEventListener('pointercancel', cancelTouch, true);
    return () => {
      cancelSceneSingleAction(canvas);
      window.removeEventListener('office:zoom-close', restoreZoom);
      window.removeEventListener('keydown', escapeZoom, true);
      canvas.removeEventListener('dblclick', handleDoubleClick, true);
      canvas.removeEventListener('pointerdown', touchDown, true);
      canvas.removeEventListener('pointermove', touchMove, true);
      canvas.removeEventListener('pointerup', touchUp);
      canvas.removeEventListener('pointercancel', cancelTouch, true);
    };
  }, [camera, gl, raycaster, surfaceAt, cameraLocked]);

  useEffect(() => {
    const orbit = controls.current;
    if (!orbit || previousObject.current === inspection) return;
    windowStep.current = windowView || previousObject.current?.id === 'window' ? performance.now() : 0;
    if ((seat || inspection?.id === 'halo-dial') && !priorLens.current) {
      priorLens.current = { shift: shift.current, fov: targetFov.current, translated: translated.current };
      shift.current = 0;
    }
    const fromCabinet = !!previousObject.current?.cellar;
    if (swivel) {
      returningChair.current = null;
      chairPivot.current = scene.getObjectByName('Eames swivel');
    } else if (previousObject.current?.swivel && !cabinet) {
      returningChair.current = previousObject.current.swivel;
      returningChair.current.stand(performance.now());
    }
    previousObject.current = inspection;
    inspectionReturnPose.current = null;
    if (inspection) {
      if (!objectReturnPose.current) objectReturnPose.current = { position: camera.position.clone(), target: orbit.target.clone() };
      clearOrbitMomentum(camera, orbit);
      transition.current = { kind: 'object', position: new Vector3(...inspection.position), target: new Vector3(...inspection.target) };
      if (fromCabinet && !cabinet && cabinetReturn.current) {
        transition.current.target.copy(cabinetReturn.current.aim);
        if (swivel) seatedView(transition.current.position, transition.current.target, swivel.yaw, swivel.look);
      }
      if (low && seat && !reducedMotion && !fromCabinet) {
        // On slower devices start at the seat and settle onto the
        // cushion. A long flight across the room can stall the CPU rasterizer.
        transition.current.lift = { start: performance.now(), progress: 0 };
        camera.position.copy(transition.current.position);
        orbit.target.copy(transition.current.target);
        camera.position.y += .50;
        orbit.target.y += .50;
        camera.lookAt(orbit.target);
      }
    } else if (objectReturnPose.current) {
      clearOrbitMomentum(camera, orbit);
      transition.current = {
        kind: 'restore-object', translated: cabinetReturn.current?.translated ?? priorLens.current?.translated,
        position: objectReturnPose.current.position.clone(), target: objectReturnPose.current.target.clone(),
      };
      if (low && priorLens.current && !reducedMotion) {
        // Rise into the saved framing without crossing the room a second time.
        const pose = transition.current;
        pose.lift = { start: performance.now(), progress: 0 };
        // Restore the lens with the cut. Sweeping from the river's narrow
        // FOV through the room triggers a cold clipped draw on SwiftShader.
        if (camera instanceof PerspectiveCamera) {
          camera.fov = priorLens.current.fov;
          camera.updateProjectionMatrix();
        }
        const rise = pose.position.y > 1 ? .16 : -.16;
        camera.position.copy(pose.position);
        orbit.target.copy(pose.target);
        camera.position.y -= rise;
        orbit.target.y -= rise;
        camera.lookAt(orbit.target);
      }
    }
  }, [camera, inspection, low, seat, reducedMotion]);

  useEffect(() => {
    if (!selected && !editing) return;
    objectReturnPose.current = null;
    setInspection(null);
  }, [selected, editing, setInspection]);

  useEffect(() => {
    const orbit = controls.current;
    if (!orbit || (previousSelected.current === selected && (selected !== 'award-photo' || previousAward.current === awardSubject) && previousTeaching.current === Boolean(tvTeachingPath) && (selected !== 'research' || previousReading.current === reading))) return;
    previousAward.current = awardSubject;
    if (selected !== 'award-photo') setAwardSubject(null);
    previousReading.current = reading;
    previousTeaching.current = Boolean(tvTeachingPath);
    inspectionReturnPose.current = null;
    window.dispatchEvent(new CustomEvent('office:zoomed', { detail: false }));
    if (!selected && inspection) {
      previousSelected.current = selected;
      if (camera instanceof PerspectiveCamera) { camera.clearViewOffset(); camera.updateProjectionMatrix(); }
      return;
    }
    if (selected) {
      if (!previousSelected.current) {
        savedFreePose.current = {
          position: camera.position.clone(),
          target: orbit.target.clone(),
        };
      }
      clearOrbitMomentum(camera, orbit);
      transition.current = toTransition('focus', focusPose());
    } else {
      clearOrbitMomentum(camera, orbit);
      if (camera instanceof PerspectiveCamera) camera.clearViewOffset();
      camera.updateProjectionMatrix();
      const saved = savedFreePose.current;
      const fallback = (compact ? MOBILE_TOUR : TOUR)[activeView.current];
      transition.current = saved
        ? { kind: 'return', position: saved.position.clone(), target: saved.target.clone() }
        : toTransition('return', fallback);
    }
    previousSelected.current = selected;
  }, [camera, compact, inspection, selected, size.width, size.height, reading, tvTeachingPath, awardSubject, setAwardSubject]);

  useEffect(() => {
    const orbit = controls.current;
    if (!orbit || (viewCommand.sequence === lastViewSequence.current && viewCommand.view === activeView.current)) return;
    inspectionReturnPose.current = null;
    lastViewSequence.current = viewCommand.sequence;
    activeView.current = viewCommand.view;
    savedFreePose.current = null;
    userMoved.current = false;
    if (selected) return;
    clearOrbitMomentum(camera, orbit);
    transition.current = toTransition('guide', (compact ? MOBILE_TOUR : TOUR)[viewCommand.view]);
  }, [compact, selected, viewCommand]);

  useEffect(() => {
    if ((!windowView && !seat) || !inspection) return;
    const canvas = gl.domElement;
    let down: PointerEvent | undefined;
    const dx0 = inspection.target[0] - inspection.position[0];
    const dz0 = inspection.target[2] - inspection.position[2];
    // The seat's near edge and the window sill limit how far down to look.
    const lower = seat ? .57 : .36;
    const limit = seat ? Math.PI / 3 : .35 + Math.atan(.94) - Math.atan(.94 / windowZoom);
    let start = 0;
    const aim = (yaw: number) => {
      const orbit = controls.current;
      if (!orbit) return;
      const angle = MathUtils.clamp(yaw, -limit, seat ? Math.PI * .435 : limit);
      orbit.target.set(inspection.position[0] + dx0 * Math.cos(angle) + dz0 * Math.sin(angle),
        inspection.target[1],
        inspection.position[2] + dz0 * Math.cos(angle) - dx0 * Math.sin(angle));
      camera.lookAt(orbit.target);
      canvas.dispatchEvent(new Event('office:motion'));
    };
    const heading = () => {
      const target = controls.current!.target;
      const x = target.x - inspection.position[0], z = target.z - inspection.position[2];
      return Math.atan2(x * dz0 - z * dx0, x * dx0 + z * dz0);
    };
    if (!swivel && !transition.current && controls.current) aim(heading());
    const fingers = new Map<number, Vector2>();
    const span = () => {
      const [a, b] = fingers.values();
      return Math.max(1, a.distanceTo(b));
    };
    let dragged = false;
    const press = (event: PointerEvent) => {
      if (seat && (event.shiftKey || event.button !== 0)) { event.stopImmediatePropagation(); return; }
      if (seat && event.pointerType === 'touch') {
        event.stopImmediatePropagation();
        fingers.set(event.pointerId, new Vector2(event.clientX, event.clientY));
        canvas.setPointerCapture(event.pointerId);
        // Suppress both the tap-to-stand and one-finger yaw until all lift.
        if (fingers.size > 1) { down = undefined; return; }
      }
      if (!event.isPrimary || event.button !== 0) return;
      event.stopImmediatePropagation();
      down = event;
      start = heading();
      dragged = false;
      canvas.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      const finger = fingers.get(event.pointerId);
      if (finger) {
        event.stopImmediatePropagation();
        const distance = fingers.size === 2 ? span() : 0;
        finger.set(event.clientX, event.clientY);
        if (distance) zoomInPlace(distance / span());
      }
      if (!down || down.pointerId !== event.pointerId) return;
      event.stopImmediatePropagation();
      const dx = event.clientX - down.clientX;
      dragged ||= Math.hypot(dx, event.clientY - down.clientY) >= 5;
      const orbit = controls.current;
      if (!dragged || transition.current || !orbit) return;
      const speed = seat ? 2.1 : 1 / Math.sqrt(windowZoom);
      const dy = (event.clientY - down.clientY) / size.height;
      if (swivel) {
        swivel.drag(-dx / size.width * speed, dy);
        canvas.dispatchEvent(new Event('office:motion'));
      } else {
        detailShift.current = MathUtils.clamp(detailShift.current + dy, -.36, lower);
        aim(start - dx / size.width * speed);
        start = heading();
      }
      down = event;
    };
    const release = (event: PointerEvent) => {
      if (fingers.delete(event.pointerId)) event.stopImmediatePropagation();
      if (!down || down.pointerId !== event.pointerId) return;
      event.stopImmediatePropagation();
      down = undefined;
      if (dragged || event.type !== 'pointerup') return;
      if (seat || windowView) {
        aimAt(event.clientX, event.clientY);
        for (const cold of [true, false]) {
          const section = scene.getObjectByName(cold ? 'Wine Cellar' : 'Book spirits');
          if (section && raycaster.intersectObject(section, true).length) {
            canvas.dispatchEvent(new CustomEvent('office:seated-cellar', { detail: cold }));
            return;
          }
        }
        const cube = seat === 'sofa' && scene.getObjectByName('LP rack tap surface');
        if (cube && raycaster.intersectObject(cube, false).length) {
          canvas.dispatchEvent(new Event('office:seated-lp'));
          return;
        }
      }
      setInspection(null);
    };
    canvas.addEventListener('pointerdown', press, true);
    canvas.addEventListener('pointermove', move, true);
    canvas.addEventListener('pointerup', release, true);
    canvas.addEventListener('pointercancel', release, true);
    return () => {
      canvas.removeEventListener('pointerdown', press, true);
      canvas.removeEventListener('pointermove', move, true);
      canvas.removeEventListener('pointerup', release, true);
      canvas.removeEventListener('pointercancel', release, true);
    };
  }, [camera, gl, inspection, setInspection, size.width, size.height, windowView, windowZoom, seat, scene, aimAt, raycaster, zoomInPlace]);

  useEffect(() => {
    if (!swivel) return;
    return swivel.subscribe(() => gl.domElement.dispatchEvent(new Event('office:motion')));
  }, [swivel, gl]);

  const sheetReturnPose = useRef<SavedPose | null>(null);
  useEffect(() => {
    const orbit = controls.current;
    if (!orbit || !compact) return;
    if (readingObject) {
      if (!sheetReturnPose.current) sheetReturnPose.current = { position: camera.position.clone(), target: orbit.target.clone() };
      const pose = sheetPose();
      if (!pose) return;
      clearOrbitMomentum(camera, orbit);
      transition.current = toTransition('focus', pose);
      return;
    }
    const back = sheetReturnPose.current;
    if (!back || selected) return;
    sheetReturnPose.current = null;
    transition.current = toTransition('return', { position: [back.position.x, back.position.y, back.position.z], target: [back.target.x, back.target.y, back.target.z], zoom: 1 });
  }, [readingObject, compact, selected, camera, sheetPose]);
  useEffect(() => {
    const orbit = controls.current;
    if (!orbit) return;
    if (inspectionReturnPose.current || inspection) return;
    if (entry === 'reading') return;
    if (entry === 'peeking') {
      const position = camera.position.clone().sub(orbit.target).multiplyScalar(compact ? 1.12 : 1.18).add(orbit.target);
      position.x -= compact ? 0.18 : 0.3;
      const target = orbit.target.clone();
      target.x -= compact ? 0.08 : 0.12;
      transition.current = toTransition('intro', { position: position.toArray(), target: target.toArray(), zoom: 1 });
      return;
    }
    if (selected) {
      clearOrbitMomentum(camera, orbit);
      transition.current = toTransition('focus', focusPose());
      return;
    }
    if (entry === 'seated' || entry === 'capture') {
      const pose = compact ? MOBILE_ENTRY : DESKTOP_ENTRY;
      transition.current = null;
      camera.position.set(...pose.position);
      orbit.target.set(...pose.target);
      orbit.update();
      return;
    }
    if (entry === 'revealing') {
      transition.current = toTransition('intro', (compact ? MOBILE_TOUR : TOUR)[0]);
      return;
    }
    const currentPose = (compact ? MOBILE_TOUR : TOUR)[activeView.current];
    if (!userMoved.current && !savedFreePose.current && !transition.current
      && (camera.position.distanceTo(scratch.position.set(...currentPose.position)) > CAMERA_TOLERANCE
        || orbit.target.distanceTo(scratch.target.set(...currentPose.target)) > CAMERA_TOLERANCE)) {
      transition.current = toTransition('guide', currentPose);
    }
  }, [bookshelfVisit, compact, selected, size.height, size.width, entry, giReady]);

  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    targetFov.current = !cabinet && cabinetReturn.current ? cabinetReturn.current.fov : desiredFov;
    if (!cabinet) cabinetReturn.current = null;
    if (priorLens.current && !inspection) {
      if (!selected && transition.current?.kind === 'restore-object') {
        targetFov.current = priorLens.current.fov;
        shift.current = priorLens.current.shift;
      }
      priorLens.current = null;
    }
    if (inspection?.offsetY || inspection?.offsetX) {
      camera.setViewOffset(size.width, size.height, inspection.offsetX ?? 0, inspection.offsetY ?? 0, size.width, size.height);
      return () => camera.clearViewOffset();
    }
    if (compact && readingObject) {
      camera.setViewOffset(size.width, size.height, 0, SHEET_SHIFT * size.height, size.width, size.height);
      camera.updateProjectionMatrix();
      return () => { camera.clearViewOffset(); camera.updateProjectionMatrix(); };
    }
    if (!selected || screenFocused || (selected === 'research' && !reading)) {
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
      return;
    }
    if (selected === 'award-photo') {
      camera.setViewOffset(size.width, size.height, 0, awardPairReadingLayout(size.width, size.height).offsetY, size.width, size.height);
      camera.updateProjectionMatrix();
      return () => { camera.clearViewOffset(); camera.updateProjectionMatrix(); };
    }
    if (selected === 'surfing') {
      const story = surfboardReadingLayout(size.width, size.height);
      camera.setViewOffset(size.width, size.height, story.offsetX, story.offsetY, size.width, size.height);
      camera.updateProjectionMatrix();
      return () => { camera.clearViewOffset(); camera.updateProjectionMatrix(); };
    }
    if (selected === 'research') {
      const panel = document.querySelector<HTMLDialogElement>('.studio-dialog[data-exhibit="research"]');
      // The dialog includes a transparent scroll spacer above the actual sheet.
      const body = panel?.querySelector<HTMLElement>('.studio-reader-body');
      const fit = () => {
        const rect = panel?.open && !panel.matches(':modal') ? (body ?? panel).getBoundingClientRect() : undefined;
        if (rect && panel && rect.width > size.width * .6) rect.y += panel.scrollTop;
        const view = folioReadingView(size.width, size.height, rect);
        targetFov.current = view.fov;
        camera.setViewOffset(size.width, size.height, view.offsetX, view.offsetY, size.width, size.height);
        gl.domElement.dispatchEvent(new Event('office:motion'));
      };
      const observer = new ResizeObserver(fit);
      if (panel) observer.observe(panel);
      if (body) observer.observe(body);
      panel?.addEventListener('animationend', fit);
      fit();
      return () => {
        panel?.removeEventListener('animationend', fit);
        observer.disconnect();
        camera.clearViewOffset();
        camera.updateProjectionMatrix();
      };
    }
    if (selected === 'bookshelf') {
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
      return;
    }
    const compactReader = selected === 'family' || selected === 'books';
    const xOffset = selected === 'spine' && !reading ? 0 : compact ? 0 : (compactReader ? 352 : SIDE_READER_SPACE) / 2;
    const yOffset = selected === 'spine' && !reading ? 0 : compact ? size.height * (selected === 'books' ? .13 : .24) : 0;
    camera.setViewOffset(size.width, size.height, xOffset, yOffset, size.width, size.height);
    camera.updateProjectionMatrix();
    return () => {
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
    };
  }, [camera, compact, selected, reading, size.height, size.width, viewCommand, readingObject, tvTeachingPath, desiredFov, inspection, inspection?.offsetX, inspection?.offsetY]);

  useEffect(() => {
    const orbit = controls.current;
    const wrapper = gl.domElement.closest('.studio-scene');
    const keyTarget = wrapper instanceof HTMLElement ? wrapper : gl.domElement;
    if (!orbit) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!orbit.enabled || !isSceneKeyboardEvent(event, keyTarget, gl.domElement)) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', '_'].includes(event.key)) interrupt();
      let handled = true;
      switch (event.key) {
        case '+':
        case '=': {
          zoomInPlace(KEY_ZOOM_SCALE);
          break;
        }
        case '-':
        case '_': {
          zoomInPlace(1 / KEY_ZOOM_SCALE);
          break;
        }
        default: handled = orbit.enablePan && panCameraWithArrow(camera, orbit.target, event.key);
      }
      if (!handled) return;
      event.preventDefault();
      userMoved.current = true;
      orbit.update();
    };
    keyTarget.addEventListener('keydown', handleKeyDown);
    return () => keyTarget.removeEventListener('keydown', handleKeyDown);
  }, [camera, gl, zoomInPlace, interrupt]);

  const walk = useMemo(() => ({
    keys: new Set<string>(), fast: false, time: 0, velocity: new Vector3(), step: new Vector3(),
  }), []);
  const canWalk = !cameraLocked && !selected && !inspection && !reading;
  const startTranslation = useCallback(() => {
    interrupt();
    correction.set(0,0,0);
    translated.current = true;
    if (controls.current) clearOrbitMomentum(camera, controls.current);
    cancelSceneSingleAction(gl.domElement);
  }, [camera, correction, gl, interrupt]);

  useEffect(() => {
    const canvas = gl.domElement;
    if (!canWalk) return;
    const reset = () => {
      walk.keys.clear();
      walk.velocity.setScalar(0);
      walk.time = 0;
      walk.fast = false;
    };
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || typing(e.target)
        || inspectionReturnPose.current || !controls.current?.enabled) return;
      walk.fast = e.shiftKey;
      if (!/^Key[WASD]$/.test(e.code) || e.repeat) return;
      e.preventDefault();
      if (!walk.time) {
        startTranslation();
        walk.time = performance.now();
      }
      walk.keys.add(e.code);
      canvas.dispatchEvent(new Event('office:motion'));
    };
    const up = (e: KeyboardEvent) => {
      walk.keys.delete(e.code);
      walk.fast = e.shiftKey;
    };
    const focus = (e: FocusEvent) => { if (typing(e.target)) reset(); };
    const controller = new AbortController();
    const options = { signal: controller.signal, capture: true };
    window.addEventListener('keydown', down, options);
    window.addEventListener('keyup', up, options);
    window.addEventListener('blur', reset, {signal: controller.signal});
    window.addEventListener('focusin', focus, options);
    document.addEventListener('visibilitychange', reset, options);
    return () => { controller.abort(); reset(); };
  }, [canWalk, gl, walk, startTranslation, viewCommand]);

  useEffect(() => {
    const canvas = gl.domElement;
    const orbit = controls.current;
    // The reader owns its HTML scroll surface. A drag on exposed canvas
    // beside it may still shift the view without orbiting the screen.
    if (!orbit || !roomReady || editing || seat || windowView || cabinet || !(camera instanceof PerspectiveCamera)) return;
    const controller = new AbortController();
    const options = { signal: controller.signal, capture: true };
    const delta = new Vector3(), vertical = new Vector3();
    let pan: { id: number; x: number; y: number } | null = null;
    // Classify two fingers once per gesture, after both pointer updates.
    // OrbitControls combines pan and dolly on every individual pointer event.
    const touches = new Map<number, Vector2>();
    let verticalDrag: { id: number; y: number } | null = null;
    let gesture: 'pan' | 'pinch' | null = null;
    let span = 0, frame = 0;
    const center = new Vector2();
    const moveTouch = () => {
      frame = 0;
      if (touches.size !== 2) return;
      const [a,b] = touches.values();
      const distance = Math.max(1,a.distanceTo(b));
      const x = (a.x+b.x)/2, y = (a.y+b.y)/2;
      const shift = Math.hypot(x-center.x,y-center.y);
      if (!gesture) {
        if (Math.max(shift,Math.abs(distance-span)) < 4) return;
        gesture = Math.abs(distance-span) > shift ? 'pinch' : 'pan';
      }
      const radius = camera.position.distanceTo(orbit.target);
      if (gesture === 'pinch') {
        zoomInPlace(span / distance);
      } else {
        delta.setFromMatrixColumn(camera.matrix,0).multiplyScalar(center.x-x);
        delta.addScaledVector(vertical.setFromMatrixColumn(camera.matrix,1),y-center.y);
        translateView(camera.position,orbit.target,delta.multiplyScalar(2*radius*Math.tan(camera.getEffectiveFOV()*Math.PI/360)/canvas.clientHeight),volumes.current,inspection?.collection);
      }
      center.set(x,y);
      span = distance;
      orbit.update();
    };
    let suppress = false;
    const consume = (e: Event) => { e.stopImmediatePropagation(); e.preventDefault(); };
    canvas.addEventListener('pointerdown', e => {
      suppress = false;
      if (e.isPrimary && e.button === 0 && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
        // OrbitControls still supplies damped yaw. Lock elevation at the
        // current radius so looking up/down never lifts or lowers the eye.
        const offset = delta.subVectors(camera.position, orbit.target);
        orbit.minPolarAngle = orbit.maxPolarAngle = Math.atan2(Math.hypot(offset.x, offset.z), offset.y);
        verticalDrag = { id: e.pointerId, y: e.clientY };
        if (cameraLocked) canvas.setPointerCapture(e.pointerId);
      }
      if (cameraLocked) return;
      if (e.pointerType === 'touch') {
        touches.set(e.pointerId,new Vector2(e.clientX,e.clientY));
        if (touches.size === 2) {
          verticalDrag = null;
          startTranslation();
          const [a,b] = touches.values();
          span = Math.max(1,a.distanceTo(b));
          center.addVectors(a,b).multiplyScalar(.5);
          gesture = null;
        }
      }
      if (e.pointerType !== 'mouse' || !(e.button === 2 || (e.button === 0 && e.shiftKey))) return;
      consume(e);
      startTranslation();
      suppress = true;
      pan = {id: e.pointerId, x: e.clientX, y: e.clientY};
      canvas.setPointerCapture(e.pointerId);
    }, options);
    canvas.addEventListener('pointermove', e => {
      touches.get(e.pointerId)?.set(e.clientX,e.clientY);
      if (e.pointerType === 'touch' && touches.size === 2) {
        consume(e);
        if (!frame) frame = requestAnimationFrame(moveTouch);
        return;
      }
      if (verticalDrag?.id === e.pointerId && e.buttons) {
        // Positive view offsets aim below the horizon, matching a downward orbit drag.
        const dy = (e.clientY - verticalDrag.y) / canvas.clientHeight;
        verticalDrag.y = e.clientY;
        const previous = viewShift.current;
        viewShift.current = MathUtils.clamp(previous + dy, -SHIFT_LIMIT, SHIFT_LIMIT);
        // Close-ups keep their designed pitch and the reader's lateral inset.
        if (!level && viewShift.current !== previous) {
          const view = camera.view?.enabled ? camera.view : null;
          const height = canvas.clientHeight;
          camera.setViewOffset(canvas.clientWidth, height, view?.offsetX ?? 0,
            (view?.offsetY ?? 0) + (viewShift.current - previous) * height, canvas.clientWidth, height);
        }
      }
      if (pan?.id !== e.pointerId) return;
      consume(e);
      const scale = 2 * camera.position.distanceTo(orbit.target) *
        Math.tan(camera.getEffectiveFOV() * Math.PI / 360) / canvas.clientHeight;
      delta.setFromMatrixColumn(camera.matrix, 0).multiplyScalar(pan.x - e.clientX);
      delta.addScaledVector(vertical.setFromMatrixColumn(camera.matrix, 1), e.clientY - pan.y);
      translateView(camera.position, orbit.target, delta.multiplyScalar(scale), volumes.current, inspection?.collection);
      pan.x = e.clientX;
      pan.y = e.clientY;
      orbit.update();
    }, options);
    for (const type of ['pointerup','pointercancel','lostpointercapture'] as const) {
      canvas.addEventListener(type, e => {
        if (verticalDrag?.id === e.pointerId) verticalDrag = null;
        if (touches.delete(e.pointerId) && frame) { cancelAnimationFrame(frame); frame = 0; }
        if (pan?.id !== e.pointerId) return;
        consume(e);
        pan = null;
      }, options);
    }
    for (const type of ['click','dblclick','contextmenu'] as const) {
      canvas.addEventListener(type, e => { if (suppress) consume(e); }, options);
    }
    return () => { controller.abort(); cancelAnimationFrame(frame); };
  }, [camera, cameraLocked, editing, gl, inspection, startTranslation, level, roomReady, seat, viewShift, windowView, zoomInPlace]);

  useFrame(({ invalidate }, delta) => {
    const orbit = controls.current;
    if (!orbit) return;
    if (editing) {
      constrainOrbit(camera.position, orbit.target, false, volumes.current, true);
      camera.lookAt(orbit.target);
      return;
    }
    if (lastLift.current !== lift.offset) {
      const dy = lift.offset - lastLift.current;
      for (const name of ['28 mm continuous laminate','Monitor display and ScreenBar','Folded monitor arm']) {
        const box = volumes.current?.get(name);
        if (box) { box.min.y += dy; box.max.y += dy; }
      }
      if (selected && ['ai','family','research','projects'].includes(selected)) {
        const focus = transition.current;
        if (focus?.kind === 'focus') {
          focus.position.y += dy;
          focus.target.y += dy;
        } else {
          camera.position.y += dy;
          orbit.target.y += dy;
        }
      }
      lastLift.current = lift.offset;
    }
    if (windowStep.current && transition.current) {
      const now = performance.now();
      delta = Math.max(delta, (now - windowStep.current) / 1000);
      windowStep.current = now;
    } else windowStep.current = 0;
    let damping = reducedMotion ? 1 : 1 - Math.exp(windowStep.current
      ? -6 * Math.min(delta, .25) : -MOTION.camera * Math.min(delta, .1));
    // A local sit or rise has a known endpoint. Follow wall time rather
    // than extending the last few millimetres across skipped GPU frames.
    const seatLift = transition.current?.lift;
    if (seatLift && !reducedMotion) {
      const elapsed = performance.now() - seatLift.start;
      const progress = MathUtils.smoothstep(elapsed, 0, 560);
      damping = progress === 1 ? 1 : (progress - seatLift.progress) / (1 - seatLift.progress);
      seatLift.progress = progress;
    }
    if (camera instanceof PerspectiveCamera) {
      const difference = targetFov.current - camera.fov;
      if (difference) {
        const ease = transition.current ? damping : 1 - Math.exp(-22 * delta);
        camera.fov += reducedMotion || Math.abs(difference) < .01 ? difference : difference * ease;
        camera.updateProjectionMatrix();
        if (camera.fov !== targetFov.current) gl.domElement.dispatchEvent(new Event('office:motion'));
      }
      orbit.rotateSpeed = (shortWindow ? size.height / 720 : 1) * Math.min(1, camera.fov / desiredFov);
    }
    const active = transition.current;
    // A walk or pan can put the orbit pivot beyond a wall while the eye
    // stays indoors. Preserve that freedom on the first frame back as well.
    if (active) translated.current = !!active.translated;
    // Remove the last collision translation before resolving this frame.
    // OrbitControls keeps its distance and angular momentum at the boundary.
    camera.position.sub(correction);
    orbit.target.sub(correction);
    correction.set(0,0,0);
    if (active) {
      constrainOrbit(active.position, active.target, inspection?.collection, volumes.current, !!seat || translated.current);
      camera.position.lerp(active.position, damping);
      orbit.target.lerp(active.target, damping);
      camera.lookAt(orbit.target);
      scratch.position.copy(camera.position).sub(active.position);
      scratch.target.copy(orbit.target).sub(active.target);
      if (reducedMotion || (scratch.position.lengthSq() <= CAMERA_TOLERANCE ** 2
        && scratch.target.lengthSq() <= CAMERA_TOLERANCE ** 2)) {
        finishTransition(active, orbit);
      }
    }
    const chair = swivel ?? returningChair.current;
    if (chair && (!swivel || (swivel.arrived && !transition.current))) {
      chair.advance(performance.now(), reducedMotion);
      const pivot = chairPivot.current;
      if (pivot) pivot.rotation.y = chair.yaw;
      if (swivel) {
        detailShift.current = swivel.tilt;
        seatedView(camera.position, orbit.target, swivel.yaw, swivel.look);
      }
      if (chair.moving) invalidate();
      else returningChair.current = null;
    }
    if (canWalk && walk.time && !active && !inspectionReturnPose.current) {
      const now = performance.now();
      const dt = Math.min(.1, (now - walk.time) / 1000);
      walk.time = now;
      walkVector(walk.step, camera.getWorldDirection(scratch.position), walk.keys, walk.fast);
      walk.velocity.lerp(walk.step, 1 - Math.exp(-20 * dt));
      translateView(camera.position, orbit.target, walk.step.copy(walk.velocity).multiplyScalar(dt), volumes.current);
      if (walk.keys.size || walk.velocity.lengthSq() > .00001) gl.domElement.dispatchEvent(new Event('office:motion'));
      else { walk.time = 0; walk.velocity.setScalar(0); }
    }
    correction.copy(camera.position);
    constrainOrbit(camera.position, orbit.target, inspection?.collection, volumes.current, translated.current || !!active || !!seat);
    correction.subVectors(camera.position, correction);
    if (level && camera instanceof PerspectiveCamera) {
      // Project the aimed height with lens shift. A level optical axis
      // leaves every world vertical parallel, including at the frame edges.
      const eye = camera.position, aim = orbit.target;
      const depth = Math.max(.001, Math.hypot(eye.x - aim.x, eye.z - aim.z));
      const base = (eye.y - aim.y) / (2 * depth * Math.tan(camera.getEffectiveFOV() * Math.PI / 360));
      const lens = MathUtils.clamp(base, -SHIFT_LIMIT, SHIFT_LIMIT) + viewShift.current;
      camera.lookAt(aim.x, eye.y, aim.z);
      const offset = size.height * lens;
      if (!camera.view?.enabled || Math.abs(camera.view.offsetY - offset) > 1e-6 || camera.view.fullWidth !== size.width || camera.view.fullHeight !== size.height) {
        camera.setViewOffset(size.width, size.height, 0, offset, size.width, size.height);
      }
    } else camera.lookAt(orbit.target);
    camera.updateMatrixWorld();
  }, -.5);

  return (
    <OrbitControls ref={controls} makeDefault enabled={!cameraLocked} {...orbitLimits}
      enablePan enableRotate enableZoom={false} rotateSpeed={shortWindow ? size.height / 720 : 1}
      enableDamping={!reducedMotion} dampingFactor={0.12}
      onStart={interrupt} />
  );
}
