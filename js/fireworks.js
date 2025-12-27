import * as THREE from 'three';

/**
 * Lightweight GPU fireworks.
 * This is not "old-school confetti"; it's additive particles with bloom-y look.
 * No postprocessing used (keeps it Netlify/mobile-friendly).
 */
export class Fireworks {
  constructor() {
    this.group = new THREE.Group();
    this._bursts = []; // {points, vel, life, ttl}
  }

  /** @param {THREE.Scene} scene */
  attach(scene) {
    if (this.group.parent) return;
    scene.add(this.group);
  }

  dispose() {
    for (const b of this._bursts) {
      b.points.geometry.dispose();
      b.points.material.dispose();
      this.group.remove(b.points);
    }
    this._bursts.length = 0;
  }

  /** @param {number} [count] */
  burst(count = 180) {
    const geom = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const size = new Float32Array(count);

    // Spawn around a random point in the sky
    const ox = (Math.random() - 0.5) * 1.1;
    const oy = 0.65 + Math.random() * 0.45;
    const oz = (Math.random() - 0.5) * 0.8;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3 + 0] = ox;
      pos[i3 + 1] = oy;
      pos[i3 + 2] = oz;

      // Random spherical direction
      const theta = Math.random() * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      const r = Math.sqrt(1 - u * u);
      const dx = r * Math.cos(theta);
      const dy = u;
      const dz = r * Math.sin(theta);

      const sp = 0.75 + Math.random() * 1.25;
      vel[i3 + 0] = dx * sp;
      vel[i3 + 1] = dy * sp;
      vel[i3 + 2] = dz * sp;

      size[i] = 2.0 + Math.random() * 6.0;
    }

    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(size, 1));

    // Shader-ish effect via PointsMaterial + additive blending.
    const colorChoices = [0xf43f5e, 0xf59e0b, 0xf472b6, 0xfef08a, 0xffffff];
    const color = colorChoices[(Math.random() * colorChoices.length) | 0];

    const mat = new THREE.PointsMaterial({
      color,
      size: 0.03,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    const pts = new THREE.Points(geom, mat);
    this.group.add(pts);
    this._bursts.push({ points: pts, vel, life: 0, ttl: 1.8 + Math.random() * 0.8 });
  }

  /** @param {number} dt */
  tick(dt) {
    // Auto-spawn
    if (Math.random() < dt * 0.55) this.burst(140 + ((Math.random() * 120) | 0));

    for (let i = this._bursts.length - 1; i >= 0; i--) {
      const b = this._bursts[i];
      b.life += dt;
      const t = b.life / b.ttl;

      const geom = b.points.geometry;
      const pos = geom.getAttribute('position');
      const arr = pos.array;

      // Simple physics: velocity with gravity & damping
      for (let p = 0; p < arr.length; p += 3) {
        b.vel[p + 1] -= 2.4 * dt; // gravity
        b.vel[p + 0] *= 0.985;
        b.vel[p + 1] *= 0.985;
        b.vel[p + 2] *= 0.985;
        arr[p + 0] += b.vel[p + 0] * dt;
        arr[p + 1] += b.vel[p + 1] * dt;
        arr[p + 2] += b.vel[p + 2] * dt;
      }
      pos.needsUpdate = true;

      // Fade out
      b.points.material.opacity = Math.max(0, 0.95 * (1 - t) * (1 - t));

      if (b.life >= b.ttl) {
        geom.dispose();
        b.points.material.dispose();
        this.group.remove(b.points);
        this._bursts.splice(i, 1);
      }
    }
  }
}
