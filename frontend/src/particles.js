// Orqa fon: 130 000 nuqta aylanib, galaktika -> ikkita disk -> qum soat -> tunnel -> yulduzlar bo'lib almashadi.
// Nuqtalarning joyini videokarta hisoblaydi (WebGL shader), shuning uchun protsessor deyarli band bo'lmaydi.

// ---------- SOZLAMALAR ----------
const HOLD = 9; // bitta shakl necha soniya turadi
const MORPH = 4; // keyingi shaklga necha soniyada o'tadi
const SPIN = 0.16; // aylanish tezligi, radian/soniya
const COUNT = window.innerWidth < 700 ? 50000 : 130000; // nuqtalar soni
const FIRST = 1; // qaysi shakldan boshlanadi: 0 yulduzlar, 1 galaktika, 2 disklar, 3 qum soat, 4 tunnel
// --------------------------------

const SHAPES = 5;

const VERTEX_SHADER = `
precision highp float;
attribute vec2 a;                  // nuqtaning to'rdagi o'rni
attribute vec4 r;                  // tasodifiy sonlar
uniform float T, S, D, W;          // vaqt, shakl raqami, ekran zichligi, aylanish tezligi
uniform vec2 R, M, G;              // ekran o'lchami, sichqoncha, to'r o'lchami
varying float A;
const float PI = 3.14159265;
mat2 rot(float q){ float c = cos(q), s = sin(q); return mat2(c, -s, s, c); }

// Keng ekranda 1, tik ekranda 0: keng ekranda shakllar kartadan tashqariga ham yoyiladi
float wide(){ return smoothstep(1., 1.7, R.x / R.y); }

vec3 shape(float k, vec2 u){
  // 0: yulduzlar. Nuqtalarning 3 foizi doim yulduz bo'lib qoladi, atrof bo'm-bo'sh ko'rinmaydi
  if(k < .5 || r.w > .97) return (r.xyz - .5) * vec3(mix(9., 16., wide()), 9., 7.);
  if(k < 3.5) u += (r.xy - .5) * 3. / G;                         // to'rni yumshatish
  float an = u.x * 2. * PI, s = u.y < .5 ? -1. : 1., h = abs(u.y - .5) * 2.;
  if(k < 1.5){                                                   // 1: spiral galaktika
    if(r.w < .16){                                               // markazdagi yorqin yadro
      float q = .5 * pow(r.x, 1.5), v = (r.y - .5) * 1.6;
      return vec3(cos(an) * q, v * q * .7, sin(an) * q);
    }
    float d = .16 + 1.9 * pow(clamp(u.y, 0., 1.), .85) * (.88 + .3 * r.y * r.z);
    float arm = floor(r.x * 2.) * PI + 3.4 * log(d + .3);        // ikkita qo'l, logarifmik spiral
    float spread = (r.y + r.z + fract(r.x * 37.) - 1.5) * .62;   // qo'l atrofiga sochilish
    float q = r.w < .27 ? an : arm + spread;                     // bir qismi qo'llar orasida
    float y = (r.y - r.z) * .13 + .05 * sin(d * 3. - T * .7 + q);
    return vec3(cos(q) * d, y, sin(q) * d);
  }
  if(k < 2.5){                                                   // 2: ikkita disk
    float d = .03 + 1.05 * sqrt(h);
    an += .12 * sin(5. * an + T * .3) + d * s * .8;
    vec3 p = vec3(cos(an) * d * (1. + wide()), .1 * sin(3. * an + T * .6) * d + .16 * exp(-d * 5.), sin(an) * d * (1. + .6 * wide()));
    p.xy *= rot(.12 * s);
    return p + vec3(0., s * .8, 0.);
  }
  float w = .05 * sin(h * 15. - T * .9 + s) + .05 * sin(3. * an + h * 7. + T * .5);
  float d = .24 + 1.05 * pow(h, 1.7) + w * (.35 + h);            // 3: qum soat, 4: tunnel
  if(k < 3.5) d *= 1. + .75 * wide();
  return vec3(cos(an) * d, s * h * 1.45 + .07 * h * sin(2. * an + T * .5), sin(an) * d);
}
// kamera: x = egilish, y = masofa, z = yuqoriga siljish
vec3 cam(float k){
  return k < .5 ? vec3(.2, 5., 0.) : k < 1.5 ? vec3(mix(1.05, .6, wide()), 5.2, 0.) :
         k < 2.5 ? vec3(.42, 5., 0.) : k < 3.5 ? vec3(.22, 5.2, 0.) : vec3(1.24, 2.25, -.12);
}
// har bir shakl qancha kattalashadi
float zoom(float k){ return k < .5 || k > 3.5 ? 1. : mix(1., k < 1.5 ? 2.1 : 1.2, wide()); }

void main(){
  float k = floor(S), f = S - k, n = mod(k + 1., 5.);
  float t = smoothstep(0., 1., clamp(f * 1.5 - r.w * .5, 0., 1.));
  vec3 p = mix(shape(k, a), shape(n, a), t);
  p += (r.zxy - .5) * sin(t * PI) * 1.3;                         // o'rtada changga aylanadi
  vec3 c = mix(cam(k), cam(n), smoothstep(0., 1., f));
  p.xz *= rot(T * W + M.x * .25);
  p.yz *= rot(-c.x - M.y * .15);
  p.y += c.z;
  float z = c.y - p.z, asp = R.x / R.y;
  float fit = 1.9 * min(1., max(asp * 1.35, .72)) * mix(zoom(k), zoom(n), smoothstep(0., 1., f));
  gl_Position = vec4(p.x * fit / asp, p.y * fit, 0., z);
  if(z < .15) gl_Position = vec4(9., 9., 9., 1.);
  float spark = step(.998, r.w) + step(abs(r.w - .5), .001);                                 // yorqin nuqtalar
  gl_PointSize = D * (clamp(5. / z, .9, 2.) + spark * 1.6);
  A = mix(.62, 1., spark) * clamp(5. / z, .45, 1.) * smoothstep(.15, .9, z);
}`;

const FRAGMENT_SHADER = `
precision mediump float;
varying float A;
void main(){ gl_FragColor = vec4(1., 1., 1., A * smoothstep(.5, .2, length(gl_PointCoord - .5))); }`;

function createProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX_SHADER], [gl.FRAGMENT_SHADER, FRAGMENT_SHADER]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  return program;
}

/** Har bir nuqta uchun 6 ta son: to'rdagi o'rni (2) va tasodifiy sonlar (4). */
function uploadPoints(gl, program, cols, rows) {
  const data = new Float32Array(cols * rows * 6);
  for (let i = 0; i < cols * rows; i++) {
    data.set([(i % cols) / cols, (Math.floor(i / cols) + 0.5) / rows,
      Math.random(), Math.random(), Math.random(), Math.random()], i * 6);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  for (const [name, size, offset] of [["a", 2, 0], ["r", 4, 8]]) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 24, offset);
  }
}

/** Fonni ishga tushiradi va uni to'xtatadigan funksiyani qaytaradi. */
export function startParticles(canvas) {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false });
  if (!gl) return () => {}; // WebGL yo'q: oddiy qora fon qoladi

  const cols = Math.round(Math.sqrt(COUNT * 1.6));
  const rows = Math.round(COUNT / cols);
  const program = createProgram(gl);
  uploadPoints(gl, program, cols, rows);
  const uniform = Object.fromEntries([..."TSDRMGW"].map((name) => [name, gl.getUniformLocation(program, name)]));
  gl.uniform2f(uniform.G, cols, rows);
  gl.uniform1f(uniform.W, SPIN);
  gl.clearColor(0, 0, 0, 1);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

  const mouse = { x: 0, y: 0, smoothX: 0, smoothY: 0 };
  let time = 0;
  let shape = FIRST;
  let last = 0;
  let request = 0;

  function draw() {
    gl.uniform1f(uniform.T, time);
    gl.uniform1f(uniform.S, shape);
    gl.uniform2f(uniform.M, mouse.smoothX, mouse.smoothY);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, cols * rows);
  }

  function resize() {
    const density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * density;
    canvas.height = window.innerHeight * density;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uniform.R, canvas.width, canvas.height);
    gl.uniform1f(uniform.D, density);
    draw();
  }

  function onPointerMove(event) {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = (event.clientY / window.innerHeight) * 2 - 1;
  }

  function frame(now) {
    time += Math.min((now - last) / 1000, 0.05);
    last = now;
    mouse.smoothX += (mouse.x - mouse.smoothX) * 0.04;
    mouse.smoothY += (mouse.y - mouse.smoothY) * 0.04;

    const step = HOLD + MORPH;
    const inStep = time % step;
    shape = ((FIRST + Math.floor(time / step)) % SHAPES) + Math.max(0, (inStep - HOLD) / MORPH);
    draw();
    request = requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener("resize", resize);
  // Tizimda "harakatni kamaytirish" yoqilgan bo'lsa, galaktika qimirlamay turadi
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    request = requestAnimationFrame(frame);
  }

  return () => {
    cancelAnimationFrame(request);
    window.removeEventListener("resize", resize);
    window.removeEventListener("pointermove", onPointerMove);
  };
}
