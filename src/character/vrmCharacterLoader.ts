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

    // Preserve the imported rig's own rest pose. Different VRM authors use
    // different bone axes; replacing rotations with fixed Euler values can
    // twist shoulders, elbows and the neck in ways that deform the mesh.
    const restPose = {
      head: head?.quaternion.clone(),
      neck: neck?.quaternion.clone(),
      spine: spine?.quaternion.clone(),
    };
    const offsetEuler = new THREE.Euler();
    const offsetQuaternion = new THREE.Quaternion();
    const applyBoneOffset = (
      bone: THREE.Object3D | undefined,
      rest: THREE.Quaternion | undefined,
      x: number,
      y: number,
      z: number,
    ) => {
      if (!bone || !rest) return;
      offsetEuler.set(x, y, z);
      bone.quaternion.copy(rest).multiply(offsetQuaternion.setFromEuler(offsetEuler));
    };

    const damp = THREE.MathUtils.damp;
    const anim = {
      headYaw: 0,
      headPitch: 0,
      headRoll: 0,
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

      // Very small breathing offsets, layered on the model's original pose.
      applyBoneOffset(
        spine,
        restPose.spine,
        Math.sin(t * 2.0) * 0.012 + (state.isListening ? 0.012 : 0),
        0,
        Math.sin(t * 0.9) * 0.008,
      );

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
        targetYaw += Math.sin(t * 2.5) * 0.035;
      }

      // Keep gestures in the head and face. Arbitrary arm rotations are
      // intentionally avoided because uploaded rigs have different bone axes
      // and skin weights; those rotations were a common source of mesh tearing.
      if (state.gesture === 'nod') {
        targetPitch += Math.sin(t * 7.2) * 0.14;
      } else if (state.gesture === 'tilt') {
        targetRoll = 0.18;
      anim.headYaw = damp(anim.headYaw, targetYaw, 4.5, dt);
      anim.headPitch = damp(anim.headPitch, targetPitch, 4.5, dt);
      anim.headRoll = damp(anim.headRoll, targetRoll, 4.0, dt);

      // Apply conservative, smoothed offsets relative to each bone's rest pose.
      // The combined neck/head motion stays small to avoid stretching the skin.
      applyBoneOffset(
        neck,
        restPose.neck,
        anim.headPitch * 0.25,
        anim.headYaw * 0.25,
        anim.headRoll * 0.2,
      );
      applyBoneOffset(
        head,
        restPose.head,
        anim.headPitch * 0.45,
        anim.headYaw * 0.45,
        anim.headRoll * 0.45,
      );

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
