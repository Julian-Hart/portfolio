// The cabinet's CRT tube: curvature, scanlines, phosphor glow, static and vignette.

import * as THREE from "three";

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform sampler2D map;
  uniform float uTime;
  uniform float uCrt;
  uniform float uPower;
  uniform vec2 uRes;
  varying vec2 vUv;

  vec2 curve(vec2 uv) {
    uv = uv * 2.0 - 1.0;
    vec2 off = abs(uv.yx) / vec2(5.5, 4.5);
    uv = uv + uv * off * off;
    return uv * 0.5 + 0.5;
  }

  // The screen canvas is uploaded as-is (no flip, no colour conversion), which is
  // the browser's fast upload path, so both are done here instead.
  vec3 tex(vec2 p) {
    vec3 c = texture2D(map, vec2(p.x, 1.0 - p.y)).rgb;
    return pow(c, vec3(2.2));
  }

  float rand(vec2 co) {
    return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
  }

  void main() {
    vec2 uv = mix(vUv, curve(vUv), uCrt);
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
      #include <colorspace_fragment>
      return;
    }

    // Power-on: the picture opens from a bright horizontal line.
    float open = smoothstep(0.0, 0.5, uPower);
    float band = abs(uv.y - 0.5) * 2.0;
    if (band > open + 0.004) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
      #include <colorspace_fragment>
      return;
    }

    vec3 col = tex(uv);

    // soft phosphor glow from neighbouring texels
    vec2 px = 1.0 / uRes;
    vec3 glow = tex(uv + vec2(px.x * 1.5, 0.0))
              + tex(uv - vec2(px.x * 1.5, 0.0))
              + tex(uv + vec2(0.0, px.y * 1.5))
              + tex(uv - vec2(0.0, px.y * 1.5));
    col += glow * 0.05 * uCrt;

    // Scanlines, faded out when a texel row is smaller than ~2 screen pixels
    // (otherwise they shimmer into moire from far away).
    float rows = uv.y * uRes.y;
    float fw = fwidth(rows);
    float scanAmt = uCrt * (1.0 - smoothstep(0.35, 0.7, fw));
    float scan = 0.5 + 0.5 * cos(rows * 6.28318);
    col *= mix(1.0, 0.7 + 0.3 * scan, scanAmt);

    // static + slow rolling bar + flicker
    float n = rand(floor(uv * uRes * 2.0) + fract(uTime * 7.0) * 91.0);
    col += (n - 0.5) * 0.07 * uCrt;
    float roll = smoothstep(0.0, 0.12, abs(fract(uv.y * 0.7 - uTime * 0.11) - 0.5));
    col *= mix(1.0, 0.93 + 0.07 * roll, uCrt);
    col *= 1.0 - 0.025 * uCrt * sin(uTime * 120.0);

    // vignette from the tube edge
    vec2 v = uv * (1.0 - uv);
    float vig = pow(clamp(v.x * v.y * 18.0, 0.0, 1.0), 0.3);
    col *= mix(1.0, vig, uCrt);

    // power-on flash
    col += vec3(0.8) * (1.0 - smoothstep(0.35, 0.9, uPower)) * step(0.001, uPower);

    gl_FragColor = vec4(col * 1.08, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createCrtMaterial(map: THREE.Texture, w: number, h: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map },
      uTime: { value: 0 },
      uCrt: { value: 1 },
      uPower: { value: 0 },
      uRes: { value: new THREE.Vector2(w, h) },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
    toneMapped: false,
  });
}
