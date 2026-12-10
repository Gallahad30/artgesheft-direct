const duration = 4.65;
const hold = 2;
const returnStart = duration + hold;
const cycle = returnStart + 0.95;
const irisCenter = { x: 849, y: 515 };
const fingertip = { x: 1087, y: 342 };
const portrait = { x: 630, y: 245, width: 580 };
const launchTime = 3.04;
const buttonImpact = 3.76;

const vertexSource = `
attribute vec2 aCorner;

void main() {
  gl_Position = vec4(aCorner, 0.0, 1.0);
}
`;

const fragmentSource = `
precision highp float;
uniform sampler2D uPlate;
uniform sampler2D uPortrait;
uniform vec2 uPlateSize;
uniform vec2 uFrameSize;
uniform vec4 uPortraitBox;
uniform float uTime;
uniform float uReturn;

const vec2 irisCenter = vec2(${irisCenter.x}.0, ${irisCenter.y}.0);
const vec2 irisRadii = vec2(331.0, 342.0);
const vec2 fingertip = vec2(${fingertip.x}.0, ${fingertip.y}.0);
const float launchTime = ${launchTime};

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

void main() {
  vec2 pixel = vec2(gl_FragCoord.x, uFrameSize.y - gl_FragCoord.y);
  float cover = max(uFrameSize.x / uPlateSize.x, uFrameSize.y / uPlateSize.y);
  vec2 point = (pixel - 0.5 * uFrameSize) / cover + 0.5 * uPlateSize;
  float remaining = 1.0 - smoothstep(0.0, 1.0, uReturn);
  float dolly = smoothstep(0.16, 2.55, uTime) * remaining;
  float zoom = 1.0 + 0.105 * dolly + 0.023 * smoothstep(2.94, 4.1, uTime) * remaining;
  point = irisCenter + (point - irisCenter) / zoom + vec2(-8.0, -4.0) * dolly;

  float opening = smoothstep(0.44, 2.24, uTime) * remaining;
  vec2 samplePoint = irisSample(point, opening);
  vec3 color = texture2D(uPlate, samplePoint / uPlateSize).rgb;

  if (opening > 0.38) {
    vec2 portraitUV = (point - uPortraitBox.xy) / uPortraitBox.zw;
    float irisRadius = length((samplePoint - irisCenter) / irisRadii);
    float glass = 1.0 - smoothstep(0.38, 0.427, irisRadius);
    float reach = smoothstep(1.54, 2.86, uTime) * remaining;

    // Keep the head still and extend the arm around its shoulder anchor.
    vec2 anchor = vec2(0.74, 0.96);
    vec2 armScale = mix(vec2(0.88, 0.48), vec2(1.08, 1.11), reach);
    vec2 armUV = anchor + (portraitUV - anchor) / armScale;
    armUV.x -= mix(-0.08, 0.10, reach);
    vec2 subjectUV = mix(portraitUV, armUV, smoothstep(0.53, 0.72, portraitUV.x));

    // The hand crosses in front of the metal while the torso stays inside the iris.
    float inFront = smoothstep(0.70, 0.98, reach) * smoothstep(0.68, 0.77, portraitUV.x)
      * (1.0 - smoothstep(0.68, 0.89, portraitUV.y));
    if (all(greaterThanEqual(subjectUV, vec2(0.0))) && all(lessThanEqual(subjectUV, vec2(1.0)))) {
      vec4 subject = texture2D(uPortrait, subjectUV);
      float reveal = smoothstep(0.38, 0.92, opening);
      float chestFade = 1.0 - smoothstep(0.74, 1.0, portraitUV.y);
      vec3 studio = subject.rgb * vec3(0.89, 0.80, 0.81);
      studio *= 1.0 - 0.34 * smoothstep(0.65, 1.0, portraitUV.y);
      color = mix(color, studio, subject.a * max(glass, inFront) * reveal * chestFade);
    }
  }

  if (uTime > launchTime - 0.14 && uTime < 4.0) {
    float capture = smoothstep(launchTime - 0.14, launchTime + 0.04, uTime)
      * (1.0 - 0.48 * smoothstep(launchTime + 0.08, 3.62, uTime))
      * (1.0 - smoothstep(3.76, 4.0, uTime));
    vec2 flare = rotate(point - fingertip, -0.36);
    float glow = bell(length(flare / vec2(69.0, 52.0)));
    float streak = bell(flare.x / 38.0) * bell(flare.y / 1.24);
    float highlight = bell(length(flare / vec2(7.5, 6.0)));
    color += capture * (glow * vec3(0.26, 0.014, 0.034) + streak * vec3(0.48, 0.05, 0.12)
      + highlight * vec3(0.78, 0.32, 0.42));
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

function uploadTexture(gl, image, unit) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
}

function createRenderer(canvas, plate, person) {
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

  uploadTexture(gl, plate, 0);
  uploadTexture(gl, person, 1);
  gl.uniform1i(gl.getUniformLocation(program, 'uPlate'), 0);
  gl.uniform1i(gl.getUniformLocation(program, 'uPortrait'), 1);
  gl.uniform2f(gl.getUniformLocation(program, 'uPlateSize'), plate.naturalWidth, plate.naturalHeight);
  const portraitHeight = portrait.width * person.naturalHeight / person.naturalWidth;
  gl.uniform4f(gl.getUniformLocation(program, 'uPortraitBox'), portrait.x, portrait.y, portrait.width, portraitHeight);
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

function ease(start, end, value) {
  const progress = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return progress * progress * (3 - 2 * progress);
}

function drawPulse(context, start, target, progress) {
  const tail = Math.max(0, progress - 1.03);
  const head = Math.min(1, progress);
  if (head - tail <= 0.001) return;
  const dx = target.x - start.x;
  const dy = target.y - start.y;
  const x = start.x + dx * tail;
  const y = start.y + dy * tail;
  const endX = start.x + dx * head;
  const endY = start.y + dy * head;
  const gradient = context.createLinearGradient(x, y, endX, endY);
  gradient.addColorStop(0, progress <= 1 ? 'rgba(255, 52, 80, 0.8)' : 'rgba(255, 31, 65, 0)');
  gradient.addColorStop(0.35, '#ff2444');
  gradient.addColorStop(0.88, '#ff314d');
  gradient.addColorStop(1, '#ffe4ed');

  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(endX, endY);
  context.strokeStyle = gradient;
  context.lineCap = 'round';
  context.shadowColor = '#ff173b';
  context.shadowBlur = 12;
  context.globalAlpha = 0.32;
  context.lineWidth = 6;
  context.stroke();
  context.shadowBlur = 0;
  context.globalAlpha = 1;
  context.lineWidth = 2;
  context.stroke();
}

function createLaser(stage, plate) {
  const hero = stage.closest('.hero-grid');
  const overlay = hero.querySelector('.hero-laser');
  const button = hero.querySelector('.hero-cta');
  const context = overlay.getContext('2d');
  let geometry;
  let active = false;

  function resize(scale) {
    const heroRect = hero.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    overlay.width = Math.max(1, Math.round(heroRect.width * scale));
    overlay.height = Math.max(1, Math.round(heroRect.height * scale));
    context.setTransform(scale, 0, 0, scale, 0, 0);

    geometry = {
      center: {
        x: stageRect.left - heroRect.left + stageRect.width / 2,
        y: stageRect.top - heroRect.top + stageRect.height / 2,
      },
      target: {
        x: buttonRect.right - heroRect.left - 1,
        y: buttonRect.top - heroRect.top + buttonRect.height / 2,
      },
      cover: Math.max(stageRect.width / plate.naturalWidth, stageRect.height / plate.naturalHeight),
      width: heroRect.width,
      height: heroRect.height,
    };
  }

  function clear() {
    context.clearRect(0, 0, geometry.width, geometry.height);
    button.style.removeProperty('--laser-hit');
    active = false;
  }

  function paint(playhead) {
    if (playhead <= launchTime || playhead >= 4.56) {
      if (active) clear();
      return;
    }

    context.clearRect(0, 0, geometry.width, geometry.height);
    // Project the same fingertip location and camera movement as the WebGL canvas.
    const zoom = 1.105 + 0.023 * ease(2.94, 4.1, playhead);
    const source = {
      x: geometry.center.x + (irisCenter.x + (fingertip.x - irisCenter.x + 8) * zoom - plate.naturalWidth / 2) * geometry.cover,
      y: geometry.center.y + (irisCenter.y + (fingertip.y - irisCenter.y + 4) * zoom - plate.naturalHeight / 2) * geometry.cover,
    };
    const progress = (playhead - launchTime) / (buttonImpact - launchTime);
    drawPulse(context, source, geometry.target, progress);
    const glow = ease(buttonImpact - 0.018, buttonImpact + 0.08, playhead)
      * (1 - ease(buttonImpact + 0.12, 4.56, playhead));
    if (glow > 0) button.style.setProperty('--laser-hit', glow.toFixed(3));
    active = true;
  }

  return { overlay, resize, paint, clear };
}

export async function playOptics(stage, motion, control) {
  const plate = stage.querySelector('img');
  const person = new Image();
  person.src = stage.dataset.portraitSrc;
  await Promise.all([plate.decode(), person.decode()]);
  if (!motion.matches) return;

  const canvas = stage.querySelector('canvas');
  const render = createRenderer(canvas, plate, person);
  if (!render) return;
  const laser = createLaser(stage, plate);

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
      laser.paint(playhead);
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
    laser.resize(scale);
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
    control.textContent = paused ? 'Продолжить анимацию' : 'Приостановить анимацию';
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
    laser.clear();
    laser.overlay.hidden = true;
    if (control) {
      control.removeEventListener('click', togglePlayback);
      control.hidden = true;
    }
  }

  motion.addEventListener('change', restorePicture);
  document.addEventListener('visibilitychange', updatePlayback);
  canvas.addEventListener('webglcontextlost', restorePicture, { once: true });
  canvas.hidden = false;
  laser.overlay.hidden = false;
  if (control) {
    control.addEventListener('click', togglePlayback);
    control.hidden = false;
  }
  resize();
  dimensions.observe(stage);
  visibility.observe(stage);
}
