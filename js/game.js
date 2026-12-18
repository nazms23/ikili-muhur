import * as THREE from 'three';
import { LEVELS } from './levels.js';
import { NetworkManager } from './network.js';
import { sfx } from './audio.js';

const TILE = 2.0;
const PLAYER_RADIUS = 0.52;
const CUBE_HALF = 0.60;
const PLAYER_SPEED = 6.2;
const CUBE_PUSH_SPEED = 4.2;

class CoopPuzzleGame {
  constructor() {
    this.container = document.getElementById('canvas-container');
    this.labelsContainer = document.getElementById('world-labels');
    this.net = new NetworkManager();

    this.levelIndex = 0;
    this.level = null;
    this.inGame = false;
    this.levelCompleteOpen = false;

    // Three.js core
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070b14);
    this.scene.fog = new THREE.FogExp2(0x070b14, 0.014);

    this.camera = new THREE.PerspectiveCamera(
      42,
      window.innerWidth / window.innerHeight,
      0.1,
      200
    );
    this.cameraTarget = new THREE.Vector3(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.container.appendChild(this.renderer.domElement);

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);

    this._setupLights();
    this._setupStarfield();

    // Dynamic state
    this.players = {
      p1: this._createPlayerState('p1', 0x22d3ee, 'MAVİ (P1)'),
      p2: this._createPlayerState('p2', 0xfb923c, 'TURUNCU (P2)')
    };
    this.remoteP2Input = { x: 0, z: 0 };

    this.cubes = [];
    this.plates = [];
    this.bridges = [];
    this.gates = [];
    this.lasers = [];
    this.phaseBarriers = [];
    this.conduits = [];
    this.pings = [];
    this.exitState = null;
    this.sealChargeProgress = 0;

    // Input
    this.keys = {};
    this.soloActiveControl = 'p1'; // Tab toggle convenience in single-keyboard mode
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    this.syncAccumulator = 0;
    this._fpsFrames = 0;
    this._fpsTimer = 0;
    this.clock = new THREE.Clock();

    this._bindInputs();
    this._bindUI();
    this._bindNetworking();

    // Load Level 1 in background as animated 3D diorama behind the lobby
    this.loadLevel(0, false);
    this._checkUrlAutoJoin();

    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.75);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xf8fafc, 1.35);
    dir.position.set(12, 26, 14);
    dir.castShadow = true;
    dir.shadow.mapSize.width = 2048;
    dir.shadow.mapSize.height = 2048;
    dir.shadow.camera.near = 2;
    dir.shadow.camera.far = 70;
    const d = 24;
    dir.shadow.camera.left = -d;
    dir.shadow.camera.right = d;
    dir.shadow.camera.top = d;
    dir.shadow.camera.bottom = -d;
    dir.shadow.bias = -0.0005;
    this.scene.add(dir);
  }

  _setupStarfield() {
    const count = 260;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = -3 - Math.random() * 22;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x38bdf8,
      size: 0.24,
      transparent: true,
      opacity: 0.55
    });
    this.stars = new THREE.Points(geo, mat);
    this.scene.add(this.stars);
  }

  _createPlayerState(id, colorHex, labelText) {
    const group = new THREE.Group();

    // Body capsule/cylinder
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.3,
      metalness: 0.65
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.46, 0.95, 20), bodyMat);
    body.position.y = 0.55;
    body.castShadow = true;
    group.add(body);

    // Glowing Head / Dome
    const domeMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.55,
      roughness: 0.2
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 16), domeMat);
    dome.position.y = 1.08;
    dome.castShadow = true;
    group.add(dome);

    // Visor (shows facing direction!)
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.14, 0.22),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    visor.position.set(0, 1.08, 0.26);
    group.add(visor);

    // Floating Halo Ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.54, 0.045, 10, 28),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.14;
    group.add(ring);

    // Soft character glow light
    const light = new THREE.PointLight(colorHex, 1.2, 5.5);
    light.position.y = 1.2;
    group.add(light);

    this.scene.add(group);

    // HTML Tag & Speech Bubble
    const tagEl = document.createElement('div');
    tagEl.className = `player-tag ${id}`;
    tagEl.textContent = labelText;
    this.labelsContainer.appendChild(tagEl);

    const bubbleEl = document.createElement('div');
    bubbleEl.className = 'speech-bubble hidden';
    this.labelsContainer.appendChild(bubbleEl);

    return {
      id,
      color: colorHex,
      mesh: group,
      ring,
      x: 0,
      z: 0,
      targetX: 0,
      targetZ: 0,
      angle: 0,
      spawnX: 0,
      spawnZ: 0,
      tagEl,
      bubbleEl,
      bubbleTimer: null
    };
  }

  // Coordinate helpers
  gridToWorld(col, row) {
    const rows = this.level.map.length;
    const cols = this.level.map[0].length;
    return {
      x: (col - (cols - 1) / 2) * TILE,
      z: (row - (rows - 1) / 2) * TILE
    };
  }

  worldToGrid(x, z) {
    const rows = this.level.map.length;
    const cols = this.level.map[0].length;
    return {
      col: Math.round(x / TILE + (cols - 1) / 2),
      row: Math.round(z / TILE + (rows - 1) / 2)
    };
  }

  tileAt(col, row) {
    if (!this.level) return '#';
    if (row < 0 || row >= this.level.map.length) return '#';
    if (col < 0 || col >= this.level.map[0].length) return '#';
    return this.level.map[row][col];
  }

  // =========================================================================
  // LEVEL BUILDER
  // =========================================================================
  loadLevel(index, showBanner = true) {
    this.levelIndex = ((index % LEVELS.length) + LEVELS.length) % LEVELS.length;
    this.level = LEVELS[this.levelIndex];
    this.levelCompleteOpen = false;
    this.sealChargeProgress = 0;
    document.getElementById('victory-overlay').classList.remove('active');
    document.getElementById('seal-progress-wrap').classList.add('hidden');

    // Clear previous meshes
    while (this.worldGroup.children.length > 0) {
      const child = this.worldGroup.children[0];
      this.worldGroup.remove(child);
    }
    while (this.fxGroup.children.length > 0) {
      this.fxGroup.remove(this.fxGroup.children[0]);
    }

    this.cubes = [];
    this.plates = [];
    this.bridges = [];
    this.gates = [];
    this.lasers = [];
    this.phaseBarriers = [];
    this.conduits = [];
    this.pings = [];

    const rows = this.level.map.length;
    const cols = this.level.map[0].length;

    // Shared geometries/materials
    const floorGeo = new THREE.BoxGeometry(TILE * 0.96, 0.36, TILE * 0.96);
    const pillarGeo = new THREE.BoxGeometry(TILE * 0.88, 3.2, TILE * 0.88);
    const wallGeo = new THREE.BoxGeometry(TILE * 0.98, 1.45, TILE * 0.98);
    const wallCapGeo = new THREE.BoxGeometry(TILE * 0.92, 0.14, TILE * 0.92);

    const floorMatA = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75, metalness: 0.15 });
    const floorMatB = new THREE.MeshStandardMaterial({ color: 0x263449, roughness: 0.75, metalness: 0.15 });
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.2 });
    const wallCapMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45 });

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ch = this.level.map[r][c];
        const { x, z } = this.gridToWorld(c, r);

        if (ch === '.' || ch === '#') {
          const tileMesh = new THREE.Mesh(floorGeo, (r + c) % 2 === 0 ? floorMatA : floorMatB);
          tileMesh.position.set(x, -0.18, z);
          tileMesh.receiveShadow = true;
          this.worldGroup.add(tileMesh);

          const sub = new THREE.Mesh(pillarGeo, pillarMat);
          sub.position.set(x, -1.95, z);
          this.worldGroup.add(sub);
        }

        if (ch === '#') {
          const w = new THREE.Mesh(wallGeo, wallMat);
          w.position.set(x, 0.72, z);
          w.castShadow = true;
          w.receiveShadow = true;
          this.worldGroup.add(w);

          const cap = new THREE.Mesh(wallCapGeo, wallCapMat);
          cap.position.set(x, 1.48, z);
          this.worldGroup.add(cap);
        }
      }
    }

    // Build Pressure Plates
    for (const pDef of this.level.plates) {
      const { x, z } = this.gridToWorld(pDef.col, pDef.row);
      const pGroup = new THREE.Group();
      pGroup.position.set(x, 0.02, z);

      const base = new THREE.Mesh(
        new THREE.BoxGeometry(1.38, 0.08, 1.38),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
      );
      pGroup.add(base);

      const padMat = new THREE.MeshStandardMaterial({
        color: pDef.color,
        emissive: pDef.color,
        emissiveIntensity: 0.35,
        roughness: 0.3
      });
      const pad = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.12, 1.12), padMat);
      pad.position.y = 0.06;
      pGroup.add(pad);

      // Filter indicator emblem in center so player knows WHO can trigger it
      let emblem;
      if (pDef.filter === 'p1' || pDef.filter === 'p2') {
        const filterCol = pDef.filter === 'p1' ? 0x22d3ee : 0xfb923c;
        emblem = new THREE.Mesh(
          new THREE.RingGeometry(0.22, 0.36, 20),
          new THREE.MeshBasicMaterial({ color: filterCol, side: THREE.DoubleSide })
        );
        emblem.rotation.x = -Math.PI / 2;
        emblem.position.y = 0.13;
      } else if (pDef.filter === 'cube') {
        emblem = new THREE.Mesh(
          new THREE.RingGeometry(0.24, 0.38, 4),
          new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide })
        );
        emblem.rotation.x = -Math.PI / 2;
        emblem.rotation.z = Math.PI / 4;
        emblem.position.y = 0.13;
      } else {
        emblem = new THREE.Mesh(
          new THREE.CircleGeometry(0.2, 16),
          new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
        );
        emblem.rotation.x = -Math.PI / 2;
        emblem.position.y = 0.13;
      }
      pGroup.add(emblem);

      this.worldGroup.add(pGroup);
      this.plates.push({
        ...pDef,
        x,
        z,
        active: false,
        padMesh: pad,
        padMat
      });
    }

    // Build Bridges
    for (const bDef of this.level.bridges) {
      const tileMeshes = [];
      let centerSumX = 0;
      let centerSumZ = 0;

      for (const [tc, tr] of bDef.tiles) {
        const { x, z } = this.gridToWorld(tc, tr);
        centerSumX += x;
        centerSumZ += z;

        // Ghost guide frame over chasm
        const ghost = new THREE.Mesh(
          new THREE.RingGeometry(0.7, 0.78, 4),
          new THREE.MeshBasicMaterial({
            color: bDef.color,
            transparent: true,
            opacity: 0.25,
            side: THREE.DoubleSide
          })
        );
        ghost.rotation.x = -Math.PI / 2;
        ghost.rotation.z = Math.PI / 4;
        ghost.position.set(x, -0.02, z);
        this.worldGroup.add(ghost);

        const bridgeMat = new THREE.MeshStandardMaterial({
          color: bDef.color,
          emissive: bDef.color,
          emissiveIntensity: 0.65,
          transparent: true,
          opacity: 0.88,
          roughness: 0.2
        });
        const slab = new THREE.Mesh(new THREE.BoxGeometry(TILE * 0.96, 0.22, TILE * 0.96), bridgeMat);
        slab.position.set(x, -0.11, z);
        slab.scale.set(0.01, 1, 0.01);
        slab.visible = false;
        slab.receiveShadow = true;
        this.worldGroup.add(slab);
        tileMeshes.push(slab);
      }

      const bridgeObj = {
        ...bDef,
        active: false,
        latched: false,
        chargeTimer: 0,
        tileMeshes,
        cx: centerSumX / bDef.tiles.length,
        cz: centerSumZ / bDef.tiles.length
      };
      this.bridges.push(bridgeObj);
      this._createConduitsForMechanism(bDef.requirePlates, bridgeObj.cx, bridgeObj.cz, bDef.color);
    }

    // Build Gates
    for (const gDef of this.level.gates) {
      const { x, z } = this.gridToWorld(gDef.col, gDef.row);
      const gateGroup = new THREE.Group();
      gateGroup.position.set(x, 0, z);

      const doorMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.6,
        roughness: 0.35
      });
      const door = new THREE.Mesh(new THREE.BoxGeometry(TILE * 0.94, 1.45, 0.45), doorMat);
      door.position.y = 0.72;
      door.castShadow = true;
      gateGroup.add(door);

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(TILE * 0.86, 0.18, 0.5),
        new THREE.MeshBasicMaterial({ color: gDef.color })
      );
      strip.position.y = 0.95;
      gateGroup.add(strip);

      this.worldGroup.add(gateGroup);
      const gateObj = {
        ...gDef,
        x,
        z,
        open: false,
        latched: false,
        chargeTimer: 0,
        group: gateGroup
      };
      this.gates.push(gateObj);
      this._createConduitsForMechanism(gDef.requirePlates, x, z, gDef.color);
    }

    // Build Lasers
    for (const lDef of this.level.lasers) {
      const { x, z } = this.gridToWorld(lDef.col, lDef.row);
      const lGroup = new THREE.Group();
      lGroup.position.set(x, 0, z);
      if (lDef.axis === 'z') {
        lGroup.rotation.y = Math.PI / 2;
      }

      const pylonMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
      const pLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.2, 12), pylonMat);
      pLeft.position.set(-0.88, 0.6, 0);
      const pRight = pLeft.clone();
      pRight.position.set(0.88, 0.6, 0);
      lGroup.add(pLeft, pRight);

      const beamsGroup = new THREE.Group();
      const beamMat = new THREE.MeshBasicMaterial({ color: lDef.color });
      for (const h of [0.32, 0.64, 0.96]) {
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.76, 10), beamMat);
        beam.rotation.z = Math.PI / 2;
        beam.position.y = h;
        beamsGroup.add(beam);
      }
      lGroup.add(beamsGroup);
      this.worldGroup.add(lGroup);

      const laserObj = {
        ...lDef,
        x,
        z,
        active: true,
        beamsGroup
      };
      this.lasers.push(laserObj);
      this._createConduitsForMechanism(lDef.disableByPlates, x, z, lDef.color);
    }

    // Build Color Phase Barriers
    for (const pbDef of this.level.phaseBarriers) {
      const { x, z } = this.gridToWorld(pbDef.col, pbDef.row);
      const colHex = pbDef.allow === 'p1' ? 0x22d3ee : 0xfb923c;
      const group = new THREE.Group();
      group.position.set(x, 0, z);
      if (pbDef.axis === 'z') {
        group.rotation.y = Math.PI / 2;
      }

      const fieldMat = new THREE.MeshBasicMaterial({
        color: colHex,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide
      });
      const field = new THREE.Mesh(new THREE.BoxGeometry(TILE * 0.96, 1.38, 0.22), fieldMat);
      field.position.y = 0.69;
      group.add(field);

      const topBar = new THREE.Mesh(
        new THREE.BoxGeometry(TILE * 0.96, 0.08, 0.26),
        new THREE.MeshBasicMaterial({ color: colHex })
      );
      topBar.position.y = 1.38;
      group.add(topBar);

      this.worldGroup.add(group);
      this.phaseBarriers.push({
        ...pbDef,
        x,
        z,
        fieldMat
      });
    }

    // Build Pushable Energy Cubes
    for (const cDef of this.level.cubes) {
      const { x, z } = this.gridToWorld(cDef.col, cDef.row);
      const cGroup = new THREE.Group();

      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(CUBE_HALF * 2, CUBE_HALF * 2, CUBE_HALF * 2),
        new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          metalness: 0.55,
          roughness: 0.32
        })
      );
      frame.position.y = CUBE_HALF;
      frame.castShadow = true;
      frame.receiveShadow = true;
      cGroup.add(frame);

      const core = new THREE.Mesh(
        new THREE.BoxGeometry(CUBE_HALF * 1.35, CUBE_HALF * 1.35, CUBE_HALF * 1.35),
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.85,
          roughness: 0.2
        })
      );
      core.position.y = CUBE_HALF;
      cGroup.add(core);

      cGroup.position.set(x, 0, z);
      this.worldGroup.add(cGroup);

      this.cubes.push({
        id: cDef.id,
        x,
        z,
        targetX: x,
        targetZ: z,
        spawnX: x,
        spawnZ: z,
        mesh: cGroup,
        core
      });
    }

    // Build Dual Exit Portals
    const ex = this.level.exit;
    const p1ExitPos = this.gridToWorld(ex.p1[0], ex.p1[1]);
    const p2ExitPos = this.gridToWorld(ex.p2[0], ex.p2[1]);

    const makePortalMesh = (pos, colorHex) => {
      const g = new THREE.Group();
      g.position.set(pos.x, 0.03, pos.z);

      const outerRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.07, 12, 32),
        new THREE.MeshBasicMaterial({ color: colorHex })
      );
      outerRing.rotation.x = Math.PI / 2;
      g.add(outerRing);

      const pillarMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide
      });
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 2.2, 24, 1, true), pillarMat);
      pillar.position.y = 1.1;
      g.add(pillar);

      this.worldGroup.add(g);
      return { group: g, outerRing, pillar, pillarMat, x: pos.x, z: pos.z };
    };

    this.exitState = {
      ...ex,
      unlocked: false,
      sealLatched: false,
      sealTimer: 0,
      pad1: makePortalMesh(p1ExitPos, 0x22d3ee),
      pad2: makePortalMesh(p2ExitPos, 0xfb923c)
    };

    if (ex.requireSealPlates) {
      const midX = (p1ExitPos.x + p2ExitPos.x) / 2;
      const midZ = (p1ExitPos.z + p2ExitPos.z) / 2;
      this._createConduitsForMechanism(ex.requireSealPlates, midX, midZ, 0xfacc15);
    }

    // Spawn Players
    const sp1 = this.gridToWorld(this.level.spawns.p1[0], this.level.spawns.p1[1]);
    const sp2 = this.gridToWorld(this.level.spawns.p2[0], this.level.spawns.p2[1]);
    this._setPlayerPos(this.players.p1, sp1.x, sp1.z, true);
    this._setPlayerPos(this.players.p2, sp2.x, sp2.z, true);

    // Update HUD
    document.getElementById('hud-level-badge').textContent = `BÖLÜM ${this.levelIndex + 1} / ${LEVELS.length}`;
    document.getElementById('hud-level-title').textContent = this.level.title;
    document.getElementById('hud-level-hint').textContent = this.level.hint;

    if (showBanner && this.inGame) {
      this.showToast(`🏛️ Bölüm ${this.levelIndex + 1}: ${this.level.title}`);
    }
  }

  _createConduitsForMechanism(plateIds, targetX, targetZ, colorHex) {
    if (!plateIds) return;
    for (const pid of plateIds) {
      const plate = this.plates.find((p) => p.id === pid);
      if (!plate) continue;

      // L-shaped floor energy trace from plate -> target
      const pts = [
        new THREE.Vector3(plate.x, 0.04, plate.z),
        new THREE.Vector3(targetX, 0.04, plate.z),
        new THREE.Vector3(targetX, 0.04, targetZ)
      ];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.24
      });
      const line = new THREE.Line(geo, mat);
      this.worldGroup.add(line);
      this.conduits.push({ plateId: pid, mat });
    }
  }

  _setPlayerPos(p, x, z, setSpawn = false) {
    p.x = x;
    p.z = z;
    p.targetX = x;
    p.targetZ = z;
    if (setSpawn) {
      p.spawnX = x;
      p.spawnZ = z;
    }
    p.mesh.position.set(x, 0, z);
  }

  // =========================================================================
  // COLLISION & PUZZLE PHYSICS
  // =========================================================================
  isTileWalkableForEntity(col, row, entityType) {
    const ch = this.tileAt(col, row);
    if (ch === '#') return false;

    if (ch === '~' || ch === ' ') {
      // Walkable only if an active bridge covers this tile
      const hasBridge = this.bridges.some(
        (b) => b.active && b.tiles.some(([bc, br]) => bc === col && br === row)
      );
      if (!hasBridge) return false;
    }

    // Closed gates block everyone
    const closedGate = this.gates.some((g) => !g.open && g.col === col && g.row === row);
    if (closedGate) return false;

    // Phase barriers block the opposite player (cubes can always pass!)
    if (entityType === 'p1' || entityType === 'p2') {
      const blockedByPhase = this.phaseBarriers.some(
        (pb) => pb.col === col && pb.row === row && pb.allow !== entityType
      );
      if (blockedByPhase) return false;
    }

    // Active lasers block cubes (players get zapped separately on touch)
    if (entityType === 'cube') {
      const blockedByLaser = this.lasers.some((l) => l.active && l.col === col && l.row === row);
      if (blockedByLaser) return false;
    }

    return true;
  }

  _resolveCircleTileCollisions(x, z, radius, entityType) {
    const { col, row } = this.worldToGrid(x, z);
    let nx = x;
    let nz = z;

    for (let r = row - 1; r <= row + 1; r++) {
      for (let c = col - 1; c <= col + 1; c++) {
        if (this.isTileWalkableForEntity(c, r, entityType)) continue;

        const center = this.gridToWorld(c, r);
        const minX = center.x - TILE * 0.5;
        const maxX = center.x + TILE * 0.5;
        const minZ = center.z - TILE * 0.5;
        const maxZ = center.z + TILE * 0.5;

        const closestX = Math.max(minX, Math.min(nx, maxX));
        const closestZ = Math.max(minZ, Math.min(nz, maxZ));
        const dx = nx - closestX;
        const dz = nz - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq) || 0.0001;
          const overlap = radius - dist;
          nx += (dx / dist) * overlap;
          nz += (dz / dist) * overlap;
        }
      }
    }
    return { x: nx, z: nz };
  }

  _canCubeExistAt(cube, testX, testZ) {
    const margin = CUBE_HALF - 0.02;
    const corners = [
      [testX - margin, testZ - margin],
      [testX + margin, testZ - margin],
      [testX - margin, testZ + margin],
      [testX + margin, testZ + margin]
    ];

    for (const [cx, cz] of corners) {
      const { col, row } = this.worldToGrid(cx, cz);
      if (!this.isTileWalkableForEntity(col, row, 'cube')) {
        return false;
      }
    }

    // Check against other cubes
    for (const other of this.cubes) {
      if (other === cube) continue;
      if (
        Math.abs(testX - other.x) < CUBE_HALF * 2 &&
        Math.abs(testZ - other.z) < CUBE_HALF * 2
      ) {
        return false;
      }
    }
    return true;
  }

  _movePlayerWithPhysics(player, inputX, inputZ, dt, allowPushCubes) {
    if (inputX !== 0 || inputZ !== 0) {
      const len = Math.hypot(inputX, inputZ);
      const vx = (inputX / len) * PLAYER_SPEED;
      const vz = (inputZ / len) * PLAYER_SPEED;

      player.x += vx * dt;
      player.z += vz * dt;
      player.angle = Math.atan2(vx, vz);
    }

    // Resolve against tiles/gates/chasms/phase-barriers
    const resolved = this._resolveCircleTileCollisions(player.x, player.z, PLAYER_RADIUS, player.id);
    player.x = resolved.x;
    player.z = resolved.z;

    // Resolve against cubes (and cardinal-push cubes with gentle lane alignment!)
    for (const cube of this.cubes) {
      const minDist = CUBE_HALF + PLAYER_RADIUS;
      const dx = player.x - cube.x;
      const dz = player.z - cube.z;

      if (Math.abs(dx) < minDist && Math.abs(dz) < minDist) {
        const overlapX = minDist - Math.abs(dx);
        const overlapZ = minDist - Math.abs(dz);

        if (overlapX < overlapZ) {
          const dir = dx > 0 ? -1 : 1; // direction player pushes cube
          if (allowPushCubes && inputX * dir > 0.1) {
            const step = dir * CUBE_PUSH_SPEED * dt;
            // Gentle perpendicular lane alignment so cubes slide smoothly through 1-tile doorways
            const laneGrid = this.worldToGrid(cube.x, cube.z);
            const laneCenter = this.gridToWorld(laneGrid.col, laneGrid.row);
            const alignedZ = THREE.MathUtils.lerp(cube.z, laneCenter.z, Math.min(1, dt * 8));

            if (this._canCubeExistAt(cube, cube.x + step, alignedZ)) {
              cube.x += step;
              cube.z = alignedZ;
            } else if (this._canCubeExistAt(cube, cube.x + step, cube.z)) {
              cube.x += step;
            }
          }
          // Separate player from cube
          player.x = cube.x + Math.sign(dx || 1) * minDist;
        } else {
          const dir = dz > 0 ? -1 : 1;
          if (allowPushCubes && inputZ * dir > 0.1) {
            const step = dir * CUBE_PUSH_SPEED * dt;
            const laneGrid = this.worldToGrid(cube.x, cube.z);
            const laneCenter = this.gridToWorld(laneGrid.col, laneGrid.row);
            const alignedX = THREE.MathUtils.lerp(cube.x, laneCenter.x, Math.min(1, dt * 8));

            if (this._canCubeExistAt(cube, alignedX, cube.z + step)) {
              cube.x = alignedX;
              cube.z += step;
            } else if (this._canCubeExistAt(cube, cube.x, cube.z + step)) {
              cube.z += step;
            }
          }
          player.z = cube.z + Math.sign(dz || 1) * minDist;
        }
      }
    }

    // Re-check walls after cube separation so player is never pushed into a wall
    const finalPos = this._resolveCircleTileCollisions(player.x, player.z, PLAYER_RADIUS, player.id);
    player.x = finalPos.x;
    player.z = finalPos.z;
    player.targetX = player.x;
    player.targetZ = player.z;
  }

  // =========================================================================
  // AUTHORITATIVE PUZZLE EVALUATION (Host / Local)
  // =========================================================================
  _evaluateWorldLogic(dt) {
    // 1. Evaluate Pressure Plates
    const plateMap = {};
    for (const plate of this.plates) {
      let pressed = false;
      const triggerRadius = 0.85;

      const p1On = Math.hypot(this.players.p1.x - plate.x, this.players.p1.z - plate.z) < triggerRadius;
      const p2On = Math.hypot(this.players.p2.x - plate.x, this.players.p2.z - plate.z) < triggerRadius;
      const cubeOn = this.cubes.some((c) => Math.hypot(c.x - plate.x, c.z - plate.z) < 0.78);

      if (plate.filter === 'any') pressed = p1On || p2On || cubeOn;
      else if (plate.filter === 'p1') pressed = p1On;
      else if (plate.filter === 'p2') pressed = p2On;
      else if (plate.filter === 'cube') pressed = cubeOn;

      if (pressed !== plate.active) {
        plate.active = pressed;
        if (pressed) sfx.plateOn();
        else sfx.plateOff();
      }
      plateMap[plate.id] = plate.active;
    }

    let maxSealProgress = 0;

    // Helper for evaluating mechanisms with optional latch & charge timer
    const evalMechanism = (mech) => {
      if (mech.latched) return true;
      const req = mech.requirePlates || [];
      const met =
        mech.mode === 'all'
          ? req.every((id) => plateMap[id])
          : req.some((id) => plateMap[id]);

      if (!mech.latch) {
        return met;
      }

      const neededTime = mech.chargeSeconds || 0;
      if (met) {
        mech.chargeTimer += dt;
        if (neededTime > 0) {
          maxSealProgress = Math.max(maxSealProgress, Math.min(1, mech.chargeTimer / neededTime));
        }
        if (mech.chargeTimer >= neededTime) {
          mech.latched = true;
          sfx.sealUnlocked();
          this.showToast('⚡ İkili Mühür Kalıcı Olarak Açıldı!');
          this._spawnRingBurst(mech.cx ?? mech.x, mech.cz ?? mech.z, 0xfacc15);
          return true;
        }
      } else {
        mech.chargeTimer = Math.max(0, mech.chargeTimer - dt * 2);
      }
      return false;
    };

    // 2. Bridges
    for (const br of this.bridges) {
      br.active = evalMechanism(br);
    }

    // 3. Gates
    for (const g of this.gates) {
      g.open = evalMechanism(g);
    }

    // 4. Lasers
    for (const l of this.lasers) {
      const req = l.disableByPlates || [];
      const disabled =
        l.mode === 'all'
          ? req.every((id) => plateMap[id])
          : req.some((id) => plateMap[id]);
      l.active = !disabled;
    }

    // 5. Hazards: Laser zap or falling off deactivated bridge
    for (const key of ['p1', 'p2']) {
      const pl = this.players[key];
      const { col, row } = this.worldToGrid(pl.x, pl.z);

      // Check chasm without active bridge
      const ch = this.tileAt(col, row);
      if (ch === '~' || ch === ' ') {
        const safe = this.bridges.some(
          (b) => b.active && b.tiles.some(([bc, br]) => bc === col && br === row)
        );
        if (!safe) {
          this._respawnPlayer(pl, 'Köprü kapandı!');
          continue;
        }
      }

      // Check active laser hit
      for (const l of this.lasers) {
        if (!l.active) continue;
        if (Math.abs(pl.x - l.x) < 0.78 && Math.abs(pl.z - l.z) < 0.78) {
          this._respawnPlayer(pl, 'Lazer bariyerine çarptın!');
          break;
        }
      }
    }

    // Check if any cube is on a deactivated bridge -> respawn cube
    for (const cube of this.cubes) {
      const { col, row } = this.worldToGrid(cube.x, cube.z);
      const ch = this.tileAt(col, row);
      if (ch === '~' || ch === ' ') {
        const safe = this.bridges.some(
          (b) => b.active && b.tiles.some(([bc, br]) => bc === col && br === row)
        );
        if (!safe) {
          cube.x = cube.spawnX;
          cube.z = cube.spawnZ;
          this._spawnRingBurst(cube.x, cube.z, 0xfacc15);
        }
      }
    }

    // 6. Exit Portal Unlock & Victory Detection
    const ex = this.exitState;
    if (ex) {
      if (ex.requireLatchedId) {
        const latchedBr = this.bridges.find((b) => b.id === ex.requireLatchedId && b.latched);
        const latchedGate = this.gates.find((g) => g.id === ex.requireLatchedId && g.latched);
        ex.unlocked = Boolean(latchedBr || latchedGate);
      } else if (ex.requirePlateActive) {
        ex.unlocked = Boolean(plateMap[ex.requirePlateActive]);
      } else if (ex.requireSealPlates) {
        if (ex.sealLatched) {
          ex.unlocked = true;
        } else {
          const bothOn = ex.requireSealPlates.every((id) => plateMap[id]);
          const dur = ex.sealChargeSeconds || 1.1;
          if (bothOn) {
            ex.sealTimer += dt;
            maxSealProgress = Math.max(maxSealProgress, Math.min(1, ex.sealTimer / dur));
            if (ex.sealTimer >= dur) {
              ex.sealLatched = true;
              ex.unlocked = true;
              sfx.sealUnlocked();
              this.showToast('⚡ Çıkış Geçidi Aktif! Birlikte portallara girin.');
              this._spawnRingBurst(ex.pad1.x, ex.pad1.z, 0x22d3ee);
              this._spawnRingBurst(ex.pad2.x, ex.pad2.z, 0xfb923c);
            }
          } else {
            ex.sealTimer = Math.max(0, ex.sealTimer - dt * 2);
          }
        }
      } else {
        ex.unlocked = true;
      }

      if (ex.unlocked && !this.levelCompleteOpen && this.inGame) {
        const p1AtPad1 = Math.hypot(this.players.p1.x - ex.pad1.x, this.players.p1.z - ex.pad1.z) < 0.85;
        const p2AtPad2 = Math.hypot(this.players.p2.x - ex.pad2.x, this.players.p2.z - ex.pad2.z) < 0.85;
        // Also allow swapped pads so players never wonder which pad to stand on
        const p1AtPad2 = Math.hypot(this.players.p1.x - ex.pad2.x, this.players.p1.z - ex.pad2.z) < 0.85;
        const p2AtPad1 = Math.hypot(this.players.p2.x - ex.pad1.x, this.players.p2.z - ex.pad1.z) < 0.85;

        if ((p1AtPad1 && p2AtPad2) || (p1AtPad2 && p2AtPad1)) {
          this._triggerLevelWin();
          this.net.send({ type: 'level_win', levelIndex: this.levelIndex });
        }
      }
    }

    this.sealChargeProgress = maxSealProgress;
  }

  _respawnPlayer(player, reasonText) {
    sfx.zap();
    this._spawnRingBurst(player.x, player.z, 0xf43f5e);
    this._setPlayerPos(player, player.spawnX, player.spawnZ, false);
    this._spawnRingBurst(player.x, player.z, player.color);
    this.showToast(`⚠️ ${reasonText}`);

    if (player.id === 'p2' && this.net.isAuthoritative()) {
      this.net.send({ type: 'teleport_p2', x: player.spawnX, z: player.spawnZ, reason: reasonText });
    }
  }

  _triggerLevelWin() {
    if (this.levelCompleteOpen) return;
    this.levelCompleteOpen = true;
    sfx.levelWin();

    const isLast = this.levelIndex === LEVELS.length - 1;
    document.getElementById('victory-icon').textContent = isLast ? '🏆' : '✨';
    document.getElementById('victory-title').textContent = isLast
      ? 'Tüm Tapınak Geçildi!'
      : `Bölüm ${this.levelIndex + 1} Tamamlandı!`;
    document.getElementById('victory-desc').textContent = isLast
      ? 'Tebrikler! 4 bölümün tamamını kusursuz işbirliğiyle çözdünüz.'
      : 'Harika takım çalışması! Sıradaki tapınak odası hazır.';
    document.getElementById('btn-victory-next').textContent = isLast
      ? '1. Bölümden Tekrar Oyna ↻'
      : 'Sonraki Bölüme Geç →';

    document.getElementById('victory-overlay').classList.add('active');
  }

  // =========================================================================
  // VISUAL UPDATES & EFFECTS
  // =========================================================================
  _spawnRingBurst(x, z, colorHex, isPing = false) {
    const geo = new THREE.RingGeometry(0.25, isPing ? 0.42 : 0.35, 28);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.14, z);
    this.fxGroup.add(mesh);

    let beacon = null;
    if (isPing) {
      beacon = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.55, 12),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 })
      );
      beacon.rotation.x = Math.PI;
      beacon.position.set(x, 1.35, z);
      this.fxGroup.add(beacon);
    }

    this.pings.push({ mesh, mat, beacon, age: 0, maxAge: isPing ? 1.8 : 0.65, isPing });
  }

  sendPingAt(x, z, roleId) {
    const color = roleId === 'p2' ? 0xfb923c : 0x22d3ee;
    sfx.ping(roleId !== 'p2');
    this._spawnRingBurst(x, z, color, true);
    this.net.send({ type: 'ping', x, z, roleId });
  }

  triggerEmote(roleId, text) {
    const pl = this.players[roleId === 'p2' ? 'p2' : 'p1'];
    pl.bubbleEl.textContent = text;
    pl.bubbleEl.classList.remove('hidden');
    sfx.ping(roleId !== 'p2');
    if (pl.bubbleTimer) clearTimeout(pl.bubbleTimer);
    pl.bubbleTimer = setTimeout(() => {
      pl.bubbleEl.classList.add('hidden');
    }, 2800);
  }

  _updateVisuals(dt, elapsed) {
    // Seal progress bar
    const sealWrap = document.getElementById('seal-progress-wrap');
    if (this.sealChargeProgress > 0.02 && this.sealChargeProgress < 1) {
      sealWrap.classList.remove('hidden');
      document.getElementById('seal-bar-fill').style.width = `${Math.round(this.sealChargeProgress * 100)}%`;
    } else {
      sealWrap.classList.add('hidden');
    }

    // Animate players
    for (const key of ['p1', 'p2']) {
      const p = this.players[key];
      p.mesh.position.x = THREE.MathUtils.lerp(p.mesh.position.x, p.x, Math.min(1, dt * 22));
      p.mesh.position.z = THREE.MathUtils.lerp(p.mesh.position.z, p.z, Math.min(1, dt * 22));

      // Smooth angle wrap
      let diff = p.angle - p.mesh.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.mesh.rotation.y += diff * Math.min(1, dt * 14);

      p.ring.position.y = 0.14 + Math.sin(elapsed * 4 + (key === 'p1' ? 0 : 2)) * 0.04;
    }

    // Animate cubes
    for (const c of this.cubes) {
      c.mesh.position.x = THREE.MathUtils.lerp(c.mesh.position.x, c.x, Math.min(1, dt * 22));
      c.mesh.position.z = THREE.MathUtils.lerp(c.mesh.position.z, c.z, Math.min(1, dt * 22));
      c.core.rotation.y = elapsed * 1.4;
    }

    // Animate plates & conduits
    const plateActiveLookup = {};
    for (const p of this.plates) {
      plateActiveLookup[p.id] = p.active;
      const targetY = p.active ? 0.02 : 0.07;
      p.padMesh.position.y = THREE.MathUtils.lerp(p.padMesh.position.y, targetY, Math.min(1, dt * 15));
      p.padMat.emissiveIntensity = p.active ? 1.1 : 0.3;
    }

    for (const cond of this.conduits) {
      const on = plateActiveLookup[cond.plateId];
      cond.mat.opacity = THREE.MathUtils.lerp(cond.mat.opacity, on ? 0.95 : 0.22, Math.min(1, dt * 10));
    }

    // Animate bridges
    for (const br of this.bridges) {
      for (const slab of br.tileMeshes) {
        if (br.active) {
          slab.visible = true;
          slab.scale.x = THREE.MathUtils.lerp(slab.scale.x, 1, Math.min(1, dt * 12));
          slab.scale.z = THREE.MathUtils.lerp(slab.scale.z, 1, Math.min(1, dt * 12));
        } else {
          slab.scale.x = THREE.MathUtils.lerp(slab.scale.x, 0.01, Math.min(1, dt * 12));
          slab.scale.z = THREE.MathUtils.lerp(slab.scale.z, 0.01, Math.min(1, dt * 12));
          if (slab.scale.x < 0.06) slab.visible = false;
        }
      }
    }

    // Animate gates
    for (const g of this.gates) {
      const targetY = g.open ? -1.42 : 0;
      g.group.position.y = THREE.MathUtils.lerp(g.group.position.y, targetY, Math.min(1, dt * 10));
    }

    // Animate lasers
    for (const l of this.lasers) {
      l.beamsGroup.visible = l.active;
      if (l.active) {
        const s = 1 + Math.sin(elapsed * 22) * 0.14;
        l.beamsGroup.scale.set(1, s, s);
      }
    }

    // Animate phase barriers
    for (const pb of this.phaseBarriers) {
      pb.fieldMat.opacity = 0.28 + Math.sin(elapsed * 3.5) * 0.08;
    }

    // Animate exit portals
    if (this.exitState) {
      const ex = this.exitState;
      const targetOpacity = ex.unlocked ? 0.34 : 0.0;
      for (const pad of [ex.pad1, ex.pad2]) {
        pad.outerRing.rotation.z = elapsed * (ex.unlocked ? 2.4 : 0.4);
        pad.pillarMat.opacity = THREE.MathUtils.lerp(pad.pillarMat.opacity, targetOpacity, Math.min(1, dt * 6));
      }
    }

    // Animate Pings & Burst FX
    for (let i = this.pings.length - 1; i >= 0; i--) {
      const fx = this.pings[i];
      fx.age += dt;
      const t = fx.age / fx.maxAge;
      if (t >= 1) {
        this.fxGroup.remove(fx.mesh);
        if (fx.beacon) this.fxGroup.remove(fx.beacon);
        this.pings.splice(i, 1);
        continue;
      }
      const scale = 1 + t * (fx.isPing ? 3.8 : 2.6);
      fx.mesh.scale.set(scale, scale, 1);
      fx.mat.opacity = (1 - t) * 0.9;
      if (fx.beacon) {
        fx.beacon.position.y = 1.15 + Math.sin(elapsed * 10) * 0.2;
        fx.beacon.material.opacity = 1 - t * 0.8;
      }
    }

    // Dynamic Top-Down Co-op Camera tracking midpoint & player separation
    const p1 = this.players.p1.mesh.position;
    const p2 = this.players.p2.mesh.position;
    const midX = (p1.x + p2.x) * 0.5;
    const midZ = (p1.z + p2.z) * 0.5;
    const sep = Math.hypot(p1.x - p2.x, p1.z - p2.z);

    if (!this.inGame) {
      // Gentle scenic orbit while in Lobby menu
      const orbitR = 23;
      this.camera.position.set(
        Math.sin(elapsed * 0.18) * 8,
        22,
        Math.cos(elapsed * 0.18) * 4 + orbitR * 0.62
      );
      this.camera.lookAt(0, 0, 0);
    } else {
      const zoomExtra = Math.max(0, sep - 9) * 0.65;
      const camHeight = 20.5 + zoomExtra;
      const camOffsetZ = 12.2 + zoomExtra * 0.55;

      this.cameraTarget.x = THREE.MathUtils.lerp(this.cameraTarget.x, midX * 0.55, Math.min(1, dt * 5));
      this.cameraTarget.z = THREE.MathUtils.lerp(this.cameraTarget.z, midZ * 0.55, Math.min(1, dt * 5));

      this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, this.cameraTarget.x, Math.min(1, dt * 5));
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, camHeight, Math.min(1, dt * 4));
      this.camera.position.z = THREE.MathUtils.lerp(
        this.camera.position.z,
        this.cameraTarget.z + camOffsetZ,
        Math.min(1, dt * 5)
      );
      this.camera.lookAt(this.cameraTarget.x, 0, this.cameraTarget.z);
    }

    // Project 2D Floating Labels & Speech Bubbles
    this._updateWorldLabels();
  }

  _updateWorldLabels() {
    for (const key of ['p1', 'p2']) {
      const p = this.players[key];
      if (!this.inGame) {
        p.tagEl.style.display = 'none';
        continue;
      }
      p.tagEl.style.display = 'block';

      const worldPos = new THREE.Vector3(p.mesh.position.x, 1.72, p.mesh.position.z);
      worldPos.project(this.camera);

      const sx = (worldPos.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-worldPos.y * 0.5 + 0.5) * window.innerHeight;

      p.tagEl.style.left = `${sx}px`;
      p.tagEl.style.top = `${sy}px`;
      p.bubbleEl.style.left = `${sx}px`;
      p.bubbleEl.style.top = `${sy - 10}px`;
    }
  }

  // =========================================================================
  // GAME LOOP & NETWORK SYNC
  // =========================================================================
  _readWASD() {
    let x = 0;
    let z = 0;
    if (this.keys['KeyW']) z -= 1;
    if (this.keys['KeyS']) z += 1;
    if (this.keys['KeyA']) x -= 1;
    if (this.keys['KeyD']) x += 1;
    return { x, z };
  }

  _readArrows() {
    let x = 0;
    let z = 0;
    if (this.keys['ArrowUp']) z -= 1;
    if (this.keys['ArrowDown']) z += 1;
    if (this.keys['ArrowLeft']) x -= 1;
    if (this.keys['ArrowRight']) x += 1;
    return { x, z };
  }

  _readSinglePlayerCombined() {
    const w = this._readWASD();
    const a = this._readArrows();
    return {
      x: Math.max(-1, Math.min(1, w.x + a.x)),
      z: Math.max(-1, Math.min(1, w.z + a.z))
    };
  }

  animate() {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();

    if (this.inGame && !this.levelCompleteOpen) {
      if (this.net.role === 'both') {
        // Single-Keyboard 2-Player Local Mode: WASD -> P1, Arrow Keys -> P2 (plus Tab solo toggle)
        const wasd = this._readWASD();
        const arrows = this._readArrows();
        if (this.soloActiveControl === 'p2' && arrows.x === 0 && arrows.z === 0) {
          this._movePlayerWithPhysics(this.players.p2, wasd.x, wasd.z, dt, true);
        } else {
          this._movePlayerWithPhysics(this.players.p1, wasd.x, wasd.z, dt, true);
          this._movePlayerWithPhysics(this.players.p2, arrows.x, arrows.z, dt, true);
        }
        this._evaluateWorldLogic(dt);
      } else if (this.net.role === 'p1') {
        // Host: simulate P1 locally, apply P2 synced position & push force, evaluate world
        const inp1 = this._readSinglePlayerCombined();
        this._movePlayerWithPhysics(this.players.p1, inp1.x, inp1.z, dt, true);
        this._movePlayerWithPhysics(
          this.players.p2,
          this.remoteP2Input.x,
          this.remoteP2Input.z,
          dt,
          true
        );
        this._evaluateWorldLogic(dt);

        // Broadcast world snapshot at 30Hz
        this.syncAccumulator += dt;
        if (this.syncAccumulator >= 0.033) {
          this.syncAccumulator = 0;
          this._broadcastWorldSnapshot();
        }
      } else if (this.net.role === 'p2') {
        // Client: move P2 locally with client-side cube push prediction + Host reconciliation
        const inp2 = this._readSinglePlayerCombined();
        this._movePlayerWithPhysics(this.players.p2, inp2.x, inp2.z, dt, true);

        // Interpolate P1 & Cubes from Host snapshots
        this.players.p1.x = THREE.MathUtils.lerp(this.players.p1.x, this.players.p1.targetX, Math.min(1, dt * 18));
        this.players.p1.z = THREE.MathUtils.lerp(this.players.p1.z, this.players.p1.targetZ, Math.min(1, dt * 18));
        for (const c of this.cubes) {
          c.x = THREE.MathUtils.lerp(c.x, c.targetX, Math.min(1, dt * 18));
          c.z = THREE.MathUtils.lerp(c.z, c.targetZ, Math.min(1, dt * 18));
        }

        this.syncAccumulator += dt;
        if (this.syncAccumulator >= 0.033) {
          this.syncAccumulator = 0;
          this.net.send({
            type: 'p2_update',
            x: this.players.p2.x,
            z: this.players.p2.z,
            angle: this.players.p2.angle,
            ix: inp2.x,
            iz: inp2.z
          });
        }
      }
    }

    this._fpsFrames += 1;
    this._fpsTimer += dt;
    if (this._fpsTimer >= 0.5) {
      const fps = Math.round(this._fpsFrames / this._fpsTimer);
      const fpsEl = document.getElementById('fps-value');
      if (fpsEl) fpsEl.textContent = `${fps} FPS`;
      this._fpsFrames = 0;
      this._fpsTimer = 0;
    }

    this._updateVisuals(dt, elapsed);
    this.renderer.render(this.scene, this.camera);
  }

  _updatePingBadge(ms) {
    const pingEl = document.getElementById('ping-value');
    const barsEl = document.getElementById('signal-bars');
    if (!pingEl || !barsEl) return;

    if (ms === null) {
      pingEl.textContent = '-- ms';
      pingEl.style.color = '#94a3b8';
      barsEl.className = 'signal-bars bad';
      return;
    }

    pingEl.textContent = `${ms} ms`;
    if (ms <= 60) {
      pingEl.style.color = '#34d399';
      barsEl.className = 'signal-bars good';
    } else if (ms <= 130) {
      pingEl.style.color = '#facc15';
      barsEl.className = 'signal-bars fair';
    } else if (ms <= 220) {
      pingEl.style.color = '#fb923c';
      barsEl.className = 'signal-bars poor';
    } else {
      pingEl.style.color = '#ef4444';
      barsEl.className = 'signal-bars bad';
    }
  }

  _broadcastWorldSnapshot() {
    this.net.send({
      type: 'world_state',
      lvl: this.levelIndex,
      p1: { x: this.players.p1.x, z: this.players.p1.z, a: this.players.p1.angle },
      cubes: this.cubes.map((c) => ({ x: c.x, z: c.z })),
      plates: this.plates.map((p) => p.active),
      bridges: this.bridges.map((b) => ({ a: b.active, l: b.latched })),
      gates: this.gates.map((g) => ({ o: g.open, l: g.latched })),
      lasers: this.lasers.map((l) => l.active),
      seal: this.sealChargeProgress,
      exitUnlocked: this.exitState ? this.exitState.unlocked : false
    });
  }

  // =========================================================================
  // NETWORK CALLBACKS & UI BINDING
  // =========================================================================
  _bindNetworking() {
    this.net.onStatus = (txt) => {
      document.getElementById('host-status-text').textContent = txt;
      document.getElementById('join-status-text').textContent = txt;
    };

    this.net.onConnected = () => {
      this._enterGameSession();
      if (this.net.isAuthoritative()) {
        this.loadLevel(0, true);
        this.net.send({ type: 'load_level', levelIndex: 0 });
      }
    };

    this.net.onDisconnected = () => {
      this.showToast('⚠️ Diğer oyuncunun bağlantısı koptu.');
      const badge = document.getElementById('net-badge');
      badge.textContent = '🔴 Bağlantı Koptu';
      badge.style.color = '#f87171';
      this._updatePingBadge(null);
    };

    this.net.onPing = (ms) => {
      this._updatePingBadge(ms);
    };

    this.net.onMessage = (msg) => {
      if (!msg || !msg.type) return;

      if (msg.type === 'p2_update' && this.net.role === 'p1') {
        // Reconcile P2 position smoothly while letting Host apply P2's cube-push forces
        const dist = Math.hypot(msg.x - this.players.p2.x, msg.z - this.players.p2.z);
        if (dist > 0.08) {
          this.players.p2.x = THREE.MathUtils.lerp(this.players.p2.x, msg.x, 0.55);
          this.players.p2.z = THREE.MathUtils.lerp(this.players.p2.z, msg.z, 0.55);
        }
        this.players.p2.angle = msg.angle;
        this.remoteP2Input.x = msg.ix || 0;
        this.remoteP2Input.z = msg.iz || 0;
      } else if (msg.type === 'world_state' && this.net.role === 'p2') {
        if (typeof msg.lvl === 'number' && msg.lvl !== this.levelIndex) {
          this.loadLevel(msg.lvl, true);
          return;
        }
        this.players.p1.targetX = msg.p1.x;
        this.players.p1.targetZ = msg.p1.z;
        this.players.p1.angle = msg.p1.a;

        msg.cubes.forEach((cData, idx) => {
          if (this.cubes[idx]) {
            this.cubes[idx].targetX = cData.x;
            this.cubes[idx].targetZ = cData.z;
          }
        });

        msg.plates.forEach((act, idx) => {
          if (this.plates[idx] && this.plates[idx].active !== act) {
            this.plates[idx].active = act;
            if (act) sfx.plateOn();
            else sfx.plateOff();
          }
        });

        msg.bridges.forEach((bData, idx) => {
          if (this.bridges[idx]) {
            if (!this.bridges[idx].latched && bData.l) sfx.sealUnlocked();
            this.bridges[idx].active = bData.a;
            this.bridges[idx].latched = bData.l;
          }
        });

        msg.gates.forEach((gData, idx) => {
          if (this.gates[idx]) {
            if (!this.gates[idx].latched && gData.l) sfx.sealUnlocked();
            this.gates[idx].open = gData.o;
            this.gates[idx].latched = gData.l;
          }
        });

        msg.lasers.forEach((act, idx) => {
          if (this.lasers[idx]) this.lasers[idx].active = act;
        });

        this.sealChargeProgress = msg.seal || 0;
        if (this.exitState) {
          if (!this.exitState.unlocked && msg.exitUnlocked) sfx.sealUnlocked();
          this.exitState.unlocked = msg.exitUnlocked;
        }
      } else if (msg.type === 'teleport_p2' && this.net.role === 'p2') {
        sfx.zap();
        this._setPlayerPos(this.players.p2, msg.x, msg.z, false);
        this._spawnRingBurst(msg.x, msg.z, 0xfb923c);
        if (msg.reason) this.showToast(`⚠️ ${msg.reason}`);
      } else if (msg.type === 'load_level') {
        this.loadLevel(msg.levelIndex, true);
      } else if (msg.type === 'request_reset' && this.net.isAuthoritative()) {
        this.loadLevel(this.levelIndex, true);
        this.net.send({ type: 'load_level', levelIndex: this.levelIndex });
      } else if (msg.type === 'request_level' && this.net.isAuthoritative()) {
        this.loadLevel(msg.levelIndex, true);
        this.net.send({ type: 'load_level', levelIndex: this.levelIndex });
      } else if (msg.type === 'level_win') {
        this._triggerLevelWin();
      } else if (msg.type === 'ping') {
        const col = msg.roleId === 'p2' ? 0xfb923c : 0x22d3ee;
        sfx.ping(msg.roleId !== 'p2');
        this._spawnRingBurst(msg.x, msg.z, col, true);
      } else if (msg.type === 'emote') {
        this.triggerEmote(msg.roleId, msg.text);
      }
    };
  }

  _enterGameSession() {
    this.inGame = true;
    document.getElementById('lobby-overlay').classList.remove('active');
    document.getElementById('hud').classList.remove('hidden');

    const netBadge = document.getElementById('net-badge');
    const roleInd = document.getElementById('role-indicator');
    const helpEl = document.getElementById('controls-help-text');
    netBadge.style.color = '#34d399';

    if (this.net.role === 'both') {
      netBadge.textContent = '⌨️ Yerel 2 Kişi';
      this._updatePingBadge(0);
      roleInd.className = 'role-badge dual';
      roleInd.textContent = 'Mavi + Turuncu';
      helpEl.innerHTML =
        '<span><kbd>WASD</kbd> Mavi</span><span><kbd>Oklar</kbd> Turuncu</span><span><kbd>Tab</kbd> Aktif Karakteri Değiştir</span><span><kbd>Sol Tık</kbd> İşaret</span>';
    } else if (this.net.role === 'p1') {
      netBadge.textContent = this.net.mode.startsWith('tab') ? '🟢 2-Sekme P2P' : `🟢 Oda: ${this.net.roomCode}`;
      this._updatePingBadge(this.net.pingMs);
      roleInd.className = 'role-badge cyan';
      roleInd.textContent = 'Sen: Mavi (P1)';
      helpEl.innerHTML =
        '<span><kbd>WASD</kbd> / <kbd>Oklar</kbd> Hareket</span><span><kbd>Sol Tık</kbd> / <kbd>Q</kbd> İşaret Ver</span><span><kbd>R</kbd> Sıfırla</span>';
    } else {
      netBadge.textContent = this.net.mode.startsWith('tab') ? '🟢 2-Sekme P2P' : `🟢 Oda: ${this.net.roomCode}`;
      this._updatePingBadge(this.net.pingMs);
      roleInd.className = 'role-badge orange';
      roleInd.textContent = 'Sen: Turuncu (P2)';
      helpEl.innerHTML =
        '<span><kbd>WASD</kbd> / <kbd>Oklar</kbd> Hareket</span><span><kbd>Sol Tık</kbd> / <kbd>Q</kbd> İşaret Ver</span><span><kbd>R</kbd> Sıfırla</span>';
    }
  }

  _bindInputs() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') {
        if (e.key === 'Enter') {
          document.getElementById('btn-connect-room').click();
        }
        return;
      }

      this.keys[e.code] = true;
      if (!this.inGame) return;

      if (e.code === 'KeyR') {
        this.requestLevelReset();
      } else if (e.code === 'KeyQ') {
        const myId = this.net.role === 'p2' ? 'p2' : this.soloActiveControl;
        const me = this.players[myId];
        this.sendPingAt(me.x, me.z, myId);
      } else if (e.code === 'Tab' && this.net.role === 'both') {
        e.preventDefault();
        this.soloActiveControl = this.soloActiveControl === 'p1' ? 'p2' : 'p1';
        const name = this.soloActiveControl === 'p1' ? 'Mavi (P1)' : 'Turuncu (P2)';
        this.showToast(`🔄 WASD Kontrolü: ${name}`);
      } else if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
        const idx = Number(e.code.replace('Digit', '')) - 1;
        const btns = document.querySelectorAll('.emote-btn');
        if (btns[idx]) btns[idx].click();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    window.addEventListener('blur', () => {
      this.keys = {};
    });

    // Click on 3D floor to send a Co-op Ping Marker!
    this.renderer.domElement.addEventListener('pointerdown', (e) => {
      if (!this.inGame || this.levelCompleteOpen) return;
      sfx.init();

      const mouse = new THREE.Vector2(
        (e.clientX / window.innerWidth) * 2 - 1,
        -(e.clientY / window.innerHeight) * 2 + 1
      );
      this.raycaster.setFromCamera(mouse, this.camera);
      const hit = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
        const roleId = this.net.role === 'p2' ? 'p2' : 'p1';
        this.sendPingAt(hit.x, hit.z, roleId);
      }
    });
  }

  requestLevelReset() {
    if (this.net.isAuthoritative()) {
      this.loadLevel(this.levelIndex, true);
      this.net.send({ type: 'load_level', levelIndex: this.levelIndex });
    } else {
      this.net.send({ type: 'request_reset' });
    }
  }

  requestChangeLevel(nextIndex) {
    const wrapped = ((nextIndex % LEVELS.length) + LEVELS.length) % LEVELS.length;
    if (this.net.isAuthoritative()) {
      this.loadLevel(wrapped, true);
      this.net.send({ type: 'load_level', levelIndex: wrapped });
    } else {
      this.net.send({ type: 'request_level', levelIndex: wrapped });
    }
  }

  _bindUI() {
    const mainView = document.getElementById('lobby-main-view');
    const hostView = document.getElementById('lobby-host-view');
    const joinView = document.getElementById('lobby-join-view');

    const showLobbyPanel = (panel) => {
      mainView.classList.add('hidden');
      hostView.classList.add('hidden');
      joinView.classList.add('hidden');
      panel.classList.remove('hidden');
    };

    document.getElementById('btn-create-room').addEventListener('click', () => {
      sfx.init();
      showLobbyPanel(hostView);
      const code = this.net.hostOnlineRoom();
      document.getElementById('host-room-code').textContent = code;
    });

    document.getElementById('btn-show-join').addEventListener('click', () => {
      sfx.init();
      showLobbyPanel(joinView);
      document.getElementById('join-code-input').focus();
    });

    document.getElementById('btn-host-back').addEventListener('click', () => {
      this.net.cleanup();
      showLobbyPanel(mainView);
    });

    document.getElementById('btn-join-back').addEventListener('click', () => {
      this.net.cleanup();
      showLobbyPanel(mainView);
    });

    document.getElementById('btn-copy-code').addEventListener('click', () => {
      navigator.clipboard?.writeText(this.net.roomCode);
      document.getElementById('host-status-text').textContent = '✅ Oda kodu panoya kopyalandı!';
    });

    document.getElementById('btn-copy-link').addEventListener('click', () => {
      const url = `${window.location.origin}${window.location.pathname}?room=${this.net.roomCode}`;
      navigator.clipboard?.writeText(url);
      document.getElementById('host-status-text').textContent = '🔗 Davet linki kopyalandı! Arkadaşına gönder.';
    });

    document.getElementById('btn-open-second-tab').addEventListener('click', () => {
      const url = `${window.location.origin}${window.location.pathname}?room=${this.net.roomCode}`;
      window.open(url, '_blank');
    });

    document.getElementById('btn-connect-room').addEventListener('click', () => {
      sfx.init();
      const code = document.getElementById('join-code-input').value;
      this.net.joinOnlineRoom(code);
    });

    document.getElementById('btn-dual-tab').addEventListener('click', () => {
      sfx.init();
      const code = this.net.startTabRoom();
      const url = `${window.location.origin}${window.location.pathname}?tabroom=${code}`;
      window.open(url, '_blank');
      showLobbyPanel(hostView);
      document.getElementById('host-room-code').textContent = code;
      document.getElementById('host-status-text').textContent =
        '🪟 2. Oyuncu yan sekmede açıldı! Bağlantı otomatik kuruluyor...';
    });

    document.getElementById('btn-local-coop').addEventListener('click', () => {
      sfx.init();
      this.net.startLocalDual();
    });

    // HUD buttons
    document.getElementById('btn-reset-level').addEventListener('click', () => this.requestLevelReset());
    document.getElementById('btn-prev-level').addEventListener('click', () =>
      this.requestChangeLevel(this.levelIndex - 1)
    );
    document.getElementById('btn-next-level').addEventListener('click', () =>
      this.requestChangeLevel(this.levelIndex + 1)
    );

    document.getElementById('btn-toggle-sound').addEventListener('click', (e) => {
      const on = sfx.toggle();
      e.currentTarget.textContent = on ? '🔊' : '🔇';
    });

    document.getElementById('btn-leave-game').addEventListener('click', () => {
      this.net.cleanup();
      this.inGame = false;
      this.soloActiveControl = 'p1';
      document.getElementById('hud').classList.add('hidden');
      document.getElementById('victory-overlay').classList.remove('active');
      document.getElementById('lobby-overlay').classList.add('active');
      showLobbyPanel(mainView);
    });

    document.getElementById('btn-victory-next').addEventListener('click', () => {
      const next = (this.levelIndex + 1) % LEVELS.length;
      this.requestChangeLevel(next);
    });

    document.querySelectorAll('.emote-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const text = btn.getAttribute('data-emote');
        const myRole = this.net.role === 'p2' ? 'p2' : this.soloActiveControl;
        this.triggerEmote(myRole, text);
        this.net.send({ type: 'emote', roleId: myRole, text });
      });
    });
  }

  _checkUrlAutoJoin() {
    const params = new URLSearchParams(window.location.search);
    const tabRoom = params.get('tabroom');
    const onlineRoom = params.get('room');

    if (tabRoom) {
      this.net.startTabRoom(tabRoom);
    } else if (onlineRoom) {
      document.getElementById('lobby-main-view').classList.add('hidden');
      document.getElementById('lobby-join-view').classList.remove('hidden');
      document.getElementById('join-code-input').value = onlineRoom.toUpperCase();
      setTimeout(() => this.net.joinOnlineRoom(onlineRoom), 250);
    }
  }

  showToast(message) {
    const el = document.getElementById('game-toast');
    el.textContent = message;
    el.classList.remove('hidden');
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, 3000);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__coopGame = new CoopPuzzleGame();
});
