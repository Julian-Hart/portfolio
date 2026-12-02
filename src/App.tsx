import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Canvas } from "@react-three/fiber";
import { Arcade } from "./arcade/machine";
import { AttractScene } from "./arcade/scenes";
import { resetGlyphCache } from "./arcade/gfx";
import { ArcadeScene } from "./three/Scene";
import { useKeyboard } from "./ui/useKeyboard";
import { TouchControls } from "./ui/TouchControls";
import { FlatScreen } from "./ui/FlatScreen";
import { ScreenReaderContent } from "./ui/ScreenReader";

function useViewport() {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return size;
}

export default function App() {
  const [arcade, setArcade] = useState<Arcade | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const font = document.fonts.load('8px "Press Start 2P"').catch(() => undefined);
    const timeout = new Promise((r) => setTimeout(r, 2500));
    void Promise.race([font, timeout]).then(() => {
      resetGlyphCache();
      const machine = new Arcade((m) => new AttractScene(m));
      if (import.meta.env.DEV) (window as unknown as { __arcade: Arcade }).__arcade = machine;
      setArcade(machine);
    });
  }, []);

  return (
    <>
      <ScreenReaderContent />
      {arcade ? <ArcadeApp arcade={arcade} /> : <Loader done={false} />}
    </>
  );
}

function ArcadeApp({ arcade }: { arcade: Arcade }) {
  const state = useSyncExternalStore(arcade.subscribe, arcade.getState);
  const { w: vw, h: vh } = useViewport();
  const coarse = useMemo(() => window.matchMedia("(pointer: coarse)").matches, []);
  const [lite] = useState(() => coarse || Math.min(window.innerWidth, window.innerHeight) < 500);
  const [zoomed, setZoomed] = useState(false);
  const [arrived, setArrived] = useState(false);
  const [ready, setReady] = useState(false);

  const flatMode = vw < 700 || vw / vh < 1;
  const flat = zoomed && arrived && flatMode;

  const zoomIn = useCallback(() => setZoomed(true), []);
  const zoomOut = useCallback(() => setZoomed(false), []);
  const onArrive = useCallback((v: boolean) => setArrived(v), []);

  useKeyboard(arcade, zoomed, zoomIn);
  useEffect(() => arcade.onExit(zoomOut), [arcade, zoomOut]);

  // The arcade runs on its own loop so it keeps going while the 3D scene is paused.
  useEffect(() => {
    arcade.start();
    return () => arcade.stop();
  }, [arcade]);
  useEffect(() => {
    if (!zoomed) arcade.pause();
  }, [zoomed, arcade]);

  // Screen resolution for the 3D cabinet (the flat view sizes itself).
  useEffect(() => {
    if (flat) return;
    const small = vh < 600;
    arcade.setSize(small ? 384 : 512, small ? 288 : 384);
  }, [flat, vh, arcade]);

  const { settings, sceneId } = state;
  const toggleMute = () => {
    arcade.audio.unlock();
    arcade.updateSettings({ muted: !settings.muted });
  };

  const showTouch = coarse && zoomed && (arrived || flat);
  const inGame = sceneId === "game";

  // Redraw the screen only as often as it's useful: smooth for the game,
  // 30 fps for menus, and slowly when it's just a small screen in the distance.
  useEffect(() => {
    arcade.renderHz = !zoomed ? 15 : inGame ? 60 : 30;
  }, [arcade, zoomed, inGame]);

  return (
    <div className={`app ${settings.crt ? "crt-on" : ""} ${zoomed ? "is-zoomed" : ""}`}>
      <Canvas
        className="gl"
        shadows={!lite}
        dpr={[1, lite ? 1.25 : 1.5]}
        frameloop={flat ? "never" : "always"}
        gl={{ antialias: true, powerPreference: "high-performance", stencil: false }}
        camera={{ position: [1.05, 1.55, 3.15], fov: 40, near: 0.05, far: 40 }}
        onCreated={() => setTimeout(() => setReady(true), 350)}
        aria-hidden
      >
        <ArcadeScene
          arcade={arcade}
          zoomed={zoomed}
          lite={lite}
          onZoomRequest={zoomIn}
          onArrive={onArrive}
        />
      </Canvas>

      {flat && (
        <div className={`flat-layout ${showTouch ? "with-touch" : ""}`}>
          <FlatScreen arcade={arcade} crt={settings.crt} />
        </div>
      )}

      <div className="vignette" aria-hidden />
      <div className="static-overlay" aria-hidden />

      <header className="topbar">
        {zoomed ? (
          <button type="button" className="px-btn" onClick={zoomOut}>
            &lt; STEP BACK
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          className={`px-btn sound ${settings.muted ? "off" : ""}`}
          onClick={toggleMute}
          aria-pressed={!settings.muted}
          aria-label={settings.muted ? "Unmute sound" : "Mute sound"}
        >
          <SpeakerIcon muted={settings.muted} />
          <span className="sound-label">{settings.muted ? "OFF" : "ON"}</span>
        </button>
      </header>

      {!zoomed && ready && (
        <div className="prompt">
          <button type="button" className="prompt-main" onClick={zoomIn}>
            {coarse ? "TAP" : "CLICK"} THE CABINET TO PLAY
          </button>
          {!coarse && <div className="prompt-sub">OR PRESS ENTER</div>}
        </div>
      )}

      {zoomed && !coarse && arrived && (
        <footer className="hints">
          <div className="keys">
            {inGame ? (
              <>
                <Key k="ARROWS" t="MOVE" />
                <Key k="SPACE" t="FIRE" />
                <Key k="ESC" t="PAUSE" />
              </>
            ) : sceneId === "name-entry" ? (
              <>
                <Key k="TYPE" t="INITIALS" />
                <Key k="ENTER" t="NEXT" />
              </>
            ) : (
              <>
                <Key k="ARROWS" t="MOVE" />
                <Key k="ENTER" t="SELECT" />
                <Key k="ESC" t="BACK" />
              </>
            )}
          </div>
        </footer>
      )}

      {showTouch && <TouchControls arcade={arcade} />}

      <Loader done={ready} />
    </div>
  );
}

function Key({ k, t }: { k: string; t: string }) {
  return (
    <span className="key">
      <kbd>{k}</kbd> {t}
    </span>
  );
}

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 9 9" shapeRendering="crispEdges" aria-hidden>
      <path fill="currentColor" d="M0 3h2v3H0zM2 2h1v5H2zM3 1h1v7H3z" />
      {muted ? (
        <path fill="currentColor" d="M5 3h1v1H5zM6 4h1v1H6zM7 5h1v1H7zM7 3h1v1H7zM5 5h1v1H5z" />
      ) : (
        <path fill="currentColor" d="M5 3h1v3H5zM7 2h1v5H7zM6 1h1v1H6zM6 7h1v1H6z" />
      )}
    </svg>
  );
}

function Loader({ done }: { done: boolean }) {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setGone(true), 700);
    return () => clearTimeout(t);
  }, [done]);
  if (gone) return null;
  return (
    <div className={`loader ${done ? "fade" : ""}`} role="status" aria-label="Loading">
      <div className="loader-title">JULIAN HART</div>
      <div className="loader-bar">
        <span />
      </div>
      <div className="loader-text">POWERING UP THE ARCADE...</div>
    </div>
  );
}
