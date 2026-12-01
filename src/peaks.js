// The 3D shapes for Explore mode: one sloped peak per city, which starts as a
// dot and rises as the camera gets closer. The sizes come from exploreData.js.
import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3,
} from 'three';
import {
  barColor, barHeight, baseRadiusDegrees, dotRadiusDegrees, easeToward, PIN_SHARE,
  riseAt, slopeHeight,
} from './exploreData.js';

const SIDES = 20; // around each peak
const SLOPE_STEPS = 14; // from the pin out to the edge of the base
// Height above the globe, in radii: clear of the map tiles, so nothing flickers.
const LIFT = 0.0025;

/**
 * One peak of radius 1 and height 1, pointing along +z. Every city shares this
 * shape and stretches it, so hundreds of peaks cost little.
 */
function peakGeometry() {
  // Rings from the center outward: the pin's flat top, then the slope, with
  // more rings close to the pin, where it curves the most.
  const radii = [0];
  for (let i = 0; i <= SLOPE_STEPS; i++) {
    radii.push(PIN_SHARE + (1 - PIN_SHARE) * (i / SLOPE_STEPS) ** 1.6);
  }
  const positions = [];
  for (const radius of radii) {
    for (let side = 0; side <= SIDES; side++) {
      const angle = (side / SIDES) * Math.PI * 2;
      positions.push(radius * Math.cos(angle), radius * Math.sin(angle), slopeHeight(radius));
    }
  }
  const indices = [];
  const perRing = SIDES + 1;
  for (let ring = 0; ring < radii.length - 1; ring++) {
    for (let side = 0; side < SIDES; side++) {
      const a = ring * perRing + side;
      const b = a + perRing;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

const vertexShader = /* glsl */ `
  varying float height; // 0 on the ground to 1 on top of the pin
  varying float spread; // 0 at the center to 1 at the edge of the base
  varying vec3 viewPosition;
  void main() {
    height = position.z;
    spread = length(position.xy);
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    viewPosition = view.xyz;
    gl_Position = projectionMatrix * view;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 color;
  uniform float rise; // 0: a flat dot. 1: full height.
  varying float height;
  varying float spread;
  varying vec3 viewPosition;
  void main() {
    // Shade by how the surface faces the viewer, so the slopes read as 3D.
    vec3 normal = normalize(cross(dFdx(viewPosition), dFdy(viewPosition)));
    float facing = abs(dot(normal, normalize(-viewPosition)));
    vec3 shaded = color * (0.55 + 0.45 * facing) + color * 0.35 * height;

    // Risen: the base melts into the map and the peak turns solid.
    float slope = clamp(0.1 + 1.1 * sqrt(height), 0.0, 0.96)
                * smoothstep(0.0, 0.3, 1.0 - spread);
    // Not yet risen: a solid, round dot.
    float dot_ = 1.0 - smoothstep(0.85, 1.0, spread);
    float alpha = mix(dot_, slope, smoothstep(0.0, 0.35, rise));

    if (alpha < 0.03) discard;
    gl_FragColor = vec4(mix(color, shaded, rise), alpha);
    #include <colorspace_fragment>
  }
`;

/**
 * Make the peaks for `globe`. `create(city)` builds one city's mesh for
 * globe.gl's custom layer, and `update(seconds)` raises or lowers them all to
 * suit where the camera is now.
 */
export function createPeaks(globe, largest) {
  const radius = globe.getGlobeRadius();
  const geometry = peakGeometry();
  const up = new Vector3(0, 0, 1);
  let peaks = [];

  /** Set one peak's shape for how far it has risen. */
  const shape = (peak) => {
    const { mesh, rise, base, dot, height } = peak;
    // The footprint widens from a small dot to the full base as it rises.
    const across = dot + (base - dot) * rise;
    // Never exactly flat: a zero scale would stop the pointer finding it.
    mesh.scale.set(across, across, Math.max(0.02, height * rise));
    mesh.material.uniforms.rise.value = rise;
  };

  return {
    create(city) {
      const material = new ShaderMaterial({
        uniforms: {
          color: { value: new Color(barColor(city.population, largest)) },
          rise: { value: 0 },
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        side: DoubleSide,
      });
      const mesh = new Mesh(geometry, material);
      const spot = globe.getCoords(city.lat, city.lng, LIFT);
      mesh.position.set(spot.x, spot.y, spot.z);
      const outward = new Vector3(spot.x, spot.y, spot.z).normalize();
      mesh.quaternion.setFromUnitVectors(up, outward);

      const degrees = (value) => radius * ((value * Math.PI) / 180);
      const peak = {
        city,
        mesh,
        ground: outward.clone().multiplyScalar(radius),
        base: degrees(baseRadiusDegrees(city.population, largest)),
        dot: degrees(dotRadiusDegrees(city.population, largest)),
        height: radius * barHeight(city.population, largest),
        rise: 0, // every city starts as a dot
      };
      shape(peak);
      peaks.push(peak);
      return mesh;
    },

    update(seconds, { instant = false } = {}) {
      const camera = globe.camera().position;
      for (const peak of peaks) {
        const target = riseAt(camera.distanceTo(peak.ground) / radius);
        if (target === peak.rise) continue;
        peak.rise = instant ? target : easeToward(peak.rise, target, seconds);
        shape(peak);
      }
    },

    clear() {
      peaks = [];
    },
  };
}
