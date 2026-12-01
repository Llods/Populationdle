// Draws the active ring on the globe.
//
// Rather than building a polygon, we wrap the globe in a thin transparent shell
// and let the GPU decide, pixel by pixel, how far each point is from the start
// city. That stays exact for rings of any size, including ones that cross the
// date line, cover a pole or reach past the far side of the world, where
// map-style polygons tend to break.
import { Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { kmToRadians } from './geo.js';

// Height of the shell above the surface, in globe radii. High enough to avoid
// flickering against the globe, low enough that edges don't visibly shift.
const SHELL_ALTITUDE = 0.003;

const vertexShader = /* glsl */ `
  varying vec3 vPosition;
  void main() {
    vPosition = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 center;      // unit vector pointing at the start city
  uniform float inner;      // radii as angles at the Earth's center (radians)
  uniform float outer;
  uniform vec3 ringColor;
  uniform vec3 innerColor;
  // Hint guides. north and east are unit vectors on the surface at the center.
  uniform vec3 north;
  uniform vec3 east;
  uniform float sliceHalfWidth; // radians; 0 when there is no slice
  uniform float sliceBearing;
  uniform float hintRadius;     // angle of the dashed line; 0 when there is none
  varying vec3 vPosition;

  const float TAU = 6.28318530718;
  const float DASHES = 90.0;

  // 1.0 on the boundary, fading to 0.0 about "pixels" screen pixels away.
  float edge(float angle, float radius, float pixelAngle, float pixels) {
    return 1.0 - smoothstep(pixels - 0.5, pixels + 0.5,
                            abs(angle - radius) / pixelAngle);
  }

  void main() {
    vec3 p = normalize(vPosition);
    // Angle between this point and the start city. atan of (sine, cosine) stays
    // precise for tiny angles, where acos(dot) would look jagged.
    float angle = atan(length(cross(p, center)), dot(p, center));
    float pixelAngle = max(fwidth(angle), 1e-6); // angle covered by one pixel

    // Faint tint over the valid zone: inner < angle <= outer.
    float inZone = step(inner, angle) * step(angle, outer);
    vec4 color = vec4(ringColor, 0.16 * inZone);

    // Previous boundary: a thinner, fainter line (none in round 1).
    float innerLine = inner > 0.0 ? 0.55 * edge(angle, inner, pixelAngle, 1.0) : 0.0;
    color = mix(color, vec4(innerColor, 1.0), innerLine);

    // Current boundary.
    color = mix(color, vec4(ringColor, 1.0), edge(angle, outer, pixelAngle, 1.5));

    // Compass bearing of this point from the center: 0 north, then eastward.
    float bearing = atan(dot(p, east), dot(p, north));

    if (sliceHalfWidth > 0.0) {
      // Shortest turn between this bearing and the middle of the slice.
      float turn = abs(mod(bearing - sliceBearing + TAU / 2.0, TAU) - TAU / 2.0);
      float inSlice = step(turn, sliceHalfWidth) * inZone;
      color = mix(color, vec4(innerColor, 1.0), 0.28 * inSlice);
      // Straight sides: distance to a side, measured along the surface.
      float sideAngle = abs(turn - sliceHalfWidth) * sin(angle);
      float side = (1.0 - smoothstep(0.5, 1.5, sideAngle / pixelAngle)) * inZone;
      color = mix(color, vec4(innerColor, 1.0), side);
    }

    if (hintRadius > 0.0) {
      float dash = step(fract(bearing / TAU * DASHES), 0.6);
      color = mix(color, vec4(innerColor, 1.0), dash * edge(angle, hintRadius, pixelAngle, 1.25));
    }

    if (color.a < 0.01) discard;
    gl_FragColor = color;
    #include <colorspace_fragment>
  }
`;

/** Add the ring shell to the globe. Call `update` to show or move the ring. */
export function createRingOverlay(globe) {
  const uniforms = {
    center: { value: new Vector3(0, 0, 1) },
    inner: { value: 0 },
    outer: { value: 0 },
    ringColor: { value: new Color('#4fd6e8') },
    innerColor: { value: new Color('#d6f5e3') },
    north: { value: new Vector3() },
    east: { value: new Vector3() },
    sliceHalfWidth: { value: 0 },
    sliceBearing: { value: 0 },
    hintRadius: { value: 0 },
  };

  const clearGuide = () => {
    uniforms.sliceHalfWidth.value = 0;
    uniforms.hintRadius.value = 0;
  };

  // The unit vector for a place, in globe.gl's coordinate system.
  const direction = (lat, lng) => {
    const { x, y, z } = globe.getCoords(lat, lng);
    return new Vector3(x, y, z).normalize();
  };

  const shell = new Mesh(
    new SphereGeometry(globe.getGlobeRadius() * (1 + SHELL_ALTITUDE), 180, 90),
    new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
    }),
  );
  shell.visible = false;
  globe.scene().add(shell);

  return {
    clearGuide,

    /** Take the ring off the globe. `update` brings it back. */
    hide() {
      clearGuide();
      shell.visible = false;
    },

    /**
     * Draw a hint on the ring: `{ kind: 'slice', bearing, widthDegrees }` or
     * `{ kind: 'distance', km }`.
     */
    showGuide(guide) {
      clearGuide();
      if (guide.kind === 'slice') {
        uniforms.sliceBearing.value = (guide.bearing * Math.PI) / 180;
        uniforms.sliceHalfWidth.value = (guide.widthDegrees * Math.PI) / 360;
      } else {
        uniforms.hintRadius.value = kmToRadians(guide.km);
      }
    },

    update(startCity, { innerKm, outerKm }) {
      clearGuide();
      // Ask globe.gl where the city is, so we share its coordinate system.
      const center = direction(startCity.lat, startCity.lng);
      uniforms.center.value.copy(center);
      // A step a little way north, flattened onto the surface, points north.
      // East is then at right angles to both.
      const northward = direction(startCity.lat + 0.01, startCity.lng).sub(center);
      northward.addScaledVector(center, -northward.dot(center)).normalize();
      uniforms.north.value.copy(northward);
      uniforms.east.value.crossVectors(northward, center).normalize();
      uniforms.inner.value = kmToRadians(innerKm);
      uniforms.outer.value = kmToRadians(outerKm);
      shell.visible = true;
    },
  };
}
