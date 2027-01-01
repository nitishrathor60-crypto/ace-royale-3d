import * as THREE from 'three';

function noiseCanvas(w, h, baseHex, variance = 16, mode = 'hard') {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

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
    ctx.globalAlpha = 0.14;
    for (let x = 0; x < w; x += 64) {
      ctx.fillStyle = (x / 64) % 2 === 0 ? '#ffffff' : '#0a240e';
      ctx.fillRect(x, 0, 32, h);
    }
    // Slight baseline wear
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = '#8b6e44';
    ctx.fillRect(w * 0.18, h * 0.06, w * 0.64, h * 0.08);
    ctx.fillRect(w * 0.18, h * 0.86, w * 0.64, h * 0.08);
    ctx.globalAlpha = 1;
  } else if (mode === 'clay') {
    // Subtle rake streaks + baseline dust marks
    ctx.strokeStyle = 'rgba(255, 220, 195, 0.09)';
    ctx.lineWidth = 2;
    for (let y = 0; y < h; y += 10) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + (Math.random() - 0.5) * 3);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 232, 214, 0.08)';
    for (let i = 0; i < 40; i++) {
      ctx.beginPath();
      ctx.ellipse(Math.random() * w, Math.random() * h, 16 + Math.random() * 24, 5 + Math.random() * 10, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Hard court acrylic grit & faint ball scuffs
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let i = 0; i < 90; i++) {
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createCourtTexture(court) {
  const tex = noiseCanvas(512, 1024, court.inColor, court.surface === 'clay' ? 22 : court.surface === 'grass' ? 18 : 13, court.surface);
  return tex;
}

export function createApronTexture(court) {
  const tex = noiseCanvas(512, 512, court.outColor, court.surface === 'clay' ? 20 : 12, court.surface);
  tex.repeat.set(3, 3);
  return tex;
}

export function createBumpTexture(surface) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(256, 256);
  const spread = surface === 'clay' ? 120 : surface === 'grass' ? 100 : 72;
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * spread;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 12);
  return tex;
}

export function createNetTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);

  ctx.strokeStyle = 'rgba(235, 240, 245, 0.78)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 64);
    ctx.stroke();
  }
  for (let y = 0; y <= 64; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 1);
  return tex;
}

export function createBallTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d4ef2c';
  ctx.fillRect(0, 0, 256, 128);
  // Subtle fuzz grain
  const img = ctx.getImageData(0, 0, 256, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 18;
    img.data[i] = Math.min(255, Math.max(0, img.data[i] + n));
    img.data[i + 1] = Math.min(255, Math.max(0, img.data[i + 1] + n));
    img.data[i + 2] = Math.min(255, Math.max(0, img.data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
  // Classic tennis seam
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(64, 64, 42, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(192, 64, 42, Math.PI * 0.55, Math.PI * 1.45);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyTexture(timeOfDay = 'day') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  if (timeOfDay === 'night') {
    g.addColorStop(0, '#040914');
    g.addColorStop(0.45, '#0b1830');
    g.addColorStop(0.75, '#182b4d');
    g.addColorStop(1, '#223557');
  } else if (timeOfDay === 'golden') {
    g.addColorStop(0, '#274472');
    g.addColorStop(0.35, '#8c5362');
    g.addColorStop(0.65, '#f08a4b');
    g.addColorStop(0.88, '#ffd27f');
    g.addColorStop(1, '#fff0c2');
  } else {
    g.addColorStop(0, '#1e6ec7');
    g.addColorStop(0.5, '#5da9f0');
    g.addColorStop(0.85, '#b8dcf8');
    g.addColorStop(1, '#e8f4fc');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  if (timeOfDay === 'night') {
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    for (let i = 0; i < 95; i++) {
      ctx.beginPath();
      ctx.arc(Math.random() * 512, Math.random() * 145, Math.random() * 1.2 + 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = timeOfDay === 'golden' ? 'rgba(255, 224, 178, 0.25)' : 'rgba(255,255,255,0.38)';
    for (let i = 0; i < 16; i++) {
      const cx = Math.random() * 512;
      const cy = 35 + Math.random() * 110;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 42 + Math.random() * 48, 8 + Math.random() * 10, 0, 0, Math.PI * 2);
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
  ctx.fillStyle = '#09111e';
  ctx.fillRect(0, 0, 1024, 96);

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, court.inColor);
  grad.addColorStop(0.5, '#0b1424');
  grad.addColorStop(1, court.inColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 6, 1024, 84);

  ctx.font = 'bold 38px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tags = [label, 'GRAND SLAM', court.city.toUpperCase(), 'LIVE • ELC'];
  tags.forEach((t, i) => {
    ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#f4c95d';
    ctx.fillText(t, 128 + i * 256, 48);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}
