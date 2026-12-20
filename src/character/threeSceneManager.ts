import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { CharacterRig } from '../types/character';
import { CharacterController } from './characterController';
import { createProceduralChildAvatar } from './proceduralChildAvatar';

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface ThreeSceneCallbacks {
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

/**
 * Encapsulates the pure-white Three.js studio scene, balanced 3-point lighting,
 * RoomEnvironment reflections, software-WebGL pacing guard, and hot-swappable
 * CharacterRig mounting (procedural default or loaded .vrm).
 */
export class ThreeSceneManager {
  public readonly controller = new CharacterController();

  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private clock = new THREE.Clock();
  private activeRig: CharacterRig | null = null;
  private resizeObserver: ResizeObserver;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private envMap: THREE.Texture | null = null;
  private callbacks: ThreeSceneCallbacks;

  private pointerNormX = 0;
  private pointerNormY = 0;
  private baseCameraPos = new THREE.Vector3(0, 0.96, 2.55);
  private lookAtPos = new THREE.Vector3(0, 0.78, 0);

  constructor(container: HTMLElement, callbacks: ThreeSceneCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xffffff);
    this.scene.fog = new THREE.Fog(0xffffff, 7, 16);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    this.camera.position.copy(this.baseCameraPos);
    this.camera.lookAt(this.lookAtPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0xffffff, 1);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    // Zero-dependency procedural studio environment map for crisp eyes & brass buttons
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.65;
    pmremGenerator.dispose();

    // Balanced warm/cool studio 3-point lighting rig
    const hemiLight = new THREE.HemisphereLight(0xf3f7ff, 0xfff0e6, 1.35);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6ea, 1.85);
    keyLight.position.set(2.2, 3.8, 3.0);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    keyLight.shadow.camera.left = -1.6;
    keyLight.shadow.camera.right = 1.6;
    keyLight.shadow.camera.top = 2.0;
    keyLight.shadow.camera.bottom = -0.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xeef4ff, 0.72);
    fillLight.position.set(-2.6, 2.0, 1.8);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xfffaf2, 0.85);
    rimLight.position.set(-0.6, 2.6, -2.8);
    this.scene.add(rimLight);

    // Seamless pure-white floor receiver
    const floorGeo = new THREE.PlaneGeometry(18, 18);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.08 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Mount default procedural child character immediately
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const defaultRig = createProceduralChildAvatar(maxAniso);
    this.setCharacterRig(defaultRig);
    this.controller.triggerGesture('wave', 1.8);

    // Pre-warm shaders on GPU devices
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Handle context loss gracefully
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    // Gentle pointer parallax so the stage feels responsive
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });

    // Responsive sizing via ResizeObserver
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();

    // Start animation loop
    this.tick();
  }

  public setCharacterRig(nextRig: CharacterRig): void {
    if (this.activeRig) {
      this.scene.remove(this.activeRig.root);
      this.activeRig.dispose();
    }
    this.activeRig = nextRig;
    this.scene.add(nextRig.root);
    this.controller.setRig(nextRig);
  }

  public getActiveRig(): CharacterRig | null {
    return this.activeRig;
  }

  public resize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const aspect = width / height;

    this.camera.aspect = aspect;

    // Responsive framing: fill the full-bleed viewport closely with the character
    // so the head/face have crisp top headroom (~6-8%) while the lower legs
    // tuck naturally behind the bottom circular voice button.
    if (aspect < 0.65) {
      // Narrow phones (e.g. 360-430px portrait): big, close, centered
      this.baseCameraPos.set(0, 0.90, 2.50);
      this.lookAtPos.set(0, 0.80, 0);
    } else if (aspect < 1.15) {
      // Tablets & compact square viewports
      this.baseCameraPos.set(0, 0.92, 2.42);
      this.lookAtPos.set(0, 0.83, 0);
    } else {
      // Desktop widescreen: close hero presence with full cowlick headroom
      this.baseCameraPos.set(0, 0.94, 2.38);
      this.lookAtPos.set(0, 0.85, 0);
    }

    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private handlePointerMove = (e: PointerEvent): void => {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    this.pointerNormX = (e.clientX / w - 0.5) * 2;
    this.pointerNormY = (e.clientY / h - 0.5) * 2;
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.callbacks.onContextLost?.();
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextRestored?.();
    this.tick();
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const delta = this.clock.getDelta();
    this.controller.update(delta);

    // Subtle organic camera breathing + delicate pointer parallax
    const targetCamX = this.baseCameraPos.x + this.pointerNormX * 0.08;
    const targetCamY = this.baseCameraPos.y - this.pointerNormY * 0.04;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 3.0, Math.min(delta, 0.05));
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, 3.0, Math.min(delta, 0.05));
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.baseCameraPos.z, 3.0, Math.min(delta, 0.05));
    this.camera.lookAt(this.lookAtPos);

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('pointermove', this.handlePointerMove);
    this.resizeObserver.disconnect();

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    if (this.activeRig) {
      this.scene.remove(this.activeRig.root);
      this.activeRig.dispose();
      this.activeRig = null;
    }

    if (this.envMap) {
      this.envMap.dispose();
      this.envMap = null;
    }

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
