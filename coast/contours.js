// The scene, library and scale model use the same surfaces. Coordinates are
// normalized to the green's half-width and half-length. Elevation is in metres.
const bell = Math.exp;
const rise = v => 1 / (1 + bell(-v));

function shape(id, name, group, description, sample) {
  return { id, name, group, description, height: (x, y) => sample(3.5 * x, 5.5 * y) };
}

export const contours = [
  shape('plateau', 'Double Plateau', 'Features',
    'Two levels separated by a soft rise. Give the ball enough pace to clear the ridge and settle on the upper shelf.',
    (x, y) => .28 * rise((y - .6) * 2.4) - .14),
  shape('bowl', 'Center Bowl', 'Features',
    'A shallow hollow draws the ball toward the center. Let it gather speed on the way in and climb back out toward the cup.',
    (x, y) => -.22 * bell(-(.8*x*x + .45*y*y) / 2.8)),
  shape('backstop', 'Backstop', 'Features',
    'A bank rises just beyond the hole. Play a little past the cup and let the slope bring the ball back to you.',
    (x, y) => .34 * bell(-(.35*x*x + .7*(y - 3.9)**2))),
  shape('pinehurst', 'Pinehurst Crown', 'Signatures',
    'A rounded crest sheds putts to either side. Find the spine of the green and let the ball trickle over the top.',
    (x, y) => .22 * bell(-(x*x + y*y) / 8)),
  shape('goldenbell', 'Golden Bell', 'Signatures',
    'A false front guards the climb to the hole. A putt that falls short can roll right back to your feet.',
    (x, y) => .055*y + .05 * bell(-(.3*x*x + 2.2*(y + 2.8)**2))),
  shape('flat', 'Flat', 'Fundamentals',
    'A level surface from ball to cup. Pick a line and see how true the ball rolls.',
    () => 0),
  shape('uphill', 'Uphill', 'Fundamentals',
    'A gentle climb takes speed off the ball all the way to the hole. Make a firm stroke.',
    (x, y) => .03*y),
  shape('downhill', 'Downhill', 'Fundamentals',
    'The green runs away from you on a gentle grade. Start the ball softly and let gravity do the rest.',
    (x, y) => -.03*y),
  shape('sidehill', 'Sidehill Break', 'Fundamentals',
    'The ground falls away across the line of the putt. A softer stroke takes more break as the ball slows.',
    (x, y) => -.045*x + .012*y),
  shape('whirlpool', 'Whirlpool', 'Follies',
    'A spiral sweeps around the cup. Find the pace that lets the ball follow the curve inward.',
    (x, y) => {
      const r = Math.hypot(x, y - 3.3);
      const angle = Math.atan2(y - 3.3, x);
      return (.15 * (1 - bell(-r*r/.8)) * Math.cos(2*Math.PI*r/3.4 - angle) - .16) * bell(-r*r/16);
    }),
  shape('crater', 'The Crater', 'Follies',
    'The hole sits inside a raised rim. Crest it with just enough speed to drop into the hollow.',
    (x, y) => {
      const r = Math.hypot(x, y - 3.3, .6);
      const w = r > 2.3 ? 1.7 : .9;
      return .26 * bell(-((r-2.3)**2)/(2*w*w)) - .16 * bell(-r*r/1.62);
    }),
  shape('serpentine', 'Serpentine', 'Follies',
    'A winding channel turns twice on the way to the cup. Play into the first bank and let it feed the second break.',
    (x, y) => {
      const d = x - 1.3*Math.sin(Math.PI * (y - 3.3) / 4.4);
      return rise((5-Math.abs(y))*4) * (-.30*bell(-d*d/1.8) + .12*bell(-d*d/6));
    }),
  shape('terraces', 'Three Terraces', 'Follies',
    'Two descending steps divide the green into three shelves. Take a little off your stroke for each drop.',
    (x, y) => .26 * (1 - rise((y+1.6)*4.4) - rise((y-1.2)*4.4)))
];
