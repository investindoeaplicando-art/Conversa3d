import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, type VRM } from '@pixiv/three-vrm';
import type { AvatarRuntimeState, CharacterRig } from '../types/character';

/**
 * Loads any valid VRM 0.x or VRM 1.0 character file via @pixiv/three-vrm,
 * auto-frames it at y = 0 facing the user, and exposes the unified CharacterRig
 * interface for head motion, eye gaze, blinking, expressions, lip-sync, and gestures.
 */
export async function loadVrmCharacter(
  source: File | string,
  displayNameOverride?: string,
): Promise<CharacterRig> {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));

  let objectUrl: string | null = null;
  const url = typeof source === 'string' ? source : (objectUrl = URL.createObjectURL(source));

  try {
    const gltf = await loader.loadAsync(url);
    const rawVrm = gltf.userData.vrm as VRM | undefined;
    if (!rawVrm) {
      throw new Error('O arquivo selecionado não é um modelo VRM válido.');
    }
    const vrm: VRM = rawVrm;

    // Optimize and normalize orientation (VRM 0.x faces -Z by default)
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.rotateVRM0(vrm);

    const container = new THREE.Group();
    container.name = 'LoadedVrmContainer';

    vrm.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;
      }
    });

    // Compute bounds to auto-scale and seat feet flush on y = 0
    const box = new THREE.Box3().setFromObject(vrm.scene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const targetHeight = 1.38;
    const rawHeight = Math.max(size.y, 0.2);
    const scale = targetHeight / rawHeight;

    vrm.scene.scale.setScalar(scale);
    vrm.scene.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    container.add(vrm.scene);

    // Subtle ground contact shadow beneath the loaded VRM
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sCtx = shadowCanvas.getContext('2d')!;
    const sGrad = sCtx.createRadialGradient(64, 64, 8, 64, 64, 64);
    sGrad.addColorStop(0, 'rgba(30, 41, 59, 0.22)');
    sGrad.addColorStop(0.6, 'rgba(30, 41, 59, 0.06)');
    sGrad.addColorStop(1, 'rgba(30, 41, 59, 0)');
    sCtx.fillStyle = sGrad;
    sCtx.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    shadowTex.colorSpace = THREE.SRGBColorSpace;
    const shadowGeo = new THREE.PlaneGeometry(0.92, 0.72);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.002;
    container.add(shadowMesh);

    // Create a reusable look-at target object for VRM eye tracking
    const lookTargetObj = new THREE.Object3D();
    lookTargetObj.position.set(0, 1.15, 2.2);
    container.add(lookTargetObj);
    if (vrm.lookAt) {
      vrm.lookAt.target = lookTargetObj;
    }

    const head = vrm.humanoid?.getNormalizedBoneNode('head');
    const neck = vrm.humanoid?.getNormalizedBoneNode('neck');
    const spine = vrm.humanoid?.getNormalizedBoneNode('spine');
    const leftUpperArm = vrm.humanoid?.getNormalizedBoneNode('leftUpperArm');
    const rightUpperArm = vrm.humanoid?.getNormalizedBoneNode('rightUpperArm');
    const leftLowerArm = vrm.humanoid?.getNormalizedBoneNode('leftLowerArm');
    const rightLowerArm = vrm.humanoid?.getNormalizedBoneNode('rightLowerArm');

    const damp = THREE.MathUtils.damp;
    const anim = {
      headYaw: 0,
      headPitch: 0,
      headRoll: 0,
      leftArmZ: 1.22,
      rightArmZ: -1.22,
      leftElbowZ: 0.12,
      rightElbowZ: -0.12,
      aa: 0,
      ih: 0,
      ou: 0,
      happy: 0,
      surprised: 0,
      relaxed: 0,
    };

    const metaName =
      displayNameOverride ||
      (typeof source === 'string' ? 'Modelo VRM' : source.name.replace(/\.vrm$/i, ''));

    function update(state: AvatarRuntimeState) {
      const t = state.elapsed;
      const dt = Math.min(state.delta, 0.05);

      // Gentle breathing spine motion
      if (spine) {
        spine.rotation.x = Math.sin(t * 2.0) * 0.018 + (state.isListening ? 0.04 : 0);
        spine.rotation.z = Math.sin(t * 0.9) * 0.014;
      }

      // Head & gaze targets
      let targetYaw = Math.sin(t * 0.65) * 0.05;
      let targetPitch = Math.sin(t * 0.9) * 0.025;
      let targetRoll = Math.sin(t * 0.5) * 0.025;
      let lookX = 0;
      let lookY = 1.15;

      if (state.lookTarget === 'left') {
        targetYaw = 0.22;
        lookX = 0.8;
      } else if (state.lookTarget === 'right') {
        targetYaw = -0.22;
        lookX = -0.8;
      } else if (state.lookTarget === 'up') {
        targetPitch = -0.14;
        lookY = 1.65;
      }

      let targetLeftArmZ = 1.24;
      let targetRightArmZ = -1.24;
      let targetLeftElbowZ = 0.12;
      let targetRightElbowZ = -0.12;

      if (state.isListening) {
        targetRoll = -0.07;
        targetPitch = 0.04 + state.listenerAmplitude * 0.05;
      } else if (state.isProcessing) {
        targetRoll = 0.12;
        targetPitch = -0.06;
        lookX = 0.45;
        lookY = 1.55;
      } else if (state.isSpeaking) {
        targetPitch += Math.sin(t * 5.0) * 0.04 * (0.4 + state.speechAmplitude);
        targetYaw += Math.sin(t * 2.5) * 0.055;
        targetLeftArmZ = 1.05 - state.speechAmplitude * 0.12;
        targetRightArmZ = -1.05 + state.speechAmplitude * 0.12;
      }

      if (state.gesture === 'wave') {
        targetRightArmZ = 0.25;
        targetRightElbowZ = -0.6 + Math.sin(t * 10.0) * 0.35;
      } else if (state.gesture === 'nod') {
        targetPitch += Math.sin(t * 7.2) * 0.14;
      } else if (state.gesture === 'tilt') {
        targetRoll = 0.18;
      } else if (state.gesture === 'celebrate') {
        targetLeftArmZ = -0.35;
        targetRightArmZ = 0.35;
      }

      anim.headYaw = damp(anim.headYaw, targetYaw, 5.5, dt);
      anim.headPitch = damp(anim.headPitch, targetPitch, 5.5, dt);
      anim.headRoll = damp(anim.headRoll, targetRoll, 5.0, dt);
      anim.leftArmZ = damp(anim.leftArmZ, targetLeftArmZ, 6.0, dt);
      anim.rightArmZ = damp(anim.rightArmZ, targetRightArmZ, 6.0, dt);
      anim.leftElbowZ = damp(anim.leftElbowZ, targetLeftElbowZ, 7.0, dt);
      anim.rightElbowZ = damp(anim.rightElbowZ, targetRightElbowZ, 7.0, dt);

      if (neck) {
        neck.rotation.set(anim.headPitch * 0.35, anim.headYaw * 0.35, anim.headRoll * 0.25);
      }
      if (head) {
        head.rotation.set(anim.headPitch * 0.65, anim.headYaw * 0.65, anim.headRoll * 0.75);
      }
      if (leftUpperArm) leftUpperArm.rotation.z = anim.leftArmZ;
      if (rightUpperArm) rightUpperArm.rotation.z = anim.rightArmZ;
      if (leftLowerArm) leftLowerArm.rotation.z = anim.leftElbowZ;
      if (rightLowerArm) rightLowerArm.rotation.z = anim.rightElbowZ;

      lookTargetObj.position.set(
        damp(lookTargetObj.position.x, lookX, 5.0, dt),
        damp(lookTargetObj.position.y, lookY, 5.0, dt),
        2.2,
      );

      // VRM Expression Manager (blinking, emotions, vowel lip-sync)
      const em = vrm.expressionManager;
      if (em) {
        em.setValue('blink', state.blinkWeight);

        const targetHappy = state.emotion === 'happy' || state.gesture === 'wave' ? 0.75 : state.isListening ? 0.25 : 0;
        const targetSurprised = state.emotion === 'surprised' ? 0.8 : 0;
        const targetRelaxed = state.isListening ? 0.2 : 0;

        anim.happy = damp(anim.happy, targetHappy, 6.0, dt);
        anim.surprised = damp(anim.surprised, targetSurprised, 8.0, dt);
        anim.relaxed = damp(anim.relaxed, targetRelaxed, 5.0, dt);

        em.setValue('happy', anim.happy);
        em.setValue('surprised', anim.surprised);
        em.setValue('relaxed', anim.relaxed);

        // Multi-vowel blended lip-sync from speech amplitude
        let tAa = 0;
        let tIh = 0;
        let tOu = 0;
        if (state.isSpeaking && state.speechAmplitude > 0.04) {
          const amp = THREE.MathUtils.clamp(state.speechAmplitude * 1.15, 0, 1);
          const phase = (Math.sin(t * 7.8) + 1) * 0.5;
          tAa = amp * (0.45 + 0.55 * phase);
          tIh = amp * (0.35 * (1 - phase));
          tOu = amp * Math.max(0, Math.sin(t * 5.1) * 0.45);
        }

        anim.aa = damp(anim.aa, tAa, 16.0, dt);
        anim.ih = damp(anim.ih, tIh, 16.0, dt);
        anim.ou = damp(anim.ou, tOu, 16.0, dt);

        em.setValue('aa', anim.aa);
        em.setValue('ih', anim.ih);
        em.setValue('ou', anim.ou);
      }

      // Advance spring bones (hair, clothes) and internal VRM state
      vrm.update(dt);
    }

    function dispose() {
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      VRMUtils.deepDispose(vrm.scene);
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    }

    return {
      sourceType: 'vrm',
      displayName: metaName,
      root: container,
      update,
      dispose,
    };
  } catch (err) {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
    throw err instanceof Error ? err : new Error('Erro ao carregar o modelo VRM.');
  }
}
