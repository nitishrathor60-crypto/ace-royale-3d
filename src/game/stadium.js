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

export function buildStadium(scene, court, timeOfDay = 'day', quality = 'high') {
  const group = new THREE.Group();
  const disposables = [];

  const track = (obj) => {
    disposables.push(obj);
    return obj;
  };

  // --- Sky dome ---
  const skyGeo = track(new THREE.SphereGeometry(140, 32, 18));
  const skyTex = track(createSkyTexture(timeOfDay));
  const skyMat = track(new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false }));
  const sky = new THREE.Mesh(skyGeo, skyMat);
  group.add(sky);

  // Fog for atmospheric depth
  const fogColor = timeOfDay === 'night' ? 0x0c1930 : timeOfDay === 'golden' ? 0xe09665 : 0xbad9f2;
  scene.fog = new THREE.FogExp2(fogColor, timeOfDay === 'night' ? 0.0085 : 0.0052);

  // --- Lighting rig ---
  const hemiSky = timeOfDay === 'night' ? 0x2d4a7d : timeOfDay === 'golden' ? 0xffbf80 : 0xaad8ff;
  const hemiGround = timeOfDay === 'night' ? 0x162133 : court.surface === 'clay' ? 0x8f4528 : court.surface === 'grass' ? 0x29542b : 0x1c3d66;
  const hemi = new THREE.HemisphereLight(hemiSky, hemiGround, timeOfDay === 'night' ? 0.85 : 0.95);
  group.add(hemi);

  const sun = new THREE.DirectionalLight(
    timeOfDay === 'night' ? 0xeaf2ff : timeOfDay === 'golden' ? 0xffc78a : 0xfffaf0,
    timeOfDay === 'night' ? 1.55 : timeOfDay === 'golden' ? 2.1 : 2.35
  );
  sun.position.set(
    timeOfDay === 'golden' ? 28 : 16,
    timeOfDay === 'golden' ? 14 : timeOfDay === 'night' ? 30 : 28,
    timeOfDay === 'golden' ? 18 : 12
  );
  sun.castShadow = quality !== 'low';
  if (sun.castShadow) {
    const sMap = quality === 'ultra' ? 2048 : 1024;
    sun.shadow.mapSize.set(sMap, sMap);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 85;
    sun.shadow.camera.left = -20;
    sun.shadow.camera.right = 20;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -24;
    sun.shadow.bias = -0.0005;
  }
  group.add(sun);

  // Subtle rim light for night/dramatic separation
  const rim = new THREE.DirectionalLight(timeOfDay === 'night' ? 0x7cb9ff : 0xfff1d6, timeOfDay === 'night' ? 0.75 : 0.45);
  rim.position.set(-18, 15, -22);
  group.add(rim);

  // --- Apron & Outer Surround ---
  const apronTex = track(createApronTexture(court));
  const bumpTex = track(createBumpTexture(court.surface));
  const apronGeo = track(new THREE.PlaneGeometry(56, 70));
  const apronMat = track(new THREE.MeshStandardMaterial({
    map: apronTex,
    bumpMap: bumpTex,
    bumpScale: court.surface === 'clay' ? 0.045 : court.surface === 'grass' ? 0.035 : 0.018,
    roughness: court.surface === 'clay' ? 0.96 : court.surface === 'grass' ? 0.92 : 0.78,
    metalness: 0.02,
  }));
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.015;
  apron.receiveShadow = true;
  group.add(apron);

  // --- Playable Court Surface ---
  const courtTex = track(createCourtTexture(court));
  const courtGeo = track(new THREE.PlaneGeometry(COURT.HALF_WIDTH_DOUBLES * 2, COURT.HALF_LENGTH * 2));
  const courtMat = track(new THREE.MeshStandardMaterial({
    map: courtTex,
    bumpMap: bumpTex,
    bumpScale: court.surface === 'clay' ? 0.04 : court.surface === 'grass' ? 0.032 : 0.015,
    roughness: court.surface === 'clay' ? 0.95 : court.surface === 'grass' ? 0.9 : 0.72,
    metalness: 0.04,
  }));
  const surface = new THREE.Mesh(courtGeo, courtMat);
  surface.rotation.x = -Math.PI / 2;
  surface.receiveShadow = true;
  group.add(surface);

  // --- Crisp Painted Court Lines ---
  const lineMat = track(new THREE.MeshStandardMaterial({
    color: court.lineColor,
    roughness: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  }));
  const addLine = (w, l, x, z) => {
    const g = track(new THREE.PlaneGeometry(w, l));
    const m = new THREE.Mesh(g, lineMat);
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

  // Baselines + center hash
  addLine(HWD * 2 + lw, lw * 1.15, 0, HLD);
  addLine(HWD * 2 + lw, lw * 1.15, 0, -HLD);
  addLine(lw, 0.35, 0, HLD - 0.17);
  addLine(lw, 0.35, 0, -HLD + 0.17);
  // Doubles sidelines
  addLine(lw, HLD * 2, HWD, 0);
  addLine(lw, HLD * 2, -HWD, 0);
  // Singles sidelines
  addLine(lw, HLD * 2, HWS, 0);
  addLine(lw, HLD * 2, -HWS, 0);
  // Service lines
  addLine(HWS * 2, lw, 0, SL);
  addLine(HWS * 2, lw, 0, -SL);
  // Center service line
  addLine(lw, SL * 2, 0, 0);

  // --- Net Assembly (with ripple reference) ---
  const netGroup = new THREE.Group();
  const netTex = track(createNetTexture());
  const netGeo = track(new THREE.PlaneGeometry(HWD * 2 + 1.35, 1.0, 24, 4));
  const netMat = track(new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    alphaTest: 0.1,
    side: THREE.DoubleSide,
    roughness: 0.7,
  }));
  const netMesh = new THREE.Mesh(netGeo, netMat);
  netMesh.position.y = 0.51;
  netMesh.castShadow = true;
  netGroup.add(netMesh);

  // Top tape band
  const tapeGeo = track(new THREE.BoxGeometry(HWD * 2 + 1.35, 0.085, 0.06));
  const tapeMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 }));
  const tape = new THREE.Mesh(tapeGeo, tapeMat);
  tape.position.y = 0.99;
  tape.castShadow = true;
  netGroup.add(tape);

  // Center strap
  const strap = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.96, 0.075)), tapeMat);
  strap.position.set(0, 0.48, 0);
  netGroup.add(strap);

  // Steel posts
  const postMat = track(new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.75, roughness: 0.3 }));
  [-HWD - 0.72, HWD + 0.72].forEach((px) => {
    const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.075, 0.085, 1.12, 12)), postMat);
    post.position.set(px, 0.56, 0);
    post.castShadow = true;
    netGroup.add(post);
  });
  group.add(netGroup);

  // --- Animated LED Perimeter Boards ---
  const ledTex = track(createLedBoardTexture(court, court.name.toUpperCase()));
  const ledMat = track(new THREE.MeshBasicMaterial({ map: ledTex }));
  const backBoardGeo = track(new THREE.BoxGeometry(28, 1.15, 0.25));
  const b1 = new THREE.Mesh(backBoardGeo, ledMat);
  b1.position.set(0, 0.58, -19.2);
  group.add(b1);
  const b2 = new THREE.Mesh(backBoardGeo, ledMat);
  b2.position.set(0, 0.58, 19.2);
  b2.rotation.y = Math.PI;
  group.add(b2);

  const sideBoardGeo = track(new THREE.BoxGeometry(38, 1.15, 0.25));
  const s1 = new THREE.Mesh(sideBoardGeo, ledMat);
  s1.position.set(-14.2, 0.58, 0);
  s1.rotation.y = Math.PI / 2;
  group.add(s1);
  const s2 = new THREE.Mesh(sideBoardGeo, ledMat);
  s2.position.set(14.2, 0.58, 0);
  s2.rotation.y = -Math.PI / 2;
  group.add(s2);

  // --- Tiered Stadium Bowl Architecture ---
  const concreteMat = track(new THREE.MeshStandardMaterial({
    color: timeOfDay === 'night' ? '#1c2536' : '#334155',
    roughness: 0.9,
    metalness: 0.08,
  }));
  const trimMat = track(new THREE.MeshStandardMaterial({
    color: court.inColor,
    roughness: 0.5,
    metalness: 0.25,
  }));

  const buildStand = (w, zPos, rotY, tiers = 6) => {
    const sg = new THREE.Group();
    for (let t = 0; t < tiers; t++) {
      const step = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.95, 1.7)), concreteMat);
      step.position.set(0, 0.7 + t * 0.95, -t * 1.45);
      step.receiveShadow = true;
      sg.add(step);
    }
    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(w + 2, 0.55, 6.2)), trimMat);
    roof.position.set(0, 2.2 + tiers * 0.95, -tiers * 1.05);
    sg.add(roof);
    sg.position.set(0, 0, zPos);
    sg.rotation.y = rotY;
    group.add(sg);
  };
  buildStand(36, -21, 0, 7);
  buildStand(36, 21, Math.PI, 4);
  buildStand(40, 0, Math.PI / 2, 6);
  // Adjust side stand X positions cleanly
  group.children[group.children.length - 1].position.set(-16.2, 0, 0);
  buildStand(40, 0, -Math.PI / 2, 6);
  group.children[group.children.length - 1].position.set(16.2, 0, 0);

  // --- Instanced Animated Crowd ---
  const spectatorPositions = [];
  const spectatorColors = [];
  const palette = [0xef4444, 0x3b82f6, 0xf8fafc, 0xfacc15, 0x10b981, 0xf97316, 0xa855f7, 0xe2e8f0, 0x0ea5e9, 0xec4899];
  const density = quality === 'low' ? 1.7 : quality === 'ultra' ? 0.95 : 1.25;

  const pushRow = (count, xFn, zFn, y) => {
    for (let i = 0; i < count; i++) {
      if (Math.random() < 0.09) continue; // natural gaps
      spectatorPositions.push({ x: xFn(i), y, z: zFn(i), phase: Math.random() * Math.PI * 2 });
      spectatorColors.push(new THREE.Color(palette[Math.floor(Math.random() * palette.length)]));
    }
  };
  for (let t = 0; t < 7; t++) {
    const y = 1.65 + t * 0.95;
    const nBack = Math.floor(32 / density);
    pushRow(nBack, (i) => -15 + (i / Math.max(1, nBack - 1)) * 30, () => -21 - t * 1.45, y);
    if (t < 6) {
      const nSide = Math.floor(30 / density);
      pushRow(nSide, () => -16.2 - t * 1.45, (i) => -16.5 + (i / Math.max(1, nSide - 1)) * 33, y);
      pushRow(nSide, () => 16.2 + t * 1.45, (i) => -16.5 + (i / Math.max(1, nSide - 1)) * 33, y);
    }
  }

  const crowdGeo = track(new THREE.CapsuleGeometry(0.22, 0.34, 4, 6));
  const crowdMat = track(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 }));
  const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, spectatorPositions.length);
  const dummy = new THREE.Object3D();
  spectatorPositions.forEach((sp, i) => {
    dummy.position.set(sp.x, sp.y, sp.z);
    dummy.updateMatrix();
    crowd.setMatrixAt(i, dummy.matrix);
    crowd.setColorAt(i, spectatorColors[i]);
  });
  crowd.instanceMatrix.needsUpdate = true;
  if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
  group.add(crowd);

  // --- Stadium Floodlight Towers ---
  const towerMat = track(new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.65, roughness: 0.35 }));
  const bulbColor = timeOfDay === 'night' ? '#f8fafc' : '#cbd5e1';
  const bulbMat = track(new THREE.MeshBasicMaterial({ color: bulbColor }));
  const towerPos = [
    [-19, -24], [19, -24], [-19, 24], [19, 24],
  ];
  towerPos.forEach(([tx, tz]) => {
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.44, 19, 10)), towerMat);
    pole.position.set(tx, 9.5, tz);
    group.add(pole);
    const bank = new THREE.Mesh(track(new THREE.BoxGeometry(5.2, 2.2, 0.5)), towerMat);
    bank.position.set(tx, 18.8, tz);
    bank.lookAt(0, 0, 0);
    group.add(bank);
    const panel = new THREE.Mesh(track(new THREE.PlaneGeometry(4.8, 1.8)), bulbMat);
    panel.position.set(0, 0, 0.28);
    bank.add(panel);

    if (timeOfDay === 'night' && quality !== 'low') {
      const spot = new THREE.PointLight(0xdbeafe, 48, 42, 1.5);
      spot.position.set(tx * 0.85, 16.5, tz * 0.85);
      group.add(spot);
    }
  });

  // --- Umpire High Chair ---
  const chair = new THREE.Group();
  const cMat = track(new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.5, roughness: 0.4 }));
  const seat = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.14, 0.9)), cMat);
  seat.position.y = 2.05;
  chair.add(seat);
  const back = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.65, 0.12)), cMat);
  back.position.set(0, 2.4, -0.4);
  chair.add(back);
  [[-0.38, -0.35], [0.38, -0.35], [-0.38, 0.35], [0.38, 0.35]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.05, 2.05, 6)), cMat);
    leg.position.set(lx, 1.02, lz);
    chair.add(leg);
  });
  // Umpire figure
  const umpBody = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.24, 0.42, 4, 8)), track(new THREE.MeshStandardMaterial({ color: '#1d4ed8' })));
  umpBody.position.set(0, 2.48, 0);
  chair.add(umpBody);
  const umpHead = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 10, 10)), track(new THREE.MeshStandardMaterial({ color: '#e5b89a' })));
  umpHead.position.set(0, 2.95, 0);
  chair.add(umpHead);
  chair.position.set(-HWD - 1.55, 0, 0);
  chair.rotation.y = Math.PI / 2;
  group.add(chair);

  // --- Ball Kids (at corners) ---
  const bkShirt = track(new THREE.MeshStandardMaterial({ color: '#facc15' }));
  const bkSkin = track(new THREE.MeshStandardMaterial({ color: '#d8a583' }));
  [[-9.5, -15.5], [9.5, -15.5], [-9.5, 15.5], [9.5, 15.5]].forEach(([bx, bz]) => {
    const bk = new THREE.Group();
    const torso = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.2, 0.38, 4, 6)), bkShirt);
    torso.position.y = 0.72;
    bk.add(torso);
    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 8, 8)), bkSkin);
    head.position.y = 1.2;
    bk.add(head);
    bk.position.set(bx, 0, bz);
    group.add(bk);
  });

  // --- Live 3D Stadium Scoreboard Screen ---
  const sbCanvas = document.createElement('canvas');
  sbCanvas.width = 512;
  sbCanvas.height = 192;
  const sbCtx = sbCanvas.getContext('2d');
  const sbTex = track(new THREE.CanvasTexture(sbCanvas));
  sbTex.colorSpace = THREE.SRGBColorSpace;
  const sbFrame = new THREE.Mesh(track(new THREE.BoxGeometry(10.6, 4.1, 0.35)), towerMat);
  sbFrame.position.set(0, 7.6, -24.5);
  group.add(sbFrame);
  const sbScreen = new THREE.Mesh(track(new THREE.PlaneGeometry(10, 3.6)), track(new THREE.MeshBasicMaterial({ map: sbTex })));
  sbScreen.position.set(0, 0, 0.22);
  sbFrame.add(sbScreen);

  const updateScoreboard = (p0Name, p1Name, labels, serveIdx, title) => {
    sbCtx.fillStyle = '#070e1c';
    sbCtx.fillRect(0, 0, 512, 192);
    sbCtx.fillStyle = court.inColor;
    sbCtx.fillRect(0, 0, 512, 42);
    sbCtx.fillStyle = '#f4c95d';
    sbCtx.font = 'bold 20px Inter, Arial, sans-serif';
    sbCtx.textAlign = 'center';
    sbCtx.fillText(title || court.name.toUpperCase(), 256, 28);

    const drawRow = (y, name, sets, games, pts, serving) => {
      sbCtx.fillStyle = serving ? 'rgba(244, 201, 93, 0.14)' : 'rgba(255,255,255,0.03)';
      sbCtx.fillRect(16, y, 480, 58);
      sbCtx.fillStyle = '#f4c95d';
      if (serving) {
        sbCtx.beginPath();
        sbCtx.arc(38, y + 29, 7, 0, Math.PI * 2);
        sbCtx.fill();
      }
      sbCtx.fillStyle = '#ffffff';
      sbCtx.textAlign = 'left';
      sbCtx.font = 'bold 25px Inter, Arial, sans-serif';
      sbCtx.fillText((name || 'PLAYER').slice(0, 14).toUpperCase(), 60, y + 37);

      sbCtx.textAlign = 'center';
      sbCtx.fillStyle = '#94a3b8';
      sbCtx.font = 'bold 24px Inter, Arial, sans-serif';
      sbCtx.fillText(String(sets), 336, y + 37);
      sbCtx.fillStyle = '#e2e8f0';
      sbCtx.fillText(String(games), 392, y + 37);
      sbCtx.fillStyle = '#f4c95d';
      sbCtx.font = 'bold 30px Inter, Arial, sans-serif';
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
    triggerNetRipple() {
      netRipple = 1.0;
    },
    exciteCrowd(amount = 1.0) {
      crowdExcite = Math.max(crowdExcite, amount);
    },
    update(dt, time) {
      // Scroll LED sponsor boards smoothly
      ledTex.offset.x = (time * 0.03) % 1;

      // Net ripple decay
      if (netRipple > 0) {
        netRipple = Math.max(0, netRipple - dt * 2.4);
        netMesh.position.z = Math.sin(time * 42) * 0.14 * netRipple;
        tape.position.z = netMesh.position.z * 0.7;
      } else {
        netMesh.position.z = 0;
        tape.position.z = 0;
      }

      // Crowd cheering bounce
      if (crowdExcite > 0.02) {
        crowdExcite = Math.max(0, crowdExcite - dt * 0.55);
        for (let i = 0; i < spectatorPositions.length; i += 2) {
          const sp = spectatorPositions[i];
          const bounce = Math.abs(Math.sin(time * 7.5 + sp.phase)) * 0.36 * crowdExcite;
          dummy.position.set(sp.x, sp.y + bounce, sp.z);
          dummy.updateMatrix();
          crowd.setMatrixAt(i, dummy.matrix);
        }
        crowd.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      scene.remove(group);
      disposables.forEach((d) => {
        if (d.dispose) d.dispose();
      });
    },
  };
}
