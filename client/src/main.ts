import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { NEED_KINDS, dayOf } from "@ai-civ/shared";
import { DeterministicDecisionProvider } from "@ai-civ/ai";
import { SimulationEngine } from "@ai-civ/simulation";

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

engine.spawnResourceNode({
  name: "Berry Grove",
  position: { x: 6, y: 0, z: -4 },
  amountRemaining: 200,
});
engine.spawnResourceNode({
  name: "Old Orchard",
  position: { x: -12, y: 0, z: 9 },
  amountRemaining: 160,
});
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

scene.add(new THREE.HemisphereLight(0xbfd6e8, 0x2a2f36, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(30, 50, 20);
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(48, 64),
  new THREE.MeshStandardMaterial({ color: 0x39503a }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const npcMeshes = new Map<string, THREE.Mesh>();
const npcGeometry = new THREE.CapsuleGeometry(0.5, 0.9, 4, 12);
const npcMaterial = new THREE.MeshStandardMaterial({ color: 0xd9b26a });

function syncMeshes(): void {
  const world = engine.getWorldState();
  for (const entity of Object.values(world.entities)) {
    if (entity.kind !== "npc") continue;
    let mesh = npcMeshes.get(entity.id);
    if (!mesh) {
      mesh = new THREE.Mesh(npcGeometry, npcMaterial);
      scene.add(mesh);
      npcMeshes.set(entity.id, mesh);
    }
    mesh.position.set(entity.position.x, entity.position.y + 1, entity.position.z);
  }
}

// --- HUD --------------------------------------------------------------------

const hud = document.getElementById("hud") as HTMLDivElement;

function updateHud(): void {
  const world = engine.getWorldState();
  const npcs = Object.values(world.entities).filter((e) => e.kind === "npc");
  const lastEvent = engine.getRecentEvents(1)[0];
  const day = dayOf(world.time.tick, world.time.ticksPerDay);

  const lines = [
    `<strong>${escapeHtml(world.name)}</strong> — Day ${day}, tick ${world.time.tick} · population ${npcs.length} · events ${world.totalEventsEmitted}`,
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
      const bar = barFor(n.needs[worst]);
      return `${escapeHtml(n.name)} · ${worst} ${bar} · ${goalText} · ${action}`;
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
updateHud();

renderer.setAnimationLoop(() => {
  syncMeshes();
  controls.update();
  renderer.render(scene, camera);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
