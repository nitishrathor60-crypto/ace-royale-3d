import * as THREE from 'three';
import { getRacket, getOutfit, getCap } from '../data/catalog.js';

export function createPlayerRig(side = 0) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const jerseyMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.65 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.58 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });
  const racketFrameMat = new THREE.MeshStandardMaterial({ color: 0xd9e2ec, metalness: 0.55, roughness: 0.3 });
  const racketAccentMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.4, roughness: 0.35 });

  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.46, 6, 12), jerseyMat);
  torso.position.y = 1.24;
  torso.castShadow = true;
  body.add(torso);

  // Pelvis / Shorts
  const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.28, 12), shortsMat);
  shorts.position.y = 0.88;
  shorts.castShadow = true;
  body.add(shorts);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 14), skinMat);
  head.position.y = 1.78;
  head.castShadow = true;
  body.add(head);

  // Hair / Cap / Visor
  const capGroup = new THREE.Group();
  capGroup.position.y = 1.83;
  const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.196, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat);
  capGroup.add(capDome);
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.2), capMat);
  brim.position.set(0, -0.02, 0.16);
  brim.rotation.x = 0.1;
  capGroup.add(brim);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.188, 0.026, 6, 18), capMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = -0.02;
  band.visible = false;
  capGroup.add(band);
  body.add(capGroup);

  // Legs
  const makeLeg = (xOff) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOff, 0.82, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.48, 5, 10), skinMat);
    leg.position.y = -0.36;
    leg.castShadow = true;
    legPivot.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.28), shoeMat);
    shoe.position.set(0, -0.74, 0.06);
    shoe.castShadow = true;
    legPivot.add(shoe);
    body.add(legPivot);
    return legPivot;
  };
  const legL = makeLeg(-0.13);
  const legR = makeLeg(0.13);

  // Left arm (balance / ball toss)
  const armL = new THREE.Group();
  armL.position.set(-0.31, 1.44, 0);
  const armLMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.44, 5, 8), skinMat);
  armLMesh.position.y = -0.26;
  armLMesh.castShadow = true;
  armL.add(armLMesh);
  body.add(armL);

  // Right arm (racket arm)
  const armR = new THREE.Group();
  armR.position.set(0.31, 1.44, 0);
  const armRMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.44, 5, 8), skinMat);
  armRMesh.position.y = -0.26;
  armRMesh.castShadow = true;
  armR.add(armRMesh);

  // Detailed Tennis Racket
  const racket = new THREE.Group();
  racket.position.set(0, -0.52, 0.08);
  racket.rotation.x = Math.PI * 0.42;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.28, 8), shortsMat);
  racket.add(grip);
  const throat = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.18, 8), racketAccentMat);
  throat.position.y = 0.2;
  racket.add(throat);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.019, 8, 22), racketFrameMat);
  hoop.position.y = 0.46;
  hoop.scale.set(0.84, 1.15, 0.75);
  hoop.castShadow = true;
  racket.add(hoop);
  const strings = new THREE.Mesh(
    new THREE.CircleGeometry(0.175, 16),
    new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.36, side: THREE.DoubleSide })
  );
  strings.position.y = 0.46;
  strings.scale.set(0.82, 1.12, 1);
  racket.add(strings);
  armR.add(racket);
  body.add(armR);

  // Contact Shadow disc
  const shadowGeo = new THREE.CircleGeometry(0.58, 20);
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.016;
  root.add(shadow);

  let lastOutfit = '';
  let lastRacket = '';
  let lastCap = '';

  const applyLoadout = (outfitId, racketId, capId) => {
    if (outfitId !== lastOutfit) {
      const o = getOutfit(outfitId);
      jerseyMat.color.set(o.jersey);
      shortsMat.color.set(o.shorts);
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
      capDome.visible = c.style !== 'band';
      brim.visible = c.style === 'cap';
      band.visible = c.style === 'band';
      lastCap = capId;
    }
  };

  // Face opponent court
  body.rotation.y = side === 0 ? Math.PI : 0;

  return {
    root,
    applyLoadout,
    update(pState, time, isServing) {
      root.position.set(pState.x, 0, pState.z);
      applyLoadout(pState.outfitId, pState.racketId, pState.capId);

      const speed = Math.hypot(pState.vx, pState.vz);
      const moveRatio = Math.min(1, speed / 8.0);

      // Base ready bounce / run stride
      if (moveRatio > 0.08) {
        const stride = time * (9 + moveRatio * 6);
        legL.rotation.x = Math.sin(stride) * 0.65 * moveRatio;
        legR.rotation.x = -Math.sin(stride) * 0.65 * moveRatio;
        body.position.y = Math.abs(Math.sin(stride)) * 0.09 * moveRatio;
        body.rotation.z = -pState.vx * 0.025 * (side === 0 ? -1 : 1);
      } else {
        // Athletic split-step idle bounce
        legL.rotation.x = 0.08;
        legR.rotation.x = -0.08;
        body.position.y = Math.abs(Math.sin(time * 5.2 + side)) * 0.035;
        body.rotation.z *= 0.85;
      }

      // Swing & serve animations
      if (pState.celebrateTimer > 0) {
        armR.rotation.set(-2.5 + Math.sin(time * 18) * 0.25, 0, -0.35);
        armL.rotation.set(-2.2, 0, 0.35);
        body.position.y = Math.abs(Math.sin(time * 10)) * 0.22;
      } else if (pState.swingTimer > 0) {
        const t = 1 - pState.swingTimer / 0.34;
        if (pState.swingType === 'serve') {
          armR.rotation.set(-2.9 + t * 3.1, 0, -0.15);
          armL.rotation.set(-2.6 + t * 1.4, 0, 0.15);
          body.rotation.x = (t - 0.35) * 0.28;
        } else if (pState.swingType === 'smash') {
          armR.rotation.set(-2.8 + t * 3.0, 0, -0.2);
          body.rotation.x = t * 0.22;
        } else if (pState.swingSide === 'bh') {
          armR.rotation.set(-0.9 - Math.sin(t * Math.PI) * 0.6, 1.35 - t * 2.4, -0.4);
          armL.rotation.set(-0.9, 0.8 - t * 1.5, 0.25);
          body.rotation.y = (side === 0 ? Math.PI : 0) + (0.45 - t * 0.95);
        } else {
          armR.rotation.set(-0.8 - Math.sin(t * Math.PI) * 0.8, -1.2 + t * 2.6, 0.35);
          armL.rotation.set(-0.4, 0.3, -0.35);
          body.rotation.y = (side === 0 ? Math.PI : 0) - (0.45 - t * 0.95);
        }
      } else if (isServing) {
        armL.rotation.set(-0.9 + Math.sin(time * 6) * 0.18, 0, 0.2);
        armR.rotation.set(-0.35, -0.4, 0.25);
        body.rotation.x = 0;
        body.rotation.y = side === 0 ? Math.PI : 0;
      } else {
        // Ready stance
        armR.rotation.set(-0.55, -0.35 + Math.sin(strideOrTime(speed, time)) * 0.12, 0.22);
        armL.rotation.set(-0.5, 0.35, -0.22);
        body.rotation.x = moveRatio * 0.12;
        body.rotation.y = side === 0 ? Math.PI : 0;
      }

      if (pState.diveTimer > 0) {
        body.rotation.z = (pState.vx > 0 ? -0.45 : 0.45) * (side === 0 ? -1 : 1);
      }
    },
  };
}

function strideOrTime(speed, time) {
  return speed > 0.5 ? time * 12 : time * 2.5;
}
