/**
 * Student First-Person Walk Controls (Milestone 5D-1)
 *
 * Manages STUDENT POV locomotion, mouse look, optional pointer lock for
 * EXPAND LAB mode, keyboard focus protection, and 2D AABB sliding collision
 * derived directly from the physics laboratory's room and furniture bounds.
 * Zero application simulation state or physics math lives here.
 */

import * as THREE from "three";

const DEFAULT_EYE_Y = 1.12; // ~1.65 m eye height in world coords (floor = -2.20, desk top = -0.34)
const PLAYER_RADIUS = 0.36;
const MAX_PITCH_RAD = (65 * Math.PI) / 180;
const WALK_ACCEL = 14.5;
const WALK_DAMPING = 9.2;
const WALK_MAX_SPEED = 2.85;

export const DEFAULT_LAB_ROOM_LIMITS = {
  minX: -5.92,
  maxX: 5.92,
  minZ: -2.42,
  maxZ: 7.82,
};

export const DEFAULT_LAB_OBSTACLES = [
  // Main smoked-walnut benchtop & breadboard footprint
  { id: "main_table", minX: -4.46, maxX: 4.46, minZ: -2.48, maxZ: 1.98 },
  // 3x2 student bag cubby shelf along rear-right wall
  { id: "bag_shelf", minX: 5.08, maxX: 6.45, minZ: 4.05, maxZ: 7.25 },
  // Rear-right dark cabinet
  { id: "rear_cabinet", minX: 2.68, maxX: 4.22, minZ: -2.72, maxZ: -2.00 },
  // Three laboratory stools outside primary aisle
  { id: "stool_1", minX: -2.90, maxX: -2.20, minZ: 2.40, maxZ: 3.10 },
  { id: "stool_2", minX: 2.10, maxX: 2.80, minZ: 2.50, maxZ: 3.20 },
  { id: "stool_3", minX: 4.40, maxX: 5.10, minZ: 2.90, maxZ: 3.60 },
];

export function shouldIgnoreWalkKeyEvent(evt) {
  const isBlockedEl = (el) => {
    if (!el || el === document.body || el === document.documentElement) return false;
    const tag = el.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      return true;
    }
    if (el.isContentEditable) return true;
    if (typeof el.closest === "function") {
      if (
        el.closest('[role="dialog"]') ||
        el.closest(".model-drawer:not(.hidden)") ||
        el.closest(".sheet-modal-overlay:not(.hidden)")
      ) {
        return true;
      }
    }
    return false;
  };

  if (evt && (evt.ctrlKey || evt.metaKey || evt.altKey)) return true;
  if (isBlockedEl(evt?.target) || isBlockedEl(document.activeElement)) return true;
  return false;
}

export function createWalkControls({
  camera,
  domElement,
  roomLimits = DEFAULT_LAB_ROOM_LIMITS,
  obstacles = DEFAULT_LAB_OBSTACLES,
  eyeY = DEFAULT_EYE_Y,
  onMoveOrLook,
  onPointerLockChange,
  onStep,
  onCollisionBump,
}) {
  let enabled = false;
  let draggingLook = false;
  let lastDragX = 0;
  let lastDragY = 0;

  const pos = new THREE.Vector3(0.0, eyeY, 4.15);
  let yaw = 0.0; // Facing -Z (toward main optical bench)
  let pitch = -0.15;
  let vx = 0;
  let vz = 0;
  let strideDist = 0;
  let stepCount = 0;

  const keys = new Set();
  const euler = new THREE.Euler(0, 0, 0, "YXZ");

  function clearMovement() {
    keys.clear();
    vx = 0;
    vz = 0;
    strideDist = 0;
    draggingLook = false;
  }

  function applyCameraPose() {
    camera.position.set(pos.x, pos.y, pos.z);
    euler.set(pitch, yaw, 0, "YXZ");
    camera.quaternion.setFromEuler(euler);
  }

  function collidesWithObstacle(x, z, box) {
    return (
      x + PLAYER_RADIUS > box.minX &&
      x - PLAYER_RADIUS < box.maxX &&
      z + PLAYER_RADIUS > box.minZ &&
      z - PLAYER_RADIUS < box.maxZ
    );
  }

  function clampAndSlidePosition(targetX, targetZ) {
    const SLIDE_PUSH = PLAYER_RADIUS + 1e-4;
    const minRoomX = roomLimits.minX + SLIDE_PUSH;
    const maxRoomX = roomLimits.maxX - SLIDE_PUSH;
    const minRoomZ = roomLimits.minZ + SLIDE_PUSH;
    const maxRoomZ = roomLimits.maxZ - SLIDE_PUSH;

    // 1. Resolve X step first while holding current Z (enables smooth wall/table sliding)
    let resolvedX = THREE.MathUtils.clamp(targetX, minRoomX, maxRoomX);
    for (const box of obstacles) {
      if (collidesWithObstacle(resolvedX, pos.z, box)) {
        if (pos.x <= box.minX) {
          resolvedX = Math.min(resolvedX, box.minX - SLIDE_PUSH);
        } else if (pos.x >= box.maxX) {
          resolvedX = Math.max(resolvedX, box.maxX + SLIDE_PUSH);
        } else {
          resolvedX = pos.x;
        }
      }
    }

    // 2. Resolve Z step cleanly using resolvedX
    let resolvedZ = THREE.MathUtils.clamp(targetZ, minRoomZ, maxRoomZ);
    for (const box of obstacles) {
      if (collidesWithObstacle(resolvedX, resolvedZ, box)) {
        if (pos.z <= box.minZ) {
          resolvedZ = Math.min(resolvedZ, box.minZ - SLIDE_PUSH);
        } else if (pos.z >= box.maxZ) {
          resolvedZ = Math.max(resolvedZ, box.maxZ + SLIDE_PUSH);
        } else {
          resolvedZ = pos.z;
        }
      }
    }

    pos.x = resolvedX;
    pos.z = resolvedZ;
  }

  function spawnDefault() {
    pos.set(0.0, eyeY, 4.15);
    yaw = 0.0;
    pitch = -0.15;
    clearMovement();
    applyCameraPose();
  }

  function setPose({ x, y, z, yaw: nextYaw, pitch: nextPitch }) {
    if (Number.isFinite(x) && Number.isFinite(z)) {
      clampAndSlidePosition(x, z);
    }
    if (Number.isFinite(y)) pos.y = y;
    if (Number.isFinite(nextYaw)) yaw = nextYaw;
    if (Number.isFinite(nextPitch)) {
      pitch = THREE.MathUtils.clamp(nextPitch, -MAX_PITCH_RAD, MAX_PITCH_RAD);
    }
    applyCameraPose();
  }

  function setEnabled(nextEnabled) {
    const val = Boolean(nextEnabled);
    if (enabled === val) return;
    enabled = val;
    clearMovement();
    if (!enabled && isPointerLocked()) {
      releasePointerLook();
    }
    if (enabled) {
      applyCameraPose();
    }
  }

  function isPointerLocked() {
    return Boolean(document.pointerLockElement && document.pointerLockElement === domElement);
  }

  function requestPointerLook() {
    if (!enabled || !domElement || typeof domElement.requestPointerLock !== "function") return false;
    try {
      const maybePromise = domElement.requestPointerLock();
      if (maybePromise && typeof maybePromise.catch === "function") {
        maybePromise.catch(() => {});
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function releasePointerLook() {
    if (typeof document.exitPointerLock === "function" && document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch (_) {
        // Ignore exit lock error
      }
    }
  }

  const handleKeyDown = (evt) => {
    if (!enabled || shouldIgnoreWalkKeyEvent(evt)) return;
    const code = evt.code;
    if (code === "KeyW" || code === "KeyA" || code === "KeyS" || code === "KeyD") {
      keys.add(code);
    }
  };

  const handleKeyUp = (evt) => {
    keys.delete(evt.code);
  };

  const handlePointerDown = (evt) => {
    if (!enabled || evt.button !== 0 || isPointerLocked()) return;
    if (document.activeElement && typeof document.activeElement.blur === "function" && document.activeElement !== document.body) {
      document.activeElement.blur();
    }
    draggingLook = true;
    lastDragX = evt.clientX;
    lastDragY = evt.clientY;
  };

  const handlePointerMove = (evt) => {
    if (!enabled) return;
    if (isPointerLocked()) {
      yaw -= (evt.movementX || 0) * 0.0024;
      pitch = THREE.MathUtils.clamp(pitch - (evt.movementY || 0) * 0.0022, -MAX_PITCH_RAD, MAX_PITCH_RAD);
      applyCameraPose();
      if (onMoveOrLook) onMoveOrLook();
      return;
    }
    if (!draggingLook) return;
    const dx = evt.clientX - lastDragX;
    const dy = evt.clientY - lastDragY;
    lastDragX = evt.clientX;
    lastDragY = evt.clientY;
    if (dx === 0 && dy === 0) return;

    yaw -= dx * 0.0042;
    pitch = THREE.MathUtils.clamp(pitch - dy * 0.0036, -MAX_PITCH_RAD, MAX_PITCH_RAD);
    applyCameraPose();
    if (onMoveOrLook) onMoveOrLook();
  };

  const stopDrag = () => {
    draggingLook = false;
  };

  const handleBlur = () => clearMovement();
  const handleVisibility = () => {
    if (document.hidden) clearMovement();
  };
  const handlePointerLockChange = () => {
    if (onPointerLockChange) onPointerLockChange(isPointerLocked());
  };

  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  window.addEventListener("blur", handleBlur);
  document.addEventListener("visibilitychange", handleVisibility);
  document.addEventListener("pointerlockchange", handlePointerLockChange);
  domElement.addEventListener("pointerdown", handlePointerDown);
  window.addEventListener("pointermove", handlePointerMove);
  window.addEventListener("pointerup", stopDrag);
  window.addEventListener("pointercancel", stopDrag);

  function update(dt) {
    if (!enabled) return false;
    const stepDt = Math.min(0.05, Math.max(0.001, dt || 0.016));

    let forwardInput = 0;
    let strafeInput = 0;
    if (keys.has("KeyW")) forwardInput += 1;
    if (keys.has("KeyS")) forwardInput -= 1;
    if (keys.has("KeyD")) strafeInput += 1;
    if (keys.has("KeyA")) strafeInput -= 1;

    // Normalize diagonal WASD vector
    if (forwardInput !== 0 && strafeInput !== 0) {
      const inv = 1 / Math.SQRT2;
      forwardInput *= inv;
      strafeInput *= inv;
    }

    // Horizontal forward and right unit vectors from camera yaw
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const dirX = -sinY * forwardInput + cosY * strafeInput;
    const dirZ = -cosY * forwardInput - sinY * strafeInput;

    vx += dirX * WALK_ACCEL * stepDt;
    vz += dirZ * WALK_ACCEL * stepDt;

    // Exponential damping friction when releasing keys
    const damp = Math.exp(-WALK_DAMPING * stepDt);
    vx *= damp;
    vz *= damp;

    const speed = Math.hypot(vx, vz);
    if (speed > WALK_MAX_SPEED) {
      const s = WALK_MAX_SPEED / speed;
      vx *= s;
      vz *= s;
    }

    let moved = false;
    if (speed > 0.003) {
      const prevX = pos.x;
      const prevZ = pos.z;
      const targetX = pos.x + vx * stepDt;
      const targetZ = pos.z + vz * stepDt;
      clampAndSlidePosition(targetX, targetZ);
      const stepDelta = Math.hypot(pos.x - prevX, pos.z - prevZ);
      if (stepDelta > 0.0002) {
        moved = true;
        strideDist += stepDelta;
        const threshold = stepCount === 0 ? 0.24 : 0.88;
        if (strideDist >= threshold) {
          strideDist = 0;
          stepCount += 1;
          if (onStep) onStep(stepCount);
        }
      }
      const blockedX = Math.abs(targetX - pos.x) > 0.002;
      const blockedZ = Math.abs(targetZ - pos.z) > 0.002;
      if ((blockedX || blockedZ) && (forwardInput !== 0 || strafeInput !== 0) && onCollisionBump) {
        onCollisionBump();
      }
      // Zero velocity along blocked axis cleanly so friction stops crisp
      if (Math.abs(pos.x - prevX) < 0.00005) vx = 0;
      if (Math.abs(pos.z - prevZ) < 0.00005) vz = 0;
    } else {
      vx = 0;
      vz = 0;
      strideDist = 0;
    }

    applyCameraPose();
    return moved;
  }

  function dispose() {
    setEnabled(false);
    window.removeEventListener("keydown", handleKeyDown);
    window.removeEventListener("keyup", handleKeyUp);
    window.removeEventListener("blur", handleBlur);
    document.removeEventListener("visibilitychange", handleVisibility);
    document.removeEventListener("pointerlockchange", handlePointerLockChange);
    domElement.removeEventListener("pointerdown", handlePointerDown);
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", stopDrag);
    window.removeEventListener("pointercancel", stopDrag);
  }

  return {
    setEnabled,
    isEnabled: () => enabled,
    spawnDefault,
    setPose,
    getPose: () => ({ x: pos.x, y: pos.y, z: pos.z, yaw, pitch }),
    clearMovement,
    requestPointerLook,
    releasePointerLook,
    isPointerLocked,
    update,
    dispose,
    getActiveKeys: () => Array.from(keys),
  };
}
