import * as THREE from 'three';

/* A Nehru jacket (sadri) for the baraatis, made from each man's own kurta: the torso part of the kurta mesh, without
   sleeves, is copied, pushed a few millimetres out and given velvet with a tone-on-tone buti and a gold edge and placket.
   It uses the same skeleton, so it moves with the walk and the dance. No download. */

export const SADRI_COLOURS = ['#6E1424', '#0F4A3C', '#1C2B5E', '#E8DCC2', '#5A1E4A', '#9A1220']; // the last is the band's red

const bindPos = (m: THREE.SkinnedMesh, re: RegExp) => {
  const i = m.skeleton.bones.findIndex(b => re.test(b.name)); if (i < 0) return null;
  return new THREE.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[i].clone().invert());
};

/** Adds a sadri over the kurta mesh found in `root`. Returns the jacket mesh and its material (for fading). */
export function dressSadri(root: THREE.Object3D, colour: string, outfit = /^outfit(_top)?$/) {
  let kurta: THREE.SkinnedMesh | null = null;
  root.traverse(o => { const m = o as THREE.SkinnedMesh; if (!kurta && m.isSkinnedMesh && outfit.test((m.material as THREE.Material).name)) kurta = m; });
  if (!kurta) return null; const k = kurta as THREE.SkinnedMesh;
  const hips = bindPos(k, /^Hips/), neck = bindPos(k, /^Neck_/), lA = bindPos(k, /^LeftArm/), rA = bindPos(k, /^RightArm/);
  if (!hips || !neck || !lA || !rA) return null;
  const up = neck.clone().sub(hips), len = up.length(); up.normalize();
  const lat = lA.clone().sub(rA).normalize(), fwd = new THREE.Vector3().crossVectors(lat, up).normalize();
  const half = lA.distanceTo(rA) / 2 / len;
  const armBone = k.skeleton.bones.map(b => /Arm|Hand/.test(b.name));

  const src = k.geometry, pos = src.getAttribute('position'), nrm = src.getAttribute('normal'), si = src.getAttribute('skinIndex'), sw = src.getAttribute('skinWeight');
  const n = pos.count, jk = new Float32Array(n * 4), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(k.bindMatrix).sub(hips);
    let arm = 0; for (let j = 0; j < 4; j++) if (armBone[si.getComponent(i, j)]) arm += sw.getComponent(i, j);
    jk.set([v.dot(up) / len, v.dot(lat) / len, v.dot(fwd) / len, arm], i * 4);
  }
  // keep the triangles that can be part of the jacket at all; the exact cut is made per pixel in the shader
  const idx = src.index!, tris: number[] = [];
  const ok = (i: number) => jk[i * 4] > -.4 && jk[i * 4] < 1.16 && Math.abs(jk[i * 4 + 1]) < half * 1.02;
  for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2); if (ok(a) || ok(b) || ok(c)) tris.push(a, b, c); }
  if (!tris.length) return null;
  const geo = src.clone(); geo.setIndex(tris);
  const p2 = geo.getAttribute('position') as THREE.BufferAttribute, off = .022 * len;
  for (let i = 0; i < n; i++) { const flare = 1 + Math.max(0, -jk[i * 4]) * 1.4; v.fromBufferAttribute(nrm, i).normalize();
    const o = off * flare / k.bindMatrix.getMaxScaleOnAxis(); p2.setXYZ(i, pos.getX(i) + v.x * o, pos.getY(i) + v.y * o, pos.getZ(i) + v.z * o); }
  geo.setAttribute('jk', new THREE.BufferAttribute(jk, 4)); geo.computeBoundingSphere();
  const MASK = `      float h = vJk.x, sy = vJk.y, s = abs(sy), f = vJk.z;
      float xEdge = uHalf * (.84 + .17 * smoothstep(.56, .95, h));                       // the shoulder seam out at the top, curving in to the armpit
      float hole = max(xEdge - s, .56 - h);
      float corner = f > 0. ? .05 * (1. - smoothstep(.0, .09, s)) : 0.;                  // the front corners of the hem cut away a little
      float hem = h + .3 - corner - .03 * smoothstep(.1, .35, s);
      float top = (vJk.w < -.5 ? 1.115 : s < .3 ? .99 : 1.115) - h;                 // (w < 0 marks the band collar)                                         // ends at the neck base, where the band collar takes over
      float edge = min(min(top, hem), min(hole, .985 - vJk.w));
`;
  const base = new THREE.Color(colour), light = base.getHSL({ h: 0, s: 0, l: 0 }).l > .6;
  // the kurta's own cloth texture gives the jacket real folds: its brightness, around its average, shades the velvet
  const km = k.material as THREE.MeshStandardMaterial, cloth = km.map ?? null; let avg = .45;
  try { const img = cloth?.image as CanvasImageSource | undefined; if (img) { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d')!; g.drawImage(img, 0, 0, 16, 16); const d = g.getImageData(0, 0, 16, 16).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += (.3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]) / 255; avg = Math.max(.08, sum / 256); } } catch { /* keep the default */ }
  const mat = new THREE.MeshPhysicalMaterial({ color: base, map: cloth, normalMap: km.normalMap ?? null, roughness: .78, metalness: 0, sheen: .7, sheenRoughness: .45, sheenColor: base.clone().lerp(new THREE.Color('#ffffff'), .16), side: THREE.DoubleSide, name: 'sadri' });
  const uni = { uAvg: { value: avg }, uHalf: { value: half }, uGold: { value: new THREE.Color(light ? '#8A6630' : '#C29A52') } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = 'attribute vec4 jk;\nvarying vec4 vJk;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvJk = jk;');
    sh.fragmentShader = 'varying vec4 vJk;\nuniform float uHalf, uAvg;\nuniform vec3 uGold;\nfloat gMask = 0.;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
${MASK}
      if (edge < 0.) discard;
      float lum = 1.;
      #ifdef USE_MAP
      lum = dot(sampledDiffuseColor.rgb, vec3(.3, .59, .11)) / uAvg;
      #endif
      vec3 cloth = diffuse * clamp(mix(1., lum, .9), .3, 1.5);
      // jacquard: a small diamond jaal with a dot in each diamond, woven tone on tone, laid out on the body (so it never stretches)
      vec2 q = vec2(sy * 2.2, h * 2.2) * 11.;
      vec2 cell = fract(q) - .5; float jaal = 1. - smoothstep(.03, .07, abs(abs(cell.x) + abs(cell.y) - .5));
      float dotm = 1. - smoothstep(.07, .12, length(cell));
      float weave = .5 + .5 * sin(q.x * 9.) * sin(q.y * 9.);
      cloth *= .93 + .1 * jaal + .07 * dotm - .03 * weave;
      // tailoring: top-stitch just inside every edge, a darker band collar seam, welt pockets
      float stitch = (1. - smoothstep(.0015, .003, abs(edge - .022))) * step(.5, fract((h + sy) * 90.));
      float collarSeam = (1. - smoothstep(.002, .004, abs(h - 1.02))) * (1. - smoothstep(.16, .2, s));
      cloth *= 1. - .35 * collarSeam;
      cloth = mix(cloth, cloth * 1.5 + .04, stitch * .55);
      float pocket = 0.;
      { float hy = h - .64 - (sy - .17) * .18; pocket = max(pocket, (1. - smoothstep(.003, .006, abs(hy))) * step(.11, sy) * step(sy, .23) * step(0., f)); }   // chest pocket, his left
      { float hy = h - .1; pocket = max(pocket, (1. - smoothstep(.003, .006, abs(hy))) * step(.1, s) * step(s, .24) * step(0., f)); }                       // hip pockets
      float pocketShade = (1. - smoothstep(.0, .012, h - .64 - (sy - .17) * .18)) * step(-.012, h - .64 - (sy - .17) * .18) * step(.11, sy) * step(sy, .23) * step(0., f);
      cloth *= 1. - .25 * pocketShade;
      // gold: a fine piping at the edges, the front placket line and small domed buttons
      float trim = 1. - smoothstep(.004, .007, edge);
      float pl = f > 0. ? 1. - smoothstep(.0018, .0035, s) : 0.;
      float by = (fract(h / .15 + .5) - .5) * .15; float br = length(vec2(s, by));
      float btn = (f > 0. ? 1. - smoothstep(.0075, .0095, br) : 0.) * step(-.15, h) * step(h, 1.06);
      gMask = max(max(trim, pocket * .8), max(pl * .8, btn));
      float dome = btn * (1.15 - br / .0095 * .5);
      diffuseColor.rgb = mix(cloth, uGold * mix(clamp(lum, .7, 1.3), dome, btn), gMask);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, .85, gMask);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .32, gMask);');
  };
  // the kurta under the jacket is hidden at the chest, so it can never poke through when he bends or dances, and it gets a
  // soft shadow along the jacket's edge so the jacket sits on it instead of looking printed on
  src.setAttribute('jk', new THREE.BufferAttribute(jk, 4));
  const kmat = km; kmat.customProgramCacheKey = () => 'sadri-under';
  kmat.onBeforeCompile = sh => {
    sh.uniforms.uHalf = uni.uHalf;
    sh.vertexShader = 'attribute vec4 jk;\nvarying vec4 vJk;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvJk = jk;');
    sh.fragmentShader = 'varying vec4 vJk;\nuniform float uHalf;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
${MASK}
      if ((edge > .03 && h > .28) || (h > .955 && s < .3)) discard; // also the kurta's own collar: the jacket's band collar replaces it`).replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb *= 1. - .4 * (1. - smoothstep(0., .035, -edge)) * step(edge, 0.);`);
  };
  kmat.needsUpdate = true;
  // the band collar: a short standing ring round the neck base, open a finger's width at the front, skinned to the neck
  const neckI = k.skeleton.bones.findIndex(b => /^Neck_/.test(b.name)), chestI = k.skeleton.bones.findIndex(b => /^Spine2/.test(b.name));
  // sized to the neck (about 6.5 cm radius on a 48 cm torso), centred on the neck bone, flaring a little where it meets the jacket
  const rx = .145, rz = .135, fc = neck.clone().sub(hips).dot(fwd) / len + .012;
  const SEG = 28, gap = .1, ringH = [.972, .995, 1.03, 1.06], cpos: number[] = [], cnrm: number[] = [], cjk: number[] = [], cskI: number[] = [], cskW: number[] = [], cidx: number[] = [];
  const toLocal = k.bindMatrix.clone().invert(), toLocalN = new THREE.Matrix3().getNormalMatrix(toLocal);
  ringH.forEach((rh, r) => { const taper = [1.32, 1.06, 1.0, .98][r];
    for (let j = 0; j <= SEG; j++) { const a = -Math.PI + gap + (2 * Math.PI - 2 * gap) * j / SEG; // a = 0 is the back, ±π the front
      const sx = Math.sin(a) * rx * taper, fz = fc - Math.cos(a) * rz * taper;
      const pnt = hips.clone().addScaledVector(up, rh * len).addScaledVector(lat, sx * len).addScaledVector(fwd, fz * len).applyMatrix4(toLocal);
      const nn = lat.clone().multiplyScalar(Math.sin(a) / rx).addScaledVector(fwd, -Math.cos(a) / rz).normalize().applyMatrix3(toLocalN).normalize();
      cpos.push(pnt.x, pnt.y, pnt.z); cnrm.push(nn.x, nn.y, nn.z); cjk.push(rh + (1.11 - 1.06), sx, Math.cos(a) < 0 ? .1 : -.1, -1);
      const w = r === 0 ? .5 : 1; cskI.push(neckI, Math.max(chestI, 0), 0, 0); cskW.push(w, 1 - w, 0, 0); } });
  for (let r = 0; r < ringH.length - 1; r++) for (let j = 0; j < SEG; j++) { const a = r * (SEG + 1) + j, b = a + SEG + 1; cidx.push(a, b, a + 1, a + 1, b, b + 1); }
  const cgeo = new THREE.BufferGeometry();
  cgeo.setAttribute('position', new THREE.Float32BufferAttribute(cpos, 3)); cgeo.setAttribute('normal', new THREE.Float32BufferAttribute(cnrm, 3));
  cgeo.setAttribute('jk', new THREE.Float32BufferAttribute(cjk, 4)); cgeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(cskI, 4)); cgeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(cskW, 4));
  cgeo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(cpos.length / 3 * 2).fill(.5), 2)); cgeo.setIndex(cidx);
  const collar = new THREE.SkinnedMesh(cgeo, mat); collar.name = 'sadri-collar';
  collar.bind(k.skeleton, k.bindMatrix); collar.castShadow = true; collar.frustumCulled = false;
  collar.position.copy(k.position); collar.quaternion.copy(k.quaternion); collar.scale.copy(k.scale); k.parent!.add(collar);
  const jacket = new THREE.SkinnedMesh(geo, mat); jacket.name = 'sadri';
  jacket.bind(k.skeleton, k.bindMatrix); jacket.castShadow = true; jacket.frustumCulled = false;
  jacket.position.copy(k.position); jacket.quaternion.copy(k.quaternion); jacket.scale.copy(k.scale);
  k.parent!.add(jacket);
  return { jacket, mat };
}
