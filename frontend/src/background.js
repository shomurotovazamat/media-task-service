// Orqa fon: konteyner orqasidan sekin taralayotgan xira nur iplari. Ko'zni chalg'itmasligi uchun
// yorug'lik konteyner atrofida yig'ilgan, ekran chetiga borgan sari so'nadi.
// Har bir pikselning rangini videokarta hisoblaydi (WebGL shader).

// ---------- SOZLAMALAR ----------
const SPEED = 0.35; // umumiy tezlik
const BRIGHTNESS = 1.15; // yorqinlik
const MAX_DENSITY = 1.5; // noutbuk qizisa, 1 qiling
// --------------------------------

const VERTEX_SHADER = `
attribute vec2 a;
void main(){ gl_Position = vec4(a, 0., 1.); }`;

const FRAGMENT_SHADER = `
precision highp float;
uniform vec2 R;                    // ekran o'lchami
uniform float T, B;                // vaqt, yorqinlik
const float PI = 3.14159265;

float hash(float n){ return fract(sin(n * 127.1 + 11.7) * 43758.5453); }

// Bitta qatlam: aylana bo'ylab n ta ip. a - egilgan burchak, r - markazdan uzoqlik, px - burchakdan masofaga o'tish
vec3 threads(float a, float r, float px, float n, float seed, float width){
  vec3 sum = vec3(0.);
  float x = a / (2. * PI) * n, base = floor(x);
  for(float i = -1.; i <= 1.; i++){
    float id = mod(base + i, n) + seed;
    float h1 = hash(id), h2 = hash(id + 31.), h3 = hash(id + 67.);
    float place = base + i + .5 + (h1 - .5) * .7 + .12 * sin(T * .35 + h2 * 6.28);
    float d = (x - place) / n * 2. * PI * px;                    // ipgacha masofa
    float power = .25 + .75 * h3 * h3;
    float flow = .7 + .3 * sin(r * 2.5 - T * (.8 + h1 * .6) + h3 * 20.); // nur sekin tashqariga oqadi
    vec3 cold = mix(vec3(.2, .38, .85), vec3(.5, .72, 1.), h2);
    vec3 color = h1 < .2 ? vec3(1., .62, .3) : cold;             // asosan moviy, orada iliq iplar
    float w = width * (.7 + .8 * h3);
    float core = w * w / (d * d + w * w);                        // ingichka chiziq
    float veil = exp(-abs(d) / .05);                             // atrofidagi tuman
    sum += color * (core * core + veil * .12) * power * flow;
  }
  return sum;
}

void main(){
  vec2 p = (gl_FragCoord.xy * 2. - R) / R.y;
  float wide = smoothstep(1., 1.5, R.x / R.y);
  float r = length(p), angle = atan(p.y, p.x);
  float far = r / (r + .6);

  // Iplar yengil egiladi
  float bend = angle
    + .34 * far * sin(2. * angle + T * .12)
    + .22 * far * sin(angle - T * .07)
    + .25 * (1. - far) * sin(T * .1);
  float px = r / max(.35, 1. + .68 * far * cos(2. * angle + T * .12) + .22 * far * cos(angle - T * .07));

  float thin = 1.8 / R.y;
  vec3 color = threads(bend + T * .012, r, px, 38., 0., thin * 1.5)
             + threads(bend - T * .01, r, px, 71., 200., thin) * .6;

  // Konteyner shaklidagi yorug'lik: yonida ravshan, chetga borgan sari so'nadi
  float edge = length(p / mix(vec2(1., 1.1), vec2(1.45, 1.), wide));
  color *= exp(-edge * edge * .55) * 1.9;
  color += vec3(.17, .28, .66) * (exp(-edge * edge * 1.1) * .5 + .045);

  color = 1. - exp(-color * B);
  color += (hash(dot(gl_FragCoord.xy, vec2(.0129, .0782))) - .5) / 255.; // rang pog'onalari ko'rinmasin
  gl_FragColor = vec4(color, 1.);
}`;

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

/** Fonni ishga tushiradi va uni to'xtatadigan funksiyani qaytaradi. */
export function startBackground(canvas) {
    const gl = canvas.getContext("webgl", {antialias: false, alpha: false});
    if (!gl) return () => {}; // WebGL yo'q: oddiy qora fon qoladi

    const program = createProgram(gl);
    // Butun ekranni yopadigan bitta katta uchburchak
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

    const uniform = Object.fromEntries([..."RTB"].map((name) => [name, gl.getUniformLocation(program, name)]));
    gl.uniform1f(uniform.B, BRIGHTNESS);

    let time = 20;
    let last = 0;
    let request = 0;

    function draw() {
        gl.uniform1f(uniform.T, time);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function resize() {
        const density = Math.min(window.devicePixelRatio || 1, MAX_DENSITY);
        canvas.width = window.innerWidth * density;
        canvas.height = window.innerHeight * density;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(uniform.R, canvas.width, canvas.height);
        draw();
    }

    function frame(now) {
        time += Math.min((now - last) / 1000, 0.05) * SPEED;
        last = now;
        draw();
        request = requestAnimationFrame(frame);
    }

    resize();
    window.addEventListener("resize", resize);
    // Tizimda "harakatni kamaytirish" yoqilgan bo'lsa, fon qimirlamay turadi
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        request = requestAnimationFrame(frame);
    }

    return () => {
        cancelAnimationFrame(request);
        window.removeEventListener("resize", resize);
    };
}
