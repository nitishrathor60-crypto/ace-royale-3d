import * as THREE from 'three';
import { COURT } from './physics.js';
import {
  createCourtTexture,
  createApronTexture,
  createBumpTexture,
  createNetTexture,
  createSkyTexture,
  createLedBoardTexture,
} from './textures.js';

export function buildStadium(scene, court, timeOfDay = 'day', quality = 'high', maxAniso = 8) {
  const group = new THREE.Group();
  const disposables = [];
  const track = (obj) => {
    disposables.push(obj);
    return obj;
  };

  // --- Sky dome ---
  const skyGeo = track(new THREE.SphereGeometry(165, 36, 20));
  const skyTex = track(createSkyTexture(timeOfDay));
  const skyMat = track(new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false }));
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // Subtle atmospheric haze
  const fogColor = timeOfDay === 'night' ? 0x0b162a : timeOfDay === 'golden' ? 0xd98f61 : 0xbfdcf4;
  scene.fog = new THREE.FogExp2(fogColor, timeOfDay === 'night' ? 0.0072 : 0.0042);

  // --- Cinematic Three-Point + Hemisphere Lighting ---
  const hemiSky = timeOfDay === 'night' ? 0x385896 : timeOfDay === 'golden' ? 0xffc68f : 0xc0e1ff;
  const hemiGround = timeOfDay === 'night' ? 0x182235 : court.surface === 'clay' ? 0x994a28 : court.surface === 'grass' ? 0x2c5d2f : 0x1f436e;
  group.add(new THREE.HemisphereLight(hemiSky, hemiGround, timeOfDay === 'night' ? 0.9 : 1.05));

  const sun = new THREE.DirectionalLight(
    timeOfDay === 'night' ? 0xebf3ff : timeOfDay === 'golden' ? 0xffc582 : 0xfffaf2,
    timeOfDay === 'night' ? 1.7 : timeOfDay === 'golden' ? 2.3 : 2.5
  );
  sun.position.set(
    timeOfDay === 'golden' ? 28 : 17,
    timeOfDay === 'golden' ? 13 : timeOfDay === 'night' ? 32 : 29,
    timeOfDay === 'golden' ? 16 : 13
  );
  sun.castShadow = quality !== 'low';
  if (sun.castShadow) {
    const sMap = quality === 'ultra' ? 2048 : quality === 'high' ? 2048 : 1024;
    sun.shadow.mapSize.set(sMap, sMap);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 90;
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 26;
    sun.shadow.camera.bottom = -26;
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.025;
  }
  group.add(sun);

  const rim = new THREE.DirectionalLight(timeOfDay === 'night' ? 0x7cb9ff : 0xfff0d4, timeOfDay === 'night' ? 0.85 : 0.48);
  rim.position.set(-18, 16, -24);
  group.add(rim);

  // --- Apron & High-Res PBR Playable Court ---
  const apronTex = track(createApronTexture(court, maxAniso));
  const bumpTex = track(createBumpTexture(court.surface, maxAniso));
  const apronMat = track(new THREE.MeshStandardMaterial({
    map: apronTex,
    bumpMap: bumpTex,
    bumpScale: court.surface === 'clay' ? 0.05 : court.surface === 'grass' ? 0.038 : 0.02,
    roughness: court.surface === 'clay' ? 0.96 : court.surface === 'grass' ? 0.92 : 0.78,
    metalness: 0.02,
  }));
  const apron = new THREE.Mesh(track(new THREE.PlaneGeometry(66, 80)), apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.015;
  apron.receiveShadow = true;
  group.add(apron);

  const courtTex = track(createCourtTexture(court, maxAniso));
  const courtMat = track(new THREE.MeshStandardMaterial({
    map: courtTex,
    bumpMap: bumpTex,
    bumpScale: court.surface === 'clay' ? 0.045 : court.surface === 'grass' ? 0.034 : 0.018,
    roughness: court.surface === 'clay' ? 0.95 : court.surface === 'grass' ? 0.9 : 0.7,
    metalness: 0.03,
  }));
  const surface = new THREE.Mesh(track(new THREE.PlaneGeometry(COURT.HALF_WIDTH_DOUBLES * 2, COURT.HALF_LENGTH * 2)), courtMat);
  surface.rotation.x = -Math.PI / 2;
  surface.receiveShadow = true;
  group.add(surface);

  // --- Crisp Painted Lines (textured integration) ---
  const lineMat = track(new THREE.MeshStandardMaterial({
    color: court.lineColor,
    roughness: 0.52,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  }));
  const addLine = (w, l, x, z) => {
    const m = new THREE.Mesh(track(new THREE.PlaneGeometry(w, l)), lineMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.008, z);
    m.receiveShadow = true;
    group.add(m);
  };
  const lw = 0.095;
  const HLD = COURT.HALF_LENGTH;
  const HWS = COURT.HALF_WIDTH_SINGLES;
  const HWD = COURT.HALF_WIDTH_DOUBLES;
  const SL = COURT.SERVICE_LINE;

  addLine(HWD * 2 + lw, lw * 1.15, 0, HLD);
  addLine(HWD * 2 + lw, lw * 1.15, 0, -HLD);
  addLine(lw, 0.35, 0, HLD - 0.17);
  addLine(lw, 0.35, 0, -HLD + 0.17);
  addLine(lw, HLD * 2, HWD, 0);
  addLine(lw, HLD * 2, -HWD, 0);
  addLine(lw, HLD * 2, HWS, 0);
  addLine(lw, HLD * 2, -HWS, 0);
  addLine(HWS * 2, lw, 0, SL);
  addLine(HWS * 2, lw, 0, -SL);
  addLine(lw, SL * 2, 0, 0);

  // --- Pro Catenary Tennis Net ---
  const netGroup = new THREE.Group();
  const netTex = track(createNetTexture());
  const netW = HWD * 2 + 1.45;
  const netGeo = track(new THREE.PlaneGeometry(netW, 1.0, 28, 4));
  // Subtle real parabolic sag toward the center strap
  const nPos = netGeo.attributes.position;
  for (let i = 0; i < nPos.count; i++) {
    const x = nPos.getX(i);
    const y = nPos.getY(i);
    if (y > 0) {
      const ratio = Math.abs(x) / (netW / 2);
      nPos.setY(i, y - (1 - ratio * ratio) * 0.11);
    }
  }
  netGeo.computeVertexNormals();
  const netMat = track(new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    alphaTest: 0.08,
    side: THREE.DoubleSide,
    roughness: 0.65,
  }));
  const netMesh = new THREE.Mesh(netGeo, netMat);
  netMesh.position.y = 0.51;
  netMesh.castShadow = true;
  netGroup.add(netMesh);

  // Curved vinyl headband tape following sag
  const tapePts = [];
  for (let i = -14; i <= 14; i++) {
    const u = i / 14;
    const x = u * (netW / 2);
    const y = 1.04 - (1 - u * u) * 0.11;
    tapePts.push(new THREE.Vector3(x, y, 0));
  }
  const tapeCurve = new THREE.CatmullRomCurve3(tapePts);
  const tapeMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.42 }));
  const tape = new THREE.Mesh(track(new THREE.TubeGeometry(tapeCurve, 32, 0.036, 8, false)), tapeMat);
  tape.castShadow = true;
  netGroup.add(tape);

  const strap = new THREE.Mesh(track(new THREE.BoxGeometry(0.065, 0.94, 0.06)), tapeMat);
  strap.position.set(0, 0.47, 0);
  netGroup.add(strap);

  const postMat = track(new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.78, roughness: 0.25 }));
  [-HWD - 0.74, HWD + 0.74].forEach((px) => {
    const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.072, 0.082, 1.13, 14)), postMat);
    post.position.set(px, 0.565, 0);
    post.castShadow = true;
    netGroup.add(post);
    const cap = new THREE.Mesh(track(new THREE.SphereGeometry(0.078, 12, 8)), track(new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 0.85, roughness: 0.22 })));
    cap.position.set(px, 1.14, 0);
    netGroup.add(cap);
  });
  group.add(netGroup);

  // --- Curved 360° Oval Grand Slam Stadium Amphitheater ---
  const rxBase = 17.6;
  const rzBase = 23.6;
  const segs = 48;
  // Curved stepped stadium bowl with crisp darker riser contrast so crowd never floats
  const concreteMat = track(new THREE.MeshStandardMaterial({
    color: timeOfDay === 'night' ? '#0f172a' : '#1e293b',
    roughness: 0.9,
    metalness: 0.1,
  }));
  const seatDeckMat = track(new THREE.MeshStandardMaterial({
    color: timeOfDay === 'night' ? '#172554' : court.apronColor,
    roughness: 0.78,
    metalness: 0.08,
  }));
  const steelMat = track(new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.75,
    roughness: 0.28,
  }));
  const glassMat = track(new THREE.MeshPhysicalMaterial({
    color: timeOfDay === 'night' ? '#0ea5e9' : '#1e3a5f',
    roughness: 0.14,
    metalness: 0.35,
    transparent: true,
    opacity: 0.68,
  }));

  // Sealed LED perimeter ribbon around the court (zero corner gaps!)
  const ledTex = track(createLedBoardTexture(court, court.name.toUpperCase()));
  const ledMat = track(new THREE.MeshBasicMaterial({ map: ledTex, side: THREE.DoubleSide }));
  const makeBackWall = (w, z, rotY) => {
    const m = new THREE.Mesh(track(new THREE.PlaneGeometry(w, 1.38)), ledMat);
    m.position.set(0, 0.69, z);
    m.rotation.y = rotY;
    group.add(m);
  };
  makeBackWall(28.5, -19.2, 0);
  makeBackWall(28.5, 19.2, Math.PI);
  const makeSideWall = (l, x, rotY) => {
    const m = new THREE.Mesh(track(new THREE.PlaneGeometry(l, 1.38)), ledMat);
    m.position.set(x, 0.69, 0);
    m.rotation.y = rotY;
    group.add(m);
  };
  makeSideWall(38.5, -14.2, Math.PI / 2);
  makeSideWall(38.5, 14.2, -Math.PI / 2);

  // Curved stepped tiers forming an oval Grand Slam bowl
  const tiers = 7;
  for (let t = 0; t < tiers; t++) {
    const rOuter = 1 + t * 0.115;
    const hY = 0.9 + t * 1.1;
    const ringGeo = track(new THREE.CylinderGeometry(1, 1, 1.1, segs, 1, true));
    const ring = new THREE.Mesh(ringGeo, t % 2 === 0 ? concreteMat : seatDeckMat);
    ring.scale.set(rxBase * rOuter, 1, rzBase * rOuter);
    ring.position.y = hY;
    group.add(ring);

    // Step cap ledge
    const capGeo = track(new THREE.RingGeometry(0.92, 1.01, segs));
    const cap = new THREE.Mesh(capGeo, concreteMat);
    cap.rotation.x = -Math.PI / 2;
    cap.scale.set(rxBase * rOuter * 1.09, rzBase * rOuter * 1.09, 1);
    cap.position.y = hY + 0.55;
    cap.receiveShadow = true;
    group.add(cap);
  }

  // Luxury Glass Hospitality Suite Ring
  const suiteRing = new THREE.Mesh(track(new THREE.CylinderGeometry(1, 1, 2.2, segs, 1, true)), glassMat);
  suiteRing.scale.set(rxBase * 1.72, 1, rzBase * 1.72);
  suiteRing.position.y = 8.9;
  group.add(suiteRing);

  // Iconic Grand Slam Cantilevered Curved Stadium Roof Canopy
  const roofOuter = track(new THREE.RingGeometry(0.72, 1.08, segs));
  const roof = new THREE.Mesh(roofOuter, track(new THREE.MeshStandardMaterial({ color: timeOfDay === 'night' ? '#0f172a' : '#e2e8f0', roughness: 0.48, metalness: 0.45, side: THREE.DoubleSide })));
  roof.rotation.x = -Math.PI / 2;
  roof.scale.set(rxBase * 1.85, rzBase * 1.85, 1);
  roof.position.y = 12.2;
  group.add(roof);

  // Architectural roof truss ribs
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rib = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.4, 9.2)), steelMat);
    rib.position.set(Math.cos(a) * rxBase * 1.56, 12.0, Math.sin(a) * rzBase * 1.56);
    rib.rotation.y = -a + Math.PI / 2;
    group.add(rib);
  }

  // --- Instanced Seated Realistic Crowd (shoulders + heads) ---
  const specData = [];
  const palette = [0x1d4ed8, 0x0f172a, 0xdc2626, 0xf8fafc, 0xf59e0b, 0x059669, 0x7c3aed, 0x475569, 0xe11d48, 0x0ea5e9];
  const skinPalette = [0xf1c7a5, 0xdca57c, 0xb97e57, 0x8d5b3e];
  const skipProb = quality === 'low' ? 0.25 : 0.08;

  for (let t = 0; t < tiers; t++) {
    const rFactor = 1.03 + t * 0.115;
    const y = 1.48 + t * 1.1;
    const count = Math.floor(42 + t * 7);
    for (let i = 0; i < count; i++) {
      if (Math.random() < skipProb) continue;
      const a = (i / count) * Math.PI * 2;
      // Leave clean sightline camera corridor behind +Z slightly lower
      if (t <= 1 && Math.sin(a) > 0.85 && Math.abs(Math.cos(a)) < 0.25) continue;
      const sx = Math.cos(a) * rxBase * rFactor;
      const sz = Math.sin(a) * rzBase * rFactor;
      specData.push({
        x: sx, y, z: sz,
        yaw: Math.atan2(-sx, -sz),
        phase: Math.random() * Math.PI * 2,
        shirt: new THREE.Color(palette[Math.floor(Math.random() * palette.length)]),
        skin: new THREE.Color(skinPalette[Math.floor(Math.random() * skinPalette.length)]),
      });
    }
  }

  const dummy = new THREE.Object3D();
  const bodyInst = new THREE.InstancedMesh(
    track(new THREE.BoxGeometry(0.46, 0.56, 0.3)),
    track(new THREE.MeshStandardMaterial({ roughness: 0.82 })),
    specData.length
  );
  const headInst = new THREE.InstancedMesh(
    track(new THREE.SphereGeometry(0.155, 8, 6)),
    track(new THREE.MeshStandardMaterial({ roughness: 0.65 })),
    specData.length
  );
  specData.forEach((sp, i) => {
    dummy.position.set(sp.x, sp.y + 0.25, sp.z);
    dummy.rotation.set(0, sp.yaw, 0);
    dummy.updateMatrix();
    bodyInst.setMatrixAt(i, dummy.matrix);
    bodyInst.setColorAt(i, sp.shirt);

    dummy.position.set(sp.x, sp.y + 0.68, sp.z);
    dummy.updateMatrix();
    headInst.setMatrixAt(i, dummy.matrix);
    headInst.setColorAt(i, sp.skin);
  });
  bodyInst.instanceMatrix.needsUpdate = true;
  headInst.instanceMatrix.needsUpdate = true;
  if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
  if (headInst.instanceColor) headInst.instanceColor.needsUpdate = true;
  group.add(bodyInst, headInst);

  // --- Stadium Floodlight Banks (integrated on roof edge!) ---
  const bulbMat = track(new THREE.MeshBasicMaterial({ color: timeOfDay === 'night' ? 0xffffff : 0xdbeafe }));
  [[-16, -22], [16, -22], [-16, 22], [16, 22]].forEach(([tx, tz]) => {
    const housing = new THREE.Mesh(track(new THREE.BoxGeometry(6.4, 1.9, 0.45)), postMat);
    housing.position.set(tx, 13.8, tz);
    housing.lookAt(0, 0, 0);
    group.add(housing);
    const led = new THREE.Mesh(track(new THREE.PlaneGeometry(5.9, 1.45)), bulbMat);
    led.position.set(0, 0, 0.25);
    housing.add(led);
    if (timeOfDay === 'night' && quality !== 'low') {
      const spot = new THREE.PointLight(0xdbeafe, 65, 52, 1.4);
      spot.position.set(tx * 0.85, 13.2, tz * 0.85);
      group.add(spot);
    }
  });

  // --- Courtside Umpire High-Chair with Sun Canopy ---
  const chair = new THREE.Group();
  const frameMat = track(new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6, roughness: 0.35 }));
  const seat = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.14, 0.86)), frameMat);
  seat.position.y = 2.08;
  chair.add(seat);
  const back = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.62, 0.12)), frameMat);
  back.position.set(0, 2.42, -0.38);
  chair.add(back);
  // Canopy umbrella over umpire
  const canopyPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 1.65, 8)), steelMat);
  canopyPole.position.set(0, 2.9, -0.42);
  chair.add(canopyPole);
  const canopy = new THREE.Mesh(track(new THREE.ConeGeometry(1.05, 0.34, 8)), track(new THREE.MeshStandardMaterial({ color: court.inColor, roughness: 0.65 })));
  canopy.position.set(0, 3.65, -0.1);
  canopy.castShadow = true;
  chair.add(canopy);
  [[-0.38, -0.34], [0.38, -0.34], [-0.38, 0.34], [0.38, 0.34]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.042, 0.048, 2.08, 8)), frameMat);
    leg.position.set(lx, 1.04, lz);
    leg.castShadow = true;
    chair.add(leg);
  });
  const umpBody = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.2, 0.42, 5, 10)), track(new THREE.MeshStandardMaterial({ color: '#1e40af', roughness: 0.7 })));
  umpBody.position.set(0, 2.48, 0);
  chair.add(umpBody);
  const umpHead = new THREE.Mesh(track(new THREE.SphereGeometry(0.155, 12, 10)), track(new THREE.MeshStandardMaterial({ color: '#e5b89a', roughness: 0.55 })));
  umpHead.position.set(0, 2.94, 0);
  chair.add(umpHead);
  chair.position.set(-HWD - 1.75, 0, 0);
  chair.rotation.y = Math.PI / 2;
  group.add(chair);

  // --- Courtside Player Benches with Parasols, Coolers & Racket Bags ---
  const buildBench = (zPos) => {
    const bg = new THREE.Group();
    const bench = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.48, 2.1)), frameMat);
    bench.position.y = 0.24;
    bench.castShadow = true;
    bg.add(bench);
    // Cooler box
    const cooler = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.44, 0.58)), track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 })));
    cooler.position.set(0.05, 0.22, -1.5);
    cooler.castShadow = true;
    bg.add(cooler);
    // Racket bag leaning neatly beside the bench on the court apron
    const bag = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.34, 0.78)), track(new THREE.MeshStandardMaterial({ color: court.inColor, roughness: 0.6 })));
    bag.position.set(0.56, 0.17, 0.52);
    bag.castShadow = true;
    bg.add(bag);
    // Parasol umbrella
    const pPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 8)), steelMat);
    pPole.position.set(-0.22, 1.2, 0);
    bg.add(pPole);
    const umb = new THREE.Mesh(track(new THREE.ConeGeometry(1.38, 0.42, 10)), track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 })));
    umb.position.set(-0.22, 2.42, 0);
    umb.castShadow = true;
    bg.add(umb);
    bg.position.set(-HWD - 2.35, 0, zPos);
    group.add(bg);
  };
  buildBench(-3.4);
  buildBench(3.4);

  // --- Corner Ball Kids in Uniform ---
  const bkShirt = track(new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.65 }));
  const bkShorts = track(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.75 }));
  const bkSkin = track(new THREE.MeshStandardMaterial({ color: '#d8a583', roughness: 0.55 }));
  [[-9.8, -16.2], [9.8, -16.2], [-9.8, 16.2], [9.8, 16.2]].forEach(([bx, bz]) => {
    const bk = new THREE.Group();
    const legs = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.12, 0.52, 8)), bkShorts);
    legs.position.y = 0.26;
    bk.add(legs);
    const torso = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.18, 0.34, 4, 8)), bkShirt);
    torso.position.y = 0.72;
    bk.add(torso);
    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.14, 10, 8)), bkSkin);
    head.position.y = 1.15;
    bk.add(head);
    bk.position.set(bx, 0, bz);
    bk.lookAt(0, 0, 0);
    group.add(bk);
  });

  // --- Iconic Live 3D Grand Slam Scoreboard ---
  const sbCanvas = document.createElement('canvas');
  sbCanvas.width = 512;
  sbCanvas.height = 192;
  const sbCtx = sbCanvas.getContext('2d');
  const sbTex = track(new THREE.CanvasTexture(sbCanvas));
  sbTex.colorSpace = THREE.SRGBColorSpace;
  const sbFrame = new THREE.Mesh(track(new THREE.BoxGeometry(11.4, 4.3, 0.4)), postMat);
  sbFrame.position.set(0, 6.9, -22.2);
  group.add(sbFrame);
  const sbScreen = new THREE.Mesh(track(new THREE.PlaneGeometry(10.8, 3.8)), track(new THREE.MeshBasicMaterial({ map: sbTex })));
  sbScreen.position.set(0, 0, 0.22);
  sbFrame.add(sbScreen);

  const updateScoreboard = (p0Name, p1Name, labels, serveIdx, title) => {
    sbCtx.fillStyle = '#070e1c';
    sbCtx.fillRect(0, 0, 512, 192);
    sbCtx.fillStyle = court.inColor;
    sbCtx.fillRect(0, 0, 512, 42);
    sbCtx.fillStyle = '#f4c95d';
    sbCtx.font = 'bold 20px Oswald, Inter, Arial, sans-serif';
    sbCtx.textAlign = 'center';
    sbCtx.fillText(title || court.name.toUpperCase(), 256, 28);

    const drawRow = (y, name, sets, games, pts, serving) => {
      sbCtx.fillStyle = serving ? 'rgba(244, 201, 93, 0.16)' : 'rgba(255,255,255,0.03)';
      sbCtx.fillRect(16, y, 480, 58);
      if (serving) {
        sbCtx.fillStyle = '#f4c95d';
        sbCtx.beginPath();
        sbCtx.arc(38, y + 29, 7, 0, Math.PI * 2);
        sbCtx.fill();
      }
      sbCtx.fillStyle = '#ffffff';
      sbCtx.textAlign = 'left';
      sbCtx.font = 'bold 26px Oswald, Inter, Arial, sans-serif';
      sbCtx.fillText((name || 'PLAYER').slice(0, 14).toUpperCase(), 60, y + 38);

      sbCtx.textAlign = 'center';
      sbCtx.fillStyle = '#94a3b8';
      sbCtx.font = 'bold 24px Inter, Arial, sans-serif';
      sbCtx.fillText(String(sets), 336, y + 37);
      sbCtx.fillStyle = '#e2e8f0';
      sbCtx.fillText(String(games), 392, y + 37);
      sbCtx.fillStyle = '#f4c95d';
      sbCtx.font = 'bold 31px Oswald, Arial, sans-serif';
      sbCtx.fillText(pts, 456, y + 39);
    };
    drawRow(54, p0Name, labels.setsWon[0], labels.games[0], labels.ptLabels[0], serveIdx === 0);
    drawRow(122, p1Name, labels.setsWon[1], labels.games[1], labels.ptLabels[1], serveIdx === 1);
    sbTex.needsUpdate = true;
  };
  updateScoreboard('PLAYER 1', 'PLAYER 2', { setsWon: [0, 0], games: [0, 0], ptLabels: ['0', '0'] }, 0, court.name.toUpperCase());

  scene.add(group);

  let netRipple = 0;
  let crowdExcite = 0;

  return {
    group,
    ledTex,
    updateScoreboard,
    triggerNetRipple() { netRipple = 1.0; },
    exciteCrowd(amount = 1.0) { crowdExcite = Math.max(crowdExcite, amount); },
    update(dt, time) {
      ledTex.offset.x = (time * 0.025) % 1;
      if (netRipple > 0) {
        netRipple = Math.max(0, netRipple - dt * 2.4);
        netMesh.position.z = Math.sin(time * 42) * 0.14 * netRipple;
        tape.position.z = netMesh.position.z * 0.7;
      } else {
        netMesh.position.z = 0;
        tape.position.z = 0;
      }
      if (crowdExcite > 0.02) {
        crowdExcite = Math.max(0, crowdExcite - dt * 0.55);
        for (let i = 0; i < specData.length; i += 2) {
          const sp = specData[i];
          const bounce = Math.abs(Math.sin(time * 7.8 + sp.phase)) * 0.34 * crowdExcite;
          dummy.position.set(sp.x, sp.y + 0.25 + bounce, sp.z);
          dummy.rotation.set(0, sp.yaw, 0);
          dummy.updateMatrix();
          bodyInst.setMatrixAt(i, dummy.matrix);
          dummy.position.set(sp.x, sp.y + 0.68 + bounce, sp.z);
          dummy.updateMatrix();
          headInst.setMatrixAt(i, dummy.matrix);
        }
        bodyInst.instanceMatrix.needsUpdate = true;
        headInst.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      scene.remove(group);
      disposables.forEach((d) => d.dispose?.());
    },
  };
}
