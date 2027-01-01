import type { Spot } from '../lib/theme';

/**
 * Draws the ray traced café so that the camera can really move. Every layer is a picture plus the distance of each
 * point in it, so it is stretched over its own 3D surface and the surfaces slide past each other as you look around.
 */
export type V3 = [number, number, number];
export type View = {
  fov: number; aspect: number; grid: number[];
  layers: { name: string; box: number[]; near: number; far: number; depth: string }[];
  spots: Partial<Record<Spot | 'door' | 'tablet', { box: number[]; z: number }>>;
  quads: Record<string, number[][]>;
};
export type Cam = { x: number; y: number; z: number; pivot: number; zoom: number };
type Mesh = { vao: WebGLVertexArrayObject; count: number };
export type Layer = Mesh & { name: string; tex: WebGLTexture };

const VERT = `#version 300 es
in vec3 p; in vec2 t; uniform mat4 m; uniform vec3 shift; out vec2 uv; void main(){ uv = t; gl_Position = m * vec4(p + shift, 1.); }`;
const FRAG = `#version 300 es
precision mediump float; in vec2 uv; uniform sampler2D s; uniform float a; out vec4 o; void main(){ o = texture(s, uv) * a; }`;

/** Where the camera stands and looks. At rest (0, 0, 0) this is exactly the camera the pictures were taken with. */
export function matrix(view: View, cam: Cam, w: number, h: number): Float32Array {
  // Cover the window, like object-fit: cover.
  const fx = (cam.zoom / view.fov) * Math.max(1, view.aspect / (w / h));
  const fy = fx * (w / h);
  const yaw = Math.atan2(-cam.x, cam.pivot + cam.z), pitch = Math.atan2(-cam.y, Math.hypot(cam.x, cam.pivot + cam.z));
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  // right, up and back vectors of the turned camera
  const right: V3 = [cy, 0, sy], back: V3 = [-sy * cp, -sp, cy * cp];
  const up: V3 = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
  const dot = (v: V3) => -(v[0] * cam.x + v[1] * cam.y + v[2] * cam.z);
  const n = 0.05, f = 60, A = (f + n) / (n - f), B = (2 * f * n) / (n - f), tb = dot(back);
  return new Float32Array([
    right[0] * fx, up[0] * fy, back[0] * A, -back[0],
    right[1] * fx, up[1] * fy, back[1] * A, -back[1],
    right[2] * fx, up[2] * fy, back[2] * A, -back[2],
    dot(right) * fx, dot(up) * fy, tb * A + B, -tb,
  ]);
}
/** A point in the scene to a fraction of the window. */
export function project(m: Float32Array, [x, y, z]: V3): [number, number] {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [0.5 + (m[0] * x + m[4] * y + m[8] * z + m[12]) / w / 2, 0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w / 2];
}
export const point = (view: View, u: number, v: number, z: number): V3 => [(u * 2 - 1) * view.fov * z, ((1 - v * 2) * view.fov * z) / view.aspect, -z];

export class Painter {
  private m: WebGLUniformLocation; private a: WebGLUniformLocation; private shift: WebGLUniformLocation;
  constructor(readonly gl: WebGL2RenderingContext) {
    const prog = gl.createProgram()!;
    for (const [kind, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(prog, s); }
    gl.bindAttribLocation(prog, 0, 'p'); gl.bindAttribLocation(prog, 1, 't'); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('The 3D view could not start.');
    gl.useProgram(prog); this.m = gl.getUniformLocation(prog, 'm')!; this.a = gl.getUniformLocation(prog, 'a')!; this.shift = gl.getUniformLocation(prog, 'shift')!;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }
  texture(from: TexImageSource, full = false): WebGLTexture {
    const { gl } = this; const tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const fine = gl.getExtension('EXT_texture_filter_anisotropic'); if (fine) gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, 4); // keeps tilted print readable
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, full ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE); // a picture of the whole view carries on past its edge instead of smearing
    return tex;
  }
  private mesh(points: number[], index: number[]): Mesh {
    const { gl } = this; const vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
    return { vao, count: index.length };
  }
  layer(view: View, l: View['layers'][number], image: TexImageSource): Layer {
    const [gw, gh] = view.grid, bytes = Uint8Array.from(atob(l.depth), (c) => c.charCodeAt(0)), q = new Uint16Array(bytes.buffer), [u0, v0, u1, v1] = l.box;
    const pts: number[] = [], index: number[] = [], out = 0.06; // one extra ring, so a turned camera never sees past the edge
    for (let j = -1; j <= gh + 1; j++) for (let i = -1; i <= gw + 1; i++) {
      const u = i < 0 ? -out : i > gw ? 1 + out : i / gw, v = j < 0 ? -out : j > gh ? 1 + out : j / gh;
      const z = l.near + (q[Math.min(gh, Math.max(0, j)) * (gw + 1) + Math.min(gw, Math.max(0, i))] / 65535) * (l.far - l.near);
      pts.push(...point(view, u, v, z), (u - u0) / (u1 - u0), (v - v0) / (v1 - v0));
    }
    const row = gw + 3;
    for (let j = 0; j < gh + 2; j++) for (let i = 0; i < gw + 2; i++) {
      const u = [i, i + 1].map((x) => (x - 1) / gw), v = [j, j + 1].map((y) => (y - 1) / gh);
      if (u[1] < u0 && u0 > 0.001 || u[0] > u1 && u1 < 0.999 || v[1] < v0 && v0 > 0.001 || v[0] > v1 && v1 < 0.999) continue;
      const a = j * row + i; index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
    return { ...this.mesh(pts, index), name: l.name, tex: this.texture(image, u0 <= 0 && v0 <= 0 && u1 >= 1 && v1 >= 1) };
  }
  quad(name: string, [a, b, c, d]: number[][], image: TexImageSource): Layer {
    return { ...this.mesh([...a, 0, 0, ...b, 1, 0, ...c, 0, 1, ...d, 1, 1], [0, 2, 1, 1, 2, 3]), name, tex: this.texture(image) };
  }
  begin(w: number, h: number) { const { gl } = this; gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  draw(l: Layer, m: Float32Array, alpha = 1, shift: V3 = [0, 0, 0]) {
    const { gl } = this; gl.uniformMatrix4fv(this.m, false, m); gl.uniform1f(this.a, alpha); gl.uniform3fv(this.shift, shift);
    gl.bindTexture(gl.TEXTURE_2D, l.tex); gl.bindVertexArray(l.vao); gl.drawElements(gl.TRIANGLES, l.count, gl.UNSIGNED_SHORT, 0);
  }
}
