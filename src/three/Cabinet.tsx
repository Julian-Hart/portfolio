// An upright arcade cabinet modelled from primitives.
// The side silhouette is one 2D profile, extruded for the body and side panels;
// every front surface (service door, control panel, screen, marquee) is placed on a
// segment of that same profile so the parts always line up.

import { useMemo, useRef, type ReactNode, type Ref } from "react";
import { useFrame, type ThreeElements, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type { Action } from "../arcade/machine";
import { controlPanelTexture, doorTexture } from "./textures";

type V2 = [number, number]; // [depth (z), height (y)]

// Side profile, back-bottom first, running counter-clockwise.
const P: V2[] = [
  [0, 0],
  [0.78, 0], // front bottom
  [0.78, 0.86], // top of the lower front face
  [0.9, 0.92], // control panel underside
  [0.9, 0.99], // control panel front lip
  [0.62, 1.09], // control panel back edge
  [0.5, 1.62], // top of screen
  [0.66, 1.68], // marquee underside
  [0.66, 1.92], // marquee top
  [0, 1.92],
];

export const CAB_W = 0.74;
const SIDE_T = 0.035;
const INNER_W = CAB_W - SIDE_T * 2;
export const SCREEN_W = 0.56;
export const SCREEN_H = 0.42;
const DEPTH_CENTER = 0.42;

function profileShape() {
  const s = new THREE.Shape();
  s.moveTo(P[0][0], P[0][1]);
  for (let i = 1; i < P.length; i++) s.lineTo(P[i][0], P[i][1]);
  s.closePath();
  return s;
}

/** Places children on the profile segment a→b: local +y runs along it, +z faces out. */
function Facet({ a, b, children }: { a: V2; b: V2; children: (len: number) => ReactNode }) {
  const dz = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dz, dy);
  return (
    <group position={[0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2]} rotation={[Math.atan2(dz, dy), 0, 0]}>
      {children(len)}
    </group>
  );
}

function curvedScreenGeometry() {
  const g = new THREE.PlaneGeometry(SCREEN_W, SCREEN_H, 32, 24);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / (SCREEN_W / 2);
    const y = pos.getY(i) / (SCREEN_H / 2);
    pos.setZ(i, 0.018 * (1 - x * x * 0.6) * (1 - y * y * 0.6));
  }
  g.computeVertexNormals();
  return g;
}

export interface ScreenHandlers {
  onPointerMove?: (e: ThreeEvent<PointerEvent>) => void;
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
  onWheel?: (e: ThreeEvent<WheelEvent>) => void;
  onPointerLeave?: (e: ThreeEvent<PointerEvent>) => void;
}

type GroupProps = ThreeElements["group"];

interface CabinetProps extends Omit<GroupProps, "children"> {
  screenMaterial: THREE.Material;
  marquee: THREE.Texture;
  /** Live input so the joystick and buttons move with the player. */
  held?: Set<Action>;
  screenAnchor?: Ref<THREE.Object3D>;
  screenHandlers?: ScreenHandlers;
  /** Extra brightness on the marquee (hover feedback). */
  marqueeBoost?: { current: number };
  glowLight?: boolean;
}

export function Cabinet({
  screenMaterial,
  marquee,
  held,
  screenAnchor,
  screenHandlers,
  marqueeBoost,
  glowLight,
  ...group
}: CabinetProps) {
  const shared = useMemo(() => {
    const shape = profileShape();
    return {
      body: new THREE.ExtrudeGeometry(shape, { depth: INNER_W, bevelEnabled: false }),
      side: new THREE.ExtrudeGeometry(shape, {
        depth: SIDE_T,
        bevelEnabled: true,
        bevelSize: 0.006,
        bevelThickness: 0.004,
        bevelSegments: 1,
      }),
      screen: curvedScreenGeometry(),
      panel: controlPanelTexture(),
      door: doorTexture(),
    };
  }, []);

  const sideMats = useMemo(
    () => [
      // matte black laminate
      new THREE.MeshStandardMaterial({ color: "#151515", roughness: 0.55, metalness: 0.05 }),
      // brushed-metal T-molding around the edge
      new THREE.MeshStandardMaterial({ color: "#9a9a9a", roughness: 0.3, metalness: 0.75 }),
    ],
    [],
  );

  const bodyMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#0f0f0f", roughness: 0.6, metalness: 0.1 }),
    [],
  );
  const marqueeMat = useMemo(() => new THREE.MeshBasicMaterial({ map: marquee, toneMapped: false }), [marquee]);

  const stick = useRef<THREE.Group>(null);
  const btnA = useRef<THREE.Mesh>(null);
  const btnB = useRef<THREE.Mesh>(null);
  const btnStart = useRef<THREE.Mesh>(null);

  useFrame((_, dt) => {
    if (marqueeBoost) {
      const flicker = Math.random() < 0.004 ? 0.8 : 1;
      marqueeMat.color.setScalar((0.95 + marqueeBoost.current * 0.2) * flicker);
    }
    if (!held) return;
    const k = 1 - Math.exp(-dt * 25);
    if (stick.current) {
      const tx = held.has("up") ? -0.32 : held.has("down") ? 0.32 : 0;
      const ty = held.has("right") ? 0.32 : held.has("left") ? -0.32 : 0;
      stick.current.rotation.x += (tx - stick.current.rotation.x) * k;
      stick.current.rotation.y += (ty - stick.current.rotation.y) * k;
    }
    const press = (m: THREE.Mesh | null, on: boolean) => {
      if (m) m.position.z += ((on ? 0.003 : 0.009) - m.position.z) * k;
    };
    press(btnA.current, held.has("a"));
    press(btnB.current, held.has("b"));
    press(btnStart.current, held.has("start"));
  });

  // control-panel positions, from the art (512x256 canvas on 0.67 x 0.297 m)
  const cp = (u: number, v: number, len: number): [number, number] => [(u / 512 - 0.5) * INNER_W, (0.5 - v / 256) * len];

  return (
    <group {...group}>
      <group position={[0, 0, -DEPTH_CENTER]}>
        {/* body + side panels */}
        <mesh geometry={shared.body} material={bodyMat} rotation={[0, -Math.PI / 2, 0]} position={[INNER_W / 2, 0, 0]} castShadow receiveShadow />
        <mesh geometry={shared.side} material={sideMats} rotation={[0, -Math.PI / 2, 0]} position={[-CAB_W / 2 + SIDE_T, 0, 0]} castShadow />
        <mesh geometry={shared.side} material={sideMats} rotation={[0, -Math.PI / 2, 0]} position={[CAB_W / 2, 0, 0]} castShadow />

        {/* lower front: kick plate + service door */}
        <Facet a={P[1]} b={P[2]}>
          {(len) => (
            <>
              <mesh position={[0, -len / 2 + 0.03, 0.002]}>
                <planeGeometry args={[INNER_W, 0.04]} />
                <meshStandardMaterial color="#2a2a2a" metalness={0.6} roughness={0.35} />
              </mesh>
              <mesh position={[0, 0.06, 0.003]}>
                <planeGeometry args={[0.26, 0.325]} />
                <meshStandardMaterial map={shared.door} metalness={0.4} roughness={0.5} />
              </mesh>
            </>
          )}
        </Facet>

        {/* metal control-panel lip */}
        <Facet a={P[3]} b={P[4]}>
          {(len) => (
            <mesh position={[0, 0, 0.002]}>
              <planeGeometry args={[CAB_W, len]} />
              <meshStandardMaterial color="#8a8a8a" metalness={0.8} roughness={0.28} />
            </mesh>
          )}
        </Facet>

        {/* control panel with joystick and buttons */}
        <Facet a={P[4]} b={P[5]}>
          {(len) => {
            const [jx, jy] = cp(130, 110, len);
            const [ax, ay] = cp(302, 118, len);
            const [bx, by] = cp(370, 118, len);
            const [sx, sy] = cp(448, 92, len);
            return (
              <>
                <mesh position={[0, 0, 0.002]} receiveShadow>
                  <planeGeometry args={[INNER_W + 0.004, len]} />
                  <meshStandardMaterial map={shared.panel} roughness={0.4} />
                </mesh>
                <group position={[jx, jy, 0.004]}>
                  <mesh rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.03, 0.034, 0.008, 24]} />
                    <meshStandardMaterial color="#0a0a0a" roughness={0.3} />
                  </mesh>
                  <group ref={stick}>
                    <mesh position={[0, 0, 0.032]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                      <cylinderGeometry args={[0.0065, 0.0065, 0.064, 12]} />
                      <meshStandardMaterial color="#c8c8c8" metalness={0.9} roughness={0.25} />
                    </mesh>
                    <mesh position={[0, 0, 0.07]} castShadow>
                      <sphereGeometry args={[0.022, 24, 16]} />
                      <meshStandardMaterial color="#e8e8e8" roughness={0.18} />
                    </mesh>
                  </group>
                </group>
                <ArcadeButton refObj={btnA} position={[ax, ay]} color="#ececec" radius={0.021} />
                <ArcadeButton refObj={btnB} position={[bx, by]} color="#8c8c8c" radius={0.021} />
                <ArcadeButton refObj={btnStart} position={[sx, sy]} color="#5a5a5a" radius={0.012} />
              </>
            );
          }}
        </Facet>

        {/* screen bezel + tube */}
        <Facet a={P[5]} b={P[6]}>
          {(len) => (
            <>
              <mesh position={[0, 0, 0.001]}>
                <planeGeometry args={[INNER_W + 0.004, len]} />
                <meshStandardMaterial color="#060606" roughness={0.18} metalness={0.3} />
              </mesh>
              <mesh position={[0, 0.005, 0.002]}>
                <planeGeometry args={[SCREEN_W + 0.04, SCREEN_H + 0.04]} />
                <meshStandardMaterial color="#141414" roughness={0.6} />
              </mesh>
              <mesh geometry={shared.screen} material={screenMaterial} position={[0, 0.005, 0.003]} {...screenHandlers} />
              <object3D ref={screenAnchor} position={[0, 0.005, 0.02]} />
              {glowLight && <pointLight position={[0, 0, 0.35]} color="#ffffff" intensity={0.7} distance={2.2} decay={2} />}
            </>
          )}
        </Facet>

        {/* fluorescent strip under the marquee */}
        <Facet a={P[6]} b={P[7]}>
          {(len) => (
            <mesh position={[0, 0, 0.002]}>
              <planeGeometry args={[INNER_W, len * 0.6]} />
              <meshBasicMaterial color={[1.2, 1.2, 1.2]} toneMapped={false} />
            </mesh>
          )}
        </Facet>

        {/* marquee */}
        <Facet a={P[7]} b={P[8]}>
          {(len) => (
            <mesh position={[0, 0, 0.003]} material={marqueeMat}>
              <planeGeometry args={[INNER_W + 0.004, len - 0.012]} />
            </mesh>
          )}
        </Facet>
      </group>
    </group>
  );
}

function ArcadeButton({
  refObj,
  position,
  color,
  radius,
}: {
  refObj: Ref<THREE.Mesh>;
  position: [number, number];
  color: string;
  radius: number;
}) {
  return (
    <group position={[position[0], position[1], 0.002]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[radius * 1.35, radius * 1.4, 0.006, 24]} />
        <meshStandardMaterial color="#0c0c0c" roughness={0.3} />
      </mesh>
      <mesh ref={refObj} position={[0, 0, 0.009]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[radius, radius, 0.014, 24]} />
        <meshStandardMaterial color={color} roughness={0.22} />
      </mesh>
    </group>
  );
}

/** Mirror of the shader's curve() so pointer hits land on what's drawn. */
export function crtCurve(u: number, v: number): [number, number] {
  let x = u * 2 - 1;
  let y = v * 2 - 1;
  const ox = Math.abs(y) / 5.5;
  const oy = Math.abs(x) / 4.5;
  x = x + x * ox * ox;
  y = y + y * oy * oy;
  return [x * 0.5 + 0.5, y * 0.5 + 0.5];
}
