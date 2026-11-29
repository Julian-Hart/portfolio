// One arcade cabinet under a spotlight in a black void: camera moves, lights,
// the playable cabinet and post-processing.

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Bloom, EffectComposer, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode } from "postprocessing";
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
  crt: boolean;
  onZoomRequest: () => void;
  onArrive: (arrived: boolean) => void;
}

export function ArcadeScene({ arcade, zoomed, lite, crt, onZoomRequest, onArrive }: SceneProps) {
  const anchor = useRef<THREE.Object3D>(null);
  return (
    <>
      <color attach="background" args={[VOID]} />
      <fog attach="fog" args={[VOID, 4, 9]} />
      <CameraRig zoomed={zoomed} anchor={anchor} onArrive={onArrive} />
      <Lights lite={lite} />
      <Floor />
      <MainCabinet arcade={arcade} zoomed={zoomed} anchor={anchor} onZoomRequest={onZoomRequest} />
      {!lite && (
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur intensity={zoomed ? 0.3 : 0.5} luminanceThreshold={0.9} luminanceSmoothing={0.2} radius={0.6} />
          <Noise premultiply opacity={crt ? 0.3 : 0} blendFunction={BlendFunction.SCREEN} />
          <Vignette offset={0.25} darkness={0.85} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )}
    </>
  );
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
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.anisotropy = 8;
    const material = createCrtMaterial(texture, arcade.w, arcade.h);
    return { texture, material };
  }, [arcade]);

  const marquee = useMemo(() => marqueeTexture("JULIAN HART", "SOFTWARE ENGINEER"), []);
  const sizeVersion = useRef(arcade.sizeVersion);
  const boost = useRef(0);
  const hover = useRef(false);
  const power = useRef(0);

  useFrame((_, dt) => {
    arcade.frame(dt);
    if (sizeVersion.current !== arcade.sizeVersion) {
      sizeVersion.current = arcade.sizeVersion;
      texture.dispose();
      material.uniforms.uRes.value.set(arcade.w, arcade.h);
    }
    texture.needsUpdate = true;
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
    document.body.style.cursor = c;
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
