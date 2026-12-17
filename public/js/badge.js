const badgeScene = document.querySelector('.hero-visual');
const badgeCard = document.querySelector('.id-card');
const badgeClip = document.querySelector('.badge-clip');
const ribbon = document.querySelector('.lanyard-fabric');
const ribbonSheen = document.querySelector('.lanyard-sheen');

if (badgeScene && badgeCard && badgeClip && ribbon && ribbonSheen) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const topReach = 180;
  let angle = 0;
  let velocity = 0;
  let pullY = 0;
  let pullVelocity = 0;
  let drag = null;
  let previousTime = performance.now();

  function ribbonShape(start, end, bend, width) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const c1 = { x: start.x + dx * .2 + bend * .24, y: start.y + dy * .4 };
    const c2 = { x: end.x - dx * .12 + bend * .12, y: end.y - dy * .3 };
    const points = [];
    for (let step = 0; step <= 24; step++) {
      const t = step / 24;
      const u = 1 - t;
      const point = {
        x: u*u*u*start.x + 3*u*u*t*c1.x + 3*u*t*t*c2.x + t*t*t*end.x,
        y: u*u*u*start.y + 3*u*u*t*c1.y + 3*u*t*t*c2.y + t*t*t*end.y,
      };
      const tangent = {
        x: 3*u*u*(c1.x-start.x) + 6*u*t*(c2.x-c1.x) + 3*t*t*(end.x-c2.x),
        y: 3*u*u*(c1.y-start.y) + 6*u*t*(c2.y-c1.y) + 3*t*t*(end.y-c2.y),
      };
      const length = Math.hypot(tangent.x, tangent.y) || 1;
      const nx = tangent.y / length;
      const ny = -tangent.x / length;
      points.push({ left:{x:point.x + nx*width/2,y:point.y + ny*width/2}, right:{x:point.x - nx*width/2,y:point.y - ny*width/2} });
    }
    const left = points.map(point => point.left);
    const right = [...points].reverse().map(point => point.right);
    return `M ${left.map(point=>`${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' L ')} L ${right.map(point=>`${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' L ')} Z`;
  }

  function drawRibbon(swing) {
    const sceneRect = badgeScene.getBoundingClientRect();
    const clipRect = badgeClip.getBoundingClientRect();
    const width = badgeScene.clientWidth;
    const height = badgeScene.clientHeight + topReach;
    const start = { x: width / 2, y: 0 };
    const end = {
      x: clipRect.left + clipRect.width / 2 - sceneRect.left,
      y: clipRect.top + clipRect.height / 2 - sceneRect.top + topReach,
    };
    const theta = swing * Math.PI / 180;
    const bend = (end.x - start.x) * .08 + Math.sin(theta) * 10;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const c1x = start.x + dx * .2 + bend * .24;
    const c1y = start.y + dy * .4;
    const c2x = end.x - dx * .12 + bend * .12;
    const c2y = end.y - dy * .3;
    const centerline = `M ${start.x} ${start.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${end.x} ${end.y}`;
    const fabric = ribbonShape(start, end, bend, 44);
    badgeScene.style.setProperty('--card-swing', `${swing.toFixed(2)}deg`);
    ribbon.setAttribute('d', fabric);
    ribbonSheen.setAttribute('d', centerline);
    ribbon.closest('svg').setAttribute('viewBox', `0 0 ${width} ${height}`);
  }

  function animate(time) {
    const dt = Math.min((time - previousTime) / 1000, 0.04);
    previousTime = time;
    if (!drag && !reducedMotion) {
      velocity += -angle * 12 * dt;
      velocity *= Math.exp(-4.2 * dt);
      angle += velocity * dt;
      pullVelocity += -pullY * 34 * dt;
      pullVelocity *= Math.exp(-6.5 * dt);
      pullY += pullVelocity * dt;
      if (Math.abs(angle) < .035 && Math.abs(velocity) < .18) { angle = 0; velocity = 0; }
      if (Math.abs(pullY) < .15 && Math.abs(pullVelocity) < 1) { pullY = 0; pullVelocity = 0; }
    }
    const idle = !drag && !reducedMotion && !velocity && !angle ? Math.sin(time / 1350) * 2.1 : 0;
    badgeScene.style.setProperty('--card-pull-y', `${pullY.toFixed(1)}px`);
    drawRibbon(angle + idle);
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);

  badgeScene.addEventListener('pointerdown', event => {
    if (!event.target.closest('.id-card, .lanyard-svg') || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    drag = { pointerId:event.pointerId, startX:event.clientX, startY:event.clientY, startAngle:angle, startPullY:pullY, lastX:event.clientX, lastY:event.clientY, lastTime:performance.now(), speed:0, pullSpeed:0 };
    badgeScene.setPointerCapture(event.pointerId);
    badgeScene.classList.add('is-pulling');
  });

  badgeScene.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const now = performance.now();
    const next = Math.max(-38, Math.min(38, drag.startAngle + (event.clientX - drag.startX) * .18));
    const nextPull = Math.max(-18, Math.min(145, drag.startPullY + (event.clientY - drag.startY)));
    const elapsed = Math.max((now - drag.lastTime) / 1000, .008);
    drag.speed = Math.max(-300, Math.min(300, ((event.clientX - drag.lastX) * .18) / elapsed));
    drag.pullSpeed = Math.max(-650, Math.min(650, (event.clientY - drag.lastY) / elapsed));
    drag.lastX = event.clientX; drag.lastY = event.clientY; drag.lastTime = now;
    angle = next; pullY = nextPull;
  });

  function release(event) {
    if (!drag || (event?.pointerId != null && event.pointerId !== drag.pointerId)) return;
    velocity = reducedMotion ? 0 : drag.speed * .5;
    pullVelocity = reducedMotion ? 0 : drag.pullSpeed * .34;
    if (reducedMotion) { angle = 0; pullY = 0; }
    drag = null;
    badgeScene.classList.remove('is-pulling');
  }
  badgeScene.addEventListener('pointerup', release);
  badgeScene.addEventListener('pointercancel', release);
  badgeScene.addEventListener('lostpointercapture', release);
  badgeCard.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    if (!reducedMotion) velocity += event.key === 'ArrowLeft' ? -100 : 100;
  });
}
