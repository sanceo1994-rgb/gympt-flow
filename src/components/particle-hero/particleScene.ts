// 수달 → 오른쪽 보기(회원) → 왼쪽 보기(트레이너) → 시간표로 이어지는 입자 장면. 외부 3D 라이브러리 없이 WebGL만 쓴다.

const TRAIL = 12; // 커서가 지나간 자리를 몇 개까지 기억할지

const VERTEX = `
attribute vec3 aOtter;
attribute vec3 aColor;
attribute vec3 aScatter;
attribute vec2 aTable;
attribute vec3 aMeta; // x: 입자별 난수, y: 시간표에서의 역할, z: 점의 방향

uniform mat3 uRotation;
uniform vec3 uOtterAt;
uniform vec3 uTableAt;
uniform float uOtterScale;
uniform float uTableScale;
uniform float uTablePoint;
uniform float uProgress;
uniform float uIntro;
uniform float uTime;
uniform float uAspect;
uniform float uSpacing; // 크기 1일 때 입자 사이 간격(픽셀)
uniform vec4 uTrail[${TRAIL}]; // xy: 지나간 자리, zw: 쓸고 간 방향과 세기

varying vec3 vColor;
varying float vAlpha;
varying float vAngle;
varying float vThin;

const float FOCAL = 2.747; // 1 / tan(20deg)
const float CAMERA_Z = 4.2;

void main() {
  float r = aMeta.x;

  vec3 local = aOtter;
  local.y += sin(uTime * 1.1) * 0.006 * (local.y + 1.0);
  vec3 otter = uRotation * local * uOtterScale + uOtterAt;

  vec3 drift = vec3(
    sin(uTime * 0.31 + r * 40.0),
    cos(uTime * 0.27 + r * 57.0),
    sin(uTime * 0.23 + r * 71.0)
  ) * 0.09;
  vec3 scatter = aScatter * vec3(max(uAspect, 0.7), 1.0, 1.0) + drift;

  vec3 table = vec3(aTable * uTableScale, 0.0) + uTableAt;
  table.z += sin(uTime * 0.8 + aTable.x * 2.2) * 0.025;

  float assemble = smoothstep(r * 0.4, r * 0.4 + 0.6, uIntro);
  float leave = smoothstep(0.905 + r * 0.015, 0.935 + r * 0.015, uProgress);
  float arrive = smoothstep(0.935 + r * 0.015, 0.964 + r * 0.015, uProgress);
  float away = max(1.0 - assemble, leave);

  vec3 position = mix(mix(otter, scatter, away), table, arrive);
  float depth = max(CAMERA_Z - position.z, 0.4);
  vec2 screen = position.xy * FOCAL / depth;
  screen.x /= uAspect;

  // 커서가 쓸고 간 쪽으로 입자가 밀려났다가 천천히 돌아온다
  vec2 sweep = vec2(0.0);
  for (int i = 0; i < ${TRAIL}; i++) {
    vec2 gap = (screen - uTrail[i].xy) * vec2(uAspect, 1.0);
    float near = exp(-dot(gap, gap) * 34.0);
    vec2 force = uTrail[i].zw;
    sweep += near * (force + gap * length(force) * 5.0);
  }
  float swept = length(sweep);
  sweep *= (0.35 + r * 1.1) / (1.0 + swept * 2.2);
  screen += sweep / vec2(uAspect, 1.0);

  float loose = clamp(swept * 3.0, 0.0, 1.0);
  vec3 ink = vec3(0.13, 0.09, 0.11);
  vec3 pink = vec3(0.96, 0.08, 0.43);
  vec3 line = vec3(0.80, 0.71, 0.63);
  vec3 tableColor = aMeta.y > 1.5 ? ink : (aMeta.y > 0.5 ? pink : line);
  vColor = mix(mix(aColor, mix(aColor, pink, 0.55), max(away, loose * 0.5)), tableColor, arrive);

  // 아래쪽 끝은 잘린 티가 나지 않게 흐려진다
  float hem = smoothstep(-1.0, -0.62, aOtter.y + (r - 0.5) * 0.16);
  vAlpha = mix(mix(hem, 0.75, away), 1.0, arrive);
  vAngle = mix(aMeta.z, atan(-sweep.y, sweep.x), step(0.12, loose));
  vThin = mix(mix(0.6, 0.36, loose), 0.8, max(arrive, away));

  float solid = uSpacing * uOtterScale * (1.15 + loose * 0.8);
  float floating = uTablePoint * (0.8 + r * 0.9);
  gl_Position = vec4(screen, 0.0, 1.0);
  gl_PointSize = max(1.5, mix(mix(solid, floating, away), uTablePoint, arrive) * (CAMERA_Z / depth));
}
`;

const FRAGMENT = `
precision mediump float;
varying vec3 vColor;
varying float vAlpha;
varying float vAngle;
varying float vThin;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float c = cos(vAngle);
  float s = sin(vAngle);
  p = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  vec2 edge = abs(p) - vec2(0.62, 0.62 * vThin);
  float shape = length(max(edge, 0.0));
  float alpha = vAlpha * (1.0 - smoothstep(0.1, 0.3, shape));
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(vColor * alpha, alpha);
}
`;

// 화면을 새로고침해도 같은 모양이 나오도록 고정 시드를 쓴다
function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAX_DEPTH = 260; // scripts/build-otter-particles.py 와 같은 값
const SOURCE_STEP = 2.4;

// 자료 그림의 왼쪽 절반은 색, 오른쪽 절반은 깊이. 한 픽셀이 입자 하나다.
function readOtter(sprite: HTMLImageElement, stride: number) {
  const canvas = document.createElement("canvas");
  canvas.width = sprite.naturalWidth;
  canvas.height = sprite.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(sprite, 0, 0);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const width = canvas.width / 2;
  const height = canvas.height;
  const unit = height / 2; // 세로 높이를 2로 맞춘다
  const depthAt = (x: number, y: number) =>
    data[(y * canvas.width + width + Math.min(width - 1, x)) * 4] / 255;

  const positions: number[] = [];
  const colors: number[] = [];
  const angles: number[] = [];
  for (let y = 0; y < height - 1; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const index = (y * canvas.width + x) * 4;
      if (data[index + 3] < 128) continue;
      const depth = depthAt(x, y);
      positions.push(
        (x - width / 2) / unit,
        (height / 2 - y) / unit,
        (depth * MAX_DEPTH) / SOURCE_STEP / unit - 0.3,
      );
      colors.push(data[index] / 255, data[index + 1] / 255, data[index + 2] / 255);
      // 면이 기운 방향에 따라 점을 가로나 세로로 눕혀 결을 만든다
      const slopeX = Math.abs(depthAt(x + 1, y) - depth);
      const slopeY = Math.abs(depthAt(x, y + 1) - depth);
      angles.push(slopeX > slopeY ? Math.PI / 2 : 0);
    }
  }
  return {
    count: angles.length,
    positions: new Float32Array(positions),
    colors: new Float32Array(colors),
    angles,
    spacing: stride / unit,
  };
}

type Cluster = { center: [number, number, number]; spread: number };

// 회원 한 명의 가능 시간이 뭉쳐 있는 것처럼 무리를 여러 개 띄운다
function createClusters(random: () => number): Cluster[] {
  return Array.from({ length: 13 }, (_, i) => {
    const angle = i * 2.4;
    const radius = 0.25 + 0.85 * Math.sqrt((i + 0.5) / 13);
    return {
      center: [Math.cos(angle) * radius * 0.85, Math.sin(angle) * radius, (random() - 0.5) * 1.8],
      spread: 0.07 + random() * 0.12,
    };
  });
}

function scatterPoint(random: () => number, clusters: Cluster[]): [number, number, number] {
  if (random() < 0.22) {
    return [(random() - 0.5) * 3.6, (random() - 0.5) * 3.6, (random() - 0.5) * 3];
  }
  const { center, spread } = clusters[Math.floor(random() * clusters.length)];
  const distance = Math.sqrt(-2 * Math.log(1 - random())) * spread;
  const around = random() * Math.PI * 2;
  return [
    center[0] + Math.cos(around) * distance * 0.75,
    center[1] + Math.sin(around) * distance,
    center[2] + (random() - 0.5) * spread * 2,
  ];
}

const TABLE_WIDTH = 1120;
const TABLE_HEIGHT = 800;
const DAYS = ["월", "화", "수", "목", "금", "토", "일"];
const BOOKED = ["0-1", "0-4", "1-2", "2-0", "2-3", "3-1", "3-5", "4-2", "4-4", "5-0", "5-3"];

// 시간표를 2D 캔버스에 그린 뒤, 칠해진 픽셀을 입자의 도착 지점으로 쓴다
function fillTable(count: number, random: () => number) {
  const positions = new Float32Array(count * 2);
  const roles = new Float32Array(count);
  const top = 100;
  const cellWidth = TABLE_WIDTH / DAYS.length;
  const cellHeight = (TABLE_HEIGHT - top) / 6;
  const gap = 8;

  const canvas = document.createElement("canvas");
  canvas.width = TABLE_WIDTH;
  canvas.height = TABLE_HEIGHT;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return { positions, roles };

  const collect = (draw: () => void, step: number) => {
    context.clearRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);
    context.fillStyle = "#fff";
    context.strokeStyle = "#fff";
    draw();
    const { data } = context.getImageData(0, 0, TABLE_WIDTH, TABLE_HEIGHT);
    const points: number[] = [];
    for (let y = 0; y < TABLE_HEIGHT; y += step) {
      for (let x = 0; x < TABLE_WIDTH; x += step) {
        if (data[(y * TABLE_WIDTH + x) * 4 + 3] > 128) points.push(x, y);
      }
    }
    // 순서를 섞어 두고 차례로 쓰면 겹치는 점 없이 칸이 고르게 찬다
    for (let i = points.length / 2 - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      for (const k of [0, 1]) {
        [points[i * 2 + k], points[j * 2 + k]] = [points[j * 2 + k], points[i * 2 + k]];
      }
    }
    return points;
  };

  const eachCell = (visit: (x: number, y: number, booked: boolean) => void) => {
    for (let day = 0; day < DAYS.length; day++) {
      for (let row = 0; row < 6; row++) {
        visit(
          day * cellWidth + gap / 2,
          top + row * cellHeight + gap / 2,
          BOOKED.includes(`${day}-${row}`),
        );
      }
    }
  };

  const layers = [
    {
      share: 0.16,
      role: 2,
      points: collect(() => {
        context.font = "800 58px 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        DAYS.forEach((day, i) => context.fillText(day, (i + 0.5) * cellWidth, 42));
      }, 2),
    },
    {
      share: 0.54,
      role: 1,
      points: collect(() => {
        eachCell((x, y, booked) => {
          if (booked) context.fillRect(x, y, cellWidth - gap, cellHeight - gap);
        });
      }, 5),
    },
    {
      share: 0.3,
      role: 0,
      points: collect(() => {
        context.lineWidth = 3;
        eachCell((x, y, booked) => {
          if (!booked) context.strokeRect(x + 2, y + 2, cellWidth - gap - 4, cellHeight - gap - 4);
        });
      }, 2),
    },
  ];

  const used = layers.map(() => 0);
  for (let i = 0; i < count; i++) {
    const roll = random();
    const layer =
      roll < layers[0].share
        ? layers[0]
        : roll < layers[0].share + layers[1].share
          ? layers[1]
          : layers[2];
    const index = (used[layer.role]++ * 2) % layer.points.length;
    // 세로 높이 2를 기준으로 정규화한다 (가로는 비율대로 2.8)
    positions[i * 2] = (layer.points[index] - TABLE_WIDTH / 2) / (TABLE_HEIGHT / 2);
    positions[i * 2 + 1] = -(layer.points[index + 1] - TABLE_HEIGHT / 2) / (TABLE_HEIGHT / 2);
    roles[i] = layer.role;
  }
  return { positions, roles };
}

function createProgram(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error("[particle-hero]", gl.getShaderInfoLog(shader));
      return null;
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** y축 회전 뒤 화면 안에서 비스듬히 기울인다 (열 우선 행렬) */
function rotationMatrix(yaw: number, pitch: number, roll: number) {
  const [cy, sy] = [Math.cos(yaw), Math.sin(yaw)];
  const [cx, sx] = [Math.cos(pitch), Math.sin(pitch)];
  const [cz, sz] = [Math.cos(roll), Math.sin(roll)];
  return new Float32Array([
    cz * cy - sz * sx * sy,
    sz * cy + cz * sx * sy,
    -cx * sy,
    -sz * cx,
    cz * cx,
    sx,
    cz * sy + sz * sx * cy,
    sz * sy - cz * sx * cy,
    cx * cy,
  ]);
}

export type ParticleSceneOptions = {
  sprite: HTMLImageElement;
  reducedMotion: boolean;
  getProgress: () => number;
  onProgress: (progress: number) => void;
};

/** 스크롤 위치마다 수달을 어디에 얼마나 크게 둘지 */
type Pose = { at: number; scale: number; x: number; y: number; yaw: number };

const HALF_HEIGHT = 1.529; // 카메라 거리에서 화면 세로 절반

function createPoses(aspect: number): Pose[] {
  const halfWidth = HALF_HEIGHT * aspect;
  if (aspect > 1.1) {
    const hero = { scale: 1.3, x: 0, y: -0.36, yaw: 0 };
    const card = { scale: 0.66, x: 0, y: -0.27, yaw: -0.12 };
    const member = { scale: 2.7, x: -halfWidth * 0.5, y: -1.05, yaw: 0.34 };
    const trainer = { scale: 2.6, x: halfWidth * 0.59, y: -1, yaw: -0.5 };
    return [
      { at: 0, ...hero },
      { at: 0.116, ...card },
      { at: 0.247, ...member, scale: 2.5, yaw: 0.4 },
      { at: 0.6, ...member, scale: 2.8, yaw: 0.24 },
      { at: 0.695, ...trainer, scale: 2.45, yaw: -0.52 },
      { at: 0.796, ...trainer, yaw: -0.44 },
      { at: 0.913, ...trainer, scale: 2.8, yaw: -0.3 },
    ];
  }
  const fit = Math.min(1, halfWidth / 0.7);
  const hero = { scale: 0.78 * fit, x: 0, y: -0.04, yaw: 0 };
  const card = { scale: 0.56 * fit, x: 0, y: -0.12, yaw: -0.12 };
  const member = { scale: 1.2 * fit, x: -0.12, y: 0.34, yaw: 0.34 };
  const trainer = { scale: 1.1 * fit, x: 0.12, y: 0.52, yaw: -0.42 };
  return [
    { at: 0, ...hero },
    { at: 0.116, ...card },
    { at: 0.247, ...member, yaw: 0.38 },
    { at: 0.6, ...member, scale: member.scale * 1.06, yaw: 0.22 },
    { at: 0.695, ...trainer, yaw: -0.48 },
    { at: 0.913, ...trainer, scale: trainer.scale * 1.08, yaw: -0.28 },
  ];
}

/** 자세와 자세 사이에서 멈추지 않도록 속도까지 이어서 보간한다 */
function poseAt(poses: Pose[], progress: number): Pose {
  const next = poses.findIndex((pose) => pose.at > progress);
  if (next === 0) return poses[0];
  if (next === -1) return poses[poses.length - 1];
  const from = poses[next - 1];
  const to = poses[next];
  const before = poses[next - 2] ?? from;
  const after = poses[next + 1] ?? to;
  const width = to.at - from.at;
  const t = (progress - from.at) / width;

  const blend = (read: (pose: Pose) => number) => {
    const [a, b] = [read(from), read(to)];
    const slope = (left: Pose, right: Pose) =>
      right.at > left.at ? ((read(right) - read(left)) / (right.at - left.at)) * width : 0;
    // 목표를 지나쳤다 돌아오지 않게 기울기를 제한한다
    const limit = (value: number, other: number) =>
      value * (b - a) <= 0 || other * (b - a) <= 0
        ? 0
        : Math.sign(value) * Math.min(Math.abs(value), Math.abs(b - a) * 2);
    const start = limit(slope(before, to), slope(before, from) || b - a);
    const end = limit(slope(from, after), slope(to, after) || b - a);
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * a +
      (t3 - 2 * t2 + t) * start +
      (3 * t2 - 2 * t3) * b +
      (t3 - t2) * end
    );
  };

  return {
    at: progress,
    // 크기는 비율로 바꿔야 확대 속도가 일정하게 느껴진다
    scale: Math.exp(blend((pose) => Math.log(pose.scale))),
    x: blend((pose) => pose.x),
    y: blend((pose) => pose.y),
    yaw: blend((pose) => pose.yaw),
  };
}

/** 장면을 시작하고 정리 함수를 돌려준다. WebGL을 쓸 수 없으면 null. */
export function startParticleScene(canvas: HTMLCanvasElement, options: ParticleSceneOptions) {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: true });
  if (!gl) return null;
  const program = createProgram(gl);
  if (!program) return null;

  const compact = window.innerWidth < 768;
  const otter = readOtter(options.sprite, compact ? 2 : 1);
  if (!otter) return null;
  const { count } = otter;
  const random = seededRandom(20261208);
  const table = fillTable(count, random);
  const scatter = new Float32Array(count * 3);
  const clusters = createClusters(random);
  const meta = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    scatter.set(scatterPoint(random, clusters), i * 3);
    meta.set([random(), table.roles[i], otter.angles[i]], i * 3);
  }

  gl.useProgram(program);
  const buffers: WebGLBuffer[] = [];
  const attribute = (name: string, data: Float32Array, size: number) => {
    const buffer = gl.createBuffer();
    if (buffer) buffers.push(buffer);
    const location = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
  };
  attribute("aOtter", otter.positions, 3);
  attribute("aColor", otter.colors, 3);
  attribute("aScatter", scatter, 3);
  attribute("aTable", table.positions, 2);
  attribute("aMeta", meta, 3);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const uniforms = {
    rotation: uniform("uRotation"),
    progress: uniform("uProgress"),
    intro: uniform("uIntro"),
    time: uniform("uTime"),
    trail: uniform("uTrail"),
    aspect: uniform("uAspect"),
    spacing: uniform("uSpacing"),
    otterAt: uniform("uOtterAt"),
    otterScale: uniform("uOtterScale"),
    tableAt: uniform("uTableAt"),
    tableScale: uniform("uTableScale"),
    tablePoint: uniform("uTablePoint"),
  };

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  let aspect = 1;
  let poses = createPoses(aspect);

  const resize = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);

    aspect = width / height;
    poses = createPoses(aspect);
    const halfWidth = HALF_HEIGHT * aspect;
    gl.uniform1f(uniforms.aspect, aspect);
    gl.uniform1f(uniforms.spacing, (otter.spacing * canvas.height) / (HALF_HEIGHT * 2));

    const wide = aspect > 1.1;
    const tableScale = wide
      ? Math.min(0.98, (halfWidth * 0.51) / 1.4)
      : Math.min(0.75, (halfWidth * 0.9) / 1.4);
    gl.uniform3f(uniforms.tableAt, wide ? halfWidth * 0.42 : 0, wide ? 0 : 0.5, 0);
    gl.uniform1f(uniforms.tableScale, tableScale);
    // 시간표 칸의 점 간격(5px / 세로 800px)에 맞춘 크기
    const cellGap = (tableScale * 2 * 5 * canvas.height) / 800 / (HALF_HEIGHT * 2);
    gl.uniform1f(uniforms.tablePoint, Math.max(1.8 * ratio, cellGap * 1.05));
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const trail = new Float32Array(TRAIL * 4);
  const pointer = { x: 0, y: 0, seen: false, leanX: 0, leanY: 0, slot: 0 };
  const movePointer = (event: PointerEvent) => {
    const x = (event.clientX / window.innerWidth) * 2 - 1;
    const y = 1 - (event.clientY / window.innerHeight) * 2;
    const dx = (x - pointer.x) * aspect;
    const dy = y - pointer.y;
    const distance = Math.hypot(dx, dy);
    if (pointer.seen && distance < 0.035) return;
    if (pointer.seen && distance < 0.8) {
      const strength = Math.min(0.2, 0.05 + distance * 0.7) / distance;
      trail.set([x, y, dx * strength, dy * strength], pointer.slot * 4);
      pointer.slot = (pointer.slot + 1) % TRAIL;
    }
    pointer.x = x;
    pointer.y = y;
    pointer.seen = true;
  };
  if (!options.reducedMotion)
    window.addEventListener("pointermove", movePointer, { passive: true });

  // 아래쪽 내용을 읽는 동안에는 그리지 않는다
  let visible = true;
  const visibility = new IntersectionObserver(([entry]) => {
    const wasVisible = visible;
    visible = entry.isIntersecting;
    if (!visible || wasVisible) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(render);
  });

  let frame = 0;
  let progress = options.getProgress();
  let startedAt = 0;
  let previous = 0;

  const render = (now: number) => {
    if (!visible) {
      previous = 0;
      return;
    }
    startedAt ||= now;
    // 화면 주사율이 달라도 같은 속도로 움직이게 한다
    const ticks = previous ? Math.min(4, (now - previous) / 16.7) : 1;
    previous = now;
    const ease = (rate: number) => 1 - Math.pow(1 - rate, ticks);

    const seconds = options.reducedMotion ? 0 : (now - startedAt) / 1000;
    const target = options.getProgress();
    progress = options.reducedMotion ? target : progress + (target - progress) * ease(0.11);
    pointer.leanX += (pointer.x - pointer.leanX) * ease(0.06);
    pointer.leanY += (pointer.y - pointer.leanY) * ease(0.06);
    const fade = Math.pow(0.955, ticks);
    for (let i = 0; i < TRAIL; i++) {
      trail[i * 4 + 2] *= fade;
      trail[i * 4 + 3] *= fade;
    }

    const pose = poseAt(poses, progress);
    const yaw = pose.yaw + Math.sin(seconds * 0.5) * 0.07 + pointer.leanX * 0.3;
    const pitch = 0.02 - pointer.leanY * 0.14;

    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniformMatrix3fv(uniforms.rotation, false, rotationMatrix(yaw, pitch, 0));
    gl.uniform3f(uniforms.otterAt, pose.x, pose.y, 0);
    gl.uniform1f(uniforms.otterScale, pose.scale);
    gl.uniform1f(uniforms.progress, progress);
    gl.uniform1f(uniforms.intro, options.reducedMotion ? 1 : Math.min(1, seconds / 1.8));
    gl.uniform1f(uniforms.time, seconds);
    gl.uniform4fv(uniforms.trail, trail);
    gl.drawArrays(gl.POINTS, 0, count);

    options.onProgress(progress);
    frame = requestAnimationFrame(render);
  };
  frame = requestAnimationFrame(render);
  visibility.observe(canvas);

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    visibility.disconnect();
    window.removeEventListener("pointermove", movePointer);
    buffers.forEach((buffer) => gl.deleteBuffer(buffer));
    gl.deleteProgram(program);
  };
}
