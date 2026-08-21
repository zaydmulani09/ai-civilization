import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { NEED_KINDS, dayOf, hourOfDay } from "@ai-civ/shared";
import { DeterministicDecisionProvider } from "@ai-civ/ai";
import { SimulationEngine, fillFraction } from "@ai-civ/simulation";

/**
 * The 3D client is a WINDOW into the simulation, nothing more.
 *
 * It creates an engine, advances it on an interval, and renders whatever
 * state the simulation reports. It owns no world state of its own —
 * if this file disappeared, civilization would lose its camera, not its people.
 */

const TICK_INTERVAL_MS = 250;

const engine = SimulationEngine.createWorld({
  name: "Aurelia",
  seed: 20260821,
  decisionProvider: new DeterministicDecisionProvider(),
});

engine.spawnLocation({ name: "Hearth Camp", position: { x: 0, y: 0, z: 2 }, amenities: ["rest"] });
engine.spawnResourceNode({ name: "Berry Grove", position: { x: 6, y: 0, z: -4 }, amountRemaining: 200 });
engine.spawnResourceNode({ name: "Old Orchard", position: { x: -12, y: 0, z: 9 }, amountRemaining: 160 });
engine.spawnNpc({ name: "Mira", position: { x: 4, y: 0, z: -2 }, ageYears: 24 });
engine.spawnNpc({ name: "Odo", position: { x: -6, y: 0, z: 3 }, ageYears: 31 });
engine.spawnNpc({ name: "Sef", position: { x: 1, y: 0, z: 7 }, ageYears: 19 });

// --- three.js scene ---------------------------------------------------------

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x101418);
scene.fog = new THREE.Fog(0x101418, 80, 220);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 500);
camera.position.set(28, 24, 34);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI / 2.1;

const hemiLight = new THREE.HemisphereLight(0xbfd6e8, 0x2a2f36, 0.9);
scene.add(hemiLight);
const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(30, 50, 20);
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(48, 64),
  new THREE.MeshStandardMaterial({ color: 0x39503a }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// Day palette vs night palette; lerped by how deep into night we are.
const DAY_BG = new THREE.Color(0x8fb4d4);
const NIGHT_BG = new THREE.Color(0x0a0e14);
const bg = new THREE.Color();

const npcMeshes = new Map<string, { mesh: THREE.Mesh; material: THREE.MeshStandardMaterial }>();
const npcGeometry = new THREE.CapsuleGeometry(0.5, 0.9, 4, 12);

const nodeMeshes = new Map<string, THREE.Mesh>();
const nodeGeometry = new THREE.ConeGeometry(1.1, 2.4, 7);

function syncMeshes(): void {
  const world = engine.getWorldState();

  for (const entity of Object.values(world.entities)) {
    if (entity.kind === "npc") {
      let entry = npcMeshes.get(entity.id);
      if (!entry) {
        const material = new THREE.MeshStandardMaterial({ color: 0xd9b26a });
        const mesh = new THREE.Mesh(npcGeometry, material);
        scene.add(mesh);
        entry = { mesh, material };
        npcMeshes.set(entity.id, entry);
      }
      const resting = entity.plan?.action === "idle" && entity.plan.purpose === "rest";
      // Resting NPCs sit down: squashed and bluish; awake NPCs stand warm.
      entry.mesh.scale.setScalar(1);
      if (resting) {
        entry.mesh.scale.y = 0.55;
        entry.material.color.setHex(0x7f9fc9);
      } else {
        entry.mesh.scale.y = 1;
        entry.material.color.setHex(0xd9b26a);
      }
      entry.mesh.position.set(
        entity.position.x,
        entity.position.y + (resting ? 0.75 : 1),
        entity.position.z,
      );
    }

    if (entity.kind === "resource-node") {
      let mesh = nodeMeshes.get(entity.id);
      if (!mesh) {
        mesh = new THREE.Mesh(nodeGeometry, new THREE.MeshStandardMaterial({ color: 0x5d8a4a }));
        scene.add(mesh);
        nodeMeshes.set(entity.id, mesh);
        mesh.position.set(entity.position.x, 1.2, entity.position.z);
      }
      // Height tracks how much of the resource remains.
      const fill = Math.max(0.12, fillFraction(entity));
      mesh.scale.y = fill;
    }
  }
}

/** Lerps scene lighting between day and night from simulated time only. */
function syncEnvironment(): void {
  const world = engine.getWorldState();
  const h = hourOfDay(Math.max(world.time.tick, 1), world.time.ticksPerDay) / world.time.ticksPerDay;
  // Darkness factor: 1 at midnight, 0 at noon, smooth ramps at dawn/dusk.
  const darkness = Math.max(0, Math.cos((h / 24) * Math.PI * 2 - Math.PI) * -1 + 0.35);
  const t = Math.min(1, Math.max(0, darkness));
  bg.copy(DAY_BG).lerp(NIGHT_BG, t);
  scene.background = bg;
  (scene.fog as THREE.Fog).color.copy(bg);
  sun.intensity = 1.1 * (1 - t) + 0.08;
  hemiLight.intensity = 0.9 * (1 - t) + 0.15;
}

// --- HUD --------------------------------------------------------------------

const hud = document.getElementById("hud") as HTMLDivElement;

function periodOf(tick: number): string {
  const hourFrac = hourOfDay(Math.max(tick, 1), 24) / 24;
  const hours = hourFrac * 24;
  if (hours < 6 || hours >= 22) return "night";
  if (hours < 11) return "morning";
  if (hours < 18) return "day";
  return "evening";
}

function updateHud(): void {
  const world = engine.getWorldState();
  const npcs = Object.values(world.entities).filter((e) => e.kind === "npc");
  const nodes = Object.values(world.entities).filter((e) => e.kind === "resource-node");
  const lastEvent = engine.getRecentEvents(1)[0];
  const day = dayOf(world.time.tick, world.time.ticksPerDay);
  const hour = hourOfDay(Math.max(world.time.tick, 1), world.time.ticksPerDay);

  const lines = [
    `<strong>${escapeHtml(world.name)}</strong> — Day ${day}, ${String(hour).padStart(2, "0")}:00 (${periodOf(world.time.tick)}) · population ${npcs.length} · events ${world.totalEventsEmitted}`,
    ...nodes.map((n) =>
      n.kind === "resource-node"
        ? `${escapeHtml(n.name)}: ${Math.round(n.amountRemaining)}/${n.capacity ?? "?"} ${n.resourceType}`
        : "",
    ),
    ...npcs.map((n) => {
      if (n.kind !== "npc") return "";
      const worst = NEED_KINDS.reduce((a, b) => (n.needs[b] > n.needs[a] ? b : a));
      const goal = [...n.goals].filter((g) => g.status === "active").sort((x, y) => y.priority - x.priority)[0];
      const goalText = goal
        ? `${goal.type === "explore" ? "explore" : `satisfy ${goal.target}`} (${Math.round(goal.priority * 100)}%)`
        : "—";
      const action = n.plan
        ? n.plan.action === "travel_to_entity"
          ? `traveling to ${n.plan.purpose}`
          : n.plan.action === "wander"
            ? `wandering${n.plan.purpose !== "none" ? ` (${n.plan.purpose})` : ""}`
            : `${n.plan.purpose === "rest" ? "resting" : "idling"}`
        : "deciding…";
      return `${escapeHtml(n.name)} · energy ${barFor(100 - n.needs.energy)} hunger ${barFor(n.needs.hunger)} · ${goalText} · ${action}`;
    }),
    lastEvent ? escapeHtml(lastEvent.description) : "",
  ];
  hud.innerHTML = lines.filter(Boolean).join("<br>");
}

function barFor(value: number): string {
  const filled = Math.round(Math.max(0, Math.min(100, value)) / 20);
  return `[${"=".repeat(filled)}${"&nbsp;".repeat(5 - filled)}]`;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

// --- loops ------------------------------------------------------------------

setInterval(() => {
  engine.advance(1);
}, TICK_INTERVAL_MS);

syncMeshes();
syncEnvironment();
updateHud();

renderer.setAnimationLoop(() => {
  syncMeshes();
  syncEnvironment();
  controls.update();
  renderer.render(scene, camera);
});

setInterval(updateHud, TICK_INTERVAL_MS * 2);

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
