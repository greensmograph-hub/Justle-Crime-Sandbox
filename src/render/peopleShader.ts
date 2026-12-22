import * as THREE from 'three';
import { BONES, FACE, KIND, WIDE } from './peopleBody';
import { LIGHT } from './light';
import { uniforms } from './psx';

export const ROW = BONES * 3 + 11;
/** Skins the bodies on the graphics card and paints skin, hair and clothes from where each point sits on the body, so there are no clothing textures at all. */
export function peopleMaterial(shape: THREE.Texture, pose: THREE.Texture, face: THREE.Texture) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...uniforms, uShape: { value: shape }, uPose: { value: pose }, uFace: { value: face } },
    vertexShader: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uShape; uniform sampler2D uPose;
      in vec3 aRef; in vec3 aInfo; in vec4 aBone; in vec4 aWeight; in float aSlot;
      out vec3 vRef; out vec3 vInfo; out vec3 vN; out vec3 vPos; flat out int vSlot; flat out int vKind;
      void main() {
        int s = int(aSlot + 0.5), id = gl_VertexID;
        vec4 t = texelFetch(uShape, ivec3(id % ${WIDE}, id / ${WIDE}, s), 0);
        vec2 o = vec2(mod(t.w, 2048.0), floor(t.w / 2048.0)) / 2047.0 * 2.0 - 1.0;
        vec3 n = vec3(o, 1.0 - abs(o.x) - abs(o.y)); if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0);
        vec4 r0 = vec4(0.0), r1 = vec4(0.0), r2 = vec4(0.0);
        for (int k = 0; k < 3; k++) { int b = int(aBone[k] + 0.5) * 3; float w = aWeight[k]; r0 += texelFetch(uPose, ivec2(b, s), 0) * w; r1 += texelFetch(uPose, ivec2(b + 1, s), 0) * w; r2 += texelFetch(uPose, ivec2(b + 2, s), 0) * w; }
        vec4 p = vec4(t.xyz, 1.0); vKind = int(aInfo.x + 0.5); vSlot = s;
        vPos = vec3(dot(r0, p), dot(r1, p), dot(r2, p)); vN = vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)); vRef = aRef; vInfo = aInfo;
        if (vKind == ${KIND.prop} && texelFetch(uPose, ivec2(${BONES * 3 + 9}, s), 0).z < 0.5) vPos = vec3(r0.w, r1.w, r2.w);
        gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uPose, uFace; uniform float uFogFar; ${LIGHT}
      in vec3 vRef; in vec3 vInfo; in vec3 vN; in vec3 vPos; flat in int vSlot; flat in int vKind; out vec4 frag;
      vec4 row(int i) { return texelFetch(uPose, ivec2(${BONES * 3} + i, vSlot), 0); }
      float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float band(float x, float a, float b) { float w = fwidth(x) * 0.7 + 1e-5; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
      float hairline(float a, float f) { return 0.068 + mix(0.009, -0.012, f) * exp(-pow((a - 0.62) / mix(0.2, 0.45, f), 2.0)) - 0.034 * smoothstep(0.75, 1.3, a) - 0.109 * smoothstep(1.8, 2.3, a); }
      void main() {
        vec4 A = row(0), H = row(1), T = row(2), U = row(3), B = row(4), S = row(5), C = row(6), L = row(7), E = row(8), X = row(9), Y = row(10);
        vec3 skin = A.rgb, col = skin; float glow = H.a, arm = vInfo.y, ao = vInfo.z, x = vRef.x, y = vRef.y, z = vRef.z, ax = abs(x), seed = Y.z, spec = 0.0, tight = 30.0, bump = 0.0, isSkin = 0.0;
        int top = int(T.a + 0.5), bottom = int(B.a + 0.5), hair = int(X.x + 0.5), hat = int(C.a + 0.5);
        vec3 view = cameraPosition - vPos; float dist = length(view), near = 1.0 - smoothstep(9.0, 22.0, dist); view /= dist;
        bool skirt = bottom == 4 || bottom == 5, open = top == 4 || top == 6 || top == 9 || (top == 5 && fract(seed * 7.3) < 0.6);
        if (vKind == ${KIND.eyeL} || vKind == ${KIND.eyeR}) {
          vec3 d = normalize(vRef); float r = length(d.xy - vec2(0.0, -0.04)), iris = 1.0 - smoothstep(0.44, 0.52, r);
          col = mix(vec3(0.80, 0.77, 0.74), E.rgb * (0.7 + 0.8 * smoothstep(0.2, 0.45, r)), iris); col = mix(vec3(0.02), col, smoothstep(0.18, 0.24, r));
          col *= 0.62 + 0.38 * smoothstep(0.42, -0.1, d.y); col = mix(col, vec3(1.0), 0.8 * (1.0 - smoothstep(0.08, 0.15, length(d.xy - vec2(0.16, 0.2)))));
          if (X.w > 0.5) col = skin * 0.72; ao = 0.95;
        } else if (vKind == ${KIND.hem}) {
          bool front = z < 0.0; float t = y; vec3 cloth = skirt ? B.rgb : T.rgb;
          if (!skirt && open && front && ax < 0.16 + 0.2 * t) discard;
          if (top == 10 && !skirt) { if (!front) discard; cloth = U.rgb; }
          col = cloth; ao *= 0.92 + 0.08 * sin(atan(x, z) * (skirt ? 9.0 : 5.0) + seed * 9.0); bump = noise(vec3(x * 5.0, t * 1.3 + seed, z * 5.0));
          col *= 1.0 - 0.3 * band(t, 0.90, 0.925); if (top == 3 && !skirt) col *= 1.0 - 0.2 * step(0.72, t) * (0.5 + 0.5 * sin(atan(x, z) * 70.0));
          if (top == 5) { col *= 0.72 + 0.28 * abs(sin(t * 6.0)); spec = 0.16; }
          if (!gl_FrontFacing) col *= 0.45;
        } else if (vKind == ${KIND.drape}) {
          float n = noise(vec3(x * 70.0, y * 3.0, seed)); col = H.rgb * (0.62 + 0.75 * n); if (hair == 9) { float b = abs(sin(x * 60.0)); col *= 0.35 + 0.65 * b; col *= 0.8 + 0.3 * sin(y * 90.0); if (b < 0.18) discard; }
          if (y > 0.86 && n * 0.14 + 0.86 < y && hair != 8) discard; spec = 0.22; tight = 14.0; if (!gl_FrontFacing) col *= 0.5;
        } else if (vKind == ${KIND.peak}) { col = hat == 3 ? vec3(0.05) : C.rgb * 0.85; spec = hat == 3 ? 0.4 : 0.0; if (!gl_FrontFacing) col *= 0.6; }
        else if (vKind == ${KIND.glasses}) { col = X.y > 1.5 ? vec3(0.09) : vec3(0.03); spec = 0.7; tight = 50.0; if (X.y > 1.5) { vec2 g = fract(vRef.xy); if (fract((vPos.x + vPos.y + vPos.z) * 260.0) > 0.18) discard; } }
        else if (vKind == ${KIND.prop}) { bool wood = X.z > 1.5; col = wood ? vec3(0.62, 0.43, 0.22) : vec3(0.07, 0.07, 0.08); spec = wood ? 0.2 : 0.5; }
        else {
          float ang = atan(ax, ${FACE.z.toFixed(4)} - z + 0.02), up = y - 1.568, sleeve = U.a; bool head = y > 1.43 && arm < 0.0, front = z < -0.02, back = !front, limb = arm > -0.15;
          isSkin = 1.0;
          if (head) {
            float a = atan(x, ${FACE.z.toFixed(4)} - z), v = (y - ${FACE.y0.toFixed(4)}) / ${(FACE.y1 - FACE.y0).toFixed(4)}, grain = noise(vec3(x, y, z) * 420.0);
            if (abs(a) < 1.55 && v < 1.0 && v > 0.0) {
              vec4 f = textureLod(uFace, vec2(a / 3.14159 + 0.5, v), max(0.0, log2(dist * 0.28))); float shade = mix(1.0, f.r, smoothstep(1.55, 1.25, abs(a)) * smoothstep(0.0, 0.1, v));
              ao = min(ao + 0.25, 1.0) * mix(0.42, 1.0, shade);
              // Blood under the skin: cheeks, nose and lips run redder, eye sockets darker.
              float blush = exp(-pow(length(vec2((ax - 0.036) * 1.1, y - 1.528)) / 0.030, 2.0)) * 0.8 + 0.6 * exp(-pow(length(vec2(ax, y - 1.535)) / 0.014, 2.0)); col *= mix(vec3(1.0), vec3(1.05, 0.94, 0.92), min(1.0, blush));
              float socket = exp(-pow(length(vec2((ax - 0.030) * 0.8, up)) / 0.017, 2.0)); col *= 1.0 - 0.24 * socket;
              vec3 lip = L.a > 0.5 ? L.rgb * mix(0.55, 1.0, dot(skin, vec3(0.4))) : skin * vec3(0.84, 0.60, 0.58); col = mix(col, lip, f.g * 0.85); spec = mix(0.10, 0.25, f.g);
              col = mix(col, H.rgb * 0.75, f.b * (Y.w > 0.5 || A.a > 0.5 ? 0.55 : 0.85) * (0.75 + 0.35 * grain));
              col = mix(col, H.rgb * (0.7 + 0.5 * grain), clamp(f.a * E.a * (0.65 + 0.7 * grain), 0.0, 0.94));
              // Lashes and the line where the lids meet.
              col *= 1.0 - 0.35 * exp(-pow((length(vec2((ax - 0.029), (y - 1.568) * 1.9)) - 0.0145) / 0.0028, 2.0)) * step(0.0, up) ;
            }
            float h = up - hairline(ang, A.a) + (noise(vec3(ang * 28.0, up * 90.0, seed)) - 0.5) * 0.005; bool ear = ang > 1.35 && ang < 1.95 && ax > 0.077 && up < 0.034;
            if (hair > 0 && !ear) { float k = smoothstep(-0.003, 0.010, h) * (hair == 1 ? 0.80 : hair == 2 ? mix(0.70, 1.0, smoothstep(0.025, 0.07, up)) : 1.0), st = hair == 4 ? noise(vRef * 160.0) : noise(vec3(ang * 34.0, up * 26.0, x * 60.0)); vec3 hc = H.rgb * (0.6 + 0.8 * st); if (hair == 9) hc *= 0.45 + 0.55 * abs(sin(ang * 22.0)); col = mix(col, hc, k); spec = mix(spec, hair == 4 || hair == 1 ? 0.03 : 0.2, k); tight = 14.0; isSkin *= 1.0 - k; bump = st * k * (hair == 4 ? 1.6 : 0.5); }
            if (hat == 4) { float b = band(up - 0.022 * cos(ang), 0.030, 0.062); col = mix(col, C.rgb * (0.85 + 0.3 * noise(vRef * 90.0)), b); isSkin *= 1.0 - b; }
            else if (hat > 0) { float line = 0.052 - 0.03 * smoothstep(0.8, 2.2, ang), k = smoothstep(-0.0015, 0.0015, up - line); vec3 hc = C.rgb; if (hat == 2) { hc *= 0.78 + 0.22 * sin(ang * 60.0); hc *= 1.0 - 0.25 * band(up - line, 0.026, 0.030); } else if (hat == 1) { hc *= 1.0 - 0.3 * smoothstep(0.93, 1.0, abs(cos(ang * 3.0))) * near; if (z < 0.0 && ax < 0.019 && up > 0.066 && up < 0.092) hc = mix(hc, vec3(0.9), 0.75); } else { if (up - line < 0.017) hc = vec3(0.04); if (z < 0.0 && length(vec2(ax, up - 0.082)) < 0.011) { hc = vec3(0.85, 0.68, 0.25); spec = 0.6; } } col = mix(col, hc, k); isSkin *= 1.0 - k; if (k > 0.5) { bump = 0.0; ao = 1.0; } }
          }
          // ---------- clothes
          float neck = mix(Y.x + ax * (top == 1 ? 0.5 : 0.32), top == 1 ? 1.37 : 1.425, smoothstep(-0.075, 0.03, z));
          float waist = Y.y > 0.5 ? 1.0 : front && open && ax < 0.034 + (1.04 - y) * 0.16 ? 1.0 : top == 10 && !(front && ax < 0.12) ? 0.95 : -Y.y + 0.03; bool covered = limb ? arm < sleeve : (y >= waist && y < neck), leg = !limb && y < waist && y > (skirt ? (bottom == 5 ? 0.58 : 0.54) : S.a), tank = top == 1; if (tank && !limb && ax > 0.115 + (1.36 - y) * 0.25 && y > 1.2) covered = false;
          float cut = 0.0; // distance from the nearest opening, for the shadow and seam there
          if (!limb && y < 0.093) { bool sole = y < 0.024; col = sole ? (dot(S.rgb, vec3(1.0)) > 2.0 ? vec3(0.72) : vec3(0.09)) : S.rgb; if (!sole && z < -0.10 && ax > 0.155 && ax < 0.203) col *= 0.82 + 0.18 * step(0.5, fract(z * 75.0)); spec = 0.12; isSkin = 0.0; ao = max(ao, 0.75); }
          else if (leg) {
            isSkin = 0.0; col = B.rgb; float cx = mix(0.18, 0.105, clamp((y - 0.08) / 0.8, 0.0, 1.0)), out1 = ax - cx, w = noise(vec3(x * 16.0, y * 9.0 + seed, z * 16.0)), knee = exp(-pow((y - 0.49) / 0.09, 2.0)), hemK = smoothstep(0.32, 0.06, y) * (bottom < 3 ? 1.0 : 0.0);
            bump = w * 0.8 + noise(vec3(x * 12.0, y * 34.0, z * 12.0 + seed)) * (hemK + knee * 0.6 + exp(-pow((y - 0.86) / 0.05, 2.0)) * 0.7);
            if (bottom < 2) { col *= 0.86 + 0.28 * noise(vec3(x, y, z) * 260.0) * near + 0.06; col = mix(col, col * 1.35 + 0.05, (knee * 0.5 + smoothstep(0.86, 0.68, y) * smoothstep(0.42, 0.6, y) * 0.6) * (front ? 1.0 : 0.35)); col *= 1.0 - 0.35 * band(abs(out1), 0.0, 0.0) ; if (front && y > 0.86) { float p = y - (0.955 - (ax - 0.07) * 0.55); col *= 1.0 - 0.45 * band(p, -0.004, 0.002) * step(0.07, ax); if (ax < 0.006) col *= 0.7; } if (back && y > 0.80 && y < 0.90 && ax > 0.045 && ax < 0.125) col *= 1.0 - 0.3 * (1.0 - band(ax, 0.05, 0.12) * band(y, 0.806, 0.893)); }
            if (bottom == 2 && front) col *= 1.0 + 0.16 * band(abs(ax - cx + 0.004), -1.0, 0.004) * near;
            if (bottom == 3) bump += 0.0; if (top == 7) { col = T.rgb; if (abs(z - 0.02) < 0.017 && out1 > 0.02) col = U.rgb; }
            col *= 1.0 - 0.35 * band(y, S.a, S.a + 0.008); if (y > 0.965 && waist > 0.99) { col = top == 8 ? vec3(0.05) : mix(vec3(0.10, 0.07, 0.05), col, step(3.5, float(bottom))); spec = 0.15; if (front && ax < 0.02 && bottom < 4) { col = vec3(0.62, 0.58, 0.48); spec = 0.6; } }
          } else if (covered) {
            isSkin = 0.0; col = T.rgb; float fold = noise(vec3(x * 13.0, y * 8.0 + seed, z * 13.0)), elbow = limb ? exp(-pow((arm - 0.5) / 0.1, 2.0)) : 0.0; bump = fold + noise(vec3(x * 26.0, y * 30.0, z * 26.0)) * (0.35 + elbow) + (limb ? 0.0 : noise(vec3(x * 9.0, y * 32.0, z * 9.0)) * smoothstep(1.12, 1.0, y) * 0.8);
            cut = limb ? sleeve - arm : neck - y; float centre = ax;
            if (top == 0) { col *= 1.0 - 0.18 * band(cut, 0.012, 0.016); float art = fract(seed * 3.7); if (front && !limb && art > 0.45 && ax < 0.075 && y > 1.17 && y < 1.29) { float g = noise(vec3(x * 60.0, y * 60.0, seed * 50.0)); col = mix(col, art > 0.75 ? U.rgb : vec3(0.85, 0.8, 0.7), step(0.5, g) * 0.85); } if (art < 0.12 && !limb) col = mix(col, U.rgb, step(0.5, fract(y * 18.0))); }
            if (top == 2 || top == 8) { if (front && !limb) { col *= 1.0 - 0.25 * band(x, 0.010, 0.013); if (ax < 0.005 && fract(y * 13.0) < 0.12) col = mix(col, vec3(0.9), 0.7); if (x > 0.045 && x < 0.105 && y > 1.19 && y < 1.265) col *= 0.93 - 0.2 * (1.0 - band(x, 0.048, 0.102) * band(y, 1.193, 1.255)); } if (!limb && cut < 0.028) col *= 1.12; col *= 1.0 - 0.3 * band(cut, 0.028, 0.032); if (top == 2 && fract(seed * 5.1) > 0.6) col = mix(col, col * 0.62, max(band(fract(ax * 22.0), 0.0, 0.32), limb ? 0.0 : band(fract(y * 22.0), 0.0, 0.32)) * 0.8); }
            if (top == 8) { if (front && !limb && length(vec2(x + 0.072, (y - 1.255) * 0.85)) < 0.017) { col = vec3(0.86, 0.70, 0.28); spec = 0.7; } if (front && !limb && ax < 0.017 && y > 1.06) col = U.rgb; if (limb && arm > 0.12 && arm < 0.26) { float p = length(vec2((arm - 0.19) * 0.5, z - 0.02)); if (p < 0.033) col = vec3(0.75, 0.62, 0.25); } }
            if (top == 3) { if (front && !limb && y < 1.13 && ax < 0.115) col *= 1.0 - 0.4 * band(ax - (1.13 - y) * 0.2, 0.082, 0.088); if (front && ax > 0.022 && ax < 0.028 && y > 1.27) col = U.rgb; col *= 1.0 - 0.3 * band(cut, 0.03, 0.036) * (limb ? 1.0 : 0.0); }
            if (top == 5) { col *= 0.70 + 0.34 * abs(sin((limb ? arm * 9.0 : y * 13.0) * 1.5708)); spec = 0.18; tight = 10.0; bump = 0.0; }
            if (top == 7) { spec = 0.12; tight = 9.0; if (limb && abs(z - 0.02 - (arm > 0.55 ? (arm - 0.55) * 0.36 : 0.0)) < 0.017 && arm > 0.05) col = U.rgb; if (!limb && y > 1.235 && y < 1.262) col = U.rgb; if (front && ax < 0.004) col = vec3(0.55); }
            if (top == 4) { spec = 0.2; tight = 12.0; }
            if (top == 10 && !limb && front && y < 1.27 && ax < 0.12) col = U.rgb * 0.95; if (top == 10 && !limb && y > 1.2 && ax > 0.055 && ax < 0.075) col = U.rgb * 0.85;
            if (open && !limb && front) {
              float w = top == 6 ? (y - 1.10) * 0.27 : top == 9 ? 0.028 + (y - 1.0) * 0.16 : 0.030 + (y - 1.0) * 0.13;
              if (ax < w) { col = U.rgb; spec = 0.0; ao *= 0.75 + 0.25 * smoothstep(0.0, 0.03, w - ax); if (top == 6 || (top == 9 && fract(seed * 9.1) > 0.5)) { if (ax < 0.010 + (1.36 - y) * 0.035) col = mix(vec3(0.42, 0.10, 0.12), vec3(0.12, 0.18, 0.34), step(0.5, fract(seed * 11.3))); if (cut < 0.03) col = U.rgb; } }
              else if (top == 6 && ax < w + 0.034 && y > 1.12) col *= 1.0 - 0.45 * band(ax - w, 0.028, 0.034) + 0.08; else if (top == 4 && ax < w + 0.008) col = vec3(0.45); 
            }
            if (top == 9 && T.r > 0.7 && !limb && (abs(y - 1.10) < 0.02 || (ax > 0.07 && ax < 0.095))) col = vec3(0.92, 0.92, 0.75); if (top == 9 && limb) col = U.rgb;
            ao *= 0.72 + 0.28 * smoothstep(0.0, 0.02, cut);
          } else if (!head) { ao *= 1.0 - 0.35 * smoothstep(0.03, 0.0, limb ? (sleeve > 0.0 ? arm - sleeve : 1.0) : y - neck); spec = 0.07; if (limb && arm > 1.32) col = mix(col, col * vec3(1.08, 0.94, 0.92), 0.6); }
          if (isSkin > 0.5) col *= 0.96 + 0.08 * noise(vRef * 55.0);
        }
        // ---------- light: the same sky and lamps as the city, with creases from the cloth
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
        if (near > 0.01 && bump != 0.0) { vec3 px = dFdx(vPos), py = dFdy(vPos), r1 = cross(py, n), r2 = cross(n, px); float d = dot(px, r1); vec3 g = sign(d) * (dFdx(bump) * r1 + dFdy(bump) * r2) * 0.011; n = normalize(abs(d) * n - g * near * mix(0.35, 1.0, step(1e-7, abs(d)))); }
        vec3 sun = normalize(vec3(0.42, 0.78, 0.46)), fill = normalize(vec3(-0.5, 0.35, -0.7)); float k = dot(n, sun), wrap = max(0.0, k * 0.72 + 0.28), sky = 0.5 + 0.5 * n.y;
        vec3 lit = vec3(0.40 + 0.20 * sky + 0.62 * wrap + 0.14 * max(0.0, dot(n, fill)));
        lit += isSkin * vec3(0.055, 0.008, 0.0) * smoothstep(-0.5, 0.15, k) * smoothstep(0.75, 0.1, k); // light bleeding through skin at the edge of shadow
        float ndv = max(0.0, dot(n, view)); vec3 h1 = normalize(sun + view); float gloss = spec * (pow(max(0.0, dot(n, h1)), tight) + 0.35 * pow(1.0 - ndv, 4.0));
        vec3 light = lightAt(vPos, normalize(n + vec3(0.0, 0.6, 0.0)), glow); vec3 c = (col * lit * mix(0.35, 1.0, ao) + gloss) * light;
        float f = clamp(dist / uFogFar, 0.0, 1.0); frag = vec4(mix(c, haze(-view), f * f), 1.0);
      }`,
  });
}
export function shadowMaterial() {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms,
    vertexShader: 'out vec2 vUv; out float vDist; void main() { vec4 v = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vUv = uv; vDist = length(v.xyz); gl_Position = projectionMatrix * v; }',
    fragmentShader: 'in vec2 vUv; in float vDist; uniform float uFogFar; out vec4 frag; void main() { float r = length(vUv - 0.5) * 2.0; frag = vec4(0.0, 0.0, 0.0, 0.5 * smoothstep(1.0, 0.15, r) * max(0.0, 1.0 - vDist / uFogFar * 1.6)); }' });
}
