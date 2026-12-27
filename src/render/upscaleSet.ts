import * as THREE from 'three';
import { FURN } from '../sim/data';
import { Glass } from './glass';
import { MeshBuilder } from './mesh';
import * as M from './models';
import { Shape } from './shape';
import { trophies } from './trophies';

const brass = 0xd5a756, oxblood = 0x80342c, ink = 0x1c2029, jade = 0x235152, ivory = 0xf1ddac;
const walnut = (a: Shape) => a.tex('grain',0x62382d,.74);
const stone = (a: Shape) => a.tex('marble',0xf8f3e2,.77);
const gold = (a: Shape) => a.flat(brass);

function clubSeat(a: Shape, seats: number) {
  const w = seats*.752+.386;
  M.sofa(a.at(-w/2,0,-.52),w,1.04,oxblood,{ seats,leg:brass });
  a.box(-w/2+.086,.115,.497,w/2-.086,.152,.539,gold(a));
  for (const s of [-1,1]) {
    const x = s*(w/2-.083);
    a.tube(x,.607,-.366,x,.607,.425,.084,a.flat(0x69251f),.084,9,true);
    for (let i=0;i<5;i++) M.disc(a,x,.216+i*.075,.536,.014,0,.549,gold(a),6);
  }
}
export function sofa(a: Shape) { clubSeat(a,3); }
export function armchair(a: Shape) { clubSeat(a,1); }
/** The same seat in two places, for a room with no wall long enough for the sofa. */
export function loveseat(a: Shape) { clubSeat(a,2); }

/** Low crescent on a recessed brass plinth. The radial sections share edges. */
export function lounge(a: Shape) {
  const velvet = a.tex('fabric',jade,.51), base = a.flat(ink);
  const rim = [[1.86,0],[1.86,.14],[1.98,.19],[2.02,.75],[1.93,.848],[1.754,.827],
    [1.644,.745],[1.573,.446],[1.153,.446],[1.061,.39],[1.061,.236],[1.218,.158],[1.218,0]];
  const point = (i: number, t: number) => [Math.sin(t)*rim[i][0],rim[i][1],1.275-Math.cos(t)*rim[i][0]];
  for (let i=-10;i<10;i++) {
    const l = i*.104, r = l+.104;
    for (let j=0;j<rim.length-1;j++) {
      const p = j===1||j===10?gold(a):j===0||j===11?base:velvet;
      a.quad(point(j,l),point(j+1,l),point(j+1,r),point(j,r),p,j>=5&&j<=9&&(i+10)%4===0?.79:1);
    }
  }
  for (const s of [-1,1]) {
    const t=s*1.04;
    for (const band of [[0,1,11,12],[1,2,10,11],[2,7,9,10],[7,8,9,9],[2,3,6,7],[3,4,5,6]]) {
      const [b,c,d,e]=(s>0?band:band.reverse()).map(j=>point(j,t));
      a.quad(b,c,d,e,velvet);
    }
    const b = a.at(Math.sin(t)*1.51,0,1.275-Math.cos(t)*1.51,-t);
    b.cushion(-.094,.392,-.313,.094,.654,.394,velvet,.07);
    const u = s*.728;
    a.at(Math.sin(u)*1.434,.45,1.275-Math.cos(u)*1.434,-u).cushion(-.174,0,-.096,.174,.33,.096,a.tex('fabric',ivory,.43),.061);
  }
}

export function coffeeTable(a: Shape) {
  for (const x of [-.594,.594]) {
    for (const z of [-.3,.3]) a.box(x-.033,0,z-.033,x+.033,.378,z+.033,gold(a));
    a.box(x-.033,0,-.3,x+.033,.048,.3,gold(a));
  }
  a.block(-.665,.116,-.274,.665,.151,.274,walnut(a),undefined,.014);
  a.block(-.807,.377,-.424,.807,.459,.424,stone(a),undefined,.026);
  a.lathe(.379,0,[[.093,.459],[.157,.523],[.16,.546],[.124,.502],[0,.476]],gold(a),10);
}

export function highBack(a: Shape) {
  const hide=a.flat(0x33252a), metal=gold(a);
  for(const x of [-.214,.214]) for(const z of [-.207,.207]) a.tube(x,0,z,x*.91,.42,z*.91,.021,metal,.032,5);
  a.cushion(-.261,.376,-.243,.261,.48,.247,hide,.051);
  a.cushion(-.227,.436,-.278,.227,1.168,-.139,hide,.055,.027,.107);
  for(const x of [-.216,.216]) a.tube(x,.431,-.211,x,1.134,-.312,.02,metal,.02,5);
  for (let i=0;i<3;i++) a.block(-.179,.567+i*.176,-.192-i*.026,.179,.706+i*.176,-.104-i*.026,hide,hide,.016,.02);
}

/** The top, its inlay and a pedestal under each of `legs`, `half` metres to either side of the middle. */
export function meetingSlab(a: Shape, half = .99, legs = [0]) {
  a.block(-half,.705,-.66,half,.799,.66,walnut(a),undefined,.022);
  a.box(-half+.002,.669,-.627,half-.002,.705,.627,gold(a));
  for (const x of legs) {
    a.block(x-.29,0,-.422,x+.29,.072,.422,a.flat(ink),gold(a),.02);
    a.box(x-.19,.072,-.307,x+.19,.669,.307,walnut(a));
  }
  a.box(-half+.021,.799,-.072,half-.021,.821,.072,gold(a));
}
/** A place setting's mat, on the side `s` of the table. */
export function mat(a: Shape, x: number, s: number) { a.box(x-.298,.799,s*.381-.184,x+.298,.817,s*.381+.184,a.tex('fabric',jade,.4)); }

/** Tile along X at exactly two metres. A deliberate joint separates adjacent slabs. */
export function meetingTable(a: Shape) {
  meetingSlab(a);
  for (const x of [-.492,.492]) for(const s of [-1,1]) {
    highBack(a.at(x,0,s*1.014,s>0?Math.PI:0));
    mat(a,x,s);
  }
}

function bottles(a: Shape, count: number, y: number, z: number) {
  for(let i=0;i<count;i++) {
    const x=(i-(count-1)/2)*.162, h=y+.266+.034*(i%3), tint=a.flat([0x265842,0xa45226,0x6c2630,0x476c78][i%4]);
    a.lathe(x,z,[[.054,y],[.054,y+.069],[.054,y+.145],[.054,h-.115],[.022,h-.071],[.022,h],[0,h]],
      [tint,a.flat(ivory),tint,tint,tint,gold(a)],6);
  }
}

export function homeBar(a: Shape) {
  const oak=walnut(a), trim=gold(a);
  a.block(-1.154,0,-.331,1.154,.126,.331,a.flat(ink),trim,.024);
  a.block(-1.101,.126,-.299,1.101,1.026,.304,oak,undefined,.036);
  a.block(-1.224,1.026,-.427,1.224,1.111,.427,stone(a),undefined,.03);
  for(let i=-6;i<=6;i++) {
    const x=i*.157;
    a.tube(x*.348,.153,.34,x,.972,.34,.017,trim,.017,5);
  }
  M.disc(a,0,.42,.368,.207,0,.383,trim,14);
  M.disc(a,0,.42,.405,.169,0,.421,a.flat(jade),14);
  for(const x of [-.826,.826]) a.tube(x,.201,.299,x,.201,.521,.027,trim);
  a.tube(-1.06,.201,.521,1.06,.201,.521,.025,trim);
  bottles(a.at(-.51,0,0),5,1.111,-.124);
  for (const x of [.429,.604,.779]) a.lathe(x,.124,[[.045,1.111],[.01,1.13],[.01,1.203],[.064,1.281],[0,1.244]],a.flat(0xd8e5de),7);
}

/** Glass shelves are attached by upscalePiece. */
export function drinksCart(a: Shape) {
  const metal = gold(a);
  for(const x of [-.431,.431]) for(const z of [-.246,.246]) {
    a.tube(x-.035,.071,z,x+.035,.071,z,.073,a.flat(ink),.073,8,true);
    a.tube(x,.108,z,x,.883,z,.021,metal,.021,6);
  }
  for (const y of [.184,.778]) {
    for (const x of [-.431,.431]) a.box(x-.022,y-.035,-.249,x+.022,y,.249,metal);
    for (const z of [-.246,.246]) {
      a.box(-.411,y-.035,z-.022,.411,y,z+.022,metal);
      a.tube(-.431,y+.074,z,.431,y+.074,z,.012,metal);
    }
  }
  a.tube(.431,.876,-.246,.431,.876,.246,.021,metal);
  bottles(a,4,.184,0);
  a.lathe(-.156,0,[[.079,.778],[.101,.82],[.078,.968],[.029,1.017],[.029,1.083],[0,1.1]],a.flat(0xbb6628),8);
  for (const z of [-.096,.096]) a.can(.176,z,.051,.778,.894,a.flat(0xa3c4c6),a.flat(0x7a431d),8);
}

export function wineRack(a: Shape) {
  const oak=walnut(a);
  for(const x of [-.62,.62]) a.block(x-.049,0,-.231,x+.049,1.426,.231,oak);
  a.box(-.569,.024,-.234,.569,1.39,-.198,a.flat(ink));
  for(let row=0;row<=5;row++){
    const y=.047+row*.26;
    a.box(-.58,y,-.2,.58,y+.054,.23,oak);
    if(row===5)break;
    for(let i=0;i<5;i++){
      const x=(i-2)*.219;
      if(i<4)a.box(x+.092,y+.054,-.198,x+.122,y+.26,.211,oak);
      if((row*3+i)%7===0) continue;
      const glass=a.flat([0x325140,0x793128,0x45413c][(row+i)%3]);
      a.tube(x,y+.134,-.169,x,y+.134,.111,.086,glass,.086,6);
      a.tube(x,y+.134,.111,x,y+.134,.169,.086,glass,.031,6);
      a.tube(x,y+.134,.169,x,y+.134,.26,.032,i%2?gold(a):a.flat(oxblood),.032,6,true);
    }
  }
  a.block(-.714,1.426,-.273,.714,1.499,.273,stone(a),undefined,.019);
}

export function desk(a: Shape) {
  const oak=walnut(a);
  for(const x of [-.827,.827]){
    a.block(x-.271,0,-.46,x+.271,.73,.46,oak,undefined,.034);
    for(let i=-2;i<=2;i++) a.box(x+i*.085-.013,.072,.46,x+i*.085+.013,.649,.491,gold(a));
  }
  a.box(-.574,.134,.238,.574,.712,.348,oak);
  a.block(-1.202,.73,-.543,1.202,.824,.543,oak,undefined,.025);
  a.box(-.532,.824,-.452,.532,.846,.141,a.flat(jade));
  M.deskLamp(a,-.887,.824,.192,0xe7b364,brass);
  M.papers(a,.626,.824,-.177,.052);
  highBack(a.at(0,0,-.918));
}

export function sideboard(a: Shape) {
  const oak=walnut(a);
  for(const x of [-1.01,1.01]) for(const z of [-.192,.192]) a.tube(x,0,z,x,.196,z,.029,gold(a),.04,6);
  a.block(-1.17,.176,-.281,1.17,.728,.281,oak);
  a.block(-1.207,.728,-.31,1.207,.796,.31,stone(a));
  for(let i=0;i<4;i++){
    const x=-1.127+i*.569;
    a.block(x,.22,.281,x+.537,.68,.321,a.flat(i%2?0x234440:jade),undefined,.018);
    M.disc(a,x+(i%2?.071:.466),.452,.346,.037,0,.369,gold(a),8);
  }
}

export function floorLamp(a: Shape) {
  const trim=gold(a);
  a.lathe(-.313,0,[[.249,0],[.239,.073],[.138,.109],[.064,.126],[0,.126]],stone(a),12);
  const arm=[[-.313,.103],[-.313,1.366],[-.255,1.653],[-.097,1.869],[.136,1.953],[.336,1.881],[.433,1.714]];
  for(let i=1;i<arm.length;i++) a.tube(arm[i-1][0],arm[i-1][1],0,arm[i][0],arm[i][1],0,.029,trim,.029,7);
  M.lampShade(a,.433,1.414,0,.253,.117,.302,ivory);
  a.lathe(.433,0,[[.258,1.403],[.258,1.437]],trim,12);
}

export function ceilingLight(a: Shape) {
  const trim=gold(a);
  a.lathe(0,0,[[.051,.703],[.051,1.047],[.209,1.106],[.21,1.156],[0,1.156]],trim,10);
  for(let i=0;i<9;i++){
    const b=a.at(0,0,0,i*Math.PI*2/9), y=.145+(i%3)*.149, z=.65-.092*(i%3);
    b.tube(0,.761,0,0,.761,z,.023,trim);
    b.tube(0,.763,z,0,y+.136,z,.014,trim);
    b.lathe(0,z,[[0,y-.14],[.112,y-.086],[.144,y],[.112,y+.086],[.063,y+.125],[.063,y+.167],[0,y+.167]],
      [b.flat(0xfdd991,1),b.flat(ivory,1),b.flat(ivory,1),b.flat(0xffd795,1),trim,trim],8);
  }
}

export function art(a: Shape) {
  M.picture(a,-1.018,0,2.036,1.263,gold(a),a.tex('cloth',ivory,1.4));
  a.face(-.89,.121,-.37,1.137,.062,a.flat(jade));
  M.disc(a,.281,.732,.081,.39,0,.092,a.flat(0xc24b30),18);
  a.quad([-.823,.131,.121],[-.488,.131,.121],[.429,1.136,.121],[.094,1.136,.121],a.flat(ink));
  for(let i=0;i<4;i++)a.face(.272,.175+i*.077,.885,.218+i*.077,.155,a.flat(0x254850));
}

export function sculpture(a: Shape) {
  a.block(-.296,0,-.296,.296,.079,.296,a.flat(ink));
  a.block(-.232,.079,-.232,.232,.913,.232,stone(a),undefined,.026);
  a.box(-.254,.913,-.254,.254,.967,.254,gold(a));
  // Two rising bronze ribbons wrap a polished core.
  for(const s of [-1,1]){
    const point=(i: number,w: number) => {
      const angle=i*.318, r=.083+.256*Math.sin(i*Math.PI/18);
      return [s*Math.cos(angle)*r+w*Math.sin(angle),.965+i*.065,s*Math.sin(angle)*r-w*Math.cos(angle)];
    };
    for(let i=0;i<18;i++){
      const b=point(i,-.081), c=point(i,.081), d=point(i+1,.081), e=point(i+1,-.081);
      a.quad(b,c,d,e,gold(a));
      a.quad(e,d,c,b,a.flat(0x985030));
    }
  }
  a.tube(0,.955,0,0,1.564,0,.027,a.flat(ink));
  a.blob(0,1.572,0,.222,.222,.222,a.flat(0x2d7465),11,.02,10,7);
}

export function rug(a: Shape) {
  // A single woven surface. Adjacent pattern cells never overlay the ground.
  const navy=a.tex('fabric',0x193141,.62), ochre=a.tex('fabric',0xc7a568,.6), red=a.tex('fabric',oxblood,.6);
  const w=3.6/15,d=2.4/11;
  const corner=(i:number,j:number)=>[i*w-1.8,.026,j*d-1.2];
  for(let i=0;i<15;i++) for(let j=0;j<11;j++){
    const edge=Math.min(i,j,14-i,10-j), sum=Math.abs(i-7)+Math.abs(j-5);
    const p=edge===0?navy:edge===1?(i+j)%2?ochre:red:sum===2||sum===4?ochre:sum<4?navy:red;
    a.quad(corner(i,j+1),corner(i+1,j+1),corner(i+1,j),corner(i,j),p);
  }
  for(const x of [-1.84,1.84]) for(let i=0;i<30;i++){
    const z=-1.16+i*.08;
    a.quad([x-.04,.026,z+.03],[x+.04,.026,z+.03],[x+.04,.026,z-.03],[x-.04,.026,z-.03],ochre);
  }
}

export function tallPlant(a: Shape) {
  const pot=stone(a);
  a.lathe(0,0,[[.202,0],[.308,.477],[.317,.542],[.265,.542],[.261,.49],[0,.49]],[pot,gold(a),gold(a),pot,a.flat(0x382721)],12);
  for(let i=0;i<3;i++) {
    const x=(i-1)*.218,y=[1.354,1.873,1.095][i];
    a.tube(x*.31,.47,0,x,y,0,.041,a.flat(0x77603d),.024,7);
    for(let j=0;j<13;j++) {
      const t=j/13;
      a.leaf(x,y-.15*t,0,j*2.4+i,.252+.334*t,.148,.414-.263*t,.587*t,a.flat([0x49743e,0x304e37,0x658343][j%3]));
    }
  }
}

/** Reuse the trophy cabinet and add the glazed doors in the mesh factory. */
export function gunCabinet(a: Shape) {
  const {w,d,h}=FURN.guncase;
  trophies(a.at(-w/2,0,-d/2),'guncase');
  a.box(-.023,.498,d/2-.045,.023,h-.078,d/2+.008,gold(a));
  for(const x of [-.063,.063]) a.box(x-.012,.961,d/2+.015,x+.012,1.162,d/2+.06,gold(a));
}

export function securityDesk(a: Shape) {
  const trim=a.flat(0x444d58), black=a.flat(ink);
  for(const x of [-.852,.852]) a.box(x-.181,0,-.461,x+.181,.735,.461,trim);
  a.block(-1.152,.735,-.536,1.152,.826,.536,black,walnut(a),.023);
  a.box(-1.026,.826,-.456,1.026,1.814,-.39,black);
  for(let i=0;i<6;i++){
    const x=(i%3-1)*.637,y=.851+Math.floor(i/3)*.467;
    a.block(x-.304,y,-.39,x+.304,y+.438,.142,trim,undefined,.03);
    const tone=a.flat(i%2?0x78a494:0x73959e,.91), dark=a.flat(0x263d43,.82);
    a.face(x-.261,y+.067,x+.261,y+.396,.17,tone);
    // Fixed monochrome views of corridors and doors. No live camera passes.
    a.quad([x-.258,y+.071,.194],[x-.114,y+.174,.194],[x-.114,y+.304,.194],[x-.258,y+.392,.194],dark);
    a.quad([x+.114,y+.174,.194],[x+.258,y+.071,.194],[x+.258,y+.392,.194],[x+.114,y+.304,.194],trim);
    a.face(x-.072+(i%3)*.034,y+.169,x+.014+(i%3)*.034,y+.282,.207,dark);
    a.face(x+.189,y+.33,x+.226,y+.364,.229,a.flat(0xff8054,1));
    a.face(x+.2,y+.022,x+.238,y+.042,.165,a.flat(0x8cee73,1));
  }
  M.keyboard(a,-.26,.826,.275);
  for(let i=0;i<4;i++) a.can(.534+i*.097,.364,.031,.826,.867,trim,a.flat(i===0?0xf16940:0x97a482),7);
}

export const UPSCALE = {
  sofa, armchair, lounge, coffeeTable, meetingTable, homeBar, drinksCart, wineRack, desk,
  sideboard, floorLamp, ceilingLight, art, sculpture, rug, tallPlant, gunCabinet, securityDesk,
};
export type UpscaleKey = keyof typeof UPSCALE;

const shapes = new Map<UpscaleKey,THREE.BufferGeometry>();
const panes = new Map<UpscaleKey,THREE.InstancedMesh>();

function glass(key: 'gunCabinet'|'drinksCart') {
  const old = panes.get(key);
  if (old) return old.clone();
  const unit=new Glass(2);
  if(key==='gunCabinet'){
    const {w,d,h}=FURN.guncase;
    for(const x of [-w/2+.05,.022]) unit.add(0x89b4bf,.25,new THREE.Matrix4().makeScale(w/2-.072,h-.58,1).setPosition(x,.5,d/2-.026));
  } else {
    for(const y of [.184,.778]) unit.add(0x92c7c1,.52,new THREE.Matrix4().makeRotationX(-Math.PI/2)
      .scale(new THREE.Vector3(.855,.49,1)).setPosition(-.4275,y,.245));
  }
  unit.cull(0,0,0,1,10,1);
  panes.set(key,unit.mesh);
  return unit.mesh.clone();
}

/** New placement, shared geometry. Use the caller's world material. */
export function upscalePiece(key: UpscaleKey, material: THREE.Material) {
  let geometry = shapes.get(key);
  if(!geometry){
    const m = new MeshBuilder(), a = new Shape(m,0,0,0);
    a.glow = .59;
    UPSCALE[key](a);
    geometry = m.build();
    shapes.set(key,geometry);
  }
  const root = new THREE.Mesh(geometry,material);
  if(key==='gunCabinet'||key==='drinksCart')root.add(glass(key));
  return root;
}
