// Orqa fon: butun ekranni egallagan, sekin aylanadigan spiral galaktika.
// Nuqtalarning joyini videokarta hisoblaydi (WebGL shader), shuning uchun protsessor deyarli band bo'lmaydi.

// ---------- SOZLAMALAR ----------
const SPIN = 0.08; // aylanish tezligi, radian/soniya
const TILT = 0.75; // qiyalik: 0 - yonidan ko'rinadi, 1.57 - tepasidan
const COUNT = window.innerWidth < 700 ? 70000 : 200000; // nuqtalar soni
// --------------------------------

const VERTEX_SHADER = `
precision highp float;
attribute vec2 a;                  // nuqtaning to'rdagi o'rni
attribute vec4 r;                  // 4 ta tasodifiy son: har bir nuqtaning "taqdiri"
uniform float T, D, W, Q;          // vaqt, ekran zichligi, aylanish tezligi, qiyalik
uniform vec2 R, M;                 // ekran o'lchami, sichqoncha
varying float A;
const float PI = 3.14159265;
mat2 rot(float q){ float c = cos(q), s = sin(q); return mat2(c, -s, s, c); }

vec3 galaxy(){
  float angle = a.x * 2. * PI;
  if(r.w > .97) return (r.xyz - .5) * vec3(9., 5., 9.);          // 3%: atrofdagi yulduzlar
  if(r.w < .2){                                                  // 20%: markazdagi yorqin yadro
    float d = 1.1 * pow(r.x, 1.3);
    return vec3(cos(angle) * d, (r.y - .5) * (1.1 - d) * .5, sin(angle) * d);
  }
  float d = .16 + 2.2 * pow(a.y, .8) * (.88 + .3 * r.y * r.z);   // markazdan uzoqligi
  float arm = floor(r.x * 2.) * PI + 3.4 * log(d + .3);          // ikkita qo'l, logarifmik spiral
  float spread = (r.y + r.z + fract(r.x * 37.) - 1.5) * .56;     // qo'l atrofiga sochilish
  if(r.w > .32) angle = arm + spread;                            // qolganlari qo'llar orasida
  float y = (r.y - r.z) * .13 + .04 * sin(d * 3. - T * .5 + angle);
  return vec3(cos(angle) * d, y, sin(angle) * d);
}

void main(){
  vec3 p = galaxy();
  p.xz *= rot(T * W + M.x * .12);
  p.yz *= rot(-Q - M.y * .08);
  float z = 5.2 - p.z, asp = R.x / R.y;
  float fit = max(asp * 2.75, 4.3);                              // ekran burchaklarigacha yetadi
  gl_Position = vec4(p.x * fit / asp, p.y * fit, 0., z);
  float spark = step(.998, r.w) + step(abs(r.w - .5), .001);     // yorqin nuqtalar
  gl_PointSize = D * (clamp(7.2 / z, 1.1, 2.4) + spark * 1.6);
  A = mix(.85, 1., spark) * clamp(5. / z, .45, 1.);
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
  const uniform = Object.fromEntries([..."TDWQRM"].map((name) => [name, gl.getUniformLocation(program, name)]));
  gl.uniform1f(uniform.W, SPIN);
  gl.uniform1f(uniform.Q, TILT);
  gl.clearColor(0, 0, 0, 1);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

  const mouse = { x: 0, y: 0, smoothX: 0, smoothY: 0 };
  let time = 0;
  let last = 0;
  let request = 0;

  function draw() {
    gl.uniform1f(uniform.T, time);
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
