// Omgevingslicht voor weerspiegelingen: een vereenvoudigde versie van de hemel.
import * as THREE from 'three';

export function makeEnvironment(renderer: THREE.WebGLRenderer, sun: THREE.Vector3): THREE.Texture {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(
    new THREE.SphereGeometry(10, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { sun: { value: sun } },
      vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 sun; varying vec3 v;
        void main(){
          vec3 d = normalize(v);
          vec3 c = d.y > 0.0 ? mix(vec3(0.75,0.32,0.62), vec3(0.16,0.2,0.55), smoothstep(0.0,0.7,d.y)) : mix(vec3(0.3,0.2,0.42), vec3(0.05,0.03,0.1), -d.y);
          c += vec3(0.1,0.6,0.6) * exp(-pow((d.y - 0.35) * 6.0, 2.0));
          c += vec3(9.0,6.0,2.8) * pow(max(dot(d, sun), 0.0), 120.0);
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  ));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(scene, 0.02).texture;
  pmrem.dispose();
  return texture;
}
