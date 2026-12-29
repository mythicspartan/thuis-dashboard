// Eindafwerking: kleurcorrectie, vignet, kleurfranje bij schade en een hartslag bij lage gezondheid.
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export function createGradePass(): ShaderPass {
  return new ShaderPass({
    uniforms: { tDiffuse: { value: null }, hurt: { value: 0 }, danger: { value: 0 }, time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform float hurt, danger, time; varying vec2 vUv;
      void main(){
        vec2 c = vUv - 0.5;
        float r2 = dot(c, c);
        vec2 shift = c * (hurt * 0.022 + r2 * 0.0035);
        vec3 col = vec3(texture2D(tDiffuse, vUv + shift).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - shift).b);
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(vec3(l), col, 1.16 - danger * 0.45);
        col = (col - 0.5) * 1.07 + 0.5;
        // Koele schaduwen, warme lichten.
        col += mix(vec3(-0.012, -0.006, 0.028), vec3(0.028, 0.01, -0.018), smoothstep(0.15, 0.85, l));
        col *= 1.0 - smoothstep(0.16, 0.62, r2) * 0.45;
        float beat = pow(abs(sin(time * 3.4)), 6.0);
        col = mix(col, vec3(0.6, 0.02, 0.1), smoothstep(0.1, 0.5, r2) * (hurt * 0.7 + danger * (0.25 + beat * 0.4)));
        col += (fract(sin(dot(vUv * 731.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}
