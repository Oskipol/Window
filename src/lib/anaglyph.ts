import * as THREE from "three";

// Tryb 3D na okulary czerwono-niebieskie.
// Scena jest rysowana dwa razy (dla lewego i prawego oka) do osobnych tekstur,
// a potem składana w jeden obraz: lewe oko -> kanał czerwony, prawe -> zielony i niebieski.
export class Anaglyph {
  private left = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  private right = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  private quadScene = new THREE.Scene();
  private quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private material: THREE.ShaderMaterial;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tLeft: { value: this.left.texture },
        tRight: { value: this.right.texture },
        swap: { value: false },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tLeft;
        uniform sampler2D tRight;
        uniform bool swap;
        varying vec2 vUv;
        void main() {
          vec3 a = texture2D(tLeft, vUv).rgb;
          vec3 b = texture2D(tRight, vUv).rgb;
          vec3 redEye = swap ? b : a;
          vec3 cyanEye = swap ? a : b;
          // czerwone szkło przepuszcza tylko czerwień, więc dajemy tam jasność obrazu
          float lum = dot(redEye, vec3(0.299, 0.587, 0.114));
          gl_FragColor = vec4(lum, cyanEye.g, cyanEye.b, 1.0);
          #include <colorspace_fragment>
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.quadScene.add(quad);
  }

  setSize(width: number, height: number) {
    this.left.setSize(width, height);
    this.right.setSize(width, height);
  }

  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camLeft: THREE.Camera,
    camRight: THREE.Camera,
    swap: boolean,
  ) {
    this.material.uniforms.swap.value = swap;
    renderer.setRenderTarget(this.left);
    renderer.render(scene, camLeft);
    renderer.setRenderTarget(this.right);
    renderer.render(scene, camRight);
    renderer.setRenderTarget(null);
    renderer.render(this.quadScene, this.quadCamera);
  }

  dispose() {
    this.left.dispose();
    this.right.dispose();
    this.material.dispose();
  }
}