import * as THREE from 'three';
import { getRacket, getOutfit, getCap } from '../data/catalog.js';

function createSoftShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.52)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.26)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const sharedSoftShadow = createSoftShadowTexture();

// Helper for sculpted anatomical tapered segments using LatheGeometry
function makeLimbGeo(len, rTop, rMid, rBot, segs = 14) {
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(rBot, 0.02 * len),
    new THREE.Vector2((rBot + rMid) * 0.52, 0.25 * len),
    new THREE.Vector2(rMid, 0.52 * len),
    new THREE.Vector2((rTop + rMid) * 0.54, 0.78 * len),
    new THREE.Vector2(rTop, 0.96 * len),
    new THREE.Vector2(0.001, len),
  ];
  const geo = new THREE.LatheGeometry(pts, segs);
  geo.translate(0, -len, 0); // pivot at top joint
  geo.computeVertexNormals();
  return geo;
}

function makeTorsoGeo(isFemale = false) {
  const pts = isFemale
    ? [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(0.155, 0.04),
        new THREE.Vector2(0.132, 0.16), // slim athletic waist
        new THREE.Vector2(0.162, 0.34), // chest
        new THREE.Vector2(0.175, 0.45), // upper chest
        new THREE.Vector2(0.13, 0.53),  // shoulders slope
        new THREE.Vector2(0.068, 0.57), // neck base
        new THREE.Vector2(0.001, 0.58),
      ]
    : [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(0.165, 0.04),
        new THREE.Vector2(0.158, 0.16), // waist
        new THREE.Vector2(0.195, 0.34), // ribcage
        new THREE.Vector2(0.228, 0.47), // broad athletic chest/lats
        new THREE.Vector2(0.17, 0.56),  // trapezius
        new THREE.Vector2(0.078, 0.6),  // neck base
        new THREE.Vector2(0.001, 0.61),
      ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.scale(1.16, 1.0, 0.72); // realistic front-to-back chest depth
  geo.computeVertexNormals();
  return geo;
}

function makeDetailedRacket(frameMat, accentMat, gripMat) {
  const racket = new THREE.Group();

  // Handle with subtle bevel + butt cap
  const butt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.031, 0.04, 10), gripMat);
  butt.position.y = -0.01;
  racket.add(butt);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.25, 10), gripMat);
  grip.position.y = 0.125;
  grip.castShadow = true;
  racket.add(grip);

  // Overgrip spiral collar ring
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.022, 10), accentMat);
  collar.position.y = 0.245;
  racket.add(collar);

  // V-shaped split open throat (2 real angled carbon beams)
  const strutGeo = new THREE.CylinderGeometry(0.012, 0.015, 0.21, 8);
  const sL = new THREE.Mesh(strutGeo, accentMat);
  sL.position.set(-0.048, 0.335, 0);
  sL.rotation.z = 0.36;
  sL.castShadow = true;
  racket.add(sL);

  const sR = new THREE.Mesh(strutGeo, accentMat);
  sR.position.set(0.048, 0.335, 0);
  sR.rotation.z = -0.36;
  sR.castShadow = true;
  racket.add(sR);

  // Throat bridge crossbar
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.016, 0.02), frameMat);
  bridge.position.set(0, 0.405, 0);
  racket.add(bridge);

  // Beveled oval racket head
  const rx = 0.148;
  const ry = 0.205;
  const headCenterY = 0.595;
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(1, 0.088, 10, 32), frameMat);
  hoop.scale.set(rx, ry, 0.18);
  hoop.position.y = headCenterY;
  hoop.castShadow = true;
  racket.add(hoop);

  // Side bumper guards (accent color)
  const bumper = new THREE.Mesh(new THREE.TorusGeometry(1, 0.095, 8, 16, Math.PI * 0.72), accentMat);
  bumper.scale.set(rx * 1.01, ry * 1.01, 0.2);
  bumper.position.y = headCenterY;
  bumper.rotation.z = Math.PI * 0.14;
  racket.add(bumper);

  // Actual crossed main & cross nylon strings!
  const stringVerts = [];
  for (let i = -5; i <= 5; i++) {
    const x = (i / 6) * rx * 0.94;
    const h = ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2)) * 0.95;
    stringVerts.push(x, headCenterY - h, 0, x, headCenterY + h, 0);
  }
  for (let j = -7; j <= 7; j++) {
    const yOff = (j / 8) * ry * 0.94;
    const w = rx * Math.sqrt(Math.max(0, 1 - (yOff / ry) ** 2)) * 0.95;
    stringVerts.push(-w, headCenterY + yOff, 0, w, headCenterY + yOff, 0);
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.Float32BufferAttribute(stringVerts, 3));
  const strings = new THREE.LineSegments(
    sGeo,
    new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.72 })
  );
  racket.add(strings);

  // Vibration dampener near bottom string
  const damp = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.018, 8), accentMat);
  damp.rotation.x = Math.PI / 2;
  damp.position.set(0, headCenterY - ry * 0.76, 0);
  racket.add(damp);

  return racket;
}

function makeShoe(shoeMat, soleMat, accentMat) {
  const shoe = new THREE.Group();
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.04, 0.275), soleMat);
  sole.position.set(0, 0.02, 0.055);
  sole.castShadow = true;
  shoe.add(sole);

  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.145, 5, 10), shoeMat);
  upper.rotation.x = Math.PI / 2;
  upper.scale.set(1.02, 1.0, 0.72);
  upper.position.set(0, 0.058, 0.055);
  upper.castShadow = true;
  shoe.add(upper);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.119, 0.022, 0.12), accentMat);
  stripe.position.set(0, 0.058, 0.05);
  shoe.add(stripe);

  return shoe;
}

export function createPlayerRig(side = 0) {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.94;
  root.add(hips);

  // Physically based materials (calibrated for warm sunlight + PMREM IBL reflections)
  const jerseyMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.62, metalness: 0.04 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72, metalness: 0.04 });
  const accentTrimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.08 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.52, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1f1916, roughness: 0.68, metalness: 0.05 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.06 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 });
  const sockMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.82 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.58 });
  const racketFrameMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.68, roughness: 0.24 });
  const racketAccentMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, metalness: 0.55, roughness: 0.28 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.92 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.15 });

  // Pelvis / Shorts / Athletic Skirt
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.205, 0.22, 16), shortsMat);
  pelvis.scale.set(1.12, 1, 0.78);
  pelvis.position.y = -0.02;
  pelvis.castShadow = true;
  hips.add(pelvis);

  const waistband = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.045, 16), accentTrimMat);
  waistband.scale.set(1.12, 1, 0.78);
  waistband.position.y = 0.085;
  hips.add(waistband);

  // Upper body spine pivot (allows authentic torso twist & forward athletic crouch!)
  const spine = new THREE.Group();
  spine.position.y = 0.08;
  hips.add(spine);

  const torso = new THREE.Mesh(makeTorsoGeo(false), jerseyMat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  spine.add(torso);

  // Polo collar & placket stripe detail
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 8, 18), accentTrimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.565, 0.008);
  spine.add(collar);

  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.055, 0.26), accentTrimMat);
  chestStripe.position.set(0, 0.36, 0.002);
  spine.add(chestStripe);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.12, 12), skinMat);
  neck.position.set(0, 0.62, 0.005);
  neck.castShadow = true;
  spine.add(neck);

  // Sculpted Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.755, 0.012);
  spine.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.122, 20, 16), skinMat);
  cranium.scale.set(0.92, 1.08, 0.98);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Subtle jaw taper
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), skinMat);
  jaw.scale.set(0.92, 0.9, 0.88);
  jaw.position.set(0, -0.055, 0.028);
  headGroup.add(jaw);

  // Ears
  [-0.106, 0.106].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), skinMat);
    ear.scale.set(0.55, 1.1, 0.8);
    ear.position.set(ex, 0.0, -0.01);
    headGroup.add(ear);
  });

  // Nose & Eyes + Brows (facing +Z in local space)
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.052, 6), skinMat);
  nose.rotation.x = Math.PI * 0.48;
  nose.position.set(0, -0.012, 0.118);
  headGroup.add(nose);

  [-0.042, 0.042].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), eyeMat);
    eye.position.set(ex, 0.022, 0.104);
    headGroup.add(eye);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.008, 0.01), hairMat);
    brow.position.set(ex, 0.042, 0.104);
    headGroup.add(brow);
  });

  // Styled athletic hair volume + animated back ponytail option
  const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.128, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hairTop.scale.set(0.93, 1.02, 1.02);
  hairTop.position.set(0, 0.016, -0.012);
  hairTop.castShadow = true;
  headGroup.add(hairTop);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 10), hairMat);
  hairBack.scale.set(0.9, 0.85, 0.65);
  hairBack.position.set(0, -0.01, -0.068);
  headGroup.add(hairBack);

  const ponytail = new THREE.Group();
  ponytail.position.set(0, -0.02, -0.115);
  const ponyMesh = new THREE.Mesh(makeLimbGeo(0.24, 0.038, 0.034, 0.012, 10), hairMat);
  ponyMesh.rotation.x = 0.55;
  ponyMesh.castShadow = true;
  ponytail.add(ponyMesh);
  ponytail.visible = side === 1; // give variety between opponents
  headGroup.add(ponytail);

  // Cap / Visor / Headband
  const capGroup = new THREE.Group();
  capGroup.position.set(0, 0.035, 0);
  const capCrown = new THREE.Mesh(new THREE.SphereGeometry(0.132, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), capMat);
  capCrown.scale.set(0.94, 0.95, 1.04);
  capCrown.castShadow = true;
  capGroup.add(capCrown);

  const brimGeo = new THREE.CylinderGeometry(0.125, 0.13, 0.018, 16, 1, false, -Math.PI * 0.36, Math.PI * 0.72);
  const brim = new THREE.Mesh(brimGeo, capMat);
  brim.position.set(0, -0.002, 0.085);
  brim.rotation.x = 0.12;
  brim.castShadow = true;
  capGroup.add(brim);

  const band = new THREE.Mesh(new THREE.TorusGeometry(0.121, 0.02, 8, 24), capMat);
  band.rotation.x = Math.PI / 2;
  band.scale.set(0.93, 1.02, 1);
  band.position.y = 0.012;
  band.visible = false;
  capGroup.add(band);
  headGroup.add(capGroup);

  // Helper to build articulated 2-segment Arm (shoulder -> upper -> elbow -> forearm -> wristband -> hand)
  const buildArm = (xSign, isRacketHand) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(xSign * 0.255, 0.48, 0);
    spine.add(shoulder);

    // Shirt sleeve cap + deltoid
    const sleeve = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), jerseyMat);
    sleeve.scale.set(1.05, 1.15, 0.95);
    sleeve.position.y = -0.03;
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    const upper = new THREE.Mesh(makeLimbGeo(0.285, 0.058, 0.054, 0.044, 12), skinMat);
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.275;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(makeLimbGeo(0.265, 0.045, 0.041, 0.031, 12), skinMat);
    forearm.castShadow = true;
    elbow.add(forearm);

    const wristband = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.036, 0.068, 12), accentTrimMat);
    wristband.position.y = -0.22;
    elbow.add(wristband);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), skinMat);
    hand.scale.set(0.85, 1.15, 0.72);
    hand.position.y = -0.285;
    elbow.add(hand);

    let racket = null;
    if (isRacketHand) {
      racket = makeDetailedRacket(racketFrameMat, racketAccentMat, gripMat);
      racket.position.set(0, -0.29, 0.04);
      racket.rotation.x = Math.PI * 0.44;
      elbow.add(racket);
    }

    return { shoulder, elbow, racket };
  };

  const armL = buildArm(-1, false);
  const armR = buildArm(1, true);

  // Helper to build articulated 2-segment Leg (hip -> thigh -> knee -> calf -> sock -> shoe)
  const buildLeg = (xSign) => {
    const hip = new THREE.Group();
    hip.position.set(xSign * 0.118, -0.05, 0);
    hips.add(hip);

    // Short leg cuff
    const shortLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.092, 0.24, 14), shortsMat);
    shortLeg.position.y = -0.1;
    shortLeg.castShadow = true;
    hip.add(shortLeg);

    const thigh = new THREE.Mesh(makeLimbGeo(0.42, 0.096, 0.082, 0.062, 14), skinMat);
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.415;
    hip.add(knee);

    const calf = new THREE.Mesh(makeLimbGeo(0.4, 0.061, 0.064, 0.039, 14), skinMat);
    calf.castShadow = true;
    knee.add(calf);

    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.041, 0.16, 12), sockMat);
    sock.position.y = -0.33;
    knee.add(sock);

    const shoe = makeShoe(shoeMat, soleMat, accentTrimMat);
    shoe.position.y = -0.45;
    knee.add(shoe);

    return { hip, knee };
  };

  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // Soft radial gradient Contact Shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 1.55),
    new THREE.MeshBasicMaterial({ map: sharedSoftShadow, transparent: true, opacity: 0.72, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  let lastOutfit = '';
  let lastRacket = '';
  let lastCap = '';

  const applyLoadout = (outfitId, racketId, capId) => {
    if (outfitId !== lastOutfit) {
      const o = getOutfit(outfitId);
      jerseyMat.color.set(o.jersey);
      shortsMat.color.set(o.shorts);
      accentTrimMat.color.set(o.accent);
      skinMat.color.set(o.skin);
      shoeMat.color.set(o.accent);
      lastOutfit = outfitId;
    }
    if (racketId !== lastRacket) {
      const r = getRacket(racketId);
      racketFrameMat.color.set(r.frameColor);
      racketAccentMat.color.set(r.accentColor);
      lastRacket = racketId;
    }
    if (capId !== lastCap) {
      const c = getCap(capId);
      capMat.color.set(c.color);
      capCrown.visible = c.style === 'cap';
      brim.visible = c.style === 'cap';
      band.visible = c.style === 'band';
      lastCap = capId;
    }
  };

  // Orient body so local +Z faces the opponent court
  const baseYaw = side === 0 ? Math.PI : 0;
  hips.rotation.y = baseYaw;

  return {
    root,
    applyLoadout,
    update(pState, time, isServing) {
      root.position.set(pState.x, 0, pState.z);
      applyLoadout(pState.outfitId, pState.racketId, pState.capId);

      const speed = Math.hypot(pState.vx, pState.vz);
      const moveRatio = Math.min(1, speed / 8.2);
      const dirSign = side === 0 ? -1 : 1;

      // Subtle dynamic hair ponytail swing
      ponytail.rotation.x = 0.15 + moveRatio * 0.48 + Math.sin(time * 12) * 0.08 * moveRatio;
      ponytail.rotation.z = -pState.vx * 0.04 * dirSign;

      if (pState.celebrateTimer > 0) {
        const hop = Math.abs(Math.sin(time * 10.5)) * 0.2;
        hips.position.y = 0.94 + hop;
        spine.rotation.set(-0.08, baseYaw * 0, 0);
        hips.rotation.y = baseYaw;
        legL.hip.rotation.x = -0.18; legL.knee.rotation.x = 0.28;
        legR.hip.rotation.x = -0.12; legR.knee.rotation.x = 0.22;
        armR.shoulder.rotation.set(-2.45 + Math.sin(time * 18) * 0.22, 0, 0.35);
        armR.elbow.rotation.set(-0.8, 0, 0);
        armL.shoulder.rotation.set(-2.1, 0, -0.35);
        armL.elbow.rotation.set(-0.6, 0, 0);
        return;
      }

      if (moveRatio > 0.08) {
        // Fluid athletic running stride with real knee flex
        const stride = time * (10.5 + moveRatio * 6.5);
        const s = Math.sin(stride);
        hips.position.y = 0.9 + Math.abs(s) * 0.075 * moveRatio;
        legL.hip.rotation.x = s * 0.68 * moveRatio;
        legL.knee.rotation.x = Math.max(0.08, -s * 0.85 * moveRatio + 0.18);
        legR.hip.rotation.x = -s * 0.68 * moveRatio;
        legR.knee.rotation.x = Math.max(0.08, s * 0.85 * moveRatio + 0.18);
        spine.rotation.x = 0.16 * moveRatio;
        hips.rotation.z = -pState.vx * 0.022 * dirSign;
      } else {
        // Athletic ready crouch & split-step bounce
        const hop = Math.abs(Math.sin(time * 5.2 + side)) * 0.028;
        hips.position.y = 0.89 + hop;
        legL.hip.rotation.x = -0.26;
        legL.knee.rotation.x = 0.44;
        legR.hip.rotation.x = -0.26;
        legR.knee.rotation.x = 0.44;
        spine.rotation.x = 0.18;
        hips.rotation.z *= 0.82;
      }

      // Swing kinematics with real elbow bend + shoulder coil
      if (pState.swingTimer > 0) {
        const t = 1 - pState.swingTimer / 0.34;
        const whip = Math.sin(t * Math.PI);
        if (pState.swingType === 'serve') {
          // Explosive upward serve extension + whip snap follow-through
          hips.position.y = 0.94 + whip * 0.24;
          spine.rotation.x = (t < 0.4 ? -0.24 : 0.28 * (t - 0.35));
          spine.rotation.y = (0.35 - t * 0.9);
          armR.shoulder.rotation.set(-2.95 + t * 3.15, -0.15, 0.22);
          armR.elbow.rotation.set(-0.55 + t * 0.45, 0, 0);
          armL.shoulder.rotation.set(-2.45 + t * 1.9, 0.15, -0.2);
          armL.elbow.rotation.set(-0.3, 0, 0);
        } else if (pState.swingType === 'smash') {
          hips.position.y = 0.96 + whip * 0.22;
          spine.rotation.x = -0.1 + t * 0.34;
          armR.shoulder.rotation.set(-2.85 + t * 3.05, 0, 0.25);
          armR.elbow.rotation.set(-0.35, 0, 0);
          armL.shoulder.rotation.set(-1.5 + t * 1.1, 0, -0.35);
          armL.elbow.rotation.set(-0.4, 0, 0);
        } else if (pState.swingSide === 'bh') {
          // Classic athletic backhand turn & drive
          spine.rotation.y = 0.62 - t * 1.28;
          armR.shoulder.rotation.set(-0.75 - whip * 0.5, 1.3 - t * 2.5, -0.25);
          armR.elbow.rotation.set(-0.55 + whip * 0.35, 0, 0);
          armL.shoulder.rotation.set(-0.85, 0.72 - t * 1.4, -0.15);
          armL.elbow.rotation.set(-0.65, 0, 0);
        } else {
          // Modern heavy topspin forehand coil + windshield-wiper finish
          spine.rotation.y = -0.64 + t * 1.32;
          armR.shoulder.rotation.set(-0.55 - whip * 0.85, -1.25 + t * 2.55, 0.32);
          armR.elbow.rotation.set(-0.65 + whip * 0.4, 0, 0);
          armL.shoulder.rotation.set(-0.65, -0.2 + t * 0.55, -0.45);
          armL.elbow.rotation.set(-0.85, 0, 0);
        }
        hips.rotation.y = baseYaw;
      } else if (isServing) {
        // Pre-serve poised stance holding ball up
        hips.position.y = 0.92;
        spine.rotation.set(-0.04, -0.28, 0);
        hips.rotation.y = baseYaw;
        armL.shoulder.rotation.set(-1.2 + Math.sin(time * 4.5) * 0.14, 0.15, -0.2);
        armL.elbow.rotation.set(-0.45, 0, 0);
        armR.shoulder.rotation.set(-0.5, -0.35, 0.25);
        armR.elbow.rotation.set(-0.65, 0, 0);
      } else {
        // Ready athletic stance holding racket out in front with both hands
        spine.rotation.y = 0;
        hips.rotation.y = baseYaw;
        armR.shoulder.rotation.set(-0.58, -0.28, 0.28);
        armR.elbow.rotation.set(-0.98 + Math.sin(time * 5.5) * 0.04, 0, 0);
        armL.shoulder.rotation.set(-0.58, 0.32, -0.25);
        armL.elbow.rotation.set(-0.98, 0, 0);
      }

      if (pState.diveTimer > 0) {
        hips.rotation.z = (pState.vx > 0 ? -0.42 : 0.42) * dirSign;
      }
    },
  };
}
