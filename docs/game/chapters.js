export const WORLD = { width: 1500, height: 1000 };
export const HOME = { x: 751, y: 820 };
export const HEARTH = { x: HOME.x + 30, y: HOME.y - 18 };
export const CEDAR_TRUNK = { x: 316, y: 500, radius: 6.5 };
export const LANDMARKS = [
  { x: 280, y: 463, name: 'Cedar Hollow' },
  { x: 965, y: 219, name: 'Stone Bridge' },
  { x: 1244, y: 470, name: 'Flag Meadow' },
];

const eastJunction = { x: 1072, y: 478 };
export const ROUTES = [
  [HOME, { x: 675, y: 812 }, { x: 575, y: 812 }, { x: 467, y: 785 },
    { x: 436, y: 755 }, { x: 440, y: 706 }, { x: 414, y: 669 }, { x: 330, y: 640 },
    { x: 285, y: 605 }, { x: 277, y: 572 }, { x: 305, y: 521 }, LANDMARKS[0]],
  [LANDMARKS[0], { x: 352, y: 420 }, { x: 435, y: 396 }, { x: 505, y: 358 },
    { x: 584, y: 333 }, { x: 601, y: 307 }, { x: 631, y: 282 }, { x: 750, y: 268 },
    { x: 800, y: 245 }, { x: 815, y: 221 }, { x: 901, y: 211 }, LANDMARKS[1]],
  [LANDMARKS[1], { x: 1040, y: 254 }, { x: 1148, y: 293 }, { x: 1193, y: 320 },
    { x: 1198, y: 352 }, { x: 1171, y: 389 }, { x: 1110, y: 429 }, eastJunction, LANDMARKS[2]],
  [eastJunction, { x: 1077, y: 513 }, { x: 1119, y: 545 }, { x: 1174, y: 580 },
    { x: 1181, y: 609 }, { x: 1146, y: 635 }, { x: 1034, y: 660 }, { x: 981, y: 699 },
    { x: 979, y: 730 }, { x: 998, y: 766 }, { x: 1001, y: 789 }, { x: 932, y: 812 },
    { x: 844, y: 821 }, HOME],
  [LANDMARKS[0], { x: 376, y: 514 }, { x: 493, y: 527 }, { x: 627, y: 486 },
    { x: 759, y: 460 }, { x: 913, y: 473 }, eastJunction],
];

// Traced on 900 by 600 previews of the final painted maps. Separate
// world positions also let the water stay in its rill while Maya walks the bank.
function mapPoint(x, y) {
  return { x: x * WORLD.width / 900, y: y * WORLD.height / 600 };
}
function track(start, points, end) {
  return [start, ...points.map(([x, y]) => mapPoint(x, y)), end];
}

const remembered = {
  id: 2, title: 'The Remembered Path', trailRadius: 32, clearingRadius: 38,
  start: { ...mapPoint(115, 456), name: 'Hillside entrance' },
  exit: { ...mapPoint(671, 495), name: 'Ridge shelter' },
  landmarks: [
    { ...mapPoint(134, 218), name: 'Mossy Stump', kind: 'stump' },
    { ...mapPoint(515, 129), name: 'Curled Fern', kind: 'fern' },
    { ...mapPoint(722, 269), name: 'Forked Branch', kind: 'branch' },
  ],
};
const [stump, fern, branch] = remembered.landmarks;
remembered.routes = [
  track(remembered.start, [[88, 419], [86, 382], [108, 345], [130, 310],
    [116, 283], [102, 252], [113, 229]], stump),
  track(stump, [[135, 196], [183, 170], [242, 146], [317, 147], [355, 135],
    [400, 111], [446, 103], [479, 122]], fern),
  track(fern, [[551, 115], [591, 112], [652, 128], [685, 156], [704, 194],
    [719, 234], [708, 260]], branch),
  track(branch, [[718, 295], [753, 324], [773, 359], [774, 389], [797, 423],
    [813, 460], [799, 492], [751, 510], [697, 509]], remembered.exit),
  track(remembered.exit, [[646, 508], [605, 518], [532, 528], [458, 518],
    [394, 506], [340, 512], [292, 494], [237, 470], [181, 451]], remembered.start),
];
remembered.waterPaths = [];

const villageBasin = { ...mapPoint(463, 539), name: 'Village basin' };
const spring = {
  id: 3, title: 'The Forgotten Spring', trailRadius: 32, clearingRadius: 41,
  start: villageBasin, exit: villageBasin,
  basinSurface: { ...mapPoint(465, 486), radiusX: 124, radiusY: 46 },
  landmarks: [
    { ...mapPoint(485, 143), name: 'Spring Eye', kind: 'spring' },
    { ...mapPoint(165, 287), name: 'Moss Gate', kind: 'gate' },
    { ...mapPoint(706, 381), name: 'Terrace Sluice', kind: 'sluice' },
  ],
};
const [eye, gate, sluice] = spring.landmarks;
const mouth = mapPoint(541, 465);
const gateChannel = mapPoint(165, 287), sluiceChannel = mapPoint(709, 369);
spring.waterPaths = [
  track(mapPoint(491, 123), [[457, 126], [414, 130], [380, 146], [327, 163],
    [300, 191], [237, 211], [211, 237], [173, 268]], gateChannel),
  track(gateChannel, [[216, 293], [248, 299], [289, 309], [330, 309], [389, 328],
    [431, 330], [478, 319], [512, 322], [550, 340], [578, 346], [622, 345],
    [666, 353]], sluiceChannel),
  track(sluiceChannel, [[688, 386], [628, 400], [585, 419], [564, 447]], mouth),
];

// These footpaths thread beside the stone rills. The final path skirts the
// pool and ends on the bank rather than leading Maya into its centre.
spring.routes = [
  track(villageBasin, [[398, 551], [322, 531], [251, 505], [220, 490],
    [188, 450], [153, 417], [125, 387], [132, 351], [165, 318]], gate),
  track(gate, [[165, 251], [185, 225], [199, 205], [240, 182], [287, 167],
    [313, 148], [367, 137], [398, 119], [448, 139]], eye),
  track(gate, [[195, 318], [242, 316], [284, 326], [326, 326], [384, 346],
    [436, 348], [472, 339], [512, 343], [549, 359], [580, 368], [625, 367],
    [662, 374]], sluice),
  track(sluice, [[690, 398], [648, 415], [609, 427], [584, 449], [570, 475],
    [550, 496], [519, 519]], villageBasin),
];

const lantern = {
  id: 1, title: 'The Fox Trail', start: HOME, exit: { ...HOME, name: 'Village home' },
  landmarks: LANDMARKS, routes: ROUTES, waterPaths: [], obstacles: [CEDAR_TRUNK],
};
export const CHAPTERS = [lantern, remembered, spring];
export function chapterConfig(chapter = 1) {
  const level = CHAPTERS.find(item => item.id === chapter);
  if (!level) throw new RangeError('Unknown trail chapter: ' + chapter);
  return level;
}
