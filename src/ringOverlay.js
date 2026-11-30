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
  varying vec3 vPosition;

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
    ringColor: { value: new Color('#fbbf24') },
    innerColor: { value: new Color('#f3ead7') },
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
    update(startCity, { innerKm, outerKm }) {
      // Ask globe.gl where the city is, so we share its coordinate system.
      const { x, y, z } = globe.getCoords(startCity.lat, startCity.lng);
      uniforms.center.value.set(x, y, z).normalize();
      uniforms.inner.value = kmToRadians(innerKm);
      uniforms.outer.value = kmToRadians(outerKm);
      shell.visible = true;
    },
  };
}
