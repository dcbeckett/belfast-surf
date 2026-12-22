import * as THREE from '../vendor/three.module.js';

/**
 * First-person Counter-Strike inspired curved Karambit "Shipyard Gold" surf knife viewmodel.
 */
export class KnifeViewmodel {
  constructor(camera) {
    this.root = new THREE.Group();
    this.pivot = new THREE.Group();
    this.root.add(this.pivot);

    // Position in classic CS right-hand viewmodel spot
    this.basePos = new THREE.Vector3(0.36, -0.32, -0.56);
    this.root.position.copy(this.basePos);
    camera.add(this.root);

    this.inspectTimer = 0;
    this.inspectDuration = 0.92;
    this.bobPhase = 0;
    this.swayX = 0;
    this.swayY = 0;

    this.buildKnife();
  }

  buildKnife() {
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xe6eef5,
      metalness: 0.92,
      roughness: 0.16,
    });
    const goldEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xf4b81b,
      metalness: 0.85,
      roughness: 0.22,
      emissive: 0x3b2800,
      emissiveIntensity: 0.35,
    });
    const gripMat = new THREE.MeshStandardMaterial({
      color: 0x1a2029,
      roughness: 0.72,
      metalness: 0.2,
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: 0x1d2d44,
      roughness: 0.85,
    });

    // Stylized Karambit curved blade shape
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.quadraticCurveTo(0.03, 0.14, 0.14, 0.25);
    bladeShape.quadraticCurveTo(0.06, 0.19, -0.025, 0.04);
    bladeShape.closePath();

    const bladeGeom = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    bladeGeom.translate(0, 0, -0.006);

    const blade = new THREE.Mesh(bladeGeom, bladeMat);
    blade.position.set(0.01, 0.06, -0.04);
    blade.rotation.set(-0.35, -0.55, 0.15);
    this.pivot.add(blade);

    // Gold shipyard spine accent
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.14, 0.018), goldEdgeMat);
    spine.position.set(0.02, 0.11, -0.05);
    spine.rotation.set(-0.35, -0.55, -0.25);
    this.pivot.add(spine);

    // Ergonomic grip handle
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.14, 10), gripMat);
    handle.position.set(-0.01, -0.02, 0.0);
    handle.rotation.set(0.25, 0, 0.28);
    this.pivot.add(handle);

    // Signature Karambit finger ring (gold)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 10, 20), goldEdgeMat);
    ring.position.set(-0.038, -0.095, 0.02);
    ring.rotation.y = 0.65;
    this.pivot.add(ring);

    // Stylized gloved hand & jacket cuff holding grip
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.085, 0.09), gripMat);
    glove.position.set(0.01, -0.04, 0.04);
    glove.rotation.set(0.15, -0.2, 0.12);
    this.pivot.add(glove);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.24, 10), sleeveMat);
    cuff.position.set(0.07, -0.14, 0.18);
    cuff.rotation.set(1.15, 0.15, -0.35);
    this.pivot.add(cuff);
  }

  triggerInspect() {
    this.inspectTimer = this.inspectDuration;
  }

  update(dt, speedUnits, isSurfing, strafeInput, mouseDeltaX, mouseDeltaY) {
    // Mouse lag sway
    this.swayX += (-mouseDeltaX * 0.00055 - this.swayX) * Math.min(1, dt * 11);
    this.swayY += (mouseDeltaY * 0.00055 - this.swayY) * Math.min(1, dt * 11);
    const clampSwayX = Math.max(-0.06, Math.min(0.06, this.swayX));
    const clampSwayY = Math.max(-0.05, Math.min(0.05, this.swayY));

    // Gentle speed bob
    const normSpeed = Math.min(speedUnits / 1600, 1);
    this.bobPhase += dt * (2.6 + normSpeed * 5.4);
    const bobX = Math.cos(this.bobPhase) * (0.006 + normSpeed * 0.012);
    const bobY = Math.abs(Math.sin(this.bobPhase)) * (0.006 + normSpeed * 0.01);

    this.root.position.set(
      this.basePos.x + clampSwayX + bobX - strafeInput * 0.025,
      this.basePos.y + clampSwayY - bobY,
      this.basePos.z + normSpeed * 0.045
    );

    const targetRoll = -strafeInput * 0.18 + (isSurfing ? 0.1 : 0);
    this.root.rotation.z += (targetRoll - this.root.rotation.z) * Math.min(1, dt * 10);

    // Inspect spin animation (360° Karambit twirl!)
    if (this.inspectTimer > 0) {
      this.inspectTimer = Math.max(0, this.inspectTimer - dt);
      const t = 1 - this.inspectTimer / this.inspectDuration;
      // Smooth ease-out-back style twirl around ring axis
      const ease = 1 - Math.pow(1 - t, 3);
      this.pivot.rotation.z = ease * Math.PI * 2;
      this.pivot.rotation.x = Math.sin(t * Math.PI) * 0.55;
      this.pivot.position.y = Math.sin(t * Math.PI) * 0.06;
    } else {
      this.pivot.rotation.set(0, 0, 0);
      this.pivot.position.set(0, 0, 0);
    }
  }
}
