// Copied unchanged from the "kamino-line art animations" tool: src/illustrations/guilloche.js
// ("20 — Guilloche" with rider dots, working copy of 9 Dec 2026, 3:35pm). Mounted by record-three.js.
import * as THREE from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'

const CIRCLE_SEGMENTS = 160
const REST = 0.8 // beat as a plain circle at the loop point

// Guilloche transition. One circle squishes into a narrow ellipse, then
// duplicates: copies peel off one after another, each rotating to its slot
// around the center until the full spirograph rosette stands (rotated
// centered ellipses produce the classic central hole on their own). The
// completed pattern slowly spins, then unwinds in the same sweep, un-squishes
// back to a circle, and the cycle repeats. All phases blend fluidly.
export function createGuilloche() {
  const params = [
    { key: 'lineWidth', label: 'Line weight', min: 0.5, max: 8, step: 0.1, value: 1.5, unit: 'px' },
    { key: 'size', label: 'Size', min: 0.5, max: 3.5, step: 0.01, value: 2 },
    { key: 'count', label: 'Ellipses', min: 4, max: 36, step: 1, value: 24 },
    { key: 'squish', label: 'Squish', min: 0.05, max: 0.9, step: 0.01, value: 0.3 },
    { key: 'squishTime', label: 'Squish time', min: 0.3, max: 3, step: 0.05, value: 1, unit: 's' },
    { key: 'fanTime', label: 'Fan time', min: 0.5, max: 6, step: 0.1, value: 2.5, unit: 's' },
    { key: 'spinTime', label: 'Spin hold', min: 1, max: 12, step: 0.1, value: 4, unit: 's' },
    { key: 'spinSpeed', label: 'Spin speed', min: 0, max: 1, step: 0.01, value: 0.15 },
    { key: 'dotRadius', label: 'Dot size', min: 0, max: 0.3, step: 0.005, value: 0.04 },
    { key: 'dotSpeed', label: 'Dot speed', min: 0, max: 2, step: 0.01, value: 0.65 },
    { key: 'dotOffset', label: 'Dot offset', min: 0, max: 0.2, step: 0.001, value: 0.02 },
    { key: 'tilt', label: 'Tilt', min: -90, max: 90, step: 1, value: 0, unit: '°' },
  ]

  const state = Object.fromEntries(params.map((p) => [p.key, p.value]))

  const group = new THREE.Group()
  const rosette = new THREE.Group() // carries the slow spin
  group.add(rosette)

  const lineMaterial = new LineMaterial({ color: 0x000000, linewidth: state.lineWidth })

  // One shared unit circle (XY plane); every ellipse is a scaled, rotated copy
  const unitCircle = new LineGeometry()
  {
    const positions = []
    for (let s = 0; s <= CIRCLE_SEGMENTS; s++) {
      const t = (s / CIRCLE_SEGMENTS) * Math.PI * 2
      positions.push(Math.cos(t), Math.sin(t), 0)
    }
    unitCircle.setPositions(positions)
  }

  const dotMaterial = new THREE.MeshBasicMaterial({ color: 0x000000 })
  const sphereGeometry = new THREE.SphereGeometry(1, 24, 12)

  let copies = []
  let dots = []

  function build() {
    for (const c of copies) rosette.remove(c)
    for (const d of dots) rosette.remove(d)
    copies = []
    dots = []
    const count = Math.round(state.count)
    for (let i = 0; i < count; i++) {
      const ellipse = new Line2(unitCircle, lineMaterial)
      rosette.add(ellipse)
      copies.push(ellipse)
      // One rider per track: the dot follows its own ellipse through the
      // squish and the fan, so the swarm traces the spirograph together
      const dot = new THREE.Mesh(sphereGeometry, dotMaterial)
      dot.visible = state.dotRadius > 0
      dot.scale.setScalar(Math.max(state.dotRadius, 1e-4))
      rosette.add(dot)
      dots.push(dot)
    }
  }

  build()

  const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2)
  const clamp01 = (v) => THREE.MathUtils.clamp(v, 0, 1)

  let cycleT = 0
  let spinAngle = 0
  let travel = 0

  return {
    name: '20 — Guilloche',
    group,
    params,
    // The rosette lives in the XY plane: face it head-on
    camera: { zoom: 0.72, azimuth: 0, elevation: 0 },

    set(key, value) {
      state[key] = value
      if (key === 'lineWidth') {
        lineMaterial.linewidth = value
      } else if (key === 'tilt') {
        group.rotation.z = -THREE.MathUtils.degToRad(value)
      } else if (key === 'count') {
        build()
        cycleT = 0
      } else if (key === 'dotRadius') {
        for (const dot of dots) {
          dot.visible = value > 0
          dot.scale.setScalar(Math.max(value, 1e-4))
        }
      }
    },

    setResolution(width, height) {
      lineMaterial.resolution.set(width, height)
    },

    update(dt) {
      const n = copies.length
      const ST = state.squishTime
      const FT = state.fanTime
      const fanDur = FT * 0.45 // each copy's own rotation time
      const fanSpread = FT - fanDur // stagger window across copies

      // Squish and fan run simultaneously — the circle narrows WHILE the
      // copies fan out (and un-narrows while they fold back in)
      const buildLen = Math.max(ST, FT)
      const squishStart = REST
      const fanStart = REST
      const foldStart = REST + buildLen + state.spinTime
      const unsquishStart = foldStart
      const cycle = foldStart + buildLen
      cycleT += dt
      const t = cycleT % cycle

      // Squish channel: circle -> ellipse -> (later) back to circle
      let sf
      if (t < squishStart) sf = 1
      else if (t < squishStart + ST) sf = 1 + (state.squish - 1) * ease((t - squishStart) / ST)
      else if (t < unsquishStart) sf = state.squish
      else sf = state.squish + (1 - state.squish) * ease(clamp01((t - unsquishStart) / ST))

      // Spin envelope: ramps in with the fan, out during the fold
      const rampIn = ease(clamp01((t - fanStart) / 1))
      const rampOut = 1 - ease(clamp01((t - foldStart - FT * 0.4) / 1))
      // No reset at the loop point: the lines are rotation-invariant as a
      // circle but the rider dots are not, so the spin angle simply carries
      // over (the envelope already parks it at zero speed during the rest)
      spinAngle += state.spinSpeed * dt * Math.min(rampIn, rampOut)
      rosette.rotation.z = spinAngle

      // Fan channel: copy i rotates 0 -> theta_i (staggered), later unwinds
      travel += state.dotSpeed * dt
      for (let i = 0; i < n; i++) {
        const theta = (i / n) * Math.PI
        const s = n === 1 ? 0 : (i / (n - 1)) * fanSpread
        let f
        if (t < foldStart) {
          f = ease(clamp01((t - fanStart - s) / fanDur))
        } else {
          f = 1 - ease(clamp01((t - foldStart - s) / fanDur))
        }
        const rot = theta * f
        copies[i].rotation.z = rot
        copies[i].scale.set(state.size * sf, state.size, 1)

        // Rider dot: same squish and rotation as its ellipse, applied by
        // hand so the sphere itself never inherits the non-uniform scale
        const a = travel + i * state.dotOffset * Math.PI * 2
        const x0 = Math.cos(a) * state.size * sf
        const y0 = Math.sin(a) * state.size
        dots[i].position.set(
          x0 * Math.cos(rot) - y0 * Math.sin(rot),
          x0 * Math.sin(rot) + y0 * Math.cos(rot),
          0
        )
      }
    },
  }
}
