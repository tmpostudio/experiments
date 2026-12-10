// Copied unchanged from the "kamino-line art animations" tool: src/illustrations/apphome.js
// ("01 — Final — App Home", working copy of 9 Dec 2026). Mounted by record-three.js.
import * as THREE from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'

const CIRCLE_SEGMENTS = 160

const hash = (i, seed = 127.1) => {
  const x = Math.sin((i + 1) * seed) * 43758.5453
  return x - Math.floor(x)
}

// App Home globe. A sphere of latitude circles in constant motion:
// - FLOW: rings are a conveyor — each is born at the north pole, swells
//   through the equator, shrinks away at the south pole and wraps (the wrap
//   is invisible because rings collapse to a point at the poles).
// - RIPPLE: a radial wave on each orbit line — the ring's radius modulates
//   sinusoidally around the circumference (an audio waveform wrapped into a
//   circle), each ring phase-offset from its neighbors so the wave appears
//   to travel through the stack in 3D. The wave fades out near both poles
//   so newborn and dying rings stay calm.
// Satellite dots orbit outside at randomized latitudes/phases/speeds and bob
// on the same wave field.
export function createAppHome() {
  const params = [
    { key: 'lineWidth', label: 'Line weight', min: 0.5, max: 8, step: 0.1, value: 1.2, unit: 'px' },
    { key: 'size', label: 'Size', min: 0.5, max: 4, step: 0.01, value: 4 },
    { key: 'rings', label: 'Rings', min: 5, max: 48, step: 1, value: 35 },
    { key: 'flow', label: 'Flow', min: 0, max: 0.3, step: 0.005, value: 0.03 },
    { key: 'dotCount', label: 'Orbit dots', min: 0, max: 30, step: 1, value: 30 },
    { key: 'dotRadius', label: 'Dot size', min: 0.01, max: 0.2, step: 0.005, value: 0.04 },
    { key: 'speed', label: 'Dot speed', min: 0, max: 2, step: 0.01, value: 0.26 },
    { key: 'variance', label: 'Variance', min: 0, max: 1, step: 0.01, value: 0 },
    { key: 'rippleAmp', label: 'Ripple', min: 0, max: 0.5, step: 0.01, value: 0.18 },
    { key: 'span', label: 'Ripple span', min: 0.05, max: 0.4, step: 0.005, value: 0.29 },
    { key: 'rippleSpeed', label: 'Ripple speed', min: 0, max: 4, step: 0.05, value: 3.25 },
    { key: 'waveOffset', label: 'Wave offset', min: 0, max: 3, step: 0.01, value: 0.7 },
    { key: 'rippleRest', label: 'Ripple rest', min: 0, max: 8, step: 0.1, value: 3.3, unit: 's' },
    { key: 'pitch', label: 'Pitch', min: -90, max: 90, step: 1, value: 22, unit: '°' },
    { key: 'tilt', label: 'Tilt', min: -90, max: 90, step: 1, value: 0, unit: '°' },
  ]

  const state = Object.fromEntries(params.map((p) => [p.key, p.value]))

  const group = new THREE.Group()
  group.rotation.x = THREE.MathUtils.degToRad(state.pitch)
  group.rotation.z = -THREE.MathUtils.degToRad(state.tilt)

  const lineMaterial = new LineMaterial({ color: 0x000000, linewidth: state.lineWidth })
  const dotMaterial = new THREE.MeshBasicMaterial({ color: 0x000000 })
  const sphereGeometry = new THREE.SphereGeometry(1, 16, 8)

  const ringsGroup = new THREE.Group()
  const dotsGroup = new THREE.Group()
  group.add(ringsGroup, dotsGroup)

  let rings = [] // { line, geometry, frac0 } — frac advances with flow
  let sats = []

  function buildRings() {
    for (const r of rings) {
      r.geometry.dispose()
      ringsGroup.remove(r.line)
    }
    rings = []
    const n = Math.round(state.rings)
    for (let i = 0; i < n; i++) {
      const geometry = new LineGeometry()
      const flat = []
      for (let s = 0; s <= CIRCLE_SEGMENTS; s++) flat.push(s, 0, 0)
      geometry.setPositions(flat)
      const line = new Line2(geometry, lineMaterial)
      ringsGroup.add(line)
      rings.push({ line, geometry, frac0: i / n })
    }
  }

  function buildDots() {
    for (const s of sats) dotsGroup.remove(s.mesh)
    sats = []
    const m = Math.round(state.dotCount)
    for (let k = 0; k < m; k++) {
      const mesh = new THREE.Mesh(sphereGeometry, dotMaterial)
      mesh.scale.setScalar(Math.max(state.dotRadius, 1e-4))
      dotsGroup.add(mesh)
      sats.push({
        mesh,
        ringPick: hash(k, 269.5), // fraction into the ring list, stable
        phase: hash(k) * Math.PI * 2,
        speedMul: 1 + (hash(k, 419.2) - 0.5) * 2 * 0.6,
      })
    }
  }

  buildRings()
  buildDots()

  let time = 0

  const sm = (x) => {
    const t = THREE.MathUtils.clamp(x, 0, 1)
    return t * t * (3 - 2 * t)
  }

  // Localized radial wave packet: ONE crest and ONE trough confined to a
  // small arc of the orbit line (Ripple span × circumference); the rest of
  // the ring stays perfectly circular. The packet travels around the ring,
  // phase-offset per latitude. Hann-windowed so it enters and exits the
  // circle with no kinks.
  function waveR(angle, latFrac, taper) {
    // A ripple is one full lap of the packet, then a rest before the next
    const passDur =
      state.rippleSpeed > 0 ? (Math.PI * 2) / state.rippleSpeed : Infinity
    const cycle = passDur + state.rippleRest
    const tc = isFinite(cycle) ? time % cycle : time
    if (tc >= passDur) return 0
    const env = sm(tc / 0.3) * sm((passDur - tc) / 0.3) // eased entry/exit
    const packetCenter =
      tc * state.rippleSpeed + latFrac * Math.PI * 2 * state.waveOffset
    const width = Math.PI * 2 * state.span
    let d = (angle - packetCenter) % (Math.PI * 2)
    if (d < 0) d += Math.PI * 2
    if (d >= width) return 0
    const u = d / width
    const hann = 0.5 - 0.5 * Math.cos(Math.PI * 2 * u)
    return state.rippleAmp * taper * env * Math.sin(Math.PI * 2 * u) * hann
  }

  // Amplitude envelope: proportional to ring radius, and smoothly silenced
  // within the first/last 18% of the pole-to-pole journey
  function waveTaper(frac, r, R) {
    return (r / R) * sm(frac / 0.18) * sm((1 - frac) / 0.18)
  }

  return {
    name: '01 — Final — App Home',
    group,
    params,
    camera: { zoom: 0.72, azimuth: 53, elevation: -38 },

    set(key, value) {
      state[key] = value
      if (key === 'lineWidth') {
        lineMaterial.linewidth = value
      } else if (key === 'pitch') {
        group.rotation.x = THREE.MathUtils.degToRad(value)
      } else if (key === 'tilt') {
        group.rotation.z = -THREE.MathUtils.degToRad(value)
      } else if (key === 'dotRadius') {
        for (const s of sats) s.mesh.scale.setScalar(Math.max(value, 1e-4))
      } else if (key === 'rings') {
        buildRings()
      } else if (key === 'dotCount') {
        buildDots()
      }
    },

    setResolution(width, height) {
      lineMaterial.resolution.set(width, height)
    },

    update(dt) {
      time += dt
      const R = state.size

      const ringState = []
      for (const ring of rings) {
        // Conveyor: latitude fraction advances pole (0) to pole (1), wraps
        const frac = (ring.frac0 + time * state.flow) % 1
        const theta = frac * Math.PI
        const y = R * Math.cos(theta)
        const r = R * Math.sin(theta)
        const taper = waveTaper(frac, r, R)
        ringState.push({ frac, y, r, taper })
        const positions = []
        for (let s = 0; s <= CIRCLE_SEGMENTS; s++) {
          const a = (s / CIRCLE_SEGMENTS) * Math.PI * 2
          const ra = r + waveR(a, frac, taper)
          positions.push(ra * Math.cos(a), y, ra * Math.sin(a))
        }
        ring.geometry.setPositions(positions)
        ring.line.visible = r > R * 0.02 // invisible at the pole instant
      }

      // Satellites ride their assigned ring: same latitude, same ripple —
      // always exactly ON the orbit line, through flow and rebirth
      for (const s of sats) {
        if (!ringState.length) break
        const rs = ringState[Math.floor(s.ringPick * ringState.length) % ringState.length]
        const mul = 1 + (s.speedMul - 1) * state.variance
        const a = s.phase + time * state.speed * mul
        const ra = rs.r + waveR(a, rs.frac, rs.taper)
        s.mesh.position.set(Math.cos(a) * ra, rs.y, Math.sin(a) * ra)
        s.mesh.visible = rs.r > R * 0.02 && state.dotRadius > 0
      }
    },
  }
}
