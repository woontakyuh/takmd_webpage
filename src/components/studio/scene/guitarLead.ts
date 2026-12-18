import { CatmullRomCurve3, LatheGeometry, Quaternion, TubeGeometry, Vector2, Vector3 } from 'three';
import { join } from './SeatingGeometry';
import { AMP_LOCAL } from './shelfLayout';

// In the Fender corner's metre frame, including the floor-stand offset.
// The two 20-vertex rings in the original recessed cup define its mouth
// and outward axis. Room, phone and inspection GLBs share those vertices.
export const stratSocket = new Vector3(.08772787, .21511222, .01019915);
export const stratAxis = new Vector3(.733532, -.541589, .410625).normalize();
export const inputX = [-.260, -.235, -.078, -.053] as const;
export const ampSocket = new Vector3(inputX[0], .342, .137);
export const leadRadius = .0032;
const forward = new Vector3(0,0,1);
const stratRotation = new Quaternion().setFromUnitVectors(forward, stratAxis);
const outlet = .074;

// Turn millimetre profiles about the insertion axis. The lower lip of the
// plug meets the jack nut, leaving only a short length of the 1/4" pin exposed.
function turned(profile: number[][], sides = 16) {
  return new LatheGeometry(profile.map(([r,z]) => new Vector2(r/1000,z/1000)), sides).rotateX(Math.PI/2);
}

function barrel(pinDepth: number) {
  return turned([
    [3.175,-pinDepth], [3.175,1.3], [5.6,1.3], [6.6,2.3], [6.6,5.5],
    [6.15,6], [6.6,6.5], [6.6,39], [6.05,39.6], [6.6,40.2], [6.6,42.5],
    [6.05,43.1], [6.6,43.7], [6.6,49.8], [5.6,50.8], [0,50.8],
  ]);
}

function relief() {
  return turned([
    [5.5,50.8], [5.9,51.3], [5.9,54], [5.25,55], [5.25,58],
    [4.6,58], [4.6,59], [5.1,59], [4.9,62], [4.35,62], [4.35,63],
    [4.8,63], [3.85,73.5], [3.2,74],
  ], 12);
}

export function ampPlug() {
  return barrel(4.7).translate(...ampSocket.toArray());
}

export function inputHardware(connected: boolean) {
  const parts = inputX.flatMap(x => {
    const washer = turned([[3.4,.16], [9,.16], [9,1], [8.5,1.4], [3.4,1.4], [3.4,.16]]);
    const nut = turned([[4.8,1.4], [7.5,1.4], [7.5,4.1], [6.6,4.8], [4.8,4.8], [4.8,1.4]], 6);
    const rim = turned([[3.35,1.4], [4.1,1.4], [4.1,4.8], [3.9,5], [3.35,5], [3.35,1.4]]);
    return [washer,nut,rim].map(p => p.translate(x,ampSocket.y,ampSocket.z-.005));
  });
  if (connected) parts.push(ampPlug());
  return join(parts);
}

export function leadCurve() {
  const start = stratSocket.clone().addScaledVector(stratAxis, outlet);
  const end = ampSocket.clone().add(new Vector3(...AMP_LOCAL)).addScaledVector(forward, outlet);
  // Turn outside the padded foot before settling into an open loop.
  return new CatmullRomCurve3([
    start, start.clone().addScaledVector(stratAxis, .017),
    new Vector3(.193,.118,.066), new Vector3(.206,.052,.076), new Vector3(.214,.014,.092),
    new Vector3(.226,.0045,.116), new Vector3(.257,.00365,.150),
    new Vector3(.332,.00365,.174), new Vector3(.425,.00365,.142), new Vector3(.464,.00365,.059),
    new Vector3(.449,.00365,-.029), new Vector3(.389,.00365,-.093), new Vector3(.304,.00365,-.106),
    new Vector3(.237,.00365,-.087), new Vector3(.205,.0055,-.092),
    new Vector3(.187,.022,-.108), new Vector3(end.x,.093,-.128),
    new Vector3(end.x,.259,-.134), new Vector3(end.x,.322,-.151),
    end.clone().addScaledVector(forward,.015), end,
  ]);
}

export function guitarHardware() {
  const socket = stratSocket.toArray();
  const plug = barrel(7.8).applyQuaternion(stratRotation).translate(...socket);
  const cable = join([
    relief().applyQuaternion(stratRotation).translate(...socket),
    new TubeGeometry(leadCurve(), 96, leadRadius, 8),
    relief().translate(...ampSocket.clone().add(new Vector3(...AMP_LOCAL)).toArray()),
  ]);
  return { plug, cable };
}
