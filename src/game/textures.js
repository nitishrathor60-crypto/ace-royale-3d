import * as THREE from 'three';

function createBaseCourtCanvas(w, h, baseHex, variance, mode) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  // Micro mineral/acrylic/blade grain
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * variance * 2;
    d[i] = Math.min(255, Math.max(0, d[i] + n));
    d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + n));
    d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  if (mode === 'grass') {
    // Crisp stadium mowed lawn stripes + authentic baseline foot wear
    const stripes = 16;
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,240,0.09)' : 'rgba(6,28,10,0.11)';
      ctx.fillRect(i * sw, 0, sw, h);
    }
    const drawWear = (yCenter) => {
      const g = ctx.createRadialGradient(w * 0.5, yCenter, 12, w * 0.5, yCenter, w * 0.34);
      g.addColorStop(0, 'rgba(138, 108, 68, 0.52)');
      g.addColorStop(0.55, 'rgba(138, 108, 68, 0.24)');
      g.addColorStop(1, 'rgba(138, 108, 68, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, yCenter, w * 0.36, h * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    drawWear(h * 0.08);
    drawWear(h * 0.92);
  } else if (mode === 'clay') {
    // Swept terracotta drag lines + dusty baseline skid variation
    for (let y = 0; y < h; y += 8) {
      ctx.strokeStyle = y % 16 === 0 ? 'rgba(255, 226, 200, 0.08)' : 'rgba(92, 26, 8, 0.08)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + (Math.random() - 0.5) * 3);
      ctx.stroke();
    }
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = Math.random() > 0.45 ? 'rgba(255, 210, 178, 0.09)' : 'rgba(90, 28, 10, 0.08)';
      ctx.beginPath();
      ctx.ellipse(Math.random() * w, Math.random() * h, 14 + Math.random() * 34, 4 + Math.random() * 10, (Math.random() - 0.5) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Pro DecoTurf/Plexicushion subtle grit + light shoe scuff marks at baseline
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.035)';
      ctx.beginPath();
      ctx.ellipse(Math.random() * w, Math.random() * h, 2 + Math.random() * 12, 2 + Math.random() * 5, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // Subtle darker center wear along service/baseline
    const drawScuff = (y) => {
      const g = ctx.createRadialGradient(w * 0.5, y, 20, w * 0.5, y, w * 0.36);
      g.addColorStop(0, 'rgba(255,255,255,0.07)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, y - 90, w, 180);
    };
    drawScuff(h * 0.11);
    drawScuff(h * 0.89);
  }
  return c;
}

export function createCourtTexture(court, maxAniso = 8) {
  const c = createBaseCourtCanvas(1024, 2048, court.inColor, court.surface === 'clay' ? 20 : 14, court.surface);
  const ctx = c.getContext('2d');

  // Subtle ambient vignette edge so court blends naturally with apron
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createApronTexture(court, maxAniso = 8) {
  const c = createBaseCourtCanvas(512, 512, court.outColor, court.surface === 'clay' ? 18 : 11, court.surface);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 4);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createBumpTexture(surface, maxAniso = 8) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(512, 512);
  const spread = surface === 'clay' ? 135 : surface === 'grass' ? 115 : 85;
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * spread;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 16);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createNetTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 96);

  ctx.strokeStyle = 'rgba(22, 26, 30, 0.85)';
  ctx.lineWidth = 2.6;
  for (let x = 0; x <= 256; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 96);
    ctx.stroke();
  }
  for (let y = 0; y <= 96; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  // Highlight edge sheen
  ctx.strokeStyle = 'rgba(240, 245, 250, 0.25)';
  ctx.lineWidth = 1;
  for (let y = 0; y <= 96; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y + 1);
    ctx.lineTo(256, y + 1);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 1);
  return tex;
}

export function createBallTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d9f22b';
  ctx.fillRect(0, 0, 512, 256);

  const img = ctx.getImageData(0, 0, 512, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 28;
    img.data[i] = Math.min(255, Math.max(0, img.data[i] + n));
    img.data[i + 1] = Math.min(255, Math.max(0, img.data[i + 1] + n));
    img.data[i + 2] = Math.min(255, Math.max(0, img.data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  ctx.strokeStyle = '#fcfcfd';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 84, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(384, 128, 84, Math.PI * 0.55, Math.PI * 1.45);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyTexture(timeOfDay = 'day') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  if (timeOfDay === 'night') {
    g.addColorStop(0, '#030814');
    g.addColorStop(0.45, '#0b1933');
    g.addColorStop(0.75, '#192e54');
    g.addColorStop(1, '#294066');
  } else if (timeOfDay === 'golden') {
    g.addColorStop(0, '#213f70');
    g.addColorStop(0.32, '#7b4965');
    g.addColorStop(0.62, '#e87d48');
    g.addColorStop(0.84, '#ffc875');
    g.addColorStop(1, '#ffeec2');
  } else {
    g.addColorStop(0, '#1458ad');
    g.addColorStop(0.45, '#4b98e8');
    g.addColorStop(0.78, '#a6d2f5');
    g.addColorStop(1, '#e8f4fc');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);

  if (timeOfDay === 'night') {
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    for (let i = 0; i < 160; i++) {
      ctx.beginPath();
      ctx.arc(Math.random() * 1024, Math.random() * 260, Math.random() * 1.4 + 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Realistic soft layered clouds
    for (let i = 0; i < 24; i++) {
      const cx = Math.random() * 1024;
      const cy = 70 + Math.random() * 190;
      const cg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 95);
      cg.addColorStop(0, timeOfDay === 'golden' ? 'rgba(255,222,175,0.34)' : 'rgba(255,255,255,0.48)');
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 95 + Math.random() * 80, 18 + Math.random() * 22, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLedBoardTexture(court, label = 'ACE ROYALE 3D') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#070e1a';
  ctx.fillRect(0, 0, 1024, 96);

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, court.inColor);
  grad.addColorStop(0.28, '#0b1426');
  grad.addColorStop(0.5, court.apronColor);
  grad.addColorStop(0.76, '#0b1426');
  grad.addColorStop(1, court.inColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 6, 1024, 84);

  ctx.strokeStyle = 'rgba(244,201,93,0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 6, 1024, 84);

  const tags = [label.slice(0, 14), 'GRAND SLAM', court.city.toUpperCase().slice(0, 12), 'HAWK-EYE LIVE'];
  ctx.font = '700 24px Oswald, Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  tags.forEach((t, i) => {
    const cx = 128 + i * 256;
    if (i > 0) {
      ctx.fillStyle = 'rgba(244,201,93,0.5)';
      ctx.fillRect(i * 256 - 2, 22, 4, 52);
    }
    ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#f4c95d';
    ctx.fillText(t, cx, 50, 220);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}
