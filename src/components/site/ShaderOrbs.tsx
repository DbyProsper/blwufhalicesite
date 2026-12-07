'use client';

// Optional WebGL glow behind the hero ("Hero background: WebGL" in admin → Theme & motion).
// The CSS orbs stay underneath, so if WebGL is unavailable nothing looks broken.

import { useEffect, useRef } from 'react';

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
const FRAG = `
precision mediump float;
uniform vec2 r; uniform float t; uniform float k;
uniform vec3 c1; uniform vec3 c2; uniform vec3 c3; uniform vec3 c4;
float blob(vec2 uv, vec2 o, float s){ vec2 d = uv - o; return exp(-dot(d, d) * s); }
void main(){
  vec2 uv = gl_FragCoord.xy / r; float a = r.x / r.y; uv.x *= a;
  float q = t * 0.11;
  float b1 = blob(uv, vec2(a * (0.22 + 0.12 * sin(q * 1.3)), 0.70 + 0.12 * cos(q)), 5.0);
  float b2 = blob(uv, vec2(a * (0.78 + 0.10 * cos(q * 0.8)), 0.62 + 0.15 * sin(q * 1.1)), 4.2);
  float b3 = blob(uv, vec2(a * (0.55 + 0.18 * sin(q * 0.7 + 1.0)), 0.18 + 0.10 * cos(q * 1.4)), 5.5);
  float b4 = blob(uv, vec2(a * (0.40 + 0.14 * cos(q * 1.2 + 2.0)), 0.42 + 0.14 * sin(q * 0.9)), 7.0);
  vec3 col = c1 * b1 + c2 * b2 + c3 * b3 + c4 * b4 * 0.7;
  float alpha = clamp((b1 + b2 + b3 + b4 * 0.7) * 0.55 * k, 0.0, 0.85);
  gl_FragColor = vec4(min(col * 0.55 * k, vec3(alpha)), alpha);
}`;

function hex(c: string): [number, number, number] {
  const m = c.replace('#', '');
  const full = m.length === 3 ? m.split('').map((x) => x + x).join('') : m.slice(0, 6);
  const n = parseInt(full, 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function ShaderOrbs({ colors, speed, intensity }: { colors: string[]; speed: number; intensity: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, alpha: true });
    if (!gl) return;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);
    ['c1', 'c2', 'c3', 'c4'].forEach((n, i) => gl.uniform3fv(u(n), hex(colors[i] || '#7C4DFF')));
    gl.uniform1f(u('k'), Math.max(0.2, Math.min(2, intensity)));

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let visible = true;
    const start = performance.now();
    const resize = () => {
      const scale = Math.min(window.devicePixelRatio, 1.5) * 0.5;
      canvas.width = Math.max(1, Math.floor(canvas.clientWidth * scale));
      canvas.height = Math.max(1, Math.floor(canvas.clientHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u('r'), canvas.width, canvas.height);
    };
    const draw = (now: number) => {
      gl.uniform1f(u('t'), ((now - start) / 1000) * speed + 20);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!reduce && visible) raf = requestAnimationFrame(draw);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(draw);
    });
    io.observe(canvas);
    resize();
    raf = requestAnimationFrame(draw);
    window.addEventListener('resize', resize);
    canvas.classList.add('is-ready');
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [colors, speed, intensity]);

  return <canvas ref={ref} className="shader-orbs" aria-hidden="true" />;
}
