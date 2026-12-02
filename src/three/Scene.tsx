// One arcade cabinet under a spotlight in a black void: camera moves, lights,
// the playable cabinet, and automatic quality scaling. Grain and vignette are
// CSS layers (see styles.css) so the GPU only draws the scene once per frame.

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type { Arcade } from "../arcade/machine";
import { CAB_W, Cabinet, SCREEN_H, SCREEN_W, crtCurve } from "./Cabinet";
import { createCrtMaterial } from "./crt";
import { marqueeTexture } from "./textures";

const VOID = "#000000";

interface SceneProps {
  arcade: Arcade;
  zoomed: boolean;
  lite: boolean;
  onZoomRequest: () => void;
  onArrive: (arrived: boolean) => void;
}

export function ArcadeScene({ arcade, zoomed, lite, onZoomRequest, onArrive }: SceneProps) {
  const anchor = useRef<THREE.Object3D>(null);
  const getThree = useThree((s) => s.get);
  // dev-only handle for profiling from the browser console
  if (import.meta.env.DEV) (window as unknown as { __getThree: typeof getThree }).__getThree = getThree;
  return (
    <>
      <color attach="background" args={[VOID]} />
      <fog attach="fog" args={[VOID, 4, 9]} />
      <CameraRig zoomed={zoomed} anchor={anchor} onArrive={onArrive} />
      <Lights lite={lite} />
      <Floor />
      <MainCabinet arcade={arcade} zoomed={zoomed} anchor={anchor} onZoomRequest={onZoomRequest} />
      <StaticShadows />
      <AdaptiveResolution />
    </>
  );
}

/** Nothing in the scene moves enough to need a fresh shadow map every frame. */
function StaticShadows() {
  const gl = useThree((s) => s.gl);
  const frames = useRef(0);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
  }, [gl]);
  useFrame(() => {
    // re-render the shadow a few times while textures/materials settle in
    if (frames.current < 3) {
      frames.current++;
      gl.shadowMap.needsUpdate = true;
    }
  });
  return null;
}

/**
 * On high-DPI screens, lowers the render resolution toward 1x if frames are
 * running slow. It never goes below 1x (a 30 fps battery-saver cap would
 * otherwise make the page blurry) and never steps back up.
 */
function AdaptiveResolution() {
  const setDpr = useThree((s) => s.setDpr);
  const dpr = useThree((s) => s.viewport.dpr);
  const samples = useRef<number[]>([]);
  const cooldown = useRef(1.5);
  useFrame((_, dt) => {
    if (cooldown.current > 0) {
      cooldown.current -= dt;
      return;
    }
    samples.current.push(dt);
    if (samples.current.length < 90) return;
    const sorted = samples.current.slice().sort((a, b) => a - b);
    samples.current = [];
    const median = sorted[Math.floor(sorted.length / 2)];
    // slower than ~45 fps: drop resolution one step
    if (median > 1 / 45 && dpr > 1) {
      setDpr(Math.max(1, Math.round((dpr - 0.25) * 100) / 100));
      cooldown.current = 1;
    }
  });
  return null;
}

// ---- camera ----------------------------------------------------------------------

function CameraRig({
  zoomed,
  anchor,
  onArrive,
}: {
  zoomed: boolean;
  anchor: React.RefObject<THREE.Object3D | null>;
  onArrive: (arrived: boolean) => void;
}) {
  const { camera, size, pointer } = useThree();
  const look = useRef(new THREE.Vector3(0, 1.1, 0));
  const tmp = useMemo(
    () => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), normal: new THREE.Vector3(), center: new THREE.Vector3() }),
    [],
  );
  const arrived = useRef(false);
  const time = useRef(0);

  useEffect(() => {
    arrived.current = false;
    onArrive(false);
  }, [zoomed, onArrive]);

  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera;
    time.current += dt;
    const aspect = size.width / size.height;
    const portrait = aspect < 0.85;
    const fov = portrait ? 50 : 38;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }

    if (zoomed && anchor.current) {
      anchor.current.getWorldPosition(tmp.center);
      tmp.normal.set(0, 0, 1).transformDirection(anchor.current.matrixWorld);
      const tan = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
      const dH = ((SCREEN_H / 2) * 1.1) / tan;
      const dW = ((SCREEN_W / 2) * 1.06) / (tan * aspect);
      const d = Math.max(dH, dW);
      tmp.pos.copy(tmp.center).addScaledVector(tmp.normal, d);
      tmp.look.copy(tmp.center);
    } else {
      // slow orbit drift around the cabinet, nudged by the pointer
      const drift = Math.sin(time.current * 0.18) * 0.12;
      if (portrait) {
        const dist = Math.max(3.7, (CAB_W * 1.45) / (Math.tan(THREE.MathUtils.degToRad(fov) / 2) * aspect));
        tmp.pos.set(0.6 + pointer.x * 0.25 + drift, 1.45 + pointer.y * 0.1, dist);
        tmp.look.set(0, 1.0, 0);
      } else {
        tmp.pos.set(1.15 + pointer.x * 0.5 + drift, 1.6 + pointer.y * 0.2, 3.2);
        tmp.look.set(0, 1.0, 0);
      }
    }

    const k = 1 - Math.exp(-dt * (zoomed ? 3.4 : 2.4));
    cam.position.lerp(tmp.pos, k);
    look.current.lerp(tmp.look, k);
    cam.lookAt(look.current);

    if (!arrived.current && cam.position.distanceTo(tmp.pos) < 0.02) {
      arrived.current = true;
      onArrive(true);
    }
  });
  return null;
}

// ---- the playable cabinet -----------------------------------------------------------

function MainCabinet({
  arcade,
  zoomed,
  anchor,
  onZoomRequest,
}: {
  arcade: Arcade;
  zoomed: boolean;
  anchor: React.RefObject<THREE.Object3D | null>;
  onZoomRequest: () => void;
}) {
  const { texture, material } = useMemo(() => {
    const texture = new THREE.CanvasTexture(arcade.canvas);
    // Uploaded unflipped and without colour conversion (the GPU's fast path);
    // the CRT shader flips it and converts to linear itself.
    texture.flipY = false;
    texture.colorSpace = THREE.NoColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    const material = createCrtMaterial(texture, arcade.w, arcade.h);
    return { texture, material };
  }, [arcade]);

  const marquee = useMemo(() => marqueeTexture("JULIAN HART", "SOFTWARE ENGINEER"), []);
  const sizeVersion = useRef(arcade.sizeVersion);
  const drawn = useRef(-1);
  const boost = useRef(0);
  const hover = useRef(false);
  const power = useRef(0);

  useFrame((_, dt) => {
    // The arcade runs its own loop; only re-upload when it has drawn something new.
    if (sizeVersion.current !== arcade.sizeVersion) {
      sizeVersion.current = arcade.sizeVersion;
      texture.dispose();
      material.uniforms.uRes.value.set(arcade.w, arcade.h);
    }
    if (drawn.current !== arcade.version) {
      drawn.current = arcade.version;
      texture.needsUpdate = true;
    }
    const u = material.uniforms;
    u.uTime.value += dt;
    power.current = Math.min(1, power.current + dt * 0.9);
    u.uPower.value = power.current;
    const crtTarget = arcade.settings.crt ? 1 : 0;
    u.uCrt.value += (crtTarget - u.uCrt.value) * Math.min(1, dt * 8);
    boost.current += ((hover.current && !zoomed ? 1 : 0) - boost.current) * Math.min(1, dt * 6);
  });

  const toCanvas = (e: ThreeEvent<PointerEvent | WheelEvent>): [number, number] | null => {
    if (!e.uv) return null;
    const [u, v] = arcade.settings.crt ? crtCurve(e.uv.x, e.uv.y) : [e.uv.x, e.uv.y];
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    return [u * arcade.w, (1 - v) * arcade.h];
  };

  const setCursor = (c: string) => {
    if (document.body.style.cursor !== c) document.body.style.cursor = c;
  };

  return (
    <Cabinet
      position={[0, 0, 0]}
      screenMaterial={material}
      marquee={marquee}
      held={arcade.held}
      screenAnchor={anchor}
      marqueeBoost={boost}
      glowLight
      onClick={(e) => {
        if (zoomed) return;
        e.stopPropagation();
        arcade.audio.unlock();
        onZoomRequest();
      }}
      onPointerOver={() => {
        hover.current = true;
        if (!zoomed) setCursor("pointer");
      }}
      onPointerOut={() => {
        hover.current = false;
        setCursor("");
      }}
      screenHandlers={{
        onPointerMove: (e) => {
          if (!zoomed) return;
          const p = toCanvas(e);
          if (!p) return;
          arcade.pointer(p[0], p[1], "move");
          setCursor(arcade.hot(p[0], p[1]) ? "pointer" : "");
        },
        onPointerDown: (e) => {
          if (!zoomed || e.button !== 0) return;
          e.stopPropagation();
          const p = toCanvas(e);
          if (p) arcade.pointer(p[0], p[1], "down");
        },
        onWheel: (e) => {
          if (!zoomed) return;
          arcade.wheel(e.deltaY);
        },
      }}
    />
  );
}

// ---- lights + floor ---------------------------------------------------------------

function Lights({ lite }: { lite: boolean }) {
  const key = useRef<THREE.SpotLight>(null);
  const rim = useRef<THREE.SpotLight>(null);
  const { scene } = useThree();
  useEffect(() => {
    for (const l of [key.current, rim.current]) {
      if (!l) continue;
      l.target.position.set(0, 0.9, 0);
      scene.add(l.target);
    }
  }, [scene]);
  return (
    <>
      <ambientLight intensity={0.08} />
      {/* overhead key light: one pool of light on the floor */}
      <spotLight
        ref={key}
        position={[0.4, 4.6, 1.8]}
        angle={0.36}
        penumbra={0.9}
        intensity={55}
        decay={2}
        distance={12}
        color="#ffffff"
        castShadow={!lite}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
      />
      {/* back light that outlines the silhouette against the void */}
      <spotLight ref={rim} position={[-1.2, 3.2, -2.6]} angle={0.5} penumbra={1} intensity={30} decay={2} distance={8} color="#ffffff" />
      {/* soft fill from the front so the panel art isn't lost */}
      <pointLight position={[1.6, 1.3, 2.2]} intensity={2.2} distance={6} decay={2} color="#ffffff" />
    </>
  );
}

function Floor() {
  const shadow = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
    g.addColorStop(0, "rgba(0,0,0,0.85)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }, []);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#1a1a1a" roughness={0.85} metalness={0} />
      </mesh>
      {/* contact shadow under the cabinet */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <planeGeometry args={[1.5, 1.5]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} />
      </mesh>
    </>
  );
}
