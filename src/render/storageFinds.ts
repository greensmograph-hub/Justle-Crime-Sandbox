import type { Thing } from '../sim/storage';
import * as M from './models';
import type { Shape } from './shape';

const rust = 0x895334, steel = 0xb0b6ba, night = 0x20232b, brass = 0xd7a652, paper = 0xe5d6b6;

/** The vehicle slot starts half a metre from the back wall. Work toward
 * the aisle, within the original half-width and door-side overhang. */
function covered(a: Shape, kind: 'bike' | 'coupe' | 'vintage') {
  const bike = kind === 'bike', classic = kind === 'vintage';
  const cloth = a.tex('cloth',bike ? 0x997349 : classic ? 0x647b60 : 0x426e99,.57);
  const rubber = a.flat(0x19191e), cord = a.flat(0xd7be87);
  const heights = bike ? [.55,.63,.71,.66,.62,.76,.89,.905,.73,.527,.456] :
    classic ? [.65,.75,.95,1.02,1.02,.995,.81,.75,.715,.67,.606] :
    [.51,.56,.72,.865,.901,.844,.704,.606,.554,.502,.437];
  const widths = bike ? [.109,.146,.133,.13,.146,.171,.251,.309,.212,.14,.108] :
    [.409,.474,.498,.501,.507,.501,.504,.499,.487,.462,.409];
  const start = -.395, step = bike ? .132 : .142;
  for (const z of [start+.267,start+10*step-(bike?.224:.215)]) {
    for (const x of bike ? [0] : [-.403,.403]) {
      const r = bike ? .218 : .191;
      a.tube(x-.078,r,z,x+.078,r,z,r,rubber,r,10,true);
      for (const s of [-1,1]) a.tube(x+s*.078,r,z,x+s*.105,r,z,r*.58,a.flat(classic?paper:steel),r*.55,7,true);
    }
  }
  if (!bike) a.block(-.346,.153,start+.105,.346,.347,start+10*step-.124,rubber,undefined,.05);
  // Cross sections run up the left skirt, over the roof and down the right.
  const row = (i: number) => {
    const w = widths[i], h = heights[i], z = start+i*step, roof = bike ? .48 : classic ? .74 : .62;
    const fold = i%2 ? .032 : -.012, bottom = i===10 ? (bike?.278:.292) : .175 + .057*Math.cos(i*2.7);
    const half = (s: number) => [
      [s*(w+fold),bottom,z-(i===10?.095:0)],[s*(w+.011),Math.max(bottom+.042,h*.46+.124),z],
      [s*w*.93,h*.745+.04,z],[s*w*roof,h-.038,z],
    ];
    return [...half(-1),[0,h,z],...half(1).reverse()];
  };
  for (let i=0;i<10;i++) {
    const p=row(i), q=row(i+1);
    for (let j=0;j<8;j++) a.quad(p[j],q[j],q[j+1],p[j+1],cloth,j===0||j===7?i%2?.72:.93:1);
  }
  for (const i of [0,10]) {
    const p=row(i);
    for (let j=0;j<4;j++) {
      const [b,c,d,e]=[p[j],p[8-j],p[7-j],p[j+1]];
      if (i) a.quad(b,c,d,e,cloth); else a.quad(c,b,e,d,cloth);
    }
  }
  // Loose folded corners turn down either side of the bonnet.
  for (const s of [-1,1]) {
    const p=row(9)[s===1?6:2], q=row(10)[s===1?7:1];
    a.tube(p[0]+s*.015,p[1],p[2],q[0]+s*.013,q[1],q[2],.021,a.flat(bike?0xb98852:classic?0x84946b:0x6487a0),.007,4);
  }
  // Creases fan out below the two binding cords.
  for (const i of [3,7]) for (const j of [0,8]) {
    const s = j===0?-1:1, [x,y,z] = row(i)[j];
    const [u,v,w] = row(i===3?2:8)[j-s];
    a.tube(x+s*.003,y,z,u+s*.008,v,w,.009,cloth,.005,4);
  }
  for (const i of [2,8]) {
    const points = row(i).map(([x,y,z],j) => [x+Math.sign(x)*.017,y+(j>=3&&j<=5?.02:0),z] as const);
    for (let j=0;j<8;j++) a.tube(...points[j],...points[j+1],.013,cord,.013,4);
    for (const j of [0,8]) a.tube(...points[j],0,.138,points[j][2],.013,cord,.013,4);
  }
}

function taped(a: Shape, w: number, h: number, d: number, sealed = false) {
  const kraft = a.tex('grain',sealed?0xb59870:0xca985f,.47), tape = a.flat(sealed?0x785638:0xe6c587);
  a.box(-w,0,-d,w,h,d,kraft);
  for (const x of sealed?[-w*.57,w*.57]:[0]) {
    a.box(x-.027,h,-d,x+.027,h+.014,d,tape);
    a.box(x-.027,h-.09,d,x+.027,h+.014,d+.015,tape);
  }
}
function bin(a: Shape, color: number) {
  const p=a.flat(color);
  a.box(-.235,0,-.213,.235,.193,.213,p,a.flat(night));
  for (const s of [-1,1]) {
    a.box(-.234,.193,s*.201-.012,.234,.277,s*.201+.012,p);
    a.box(s*.222-.013,.193,-.189,s*.222+.013,.277,.189,p);
  }
}
function caseBox(a: Shape, h: number, c: number) {
  const p=a.flat(c), trim=a.flat(steel);
  a.block(-.238,0,-.183,.238,h,.183,p,undefined,.023);
  a.box(-.243,h*.69,-.195,.243,h*.69+.023,.195,a.flat(0x111318));
  for(const x of [-.151,.151]) a.box(x-.027,h*.58,.195,x+.027,h*.89,.221,trim);
  for(const x of [-.069,.069]) a.box(x-.012,h*.5,.183,x+.012,h*.5+.024,.239,trim);
  a.box(-.078,h*.5,.231,.078,h*.5+.024,.257,a.flat(night));
}

function records(a: Shape, white: boolean) {
  bin(a,white?0x783741:0x303941);
  for(let i=0;i<8;i++){
    const z=-.172+i*.046, h=.51+(i%3)*.015;
    a.box(-.156,.193,z,.156,h,z+.027,a.flat(white?paper:[0xbb5136,0xe3b954,0x548590][i%3]));
    if(i===7) {
      M.disc(a,0,h-.139,z+.046,.117,0,z+.049,a.flat(night),10);
      M.disc(a,0,h-.139,z+.071,.044,0,z+.074,a.flat(white?0xffffff:0xe77935),8);
    }
  }
  for(let i=-2;i<=2;i++) a.box(i*.08-.018,.041,.213,i*.08+.018,.162,.232,a.flat(0x171920));
}

function jewel(a: Shape, what: 'ring'|'necklace'|'watch') {
  const w=what==='ring'?.094:.162, d=what==='necklace'?.131:.088;
  const lining=a.tex('fabric',0x421e35,.28), trim=a.flat(brass,.96), gem=a.flat(0x87eafa,1);
  // A velvet display case on a small travelling drawer.
  a.block(-.175,0,-.149,.175,.312,.134,a.tex('grain',0x754231,.34),undefined,.022);
  for(const y of [.044,.171]) {
    a.face(-.153,y,.153,y+.102,.152,a.flat(0x4e2b28));
    a.box(-.05,y+.046,.152,.05,y+.072,.178,trim);
  }
  a.block(-w,.312,-d,w,.398,d,lining,undefined,.014);
  a.box(-w,.395,-d,w,.411,d,trim);
  a.box(-w+.012,.411,-d+.014,w-.012,.425,d-.014,lining);
  a.block(-w,.399,-d-.02,w,.413+2*d,-d+.014,lining,undefined,.016);
  if(what==='watch'){
    a.box(-.128,.427,-.028,.128,.453,.028,a.flat(0x1c1917));
    a.can(0,0,.06,.45,.483,trim,a.flat(0xf9eed2,1),10);
    a.box(-.007,.483,-.035,.007,.494,.01,a.flat(night));
    a.box(0,.483,-.007,.033,.494,.007,a.flat(night));
  } else if(what==='ring'){
    M.disc(a,0,.477,0,.058,.036,.015,trim,10);
    a.blob(0,.539,.015,.03,.026,.025,gem,5,.04,6,3);
  } else {
    for(const s of [-1,1]) a.tube(s*.119,.643,-.087,0,.491,-.078,.01,trim,.01,5);
    a.blob(0,.477,-.07,.045,.05,.026,gem,4,.03,6,3);
  }
}

/** The seventh bundle sits at 70 cm. Give it a shelf over the first
 * jewellery drawer when that slot is double stacked. */
export function drawerShelf(a: Shape) {
  const p = a.tex('grain',0x754231,.36);
  for (const x of [-.158,.158]) a.box(x-.02,.312,-.146,x+.02,.667,-.082,p);
  a.box(-.18,.667,-.18,.18,.7,.18,p);
}

export const FINDS = {
  coupe(a: Shape) { covered(a,'coupe'); },
  vintage(a: Shape) { covered(a,'vintage'); },
  motorcycle(a: Shape) { covered(a,'bike'); },
  cartons(a: Shape) {
    taped(a,.24,.239,.215);
    taped(a.at(-.026,.253,0,.09),.182,.178,.161);
  },
  paperbacks(a: Shape) {
    taped(a,.237,.157,.208);
    for(let i=0;i<4;i++) a.at(0,.171+i*.048,0,i%2?.11:-.08).box(-.153,0,-.115,.153,.048,.115,a.flat([0x984c36,0x426056,0xd5a255,0x3a445d][i]));
  },
  newspapers(a: Shape) {
    for(let i=0;i<10;i++) a.at(0,i*.026,0,i%2?.032:-.03).box(-.21,0,-.158,.21,.026,.158,a.flat(i%2?0xb3aba2:paper));
    const ink=a.flat(0x514d48);
    for(const x of [-.123,.123]) {
      a.box(x-.01,.26,-.177,x+.01,.277,.177,ink);
      for(const z of [-.169,.169]) a.box(x-.01,0,z-.008,x+.01,.26,z+.008,ink);
    }
    for(let i=0;i<4;i++) a.box(-.084,.26,-.098+i*.05,.092,.271,-.074+i*.05,ink);
  },
  clothes(a: Shape) {
    a.lathe(0,0,[[.145,0],[.209,.086],[.223,.273],[.172,.407],[.056,.468],[.091,.536],[0,.511]],a.tex('fabric',0x416d81,.4),9);
    a.lathe(0,0,[[.076,.455],[.071,.481]],a.flat(paper),8);
    a.cushion(-.117,.39,.075,.118,.474,.191,a.tex('cloth',0xb75749,.24),.04);
  },
  appliances(a: Shape) {
    a.block(-.233,0,-.196,.233,.332,.193,a.flat(0xc1b599),undefined,.023);
    for(const y of [.103,.221]) M.disc(a,.166,y,.216,.041,0,.231,a.flat(steel),8);
    const door=a.at(-.206,.035,.208,-.023);
    door.box(0,0,-.019,.301,.257,.019,a.flat(0x4d5051));
    door.face(.025,.028,.273,.222,.034,a.flat(0x18171c));
    for(const [x,y] of [[.033,.191],[.137,.037],[.262,.214]]) door.tube(.101,.138,.039,x,y,.039,.005,a.flat(steel),.005,4);
    a.tube(-.131,.332,0,-.113,.423,.05,.02,a.flat(night));
    a.tube(-.113,.423,.05,.059,.347,.135,.017,a.flat(night));
  },
  cables(a: Shape) {
    bin(a,0x987149);
    for(let i=0;i<4;i++) {
      const x=(i-1.5)*.096;
      M.disc(a.at(x,.312,.082-i*.035),0,0,0,.115,.073,.025,a.flat(i%2?0x38303b:0xb25a36),8);
    }
    a.tube(-.09,.362,0,.146,.325,.23,.016,a.flat(0xe1d3b8));
    a.box(.116,.299,.201,.176,.349,.26,a.flat(night));
  },
  hats(a: Shape) {
    for(const [y,r,c] of [[0,.227,0x853c54],[.24,.178,0xd5b089]]) {
      a.can(0,0,r,y,y+.19,a.tex('fabric',c,.32),undefined,12);
      a.can(0,0,r+.016,y+.19,y+.24,a.flat(0xe6cfac),undefined,12);
    }
  },
  kitchen(a: Shape) {
    bin(a,0xa77b4d);
    for(let i=0;i<4;i++) a.lathe(-.076,0,[[.098,.193+i*.04],[.133,.247+i*.04],[0,.247+i*.04]],a.flat(i%2?0x688e95:paper),9);
    for(const z of [-.095,.088]) M.pot(a,.144,.193,z,0xb56a39,.055);
  },
  chest(a: Shape) {
    const red=a.flat(0x9e352c);
    a.block(-.243,0,-.204,.243,.604,.204,red,undefined,.023);
    for(let i=0;i<5;i++){
      const y=.04+i*.107;
      a.face(-.209,y,.209,y+.088,.224,a.flat(0x622923));
      a.box(-.16,y+.047,.224,.16,y+.069,.25,a.flat(steel));
    }
    a.box(-.249,.604,-.21,.249,.654,.21,a.flat(night));
    a.box(-.231,.654,-.199,.231,.7,.199,red);
  },
  powerTools(a: Shape) {
    caseBox(a,.14,0xe3a129);
    a.block(-.23,.14,-.202,.23,.494,-.155,a.flat(0xd28b1f));
    a.face(-.196,.175,.196,.458,-.133,a.flat(night));
    for(const x of [-.116,.081]){
      a.block(x-.034,.176,-.076,x+.039,.36,.015,a.flat(0xe8aa21));
      a.tube(x-.054,.336,-.043,x+.056,.336,-.043,.052,a.flat(0xeb9a21),.05,7,true);
      a.tube(x+.056,.336,-.043,x+.129,.336,-.043,.032,a.flat(steel),.018,6,true);
      a.box(x-.051,.14,-.108,x+.067,.19,.047,a.flat(night));
    }
  },
  sheets(a: Shape) {
    for(let i=0;i<6;i++) a.at(0,i*.044,0,(i%3-1)*.06).box(-.235,0,-.184,.235,.044,.184,a.tex('steel',i%2?0x828996:0xc4c6c1,.39));
    for(const x of [-.118,.118]) {
      a.box(x-.016,.264,-.21,x+.016,.286,.21,a.flat(0x4b4842));
      for(const z of [-.203,.203]) a.box(x-.016,0,z-.01,x+.016,.267,z+.01,a.flat(0x4b4842));
    }
  },
  pipes(a: Shape) {
    for(let i=0;i<8;i++){
      const x=(i%4-1.5)*.118,z=i<4?-.076:.067,h=.864+((i*5)%7)*.049;
      a.lathe(x,z,[[.055,0],[.055,h],[.034,h],[.034,h-.104],[0,h-.104]],
        [a.tex('steel',0x929597,.39),a.flat(steel),a.flat(night),a.flat(night)],7);
    }
    for(const h of [.135,.623]) for(const x of [-.234,.234]) a.box(x-.01,h,-.155,x+.01,h+.046,.149,a.flat(rust));
    for(const h of [.135,.623]) for(const z of [-.143,.136]) a.box(-.228,h,z-.013,.228,h+.046,z+.013,a.flat(rust));
  },
  lumber(a: Shape) {
    for(let i=0;i<6;i++) {
      const x=(i%3-1)*.139,z=i<3?-.072:.073;
      a.box(x-.065,0,z-.063,x+.065,1.143+(i%4)*.087,z+.063,a.tex('grain',i%2?0xb88556:0xd3a76a,.6),a.flat(paper));
    }
    for (const y of [.183,.842]) for(const s of [-1,1]){
      a.box(-.218,y,s*.145-.012,.218,y+.051,s*.145+.012,a.flat(0x35575b));
      a.box(s*.213-.013,y,-.145,s*.213+.013,y+.051,.145,a.flat(0x35575b));
    }
  },
  records(a: Shape) { records(a,false); },
  pressings(a: Shape) { records(a,true); },
  player(a: Shape) {
    for(const x of [-.178,.002]) M.speaker(a,x,-.097,.176,.349,.223);
    const dark=a.flat(night), silver=a.flat(steel);
    a.box(-.18,.349,-.152,.18,.432,.156,dark,silver);
    a.box(-.17,.432,-.174,.17,.65,-.144,dark);
    a.face(-.142,.466,.142,.62,-.12,a.flat(0x535563));
    a.can(-.038,.017,.111,.432,.455,dark,undefined,12);
    a.can(-.038,.017,.037,.455,.473,a.flat(0xe65745),undefined,7);
    a.tube(.112,.465,-.077,.041,.484,.054,.012,silver,.012,5);
  },
  necklace(a: Shape) { jewel(a,'necklace'); },
  watch(a: Shape) { jewel(a,'watch'); },
  ring(a: Shape) { jewel(a,'ring'); },
  hardCase(a: Shape) {
    caseBox(a,.189,0x43474c);
    for(let i=-2;i<=2;i++) a.box(i*.078-.02,.189,-.147,i*.078+.02,.22,.147,a.flat(night));
  },
  footlocker(a: Shape) {
    caseBox(a,.35,0x525c41);
    for(const x of [-.163,.163]) a.box(x-.024,.35,-.178,x+.024,.378,.18,a.flat(0x3a392e));
    for(const x of [-.213,.213]) a.box(x-.027,.022,.181,x+.027,.334,.215,a.flat(brass));
  },
  sealed(a: Shape) {
    taped(a,.238,.247,.224,true);
    taped(a.at(0,.261,0),.209,.228,.184,true);
  },
  panel(a: Shape) {
    const trim=a.flat(0x55534d);
    a.box(-.219,1,-.014,.219,1.455,.019,trim);
    const loose=a.at(-.205,0,.024,-.118);
    loose.box(0,1.017,0,.413,1.442,.032,a.tex('steel',0x9d9688,.485));
    for (let i=0;i<5;i++) loose.box(.047+i*.074,1.032,.032,.066+i*.074,1.427,.055,a.flat(0x787369));
    for(const x of [.022,.391]) for(const y of [1.045,1.411]) if(x<.1||y<1.3) M.disc(loose,x,y,.058,.012,0,.063,trim,5);
  },
};

const junk: Record<string,keyof typeof FINDS> = {
  'Box of newspapers':'newspapers', 'Bag of old clothes':'clothes', 'Broken appliances':'appliances',
  'Box of cables':'cables', 'Box of paperbacks':'paperbacks', 'Hat boxes':'hats', 'Box of kitchenware':'kitchen',
};

/** Decoration only. A selected group still represents exactly one Thing. */
export function modelOf(t: Thing): keyof typeof FINDS | undefined {
  if (t.car) return /bike/.test(t.car.kind) ? 'motorcycle' : t.car.kind==='vintage' ? 'vintage' : 'coupe';
  if (t.cash) return 'panel';
  if (t.find==='player'||t.find==='ring'||t.find==='necklace'||t.find==='watch') return t.find;
  switch(t.item) {
    case 'oldgoods': return junk[t.name] ?? 'cartons';
    case 'oldtools': return t.name==='Power tools'?'powerTools':t.name==='Spares and manuals'?'cartons':'chest';
    case 'oldrecords': return t.name==='White label pressings'?'pressings':'records';
    case 'sheet': return 'sheets';
    case 'pipes': return 'pipes';
    case 'lumber': return 'lumber';
    case 'guns': return 'hardCase';
    case 'jars': return 'footlocker';
    case 'hot': return 'sealed';
  }
}
