import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as CANNON from 'cannon-es';

/**
 * Glass pig + coins with 3D physics.
 *
 * Notes:
 * - Full mesh collider INSIDE the pig is heavy & unstable on mobile.
 * - We approximate the "belly" as an internal cage (floor + 4 walls) so coins pile up visually inside.
 * - The pig mesh is rendered with transmission (glass) so the pile remains visible.
 */
export class PiggyScene {
  /**
   * @param {{canvas:HTMLCanvasElement, pigUrl:string, coinUrl?:string, onCoinImpact?:(strength01:number)=>void}} opts
   */
  constructor(opts) {
    this.canvas = opts.canvas;
    this.pigUrl = opts.pigUrl;
    this.coinUrl = opts.coinUrl || null;
    this.onCoinImpact = typeof opts.onCoinImpact === 'function' ? opts.onCoinImpact : null;

    // --- THREE ---
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.01, 50);
    this.camera.position.set(0.85, 0.58, 1.55);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(this.renderer), 0.04).texture;

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 0.85;
    this.controls.maxDistance = 2.2;
    this.controls.minPolarAngle = Math.PI * 0.18;
    this.controls.maxPolarAngle = Math.PI * 0.62;
    this.controls.target.set(0, 0.35, 0);

    // Lights (environment does most reflections)
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.25));
    const key = new THREE.DirectionalLight(0xffffff, 1.15);
    key.position.set(2.2, 3.0, 1.8);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xffffff, 0.75);
    rim.position.set(-2.4, 1.2, -2.0);
    this.scene.add(rim);

    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    /** @type {Array<(dt:number,t:number)=>void>} */
    this._tickFns = [];
    this._running = false;
    this._onResize = () => this.resize();

    // --- PHYSICS ---
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
    this.world.allowSleep = true;
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);

    this.defaultMat = new CANNON.Material('default');
    // Giảm restitution để coin không nảy liên tục → hết giật
    this.world.defaultContactMaterial = new CANNON.ContactMaterial(this.defaultMat, this.defaultMat, {
      friction: 0.8,
      restitution: 0.15 // < 0.2 để tránh bounce liên tục
    });

    /** @type {CANNON.Body[]} */
    this.cageBodies = [];

    // Pig data
    /** @type {THREE.Object3D | null} */
    this.pigRoot = null;
    /** @type {THREE.Object3D | null} */
    this.pigHitTarget = null;

    // Belly & spawn
    this.spawnPos = new THREE.Vector3(0, 0.62, 0);
    this.spawnHeightExtra = 0.42; // higher fall = more satisfying
    this.spawnPattern = []; // fixed order spawn points (x,z)
    this.belly = {
      center: new THREE.Vector3(0, 0.28, 0),
      half: new THREE.Vector3(0.22, 0.16, 0.22)
    };

    // Coins - rotate geometry sẵn để coin nằm ngang
    this.coinGeometry = new THREE.CylinderGeometry(0.055, 0.055, 0.014, 34);
    this.coinGeometry.rotateX(Math.PI / 2); // Xoay geometry để coin nằm ngang
    this.coinMaterial = new THREE.MeshStandardMaterial({
      color: 0xf2c14e,
      metalness: 0.97,
      roughness: 0.17,
      envMapIntensity: 1.15
    });
    /** @type {THREE.InstancedMesh | null} */
    this.coinInstanced = null;
    /** @type {{body:CANNON.Body, idx:number, hits:number, stillFor:number, lastSfxMs:number, spawnAnim?:number}[]} */
    this.coins = [];

    // Break animation
    this._break = { active: false, t: 0, baseScale: 1 };

    this._tmpMatrix = new THREE.Matrix4();
    this._tmpPos = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
  }

  /** Initialize scene (loads pig model). */
  async init() {
    this.resize();
    window.addEventListener('resize', this._onResize, { passive: true });

    await this.#loadPig();
    await this.#tryLoadCoinMaterial();
    this.#initCoins();
    this.#initCage();
    // Spawn 40 coin sẵn bên trong heo
    this.spawnInitialCoins(40);

    this._running = true;
    this.#loop();
  }

  dispose() {
    this._running = false;
    window.removeEventListener('resize', this._onResize);

    // Remove physics bodies
    for (const c of this.coins) this.world.removeBody(c.body);
    this.coins.length = 0;
    for (const b of this.cageBodies) this.world.removeBody(b);
    this.cageBodies.length = 0;

    // Remove scene objects + free GPU resources
    if (this.coinInstanced) {
      this.scene.remove(this.coinInstanced);
      this.coinInstanced.geometry.dispose();
      // @ts-ignore
      this.coinInstanced.material.dispose?.();
      this.coinInstanced = null;
    }

    if (this.pigRoot) {
      this.scene.remove(this.pigRoot);
      this.pigRoot.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.geometry?.dispose?.();
        const m = obj.material;
        if (Array.isArray(m)) m.forEach((mm) => mm.dispose?.());
        else m?.dispose?.();
      });
      this.pigRoot = null;
      this.pigHitTarget = null;
    }

    this.controls.dispose();
    this.renderer.dispose();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Add a per-frame callback (called inside the render loop). */
  addTicker(fn) {
    this._tickFns.push(fn);
  }

  /** @param {PointerEvent} ev */
  isPigHit(ev) {
    if (!this.pigHitTarget) return false;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Raycast against the full hierarchy (safe for one model)
    const hits = this.raycaster.intersectObject(this.pigHitTarget, true);
    return hits.length > 0;
  }

  /**
   * Drop a physics coin above the belly.
   * @param {{maxCoins:number}} opts
   * @returns {number}
   */
  dropCoin(opts) {
    if (!this.coinInstanced) return this.coins.length;
    if (this.coins.length >= opts.maxCoins) return this.coins.length;
    
    // Đếm số coin đã drop (không tính initial coins)
    const droppedCount = this.coins.filter(c => !c.isInitial).length;
    if (opts.dropLimit && droppedCount >= opts.dropLimit) return this.coins.length;

    const idx = this.coins.length;

    const radius = 0.055;
    const height = 0.014;
    // IMPORTANT: Cannon Cylinder's axis is along X by default.
    // Our THREE cylinder is along Y, so we rotate the shape to match => reduces jitter.
    const shape = new CANNON.Cylinder(radius, radius, height, 16);
    // Ép cylinder nằm ngang theo trục Y (mặt coin úp xuống)
    const shapeRot = new CANNON.Quaternion();
    shapeRot.setFromEuler(Math.PI / 2, 0, 0);

    const body = new CANNON.Body({
      mass: 0.3,
      material: this.defaultMat,
      // Tăng damping để coin đứng yên nhanh (mobile-friendly)
      linearDamping: 0.6,
      angularDamping: 0.9,
      sleepTimeLimit: 0.5,
      sleepSpeedLimit: 0.15
    });
    // 🔒 Khóa rotation X và Z - chỉ cho phép xoay quanh Y (giữ coin nằm sấp)
    body.angularFactor.set(0, 1, 0);
    body.addShape(shape, new CANNON.Vec3(0, 0, 0), shapeRot);

    // Fixed drop order to keep motion stable and predictable.
    const p = this.spawnPattern[idx % Math.max(1, this.spawnPattern.length)] || { x: 0, z: 0 };
    body.position.set(
      this.spawnPos.x + p.x,
      this.spawnPos.y + this.spawnHeightExtra,
      this.spawnPos.z + p.z
    );
    // Base rotation: coin nằm ngang (Math.PI/2 trên X), sau đó thêm random offset nhỏ
    body.quaternion.setFromEuler(
      Math.PI / 2 + (Math.random() - 0.5) * 0.18,
      (idx * 0.6) % (Math.PI * 2),
      (Math.random() - 0.5) * 0.18
    );

    // Chỉ cho phép spin quanh trục Y (coin quay trên mặt phẳng)
    body.angularVelocity.set(
      0,
      (Math.random() - 0.5) * 2.0,
      0
    );

    const record = { body, idx, hits: 0, stillFor: 0, lastSfxMs: 0, isInitial: false };

    // SFX on impact (throttled)
    body.addEventListener('collide', (e) => {
      record.hits++;
      if (!this.onCoinImpact) return;
      // e.contact is a ContactEquation
      const c = /** @type {any} */ (e).contact;
      const impact = typeof c?.getImpactVelocityAlongNormal === 'function'
        ? Math.abs(c.getImpactVelocityAlongNormal())
        : 0;

      // Convert to 0..1, ignore tiny contacts
      if (impact < 1.2) return;

      const now = performance.now();
      // avoid rapid-fire on the same coin
      if (record.lastSfxMs && now - record.lastSfxMs < 70) return;
      record.lastSfxMs = now;

      this.onCoinImpact(Math.min(1, (impact - 1.2) / 6.0));
    });

    this.world.addBody(body);
    this.coins.push(record);

    return this.coins.length;
  }

  /** @param {number} target */
  getFillProgress(target) {
    if (target <= 0) return 0;
    return Math.min(1, this.coins.length / target);
  }

  freezeCoins() {
    for (const c of this.coins) {
      c.body.type = CANNON.Body.STATIC;
      c.body.updateMassProperties();
    }
  }

  /**
   * Lightweight "break" effect (mobile-friendly):
   * - quick shake/scale
   * - fade out glass
   * - then hide pig mesh (coins stay)
   */
  async breakPig() {
    if (!this.pigRoot || this._break.active) return;
    this._break.active = true;
    this._break.t = 0;
    // Root uses uniform scaling in this project.
    this._break.baseScale = this.pigRoot.scale.x;
    this.pigRoot.visible = true;

    // Make materials transparent so we can fade (physical material needs transparent=true)
    this.pigRoot.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const m = obj.material;
      if (m && 'transparent' in m) m.transparent = true;
    });

    // Wait until the animation finishes (~0.55s)
    await new Promise((r) => setTimeout(r, 560));
  }

  // -------------------- Internals --------------------

  async #loadPig() {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(this.pigUrl);

    const root = gltf.scene;
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;

      // Make every mesh glass-like; keep original geometry.
      const glass = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 0.0,
        roughness: 0.12,
        transmission: 1.0,
        thickness: 0.35,
        ior: 1.45,
        envMapIntensity: 1.35,
        clearcoat: 0.8,
        clearcoatRoughness: 0.2
      });
      obj.material = glass;
    });

    // Fit/center
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    root.position.sub(center); // center at origin

    // Scale to a friendly size
    const targetHeight = 0.9;
    const scale = targetHeight / Math.max(0.0001, size.y);
    root.scale.setScalar(scale);

    this.scene.add(root);
    this.pigRoot = root;
    this.pigHitTarget = root;

    // Recompute bbox after scale
    const box2 = new THREE.Box3().setFromObject(root);
    const size2 = new THREE.Vector3();
    box2.getSize(size2);

    // Belly approximation (tweakable)
    // Make it a bit tighter so coins don't visually "spill" outside the pig body.
    this.belly.center.set(0, size2.y * 0.26, -size2.z * 0.05);
    this.belly.half.set(size2.x * 0.19, size2.y * 0.15, size2.z * 0.19);

    // Spawn above belly
    this.spawnPos.set(this.belly.center.x, this.belly.center.y + this.belly.half.y + 0.22, this.belly.center.z);

    // Fixed drop pattern (predictable + fewer chaotic collisions)
    const r = Math.min(this.belly.half.x, this.belly.half.z) * 0.45;
    this.spawnPattern = [
      { x: 0, z: 0 },
      { x: r * 0.65, z: 0 },
      { x: -r * 0.65, z: 0 },
      { x: 0, z: r * 0.65 },
      { x: 0, z: -r * 0.65 },
      { x: r * 0.46, z: r * 0.46 },
      { x: -r * 0.46, z: r * 0.46 },
      { x: r * 0.46, z: -r * 0.46 },
      { x: -r * 0.46, z: -r * 0.46 }
    ];
  }

  async #tryLoadCoinMaterial() {
    if (!this.coinUrl) return;
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(this.coinUrl);
      let mat = null;
      gltf.scene.traverse((obj) => {
        if (mat) return;
        if (obj instanceof THREE.Mesh && obj.material) mat = obj.material;
      });
      if (mat) {
        this.coinMaterial = mat;
      }
    } catch {
      // ignore, fallback to default material
    }
  }

  #initCoins() {
    // Prepare an instanced mesh (fast on mobile)
    // Increased pool to support 40 initial coins + 20 drops
    const max = 60;
    const inst = new THREE.InstancedMesh(this.coinGeometry, this.coinMaterial, max);
    inst.count = 0;
    inst.frustumCulled = false;
    this.scene.add(inst);
    this.coinInstanced = inst;
  }

  /**
   * Spawn initial coins (STATIC) - no physics simulation, no jitter.
   * Coins are pre-placed randomly in the center of belly (not pushed to front).
   * @param {number} count
   */
  spawnInitialCoins(count = 40) {
    if (!this.coinInstanced) return;

    const { center, half } = this.belly;

    for (let i = 0; i < count; i++) {
      const idx = this.coins.length;

      // Spawn ngẫu nhiên trong volume giữa bụng (không dồn về phía trước)
      const px = center.x + (Math.random() - 0.5) * half.x * 0.6;
      const py = center.y + (Math.random() - 0.5) * half.y * 0.4;
      const pz = center.z + (Math.random() - 0.5) * half.z * 0.6;

      const radius = 0.055;
      const height = 0.014;
      const shape = new CANNON.Cylinder(radius, radius, height, 16);
      const shapeRot = new CANNON.Quaternion();
      shapeRot.setFromEuler(Math.PI / 2, 0, 0);

      const body = new CANNON.Body({
        mass: 0,
        type: CANNON.Body.STATIC
      });

      body.addShape(shape, new CANNON.Vec3(0, 0, 0), shapeRot);
      body.position.set(px, py, pz);
      body.quaternion.setFromEuler(Math.PI / 2, 0, 0);
      // Khóa rotation cho initial coins
      body.angularFactor.set(0, 0, 0);

      this.world.addBody(body);
      this.coins.push({
        body,
        idx,
        hits: 3,
        stillFor: 999,
        spawnAnim: 0,
        isInitial: true // Đánh dấu coin sẵn
      });
    }
  }

  #initCage() {
    // Internal cage: floor + 4 walls + sphere container (chặn coin tràn)
    const { center, half } = this.belly;

    // Sphere container collider - vô hình, chặn coin không tràn ra ngoài
    const sphereRadius = Math.min(half.x, half.z) * 1.15;
    const sphereBody = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.STATIC,
      material: this.defaultMat
    });
    const sphereShape = new CANNON.Sphere(sphereRadius);
    sphereBody.addShape(sphereShape);
    sphereBody.position.set(center.x, center.y, center.z);
    // Invert sphere (inside-out) để coin bị đẩy vào trong
    sphereBody.collisionResponse = true;
    this.world.addBody(sphereBody);
    this.cageBodies.push(sphereBody);

    /**
     * Cannon Plane faces +Y by default (normal = (0,1,0)).
     * We rotate to create the 5 planes that form a box.
     */
    const makePlane = (pos, rotEuler) => {
      const body = new CANNON.Body({ mass: 0, material: this.defaultMat });
      body.addShape(new CANNON.Plane());
      body.position.set(pos.x, pos.y, pos.z);
      body.quaternion.setFromEuler(rotEuler.x, rotEuler.y, rotEuler.z);
      this.world.addBody(body);
      this.cageBodies.push(body);
      return body;
    };

    // Floor (normal up)
    makePlane(
      new THREE.Vector3(center.x, center.y - half.y, center.z),
      new THREE.Vector3(0, 0, 0)
    );

    // +X wall (normal -X)
    makePlane(
      new THREE.Vector3(center.x + half.x, center.y, center.z),
      new THREE.Vector3(0, 0, Math.PI / 2)
    );

    // -X wall (normal +X)
    makePlane(
      new THREE.Vector3(center.x - half.x, center.y, center.z),
      new THREE.Vector3(0, 0, -Math.PI / 2)
    );

    // +Z wall (normal -Z)
    makePlane(
      new THREE.Vector3(center.x, center.y, center.z + half.z),
      new THREE.Vector3(Math.PI / 2, 0, 0)
    );

    // -Z wall (normal +Z)
    makePlane(
      new THREE.Vector3(center.x, center.y, center.z - half.z),
      new THREE.Vector3(-Math.PI / 2, 0, 0)
    );

    // A soft "funnel" near the top to push bouncing coins back inside
    // (prevents visible spill even when coin bounces high).
    const lipY = center.y + half.y * 0.85;
    const lip = Math.min(half.x, half.z) * 0.55;
    const tilt = Math.PI * 0.22; // ~40deg

    // +X inward
    makePlane(
      new THREE.Vector3(center.x + lip, lipY, center.z),
      new THREE.Vector3(0, 0, Math.PI / 2 - tilt)
    );
    // -X inward
    makePlane(
      new THREE.Vector3(center.x - lip, lipY, center.z),
      new THREE.Vector3(0, 0, -Math.PI / 2 + tilt)
    );
    // +Z inward
    makePlane(
      new THREE.Vector3(center.x, lipY, center.z + lip),
      new THREE.Vector3(Math.PI / 2 - tilt, 0, 0)
    );
    // -Z inward
    makePlane(
      new THREE.Vector3(center.x, lipY, center.z - lip),
      new THREE.Vector3(-Math.PI / 2 + tilt, 0, 0)
    );
  }

  #stepPhysics(dt) {
    const fixed = 1 / 60;
    this.world.step(fixed, dt, 2);
    this.#containAndSleepCoins();
  }

  #containAndSleepCoins() {
    const { center, half } = this.belly;
    const xLimit = half.x * 0.96;
    const zLimit = half.z * 0.96;
    const yLimit = center.y + half.y * 1.25;

    for (const c of this.coins) {
      const b = c.body;
      if (b.type !== CANNON.Body.DYNAMIC) continue;

      // --- containment (avoid "spill" outside belly) ---
      const dx = b.position.x - center.x;
      const dz = b.position.z - center.z;

      if (Math.abs(dx) > xLimit) {
        b.position.x = center.x + Math.sign(dx) * xLimit;
        b.velocity.x *= -0.25;
      }
      if (Math.abs(dz) > zLimit) {
        b.position.z = center.z + Math.sign(dz) * zLimit;
        b.velocity.z *= -0.25;
      }
      if (b.position.y > yLimit) {
        b.position.y = yLimit;
        b.velocity.y *= -0.25;
      }

      // --- quick settle: once mostly still for a bit, freeze it ---
      const v2 = b.velocity.lengthSquared();
      const w2 = b.angularVelocity.lengthSquared();
      const isStill = v2 < 0.035 * 0.035 && w2 < 0.22 * 0.22;
      c.stillFor = isStill ? (c.stillFor + 1 / 60) : 0;

      // After a few hits + still => make it static (no more micro-jitter)
      if (c.hits >= 1 && c.stillFor >= 0.15) {
        const wasDynamic = b.type === CANNON.Body.DYNAMIC;
        b.type = CANNON.Body.STATIC;
        b.velocity.set(0, 0, 0);
        b.angularVelocity.set(0, 0, 0);
        b.updateMassProperties();
        
        // Play subtle sound effect when coin settles (only once)
        if (wasDynamic && this.onCoinImpact) {
          this.onCoinImpact(0.12); // Subtle "settle" sound
        }
      }
    }
  }

  #syncCoins(dt) {
    if (!this.coinInstanced) return;

    const animSpeed = 2.5; // Animation speed for spawn effect

    for (const c of this.coins) {
      const b = c.body;
      
      // Animate spawn effect (fade in + scale up)
      if (c.spawnAnim !== undefined && c.spawnAnim < 1) {
        c.spawnAnim = Math.min(1, c.spawnAnim + dt * animSpeed);
      }
      
      const animT = c.spawnAnim !== undefined ? c.spawnAnim : 1;
      // Ease out cubic for smooth animation
      const easeT = 1 - Math.pow(1 - animT, 3);
      const scale = 0.3 + easeT * 0.7; // Scale from 0.3 to 1.0
      
      this._tmpPos.set(b.position.x, b.position.y, b.position.z);
      this._tmpQuat.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      this._tmpMatrix.compose(this._tmpPos, this._tmpQuat, new THREE.Vector3(scale, scale, scale));
      this.coinInstanced.setMatrixAt(c.idx, this._tmpMatrix);
    }

    this.coinInstanced.count = this.coins.length;
    this.coinInstanced.instanceMatrix.needsUpdate = true;
  }

  #tickBreak(dt) {
    if (!this._break.active || !this.pigRoot) return;

    const dur = 0.55;
    this._break.t = Math.min(1, this._break.t + dt / dur);
    const e = this._break.t;
    // Ease out
    const k = 1 - Math.pow(1 - e, 3);

    // Small shake + shrink
    const shake = (1 - k) * 0.08;
    this.pigRoot.rotation.z = Math.sin(e * Math.PI * 10) * shake;
    this.pigRoot.rotation.x = Math.cos(e * Math.PI * 8) * shake * 0.6;
    const s = this._break.baseScale * (1 - k * 0.08);
    this.pigRoot.scale.setScalar(s);

    // Fade glass
    this.pigRoot.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const m = obj.material;
      if (!m) return;
      if ('opacity' in m) m.opacity = 1 - k;
      if ('transmission' in m) m.transmission = Math.max(0, 1 - k);
    });

    if (e >= 1) {
      this.pigRoot.visible = false;
      this._break.active = false;
    }
  }

  #loop() {
    if (!this._running) return;

    const dt = Math.min(0.033, this.clock.getDelta());
    this.controls.update();
    this.#stepPhysics(dt);
    this.#syncCoins(dt);
    this.#tickBreak(dt);

    const t = this.clock.elapsedTime;
    for (const fn of this._tickFns) fn(dt, t);

    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(() => this.#loop());
  }
}
