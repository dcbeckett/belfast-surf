import * as THREE from '../vendor/three.module.js';

// Scale: 1 world meter = 40 CS units (so 260 u/s run = 6.5 m/s)
export const UNIT_SCALE = 40;

export const DIFFICULTY_PRESETS = {
  smooth: {
    name: 'Smooth Surf (Accessible)',
    gravity: 14.5,          // Floatier low-grav surf feel (more air time, forgiving arcs)
    airAccel: 220.0,        // Ultra-responsive air steering
    airSpeedCap: 1.55,      // Easy air-strafe curve & quick recovery
    jumpVelocity: 8.1,
    rampHoldAssist: true,   // Gentle stability & W-friendly gliding on ramps
    forgivingNose: true,    // Deflects grazing hits on ramp front edge up onto the slope
    rampSpeedBoost: 2.2,    // Gentle downhill flow boost while surfing
  },
  classic: {
    name: 'Classic CS (Hardcore)',
    gravity: 20.0,          // Strict 800 u/s^2 Source gravity
    airAccel: 150.0,        // Classic sv_airaccelerate 150
    airSpeedCap: 0.85,      // Strict Source ~34 u/s cap
    jumpVelocity: 7.55,
    rampHoldAssist: false,
    forgivingNose: false,
    rampSpeedBoost: 0.0,
  },
};

export const SURF_CONFIG = {
  tickRate: 128,
  gravity: DIFFICULTY_PRESETS.smooth.gravity,
  maxGroundSpeed: 7.2,
  groundAccel: 11.5,
  friction: 4.6,
  stopSpeed: 2.5,
  airAccel: DIFFICULTY_PRESETS.smooth.airAccel,
  airSpeedCap: DIFFICULTY_PRESETS.smooth.airSpeedCap,
  jumpVelocity: DIFFICULTY_PRESETS.smooth.jumpVelocity,
  maxVelocity: 90.0,
  walkableNormalY: 0.72,    // slopes with normal.y < 0.72 are surfable
  playerRadius: 0.46,
  playerHeight: 1.82,
  eyeHeight: 1.62,
};

// Reusable scratch vectors to avoid GC churn at 128Hz
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _localPos = new THREE.Vector3();
const _closestLocal = new THREE.Vector3();
const _normalLocal = new THREE.Vector3();
const _normalWorld = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _wishDir = new THREE.Vector3();
const _rampFwd = new THREE.Vector3();

function closestPointOnTriangle2D(px, py, ax, ay, bx, by, cx, cy) {
  const abx = bx - ax, aby = by - ay;
  const bcx = cx - bx, bcy = cy - by;
  const cax = ax - cx, cay = ay - cy;

  const apx = px - ax, apy = py - ay;
  const bpx = px - bx, bpy = py - by;
  const cpx = px - cx, cpy = py - cy;

  const c1 = abx * apy - aby * apx;
  const c2 = bcx * bpy - bcy * bpx;
  const c3 = cax * cpy - cay * cpx;

  if (c1 >= 0 && c2 >= 0 && c3 >= 0) {
    const len1 = Math.hypot(abx, aby);
    const len2 = Math.hypot(bcx, bcy);
    const len3 = Math.hypot(cax, cay);
    const d1 = c1 / len1;
    const d2 = c2 / len2;
    const d3 = c3 / len3;

    if (d1 <= d2 && d1 <= d3) {
      return { x: px, y: py, inside: true, depth: d1, nx: aby / len1, ny: -abx / len1 };
    } else if (d2 <= d3) {
      return { x: px, y: py, inside: true, depth: d2, nx: bcy / len2, ny: -bcx / len2 };
    } else {
      return { x: px, y: py, inside: true, depth: d3, nx: cay / len3, ny: -cax / len3 };
    }
  }

  let bestX = ax, bestY = ay, bestDistSq = Infinity;
  const testEdge = (x0, y0, dx, dy) => {
    const lenSq = dx * dx + dy * dy;
    let t = lenSq > 1e-8 ? ((px - x0) * dx + (py - y0) * dy) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const qx = x0 + dx * t;
    const qy = y0 + dy * t;
    const dSq = (px - qx) * (px - qx) + (py - qy) * (py - qy);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = qx;
      bestY = qy;
    }
  };

  testEdge(ax, ay, abx, aby);
  testEdge(bx, by, bcx, bcy);
  testEdge(cx, cy, cax, cay);

  return { x: bestX, y: bestY, inside: false, depth: 0, nx: 0, ny: 0 };
}

export function createRampCollider({
  center,
  yaw = 0,
  pitch = 0,
  length = 24,
  halfWidth = 8.4,
  height = 8.8,
  side = 'both',
  id = '',
}) {
  const pos = center.clone();
  const euler = new THREE.Euler(pitch, yaw, 0, 'YXZ');
  const quat = new THREE.Quaternion().setFromEuler(euler);
  const invQuat = quat.clone().invert();

  let ax, ay, bx, by, cx, cy;
  if (side === 'right') {
    ax = -0.35; ay = 0;
    bx = halfWidth; by = 0;
    cx = -0.35; cy = height;
  } else if (side === 'left') {
    ax = -halfWidth; ay = 0;
    bx = 0.35; by = 0;
    cx = 0.35; cy = height;
  } else {
    ax = -halfWidth; ay = 0;
    bx = halfWidth; by = 0;
    cx = 0; cy = height;
  }

  const boundRadius = Math.hypot(Math.max(halfWidth, height), length * 0.5) + 3.0;

  return {
    type: 'ramp',
    id,
    pos,
    quat,
    invQuat,
    halfLength: length * 0.5,
    halfWidth,
    height,
    side,
    ax, ay, bx, by, cx, cy,
    boundRadius,
  };
}

export function createBoxCollider(minVec, maxVec, id = '') {
  return {
    type: 'box',
    id,
    min: minVec.clone(),
    max: maxVec.clone(),
  };
}

export class SurfPhysics {
  constructor(colliders, zones, boosters, waterY = -12) {
    this.colliders = colliders;
    this.zones = zones;
    this.boosters = boosters;
    this.waterY = waterY;

    this.difficultyKey = 'smooth';
    this.preset = DIFFICULTY_PRESETS.smooth;

    this.pos = new THREE.Vector3(0, 2, 0);
    this.vel = new THREE.Vector3(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.coyoteTimer = 0;      // Grace window after stepping off a ledge
    this.jumpBufferTimer = 0;  // Queued jump window before landing
    this.isSurfing = false;
    this.wasSurfing = false;
    this.surfNormal = new THREE.Vector3(0, 1, 0);
    this.activeRamp = null;
    this.surfTiltTarget = 0;
    this.noclip = false;

    this.prevYaw = 0;
    this.syncGoodTicks = 0;
    this.syncTotalTicks = 0;
    this.syncPercent = 100;

    this.boostCooldown = 0;
  }

  setDifficulty(key) {
    if (!(key in DIFFICULTY_PRESETS)) return;
    this.difficultyKey = key;
    this.preset = DIFFICULTY_PRESETS[key];
  }

  teleport(pos, yaw = 0, pitch = 0) {
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = pitch;
    this.prevYaw = yaw;
    this.onGround = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.isSurfing = false;
    this.wasSurfing = false;
    this.activeRamp = null;
    this.surfTiltTarget = 0;
    this.syncGoodTicks = 0;
    this.syncTotalTicks = 0;
    this.syncPercent = 100;
  }

  getHorizontalSpeedUnits() {
    return Math.hypot(this.vel.x, this.vel.z) * UNIT_SCALE;
  }

  getTotalSpeedUnits() {
    return this.vel.length() * UNIT_SCALE;
  }

  step(dt, input, callbacks = {}) {
    if (this.boostCooldown > 0) this.boostCooldown = Math.max(0, this.boostCooldown - dt);

    const cfg = this.preset;

    // Noclip spectator fly mode
    if (this.noclip) {
      const flySpeed = input.jump ? 42 : 24;
      _forward.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
      _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      this.vel.set(0, 0, 0);
      this.vel.addScaledVector(_forward, input.forward * flySpeed);
      this.vel.addScaledVector(_right, input.right * flySpeed);
      if (input.jump) this.vel.y += 14;
      if (input.crouch) this.vel.y -= 14;
      this.pos.addScaledVector(this.vel, dt);
      this.isSurfing = false;
      this.onGround = false;
      this.surfTiltTarget = 0;
      return;
    }

    // Track strafe sync
    const yawDelta = this.yaw - this.prevYaw;
    this.prevYaw = this.yaw;
    if (!this.onGround && Math.abs(yawDelta) > 0.0005 && input.right !== 0) {
      this.syncTotalTicks++;
      if ((yawDelta > 0 && input.right < 0) || (yawDelta < 0 && input.right > 0)) {
        this.syncGoodTicks++;
      }
      if (this.syncTotalTicks > 20) {
        this.syncPercent = Math.round((this.syncGoodTicks / this.syncTotalTicks) * 100);
      }
    }

    // Compute horizontal basis from yaw
    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    // In Smooth Surf mode: if player is surfing and holds W, gently convert W into
    // ramp-hugging forward glide instead of launching them off the slope!
    let effForward = input.forward;
    let effRight = input.right;
    if (cfg.rampHoldAssist && this.isSurfing && this.activeRamp) {
      // Determine which side of the ramp the player is on (normal dot camera right)
      const slopeSide = this.surfNormal.dot(_right); // >0 means right slope (press A = -1), <0 means left slope (press D = +1)
      if (effForward > 0 && effRight === 0) {
        // Player is pressing W only on a ramp: zero out forward (which otherwise saturates airSpeedCap!)
        // and steer purely into the slope so they surf effortlessly!
        effRight = slopeSide >= 0 ? -1.0 : 1.0;
        effForward = 0;
      } else if (effForward > 0 && effRight !== 0) {
        // Holding W + A/D: ignore W on ramp so it never cancels strafe grip
        effForward = 0;
      }
    }

    _wishDir.set(0, 0, 0);
    _wishDir.addScaledVector(_forward, effForward);
    _wishDir.addScaledVector(_right, effRight);
    const wishMag = _wishDir.length();
    if (wishMag > 0.001) {
      _wishDir.divideScalar(wishMag);
    }

    // Update coyote time & jump buffer timers so jump NEVER drops on ledges or quick taps
    if (this.onGround) {
      this.coyoteTimer = 0.14;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (input.jump || input.jumpPressed) {
      this.jumpBufferTimer = 0.16;
    } else if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Fire jump if grounded OR within coyote grace window (plus auto-bhop when holding Space!)
    if ((this.onGround || this.coyoteTimer > 0) && (input.jump || this.jumpBufferTimer > 0)) {
      this.vel.y = cfg.jumpVelocity;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      if (callbacks.onJump) callbacks.onJump();
    }

    if (this.onGround) {
      this.applyFriction(dt);
      if (wishMag > 0.001) {
        this.accelerate(_wishDir, SURF_CONFIG.maxGroundSpeed, SURF_CONFIG.groundAccel, dt);
      }
      // Apply tiny downward ground-keeping velocity so bottom sphere maintains solid floor contact
      this.vel.y = -0.35;
    } else {
      if (wishMag > 0.001) {
        this.airAccelerate(_wishDir, SURF_CONFIG.maxGroundSpeed, cfg.airAccel, cfg.airSpeedCap, dt);
      }

      // Smooth Surf ramp-hold & downhill flow cushion
      if (cfg.rampHoldAssist && this.isSurfing && this.activeRamp) {
        this.vel.y -= cfg.gravity * 0.46 * dt;

        // Gently boost forward momentum along the ramp's -Z axis up to a lively surf cruise speed
        _rampFwd.set(0, 0, -1).applyQuaternion(this.activeRamp.quat);
        const fwdSpd = this.vel.dot(_rampFwd);
        if (fwdSpd > 1.5 && fwdSpd < 30.0) {
          this.vel.addScaledVector(_rampFwd, cfg.rampSpeedBoost * dt);
        }

        // Gentle inward adhesion when strafing into slope (or W-gliding in Smooth mode)
        const slopeSide = this.surfNormal.dot(_right);
        const pressingIntoSlope = (slopeSide > 0.15 && effRight < -0.1) || (slopeSide < -0.15 && effRight > 0.1);
        if (pressingIntoSlope) {
          this.vel.addScaledVector(this.surfNormal, -2.4 * dt);
          // Balanced vertical stability: prevents sliding off bottom AND prevents popping over top ridge!
          if (this.vel.y < -1.8) {
            this.vel.y += 4.2 * dt;
          } else if (this.vel.y > 0.6) {
            this.vel.y -= 2.5 * dt;
          }
          // Smoothly align horizontal velocity along the ramp's forward direction when riding smoothly
          const horizSpd = Math.hypot(this.vel.x, this.vel.z);
          if (horizSpd > 3.0) {
            const rfLen = Math.hypot(_rampFwd.x, _rampFwd.z) || 1;
            const targetVx = (_rampFwd.x / rfLen) * horizSpd;
            const targetVz = (_rampFwd.z / rfLen) * horizSpd;
            const blend = Math.min(1, 2.2 * dt);
            this.vel.x += (targetVx - this.vel.x) * blend;
            this.vel.z += (targetVz - this.vel.z) * blend;
          }
        }
      } else {
        this.vel.y -= cfg.gravity * 0.5 * dt;
      }
    }

    // Clamp max velocity
    const speed = this.vel.length();
    if (speed > SURF_CONFIG.maxVelocity) {
      this.vel.multiplyScalar(SURF_CONFIG.maxVelocity / speed);
    }

    const prevSpeed = this.vel.length();
    this.pos.addScaledVector(this.vel, dt);

    const colResult = this.resolveCollisions(prevSpeed);

    // Second half of gravity
    if (!colResult.grounded) {
      if (cfg.rampHoldAssist && colResult.surfing) {
        this.vel.y -= cfg.gravity * 0.46 * dt;
      } else {
        this.vel.y -= cfg.gravity * 0.5 * dt;
      }
    }

    // Smooth Surf ramp-exit lift: when leaving the end of a downhill ramp at speed,
    // gently level out negative vertical velocity (or add tiny upward pop if looking up!)
    if (cfg.rampHoldAssist && this.wasSurfing && !colResult.surfing && !colResult.grounded) {
      const horizSpd = Math.hypot(this.vel.x, this.vel.z);
      if (horizSpd > 10) {
        const pitchLift = Math.max(0, Math.sin(this.pitch)) * horizSpd * 0.42;
        if (this.vel.y < 2.4 + pitchLift) {
          this.vel.y = Math.max(this.vel.y + 3.2, 2.4 + pitchLift);
        }
      }
    }

    this.wasSurfing = colResult.surfing;
    this.onGround = colResult.grounded;
    this.isSurfing = colResult.surfing;
    this.activeRamp = colResult.ramp;

    if (colResult.surfing) {
      this.surfNormal.copy(colResult.surfNormal);
      const sideDot = this.surfNormal.dot(_right);
      this.surfTiltTarget = -sideDot * 0.05;
    } else {
      this.surfTiltTarget = -input.right * 0.018;
    }

    // Check boosters
    if (this.boostCooldown <= 0) {
      for (let i = 0; i < this.boosters.length; i++) {
        const b = this.boosters[i];
        if (this.pointInAABB(this.pos, b.min, b.max, 0.8)) {
          if (b.mode === 'set') {
            this.vel.copy(b.velocity);
          } else if (b.mode === 'launch') {
            const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
            const targetSpeed = Math.max(horizSpeed * 1.06, b.minForward ?? 26);
            const dirX = b.dirX ?? 0;
            const dirZ = b.dirZ ?? -1;
            const dLen = Math.hypot(dirX, dirZ) || 1;
            const nx = dirX / dLen;
            const nz = dirZ / dLen;
            if (horizSpeed > 2) {
              const curNx = this.vel.x / horizSpeed;
              const curNz = this.vel.z / horizSpeed;
              let bx = curNx * 0.25 + nx * 0.75;
              let bz = curNz * 0.25 + nz * 0.75;
              const bl = Math.hypot(bx, bz) || 1;
              this.vel.x = (bx / bl) * targetSpeed;
              this.vel.z = (bz / bl) * targetSpeed;
            } else {
              this.vel.x = nx * targetSpeed;
              this.vel.z = nz * targetSpeed;
            }
            // Scale launchY slightly for lower gravity in Smooth mode so arcs stay crisp
            const gravScale = Math.sqrt(cfg.gravity / 20.0);
            const scaledLaunchY = (b.launchY ?? 15) * (0.88 + 0.12 * gravScale);
            this.vel.y = Math.max(this.vel.y * 0.25 + scaledLaunchY, scaledLaunchY);
          } else {
            this.vel.add(b.velocity);
            if (b.minY !== undefined && this.vel.y < b.minY) this.vel.y = b.minY;
          }
          this.onGround = false;
          this.boostCooldown = b.cooldown ?? 0.45;
          if (callbacks.onBoost) callbacks.onBoost(b);
          break;
        }
      }
    }

    // Check trigger zones
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (this.pointInAABB(this.pos, z.min, z.max, 0.3)) {
        if (callbacks.onZoneEnter) callbacks.onZoneEnter(z);
      }
    }

    // Check water / fall plane
    if (this.pos.y < this.waterY) {
      if (callbacks.onWaterFall) callbacks.onWaterFall();
    }
  }

  applyFriction(dt) {
    const speed = Math.hypot(this.vel.x, this.vel.z);
    if (speed < 0.001) {
      this.vel.x = 0;
      this.vel.z = 0;
      return;
    }
    const control = speed < SURF_CONFIG.stopSpeed ? SURF_CONFIG.stopSpeed : speed;
    const drop = control * SURF_CONFIG.friction * dt;
    let newSpeed = speed - drop;
    if (newSpeed < 0) newSpeed = 0;
    const ratio = newSpeed / speed;
    this.vel.x *= ratio;
    this.vel.z *= ratio;
  }

  accelerate(wishDir, wishSpeed, accel, dt) {
    const currentSpeed = this.vel.dot(wishDir);
    const addSpeed = wishSpeed - currentSpeed;
    if (addSpeed <= 0) return;
    let accelSpeed = accel * wishSpeed * dt;
    if (accelSpeed > addSpeed) accelSpeed = addSpeed;
    this.vel.addScaledVector(wishDir, accelSpeed);
  }

  airAccelerate(wishDir, wishSpeed, accel, speedCap, dt) {
    const wishSpd = Math.min(wishSpeed, speedCap);
    const currentSpeed = this.vel.dot(wishDir);
    const addSpeed = wishSpd - currentSpeed;
    if (addSpeed <= 0) return;
    let accelSpeed = accel * wishSpeed * dt;
    if (accelSpeed > addSpeed) accelSpeed = addSpeed;
    this.vel.addScaledVector(wishDir, accelSpeed);
  }

  pointInAABB(p, min, max, pad = 0) {
    return (
      p.x >= min.x - pad && p.x <= max.x + pad &&
      p.y + 0.9 >= min.y - pad && p.y <= max.y + pad &&
      p.z >= min.z - pad && p.z <= max.z + pad
    );
  }

  resolveCollisions(prevSpeed) {
    const R = SURF_CONFIG.playerRadius;
    const H = SURF_CONFIG.playerHeight;
    const offsets = [R, H * 0.5, H - R];

    let grounded = false;
    let surfing = false;
    let activeRamp = null;
    const bestSurfNormal = new THREE.Vector3();
    const hitNormals = [];

    for (let iter = 0; iter < 4; iter++) {
      let anyHit = false;

      for (let i = 0; i < this.colliders.length; i++) {
        const c = this.colliders[i];

        for (let s = 0; s < offsets.length; s++) {
          const sy = this.pos.y + offsets[s];

          if (c.type === 'box') {
            if (
              this.pos.x + R < c.min.x || this.pos.x - R > c.max.x ||
              sy + R < c.min.y || sy - R > c.max.y ||
              this.pos.z + R < c.min.z || this.pos.z - R > c.max.z
            ) {
              continue;
            }
            const cx = Math.max(c.min.x, Math.min(this.pos.x, c.max.x));
            const cy = Math.max(c.min.y, Math.min(sy, c.max.y));
            const cz = Math.max(c.min.z, Math.min(this.pos.z, c.max.z));

            const dx = this.pos.x - cx;
            const dy = sy - cy;
            const dz = this.pos.z - cz;
            const distSq = dx * dx + dy * dy + dz * dz;

            // Ground contact skin check on bottom sphere so standing/running on flat boxes never flickers
            const groundSkin = s === 0 && this.vel.y <= 0.15 && Math.abs(sy - c.max.y - R) < 0.05 &&
              this.pos.x >= c.min.x - R && this.pos.x <= c.max.x + R &&
              this.pos.z >= c.min.z - R && this.pos.z <= c.max.z + R;
            if (groundSkin) {
              grounded = true;
            }

            if (distSq < R * R) {
              let pen = 0;
              if (distSq > 1e-10) {
                const dist = Math.sqrt(distSq);
                pen = R - dist;
                _normalWorld.set(dx / dist, dy / dist, dz / dist);
              } else {
                const dMinX = Math.abs(this.pos.x - c.min.x);
                const dMaxX = Math.abs(c.max.x - this.pos.x);
                const dMinY = Math.abs(sy - c.min.y);
                const dMaxY = Math.abs(c.max.y - sy);
                const dMinZ = Math.abs(this.pos.z - c.min.z);
                const dMaxZ = Math.abs(c.max.z - this.pos.z);
                const m = Math.min(dMinX, dMaxX, dMinY, dMaxY, dMinZ, dMaxZ);
                pen = m + R;
                if (m === dMaxY) _normalWorld.set(0, 1, 0);
                else if (m === dMinY) _normalWorld.set(0, -1, 0);
                else if (m === dMinX) _normalWorld.set(-1, 0, 0);
                else if (m === dMaxX) _normalWorld.set(1, 0, 0);
                else if (m === dMinZ) _normalWorld.set(0, 0, -1);
                else _normalWorld.set(0, 0, 1);
              }

              // Forgiving ledge step-up on platforms in Smooth mode: if player barely clips the top lip
              if (
                this.preset.forgivingNose &&
                Math.abs(_normalWorld.y) < 0.3 &&
                this.pos.y >= c.max.y - 1.35 &&
                this.vel.y > -8
              ) {
                this.pos.y = c.max.y + 0.04;
                if (this.vel.y < 1.5) this.vel.y = 1.5;
                grounded = true;
                anyHit = true;
                continue;
              }

              this.pos.addScaledVector(_normalWorld, pen);
              this.clipAndClassify(_normalWorld, hitNormals, (g, sf, n) => {
                if (g) grounded = true;
                if (sf) {
                  surfing = true;
                  bestSurfNormal.copy(n);
                }
              });
              anyHit = true;
            }
          } else if (c.type === 'ramp') {
            const bdx = this.pos.x - c.pos.x;
            const bdy = sy - c.pos.y;
            const bdz = this.pos.z - c.pos.z;
            if (bdx * bdx + bdy * bdy + bdz * bdz > c.boundRadius * c.boundRadius) {
              continue;
            }

            _localPos.set(bdx, bdy, bdz).applyQuaternion(c.invQuat);

            if (Math.abs(_localPos.z) > c.halfLength + R) continue;
            if (_localPos.y < -R || _localPos.y > c.height + R) continue;
            if (Math.abs(_localPos.x) > c.halfWidth + R) continue;

            const clampedZ = Math.max(-c.halfLength, Math.min(_localPos.z, c.halfLength));
            const tri = closestPointOnTriangle2D(
              _localPos.x, _localPos.y,
              c.ax, c.ay, c.bx, c.by, c.cx, c.cy
            );

            let pen = 0;
            if (tri.inside && Math.abs(_localPos.z) <= c.halfLength) {
              const zPen = c.halfLength - Math.abs(_localPos.z);
              if (tri.depth <= zPen) {
                _normalLocal.set(tri.nx, tri.ny, 0);
                pen = tri.depth + R;
              } else {
                _normalLocal.set(0, 0, _localPos.z >= 0 ? 1 : -1);
                pen = zPen + R;
              }
            } else {
              _closestLocal.set(tri.x, tri.y, clampedZ);
              _v1.subVectors(_localPos, _closestLocal);
              const distSq = _v1.lengthSq();
              if (distSq >= R * R) continue;
              const dist = Math.sqrt(distSq);
              if (dist > 1e-6) {
                _normalLocal.copy(_v1).divideScalar(dist);
                pen = R - dist;
              } else {
                _normalLocal.set(0, 1, 0);
                pen = R;
              }
            }

            // Forgiving ramp nose in Smooth mode: hitting the front triangular end-cap
            // gently guides the player UP and onto the slope instead of stopping dead!
            if (
              this.preset.forgivingNose &&
              _normalLocal.z > 0.65 &&
              _localPos.y > c.height * 0.22
            ) {
              const sideSign = _localPos.x >= 0 ? 1 : -1;
              const slen = Math.hypot(c.height, c.halfWidth);
              _normalLocal.set((sideSign * c.height) / slen, c.halfWidth / slen, 0.15).normalize();
              pen = Math.max(pen, 0.25);
              if (this.vel.y < 2.0) this.vel.y = 2.0;
            }

            _normalWorld.copy(_normalLocal).applyQuaternion(c.quat).normalize();
            this.pos.addScaledVector(_normalWorld, pen);

            this.clipAndClassify(_normalWorld, hitNormals, (g, sf, n) => {
              if (g) grounded = true;
              if (sf) {
                surfing = true;
                activeRamp = c;
                bestSurfNormal.copy(n);
              }
            });
            anyHit = true;
          }
        }
      }

      if (!anyHit) break;
    }

    // Preserve speed smoothly across curved ramp seams
    if (surfing && hitNormals.length >= 2) {
      const newSpeed = this.vel.length();
      if (newSpeed > 0.5 && newSpeed < prevSpeed) {
        const lossRatio = newSpeed / prevSpeed;
        if (lossRatio > 0.94) {
          this.vel.multiplyScalar(prevSpeed / newSpeed);
        }
      }
    }

    return { grounded, surfing, surfNormal: bestSurfNormal, ramp: activeRamp };
  }

  clipAndClassify(normal, hitNormals, report) {
    const vn = this.vel.dot(normal);
    if (vn < 0) {
      this.vel.addScaledVector(normal, -vn);
    }

    hitNormals.push(normal.clone());

    if (hitNormals.length >= 2) {
      const prevN = hitNormals[hitNormals.length - 2];
      const dotN = prevN.dot(normal);
      if (dotN < 0.98 && dotN > -0.98) {
        _v2.crossVectors(prevN, normal);
        const lenSq = _v2.lengthSq();
        if (lenSq > 1e-6) {
          _v2.divideScalar(Math.sqrt(lenSq));
          const along = this.vel.dot(_v2);
          if (this.vel.dot(prevN) < -0.001) {
            this.vel.copy(_v2).multiplyScalar(along);
          }
        }
      }
    }

    if (normal.y >= SURF_CONFIG.walkableNormalY) {
      report(true, false, normal);
    } else if (normal.y >= 0.25) {
      report(false, true, normal);
    }
  }
}
