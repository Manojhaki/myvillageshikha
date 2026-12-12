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
// Wide loops and shared crossroads let the player pick their own order.
// These maps are drawn directly from the route graph.
const harvest = {
  id:4, title:'A Basket for Shikha', trailRadius:52, clearingRadius:92,
  start:{x:746,y:825,name:'Aama’s courtyard',host:'aama'}, waterPaths:[], freeOrder:true,
  landmarks:[
    {x:272,y:584,name:'Orange Orchard',crop:'Oranges',host:'pintu',greeting:'Pintu noses an orange towards your basket.'},
    {x:681,y:224,name:'Millet Steps',crop:'Millet',host:'maya',greeting:'Maya points out the millet that has turned red.'},
    {x:1205,y:476,name:'Maize Loft',crop:'Maize',host:'mukunda',greeting:'Mukunda shakes a dry cob. The kernels rattle.'},
  ],
  lookout:{x:1260,y:787,name:'The old orange tree'},
};
harvest.exit=harvest.start;
const [orchard,millet,loft]=harvest.landmarks;
const yard={x:736,y:492}, bend={x:1045,y:775}, well={x:428,y:351};
harvest.routes=[
  [harvest.start,{x:550,y:742},{x:376,y:731},orchard,well,{x:553,y:323},millet],
  [millet,{x:861,y:258},{x:968,y:350},{x:1131,y:346},loft,{x:1126,y:654},bend,harvest.start],
  [harvest.start,{x:667,y:682},yard,{x:750,y:367},millet],
  [orchard,{x:481,y:509},yard,{x:953,y:530},loft],
  [well,yard], [bend,{x:1129,y:812},harvest.lookout],
];
harvest.clearings=[{...yard,radius:110},{...well,radius:100},{...bend,radius:92}];

const grove = {
  id:5, title:'Echoes in the Canopy', trailRadius:54, clearingRadius:83,
  start:{x:311,y:823,name:'Forest gate'}, waterPaths:[], freeOrder:true,
  exit:{x:1086,y:805,name:'Moonlit gathering',host:'mukunda'},
  landmarks:[
    {x:285,y:394,name:'Cedar Echo',beats:2,host:'maya',greeting:'Maya holds up two fingers. Two lamps, two beats.'},
    {x:851,y:235,name:'Orchid Bend',beats:3,host:'pintu',greeting:'Pintu taps one hoof three times.'},
    {x:1261,y:520,name:'Firefly Ring',beats:4,host:'bhumi',greeting:'Bhumi beats out a slow count of four.'},
  ],
  lookout:{x:1243,y:197,name:'Owl watch'},
};
const [cedar,orchid,fireflies]=grove.landmarks;
const saddle={x:1112,y:312};
const glade={x:602,y:550}, fork={x:965,y:471}, log={x:786,y:762};
grove.routes=[
  [grove.start,{x:170,y:645},{x:219,y:516},cedar,{x:445,y:267},{x:697,y:313},orchid],
  [orchid,{x:1009,y:289},saddle,{x:1118,y:407},fireflies,{x:1305,y:651},grove.exit],
  [grove.exit,log,{x:550,y:716},grove.start,{x:403,y:625},glade,cedar],
  [glade,{x:620,y:441},orchid,fork,fireflies],
  [log,glade,{x:731,y:504},fork,{x:1076,y:661},grove.exit],
  [fork,saddle,grove.lookout],
];
grove.clearings=[{...glade,radius:121},{...fork,radius:115},{...log,radius:85}];
for (const level of [harvest,grove]) {
  // Each station stands just behind the interaction point.
  level.obstacles=[...level.landmarks,level.exit,level.lookout].map(({x,y})=>({x,y:y-50,radius:23}));
}
// Free exploration is one continuous valley. The dense network of meadow
// crossings lets children leave the painted path while staying on the hills.
export const EXPLORE = 6;
const valley = {
  id:EXPLORE, title:'Explore Shikha', explore:true, waterPaths:[],
  trailRadius:72, clearingRadius:103,
  start:{x:716,y:812,name:'Village square'},
  landmarks:[
    {x:419,y:742,name:'Aama’s hearth',friend:'aama',turns:1,
      clue:'The lamps have gone quiet. Can a song lead the way home?',
      answer:'Warm lanterns shine from the courtyard to the path.',
      partner:'maya',wonder:'Who can draw a nest by the lamps?',
      memory:'I drew a nest by the warmest lamp. Two swallows brought the first straw.'},
    {x:208,y:495,name:'Seed terraces',friend:'pintu',turns:2,
      clue:'Something small is sleeping under this soil. Who can smell it?',
      answer:'Pintu found the lost seeds. Orange blossoms fill the terrace.',
      partner:'bhumi',wonder:'Whose footsteps make seeds flower?',
      memory:'Pintu buried an orange pip. In Bhumi’s footprints a little garden sprang up beside it.'},
    {x:395,y:254,name:'Swallow rock',friend:'maya',turns:3,
      clue:'The swallows have forgotten the turn. Can you draw their way back?',
      answer:'A line of gold winds through the sky. The swallows are back!',
      partner:'pintu',wonder:'Who can sniff out the birds’ lost seeds?',
      memory:'I followed a curly tail to the rock. Pintu had saved a ring of seeds for the birds.'},
    {x:1004,y:224,name:'The listening tree',friend:'bhumi',turns:2,
      clue:'This tree remembers a garden. Who can help the flowers return?',
      answer:'The forest answers with a circle of flowers.',
      partner:'mukunda',wonder:'What if a drum spoke to the tree?',
      memory:'Mukunda played two beats on his madal. A third came from inside the hollow trunk.'},
    {x:1204,y:618,name:'Echo court',friend:'mukunda',turns:3,
      clue:'A drum waits for a friendly answer. Can you wake the rhythm?',
      answer:'The madal calls. The whole clearing dances back.',
      partner:'aama',wonder:'Who remembers the words to this tune?',
      memory:'Aama sang the song she used to sing on the walk home. A lamp lit up at every verse.'},
  ],
};
const [hearth,seeds,rock,tree,court]=valley.landmarks;
const lawn={x:709,y:486,name:'Spiral meadow'}, ridge={x:685,y:186}, pass={x:1265,y:342};
const east={x:974,y:809}, west={x:455,y:486}, brook={x:1012,y:457};
const porch={x:595,y:794}, forkPath={x:826,y:803};
valley.exit=valley.start;
valley.meadow=lawn;
valley.routes=[
  [valley.start,porch,hearth,{x:280,y:690},seeds,{x:244,y:339},rock,ridge,tree,pass,court,east,forkPath,valley.start],
  [seeds,west,lawn,brook,court],
  [hearth,west,rock],
  [valley.start,{x:684,y:671},lawn,{x:636,y:337},ridge],
  [east,{x:1035,y:634},brook,tree],
  [lawn,rock],
  [lawn,tree],[brook,pass],
];
valley.clearings=[{...lawn,radius:151},{...ridge,radius:121},{...west,radius:124},
  {...pass,radius:124},{...east,radius:133},{...brook,radius:124}];
valley.obstacles=valley.landmarks.map(({x,y})=>({x,y:y-51,radius:20}));
valley.walks={
  aama:[porch,hearth,west,lawn,west,hearth],
  pintu:[west,seeds,rock,ridge,lawn,west,hearth],
  maya:[forkPath,lawn,rock,west,hearth,valley.start],
  mukunda:[east,court,pass,tree,brook,lawn,valley.start],
  bhumi:[lawn,tree,ridge,rock,lawn,brook,tree,pass,brook],
};
export const CHAPTERS = [lantern, remembered, spring, harvest, grove, valley];
export function chapterConfig(chapter = 1) {
  const level = CHAPTERS.find(item => item.id === chapter);
  if (!level) throw new RangeError('Unknown trail chapter: ' + chapter);
  return level;
}
