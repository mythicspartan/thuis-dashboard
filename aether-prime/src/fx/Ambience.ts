// Sfeer: zwevende lichtstofjes en een energieschild rond de arena.
import * as THREE from 'three';
import { ARENA_RADIUS } from '../world/World';

export class Ambience {
  private uniforms = { time: { value: 0 }, center: { value: new THREE.Vector3() } };

  constructor(scene: THREE.Scene) {
    const count = 420;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) pos.set([Math.random() * 60, Math.random() * 16, Math.random() * 60], i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const motes = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `uniform float time; uniform vec3 center; varying float vA; varying vec3 vC;
          void main(){
            vec3 p = position;
            float n = p.x * 1.7 + p.z * 2.3;
            p.y = mod(p.y + time * (0.25 + fract(n) * 0.35), 16.0);
            p.x = center.x + mod(p.x + sin(time * 0.3 + n) * 1.5 - center.x, 60.0) - 30.0;
            p.z = center.z + mod(p.z + cos(time * 0.27 + n) * 1.5 - center.z, 60.0) - 30.0;
            vA = smoothstep(0.0, 2.0, p.y) * (1.0 - smoothstep(12.0, 16.0, p.y)) * (0.5 + 0.5 * sin(time * 2.0 + n * 5.0));
            vC = fract(n * 0.37) < 0.5 ? vec3(0.35, 0.95, 1.0) : (fract(n * 0.37) < 0.8 ? vec3(1.0, 0.45, 0.9) : vec3(1.0, 0.85, 0.4));
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = min(9.0, 70.0 / -mv.z);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `varying float vA; varying vec3 vC;
          void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * 1.3, smoothstep(0.5, 0.05, d) * vA * 0.8); }`,
      }),
    );
    motes.frustumCulled = false;
    scene.add(motes);

    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(ARENA_RADIUS + 0.1, ARENA_RADIUS + 0.1, 11, 96, 1, true),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec3 w; void main(){ w = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w,1.0); }',
        fragmentShader: `uniform float time; uniform vec3 center; varying vec3 w;
          float hex(vec2 p){ vec2 s = vec2(1.0, 1.732); vec2 a = mod(p, s) - s*0.5; vec2 b = mod(p - s*0.5, s) - s*0.5;
            vec2 g = dot(a,a) < dot(b,b) ? a : b; g = abs(g); return smoothstep(0.43, 0.5, max(g.x, dot(g, s*0.5))); }
          void main(){
            float u = atan(w.z, w.x) * ${ARENA_RADIUS.toFixed(1)};
            float h = w.y / 11.0;
            float near = 1.0 - smoothstep(3.0, 16.0, distance(w.xz, center.xz));
            float wave = smoothstep(0.9, 1.0, sin(w.y * 0.9 - time * 1.6 + sin(u * 0.05) * 3.0));
            float a = hex(vec2(u, w.y) * 0.55) * (0.035 + near * 0.55 + wave * 0.16) + (1.0 - smoothstep(0.24, 0.42, h)) * 0.0;
            gl_FragColor = vec4(mix(vec3(0.2,0.85,1.0), vec3(0.9,0.3,1.0), h), a * (1.0 - h) * smoothstep(0.18, 0.3, h));
          }`,
      }),
    );
    shield.position.y = 5.5;
    scene.add(shield);
  }

  update(time: number, center: THREE.Vector3): void {
    this.uniforms.time.value = time;
    this.uniforms.center.value.copy(center);
  }
}
