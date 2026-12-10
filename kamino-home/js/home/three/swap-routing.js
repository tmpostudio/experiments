// Copied unchanged from the "kamino-line art animations" tool: src/illustrations/automation2.js
// ("03 — Final — Swap Routing", working copy of 9 Dec 2026). Mounted by record-three.js.
import * as THREE from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'

const MAX_CHAINS = 6
const SEGMENTS = 3 // first strike + two onward traces: three linked assets
const IMPACT_MAX = 12
const IMPACT_LIFE = 0.6
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

// Borrow on a sphere. Dots sit evenly on the surface (Fibonacci
// distribution), and the firing lines are chords — they shoot through the
// INSIDE of the sphere from surface point to surface point. A strike that
// lands holds on its dot, then traces onward to two more dots in turn —
// chaining multiple assets together for leverage — and once the full chain
// has held, it untraces front-to-back. Optional impact bursts where a
// chord lands. The sphere slowly rotates.
export function createAutomation2() {
  const params = [
    { key: 'lineWidth', label: 'Line weight', min: 0.5, max: 8, step: 0.1, value: 1.2, unit: 'px' },
    { key: 'count', label: 'Dots', min: 12, max: 240, step: 1, value: 240 },
    { key: 'radius', label: 'Sphere size', min: 0.5, max: 4, step: 0.01, value: 4 },
    { key: 'dotRadius', label: 'Dot size', min: 0, max: 0.4, step: 0.005, value: 0.04 },
    { key: 'firing', label: 'Firing rate', min: 0, max: 10, step: 0.1, value: 3.6, unit: '/s' },
    { key: 'chains', label: 'Max chains', min: 1, max: MAX_CHAINS, step: 1, value: 3 },
    { key: 'drawSpeed', label: 'Draw speed', min: 0.2, max: 5, step: 0.1, value: 5 },
    { key: 'hold', label: 'Hold', min: 0, max: 2, step: 0.05, value: 0.6, unit: 's' },
    { key: 'impact', label: 'Impact', type: 'toggle', labels: ['Off', 'On'], value: 1 },
    { key: 'rotation', label: 'Rotation', min: 0, max: 1, step: 0.01, value: 0.15 },
    { key: 'tilt', label: 'Tilt', min: -90, max: 90, step: 1, value: 0, unit: '°' },
  ]

  const state = Object.fromEntries(params.map((p) => [p.key, p.value]))

  const group = new THREE.Group()
  const cluster = new THREE.Group()
  group.add(cluster)

  const lineMaterial = new LineMaterial({ color: 0x000000, linewidth: state.lineWidth })
  const dotMaterial = new THREE.MeshBasicMaterial({ color: 0x000000 })
  const sphereGeometry = new THREE.SphereGeometry(1, 16, 8)

  // Even surface distribution: Fibonacci sphere
  function dotPosition(i, count) {
    const y = 1 - (2 * (i + 0.5)) / count
    const r = Math.sqrt(Math.max(0, 1 - y * y))
    const phi = i * GOLDEN_ANGLE
    return new THREE.Vector3(
      Math.cos(phi) * r * state.radius,
      y * state.radius,
      Math.sin(phi) * r * state.radius
    )
  }

  const dotsGroup = new THREE.Group()
  cluster.add(dotsGroup)

  const unitCircle = new LineGeometry()
  {
    const positions = []
    for (let i = 0; i <= 64; i++) {
      const t = (i / 64) * Math.PI * 2
      positions.push(Math.cos(t), Math.sin(t), 0)
    }
    unitCircle.setPositions(positions)
  }
  const impacts = []
  for (let i = 0; i < IMPACT_MAX; i++) {
    const material = new LineMaterial({
      color: 0x000000, linewidth: state.lineWidth, transparent: true, opacity: 1,
    })
    const ring = new Line2(unitCircle, material)
    ring.visible = false
    cluster.add(ring)
    impacts.push({ ring, material, active: false, age: 0 })
  }
  function spawnImpact(pos) {
    const slot = impacts.find((s) => !s.active) ||
      impacts.reduce((o, s) => (s.age > o.age ? s : o))
    slot.active = true
    slot.age = 0
    slot.ring.position.copy(pos)
    slot.ring.scale.setScalar(1e-4)
    slot.ring.visible = true
  }

  // Chain pool: each chain owns one line per segment (fixed 2-point
  // buffers). A chain draws segment by segment with a hold at every landed
  // dot, then untraces front-to-back at the same speed.
  const chains = []
  for (let i = 0; i < MAX_CHAINS; i++) {
    const lines = []
    for (let s = 0; s < SEGMENTS; s++) {
      const geometry = new LineGeometry()
      geometry.setPositions([0, 0, 0, 1, 0, 0])
      const line = new Line2(geometry, lineMaterial)
      line.visible = false
      cluster.add(line)
      lines.push({ line, geometry })
    }
    chains.push({
      lines,
      active: false,
      nodes: [0, 0, 0, 0], // SEGMENTS + 1 dot indices
      phase: 'draw', // 'draw' | 'hold' | 'erase'
      seg: 0, // segment being drawn
      p: 0, // draw progress within seg, or erase progress across the chain
      holdLeft: 0,
    })
  }

  function deactivate(chain) {
    chain.active = false
    for (const seg of chain.lines) seg.line.visible = false
  }

  function buildDots() {
    for (const child of [...dotsGroup.children]) dotsGroup.remove(child)
    const count = Math.round(state.count)
    for (let i = 0; i < count; i++) {
      const dot = new THREE.Mesh(sphereGeometry, dotMaterial)
      dot.position.copy(dotPosition(i, count))
      dot.visible = state.dotRadius > 0
      dot.scale.setScalar(Math.max(state.dotRadius, 1e-4))
      dotsGroup.add(dot)
    }
    for (const chain of chains) deactivate(chain)
  }

  buildDots()

  let fireTimer = 0
  let nextInterval = 0

  function fire() {
    const count = dotsGroup.children.length
    if (count < SEGMENTS + 1) return
    const limit = Math.round(state.chains)
    if (chains.filter((c) => c.active).length >= limit) return
    const chain = chains.find((c) => !c.active)
    if (!chain) return
    // Pick SEGMENTS + 1 distinct dots for the chain's route
    const picked = new Set()
    while (picked.size < SEGMENTS + 1) picked.add(Math.floor(Math.random() * count))
    chain.nodes = [...picked]
    chain.active = true
    chain.phase = 'draw'
    chain.seg = 0
    chain.p = 0
    chain.holdLeft = 0
  }

  const A = new THREE.Vector3()
  const B = new THREE.Vector3()
  const head = new THREE.Vector3()
  const tail = new THREE.Vector3()

  return {
    name: '03 — Final — Swap Routing',
    group,
    params,

    set(key, value) {
      state[key] = value
      if (key === 'lineWidth') {
        lineMaterial.linewidth = value
        for (const s of impacts) s.material.linewidth = value
      } else if (key === 'tilt') {
        group.rotation.z = -THREE.MathUtils.degToRad(value)
      } else if (key === 'dotRadius') {
        for (const dot of dotsGroup.children) {
          dot.visible = value > 0
          dot.scale.setScalar(Math.max(value, 1e-4))
        }
      } else if (key === 'count' || key === 'radius') {
        buildDots()
      }
    },

    setResolution(width, height) {
      lineMaterial.resolution.set(width, height)
      for (const s of impacts) s.material.resolution.set(width, height)
    },

    update(dt, view) {
      cluster.rotation.y += state.rotation * dt

      if (state.firing > 0) {
        fireTimer += dt
        if (fireTimer >= nextInterval) {
          fireTimer = 0
          nextInterval = (1 / state.firing) * (0.7 + Math.random() * 0.6)
          fire()
        }
      }

      for (const chain of chains) {
        if (!chain.active) continue

        if (chain.phase === 'hold') {
          chain.holdLeft -= dt
          if (chain.holdLeft <= 0) {
            if (chain.seg < SEGMENTS - 1) {
              chain.seg += 1
              chain.p = 0
              chain.phase = 'draw'
            } else {
              chain.p = 0
              chain.phase = 'erase'
            }
          }
        } else if (chain.phase === 'draw') {
          chain.p += state.drawSpeed * dt
          if (chain.p >= 1) {
            chain.p = 1
            if (state.impact === 1)
              spawnImpact(dotsGroup.children[chain.nodes[chain.seg + 1]].position)
            chain.phase = 'hold'
            chain.holdLeft = state.hold
          }
          // Current segment grows head-first; earlier segments stay full
          A.copy(dotsGroup.children[chain.nodes[chain.seg]].position)
          B.copy(dotsGroup.children[chain.nodes[chain.seg + 1]].position)
          head.copy(A).lerp(B, Math.min(chain.p, 1))
          const seg = chain.lines[chain.seg]
          seg.geometry.setPositions([A.x, A.y, A.z, head.x, head.y, head.z])
          seg.line.visible = chain.p > 1e-3
        } else {
          // Erase: the tail sweeps the whole route front-to-back
          chain.p += state.drawSpeed * dt
          if (chain.p >= SEGMENTS) {
            deactivate(chain)
            continue
          }
          for (let s = 0; s < SEGMENTS; s++) {
            const seg = chain.lines[s]
            if (chain.p >= s + 1) {
              seg.line.visible = false
            } else if (chain.p > s) {
              A.copy(dotsGroup.children[chain.nodes[s]].position)
              B.copy(dotsGroup.children[chain.nodes[s + 1]].position)
              tail.copy(A).lerp(B, chain.p - s)
              seg.geometry.setPositions([tail.x, tail.y, tail.z, B.x, B.y, B.z])
            }
          }
        }
      }

      const finalRadius = Math.max(state.dotRadius * 6, 0.3)
      let billboard = null
      if (view) {
        billboard = cluster.getWorldQuaternion(new THREE.Quaternion()).invert()
          .multiply(view.camera.quaternion)
      }
      for (const slot of impacts) {
        if (!slot.active) continue
        slot.age += dt
        const p = slot.age / IMPACT_LIFE
        if (p >= 1) {
          slot.active = false
          slot.ring.visible = false
          continue
        }
        slot.ring.scale.setScalar(Math.max(finalRadius * Math.sqrt(p), 1e-4))
        slot.material.opacity = Math.pow(1 - p, 1.5)
        if (billboard) slot.ring.quaternion.copy(billboard)
      }
    },
  }
}
