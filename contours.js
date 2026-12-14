// Surface heights in meters. Local +y goes from the front apron toward the cup.
const { exp, sin, cos, PI, atan2, hypot } = Math;
const step = t => 1 / (1 + exp(-t));

export const contours = [
  {
    name: 'Double Plateau', group: 'Features',
    read: 'Two distinct levels with a soft rise between them. Carry the ridge, then let the ball settle on the upper shelf.',
    height: (x, y) => .28 * step((y - .6) * 2.4) - .14,
  },
  {
    name: 'Serpentine', group: 'Follies',
    read: 'A channel winds twice on the way to the cup. Play into the first bend and let the second bring the ball back.',
    height(x, y) {
      const d = x - 1.3 * sin(PI * (y - 3.4) / 4.4);
      return step((5 - Math.abs(y)) * 4) * (-.30 * exp(-d*d / 1.8) + .12 * exp(-d*d / 6));
    },
  },
  {
    name: 'Pinehurst Crown', group: 'Signatures',
    read: 'A rounded crest sheds putts on either side. Find the high point and judge how quickly the ball will pick up speed beyond it.',
    height: (x, y) => .22 * exp(-(x*x + y*y) / 8),
  },
  {
    name: 'Three Terraces', group: 'Follies',
    read: 'Three shelves step down toward the cup. Start gently and account for the extra roll each time the ball drops a level.',
    height: (x, y) => .26 * (1 - step((y + 1.6) * 4.4) - step((y - 1.2) * 4.4)),
  },
  {
    name: 'Center Bowl', group: 'Features',
    read: 'A shallow basin draws the ball toward the middle. Use its shoulders to feed a wide putt back onto line.',
    height: (x, y) => -.22 * exp(-(.8*x*x + .45*y*y) / 2.8),
  },
  {
    name: 'Golden Bell', group: 'Signatures',
    read: 'A steep climb with a false front. Give the ball enough pace to clear the first roll and keep climbing toward the hole.',
    height: (x, y) => .055 * y + .05 * exp(-(.3*x*x + 2.2*(y + 2.8)**2)),
  },
  {
    name: 'Whirlpool', group: 'Follies',
    read: 'A spiral groove curls in toward the hole. Enter on the right line and the last turn does much of the work.',
    height(x, y) {
      const r = hypot(x, y - 3.4);
      const arm = 1 - exp(-r*r / .8);
      return (.15 * arm * cos(2 * PI * r / 3.4 - atan2(y - 3.4, x)) - .16) * exp(-r*r / 16);
    },
  },
  {
    name: 'Backstop', group: 'Features',
    read: 'A soft bank rises just beyond the cup. A putt with a little extra pace can climb the bank and return toward the hole.',
    height: (x, y) => .34 * exp(-(.35*x*x + .7*(y - 3.9)**2)),
  },
  {
    name: 'The Crater', group: 'Follies',
    read: 'A long ramp climbs to a rounded lip. Just over the rim, the ground falls away into a pocket around the cup.',
    height(x, y) {
      const r = hypot(x, y - 3.4, .6);
      const width = r > 2.3 ? 1.7 : .9;
      return .26 * exp(-((r - 2.3)**2) / (2 * width**2)) - .16 * exp(-r*r / 1.62);
    },
  },
  {
    name: 'Sidehill Break', group: 'Fundamentals',
    read: 'A consistent cross slope turns a straight line into a sweeping arc. Pick a high starting point and let gravity take over.',
    height: (x, y) => -.045 * x + .012 * y,
  },
  {
    name: 'Uphill', group: 'Fundamentals',
    read: 'A steady three percent climb from the front of the green to the back. Keep the line simple and commit to the pace.',
    height: (x, y) => .03 * y,
  },
  {
    name: 'Downhill', group: 'Fundamentals',
    read: 'Three percent downhill all the way. A light touch starts the ball, and the slope carries it toward the cup.',
    height: (x, y) => -.03 * y,
  },
  {
    name: 'Flat', group: 'Fundamentals',
    read: 'A level surface from edge to edge. Read the distance, pick a starting line and watch the ball roll true.',
    height: () => 0,
  },
];

export const clamp = x => Math.min(1, Math.max(0, x));
export function smooth(x) {
  x = clamp(x);
  return x * x * (3 - 2 * x);
}

// An oblique survey drawing, also used for the compact contour selector.
export function profile(canvas, contour, color = '#fff', angle = 0, from = contour, mix = 1) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = color;
  ctx.lineWidth = width / 250;
  const a = angle + .61;
  function sample(x, y, start) {
    const z = from.height(x, y) * (1 - mix) + contour.height(x, y) * mix;
    const u = .5 + (y * cos(a) - x * sin(a)) * .067;
    const v = .55 - (x * cos(a) + y * sin(a)) * .043 - z * .72;
    if (start) ctx.moveTo(width*u, height*v);
    else ctx.lineTo(width*u, height*v);
  }
  ctx.beginPath();
  for (let i = 0; i <= 14; i++) {
    for (let j = 0; j <= 40; j++) sample(-3.5 + i*.5, j*.25 - 5, !j);
  }
  for (let i = 0; i <= 20; i++) {
    for (let j = 0; j <= 28; j++) sample(j*.25 - 3.5, i*.5 - 5, !j);
  }
  ctx.stroke();
}
