const duration = 4.65;
const hold = 2;
const returnStart = duration + hold;
const cycle = returnStart + 0.95;

const vertexSource = `
attribute vec2 aCorner;

void main() {
  gl_Position = vec4(aCorner, 0.0, 1.0);
}
`;

const fragmentSource = `
precision highp float;
uniform sampler2D uPlate;
uniform vec2 uPlateSize;
uniform vec2 uFrameSize;
uniform float uTime;
uniform float uReturn;

const vec2 irisCenter = vec2(849.0, 515.0);
const vec2 irisRadii = vec2(331.0, 342.0);
const vec2 beamEntry = vec2(836.0, 523.0);
const vec2 focalPoint = vec2(884.0, 485.0);

float bell(float x) {
  return exp(-x * x);
}

vec2 rotate(vec2 point, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return vec2(c * point.x - s * point.y, s * point.x + c * point.y);
}

// Move the photographed blade edges along the iris guides and keep the outer rim fixed.
vec2 irisSample(vec2 point, float opening) {
  vec2 relative = (point - irisCenter) / irisRadii;
  float radius = length(relative);
  if (radius >= 1.0 || opening == 0.0) return point;

  const float restingAperture = 0.425;
  float aperture = mix(restingAperture, 0.84, opening);
  float sourceRadius = radius < aperture
    ? radius * restingAperture / aperture
    : restingAperture + (radius - aperture) * (1.0 - restingAperture) / (1.0 - aperture);
  float twist = -0.62 * opening * (1.0 - smoothstep(0.35, 1.0, radius));
  vec2 sampled = rotate(relative, twist) * (sourceRadius / max(radius, 0.0001));
  return irisCenter + sampled * irisRadii;
}

// Render a finite pulse, with a bright tip and energy rolling off toward its tail.
vec3 pulse(vec2 point, vec2 start, vec2 end, float progress, float width, float intensity) {
  vec2 axis = end - start;
  float travel = length(axis);
  vec2 direction = axis / travel;
  vec2 delta = point - start;
  float along = dot(delta, direction) / travel;
  float across = abs(dot(delta, vec2(-direction.y, direction.x)));
  float behind = progress - along;
  float tail = smoothstep(-0.02, 0.012, behind) * (1.0 - smoothstep(0.075, 0.50, behind));
  float tip = bell(behind / 0.019);
  float segment = smoothstep(-0.012, 0.025, along) * (1.0 - smoothstep(0.97, 1.0, along));
  float core = bell(across / (1.22 * width)) * (0.65 * tail + 0.85 * tip);
  float edge = bell(across / (4.4 * width)) * (0.56 * tail + 0.42 * tip);
  float halo = bell(across / (20.0 * width)) * (0.21 * tail + 0.18 * tip);
  return segment * intensity * (
    core * vec3(1.0, 0.74, 0.42) + edge * vec3(1.0, 0.27, 0.025) + halo * vec3(1.0, 0.13, 0.005)
  );
}

void main() {
  vec2 pixel = vec2(gl_FragCoord.x, uFrameSize.y - gl_FragCoord.y);
  float cover = max(uFrameSize.x / uPlateSize.x, uFrameSize.y / uPlateSize.y);
  vec2 point = (pixel - 0.5 * uFrameSize) / cover + 0.5 * uPlateSize;
  float remaining = 1.0 - smoothstep(0.0, 1.0, uReturn);
  float dolly = smoothstep(0.16, 2.55, uTime) * remaining;
  float zoom = 1.0 + 0.105 * dolly + 0.023 * smoothstep(2.94, 4.1, uTime) * remaining;
  point = irisCenter + (point - irisCenter) / zoom + vec2(-8.0, -4.0) * dolly;

  float opening = smoothstep(0.44, 2.24, uTime) * remaining;
  vec2 uv = irisSample(point, opening) / uPlateSize;
  vec3 color = texture2D(uPlate, uv).rgb;

  if (uTime > 2.28 && uTime < 3.73) {
    float approach = (uTime - 2.30) / 0.84;
    color += pulse(point, vec2(135.0, 874.0), beamEntry, approach, 1.0, 0.98);
    float refraction = (uTime - 3.14) / 0.34;
    float glass = 1.0 - smoothstep(0.71, 0.83, length((point - irisCenter) / irisRadii));
    color += glass * pulse(point, beamEntry, focalPoint, refraction, 0.72, 0.67);
  }

  if (uTime > 3.14) {
    float capture = smoothstep(3.14, 3.43, uTime) * (1.0 - 0.83 * smoothstep(3.44, 4.40, uTime)) * remaining;
    vec2 flare = rotate(point - focalPoint, -0.62);
    float glow = bell(length(flare / vec2(89.0, 64.0)));
    float streak = bell(flare.x / 34.0) * bell(flare.y / 1.15);
    float highlight = bell(length(flare / vec2(6.7, 3.3)));
    color += capture * (glow * vec3(0.17, 0.038, 0.004) + streak * vec3(0.39, 0.12, 0.013)
      + highlight * vec3(0.73, 0.36, 0.086));
  }

  gl_FragColor = vec4(color, 1.0);
}
`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }
  return shader;
}

function createRenderer(canvas, plate) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false });
  if (!gl) return null;

  const program = gl.createProgram();
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  gl.useProgram(program);

  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'aCorner');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, plate);
  gl.uniform1i(gl.getUniformLocation(program, 'uPlate'), 0);
  gl.uniform2f(gl.getUniformLocation(program, 'uPlateSize'), plate.naturalWidth, plate.naturalHeight);
  const frameSize = gl.getUniformLocation(program, 'uFrameSize');
  const time = gl.getUniformLocation(program, 'uTime');
  const returnProgress = gl.getUniformLocation(program, 'uReturn');

  return (playhead) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(frameSize, canvas.width, canvas.height);
    gl.uniform1f(time, Math.min(playhead, duration));
    gl.uniform1f(returnProgress, Math.max(0, (playhead - returnStart) / (cycle - returnStart)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

export async function playOptics(stage, motion, control) {
  const plate = stage.querySelector('img');
  await plate.decode();
  if (!motion.matches) return;

  const canvas = stage.querySelector('canvas');
  const render = createRenderer(canvas, plate);
  if (!render) return;

  let elapsed = 0;
  let lastFrame;
  let lastRendered;
  let frame = 0;
  let inView = false;
  let paused = false;

  function paint(force = false) {
    const playhead = elapsed >= duration && elapsed <= returnStart ? duration : elapsed;
    if (force || playhead !== lastRendered) {
      render(playhead);
      lastRendered = playhead;
    }
  }

  function resize() {
    const scale = Math.min(window.devicePixelRatio || 1, 1.6);
    const width = Math.max(1, Math.round(stage.clientWidth * scale));
    const height = Math.max(1, Math.round(stage.clientHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    paint(true);
  }

  function animate(now) {
    if (lastFrame !== undefined) elapsed = (elapsed + (now - lastFrame) / 1000) % cycle;
    lastFrame = now;
    paint();
    frame = requestAnimationFrame(animate);
  }

  function updatePlayback() {
    if (inView && !paused && !document.hidden) {
      if (!frame) frame = requestAnimationFrame(animate);
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      lastFrame = undefined;
    }
  }

  function togglePlayback() {
    paused = !paused;
    const label = paused ? 'Продолжить анимацию' : 'Приостановить анимацию';
    control.dataset.paused = String(paused);
    control.setAttribute('aria-label', label);
    control.title = label;
    updatePlayback();
  }

  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    updatePlayback();
  });
  const dimensions = new ResizeObserver(resize);
  function restorePicture() {
    cancelAnimationFrame(frame);
    visibility.disconnect();
    dimensions.disconnect();
    motion.removeEventListener('change', restorePicture);
    document.removeEventListener('visibilitychange', updatePlayback);
    canvas.hidden = true;
    if (control) {
      control.removeEventListener('click', togglePlayback);
      control.hidden = true;
    }
  }

  motion.addEventListener('change', restorePicture);
  document.addEventListener('visibilitychange', updatePlayback);
  canvas.addEventListener('webglcontextlost', restorePicture, { once: true });
  canvas.hidden = false;
  if (control) {
    control.addEventListener('click', togglePlayback);
    control.hidden = false;
  }
  resize();
  dimensions.observe(stage);
  visibility.observe(stage);
}
