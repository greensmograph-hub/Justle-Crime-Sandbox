import * as THREE from 'three';
import { SKIN, UNIT, type CarModels } from './carModels';
import { Glass } from './glass';
import { MeshBuilder, type Paint } from './mesh';
import * as M from './models';
import { Shape } from './shape';
import { KIND } from './vehicles';

const steelGrey = 0xb3bdc3, rust = 0xa45031, charcoal = 0x252833, cream = 0xeee1bc, blue = 0x214572, gold = 0xf9b939;
const strokes: Record<string,string[]> = {
  R:['0004242202','1220'], U:['04002024'], S:['240402222000'], T:['0424','1410'],
  A:['0004142420','0222'], O:['0004242000'], C:['24040020'], L:['040020'], E:['24040020','0212'],
  $:['230302222101','1410'], '0':['0004242000'], '1':['031410','0020'], '2':['042422020020'],
  '3':['04242000','0222'], '4':['040222','2420'], '5':['240402222000'], '6':['240400202202'],
  '7':['042410'], '8':['0004242000','0222'], '9':['002024040222'],
};

/** Stroke coordinates on a two by four grid. Single surface strips share the sign's atlas. */
function lettering(a: Shape, word: string, y: number, z: number, h: number, ink: Paint, hand = false) {
  const unit = h/4, r = unit*.233;
  for (let i=0;i<word.length;i++) {
    const x = (i-(word.length-1)/2)*unit*3.25-unit;
    const point = (path: string, j: number) => {
      const u = +path[j], v = +path[j+1];
      return [x+unit*(u+(hand?.077*v:0)), y+unit*(v+(hand?.16*Math.sin(i*9+u):0))];
    };
    for (const path of strokes[word[i]]) for (let j=2;j<path.length;j+=2) {
      const [l,b] = point(path,j-2), [u,v] = point(path,j);
      const length = Math.hypot(u-l,v-b);
      if (!length) continue;
      const dx = (u-l)*r/length, dy = (v-b)*r/length;
      a.quad([l-dx+dy,b-dy-dx,z],[u+dx+dy,v+dy-dx,z],[u+dx-dy,v+dy+dx,z],[l-dx-dy,b-dy+dx,z],ink);
    }
  }
}

function siding(a: Shape, x: number, w: number, height: number, n: number) {
  for (let i=0;i<n;i++) {
    const l = x+i*w/n, u = l+w/n, high = height+.055*Math.sin(13*i);
    const p = a.tex('steel',[0x92604a,0x8e8373,0x9e6852,0x814434,0x776c61][Math.floor(i/3)%5],.66);
    const back = i%2?.075:.012;
    a.card(l,back,u,.087-back,.12,high,p,[0,0,1,2],i%2?.77:1,.95);
  }
  for (const y of [.34,1.68]) a.box(x,y,-.105,x+w,y+.086,-.007,a.tex('steel',0x603722,.5));
}

function office(a: Shape, trailer: boolean) {
  const w = trailer?2.4:2.15, floor = trailer?.53:.14;
  const b = a.at(0,floor,0), trim = a.flat(trailer?0x6f4a38:blue), wall = a.tex(trailer?'steel':'grain',trailer?0xc1b190:cream,1);
  b.box(-w,0,-1.15,w,2.29,1.15,wall);
  for (const x of [-w,w]) for (const z of [-1.15,1.15]) b.box(x-.054,0,z-.053,x+.054,2.34,z+.053,trim);
  b.box(-w-.12,2.29,-1.27,w+.12,2.42,1.27,trim);
  for (const y of [.09,.49]) b.box(-w,y,1.15,w,y+.099,1.19,trim);
  b.block(.85,.05,1.19,1.81,2.18,1.267,trim,undefined,.028);
  b.face(.961,1.05,1.697,1.999,1.303,b.flat(0x546272));
  b.box(.945,.789,1.267,1.102,.848,1.36,b.flat(gold));
  const window = (q: Shape, x: number, width: number) => {
    q.box(x,.818,0,x+width,2.045,.068,trim);
    for (const i of [0,1]) {
      const l = x+i*width/2;
      q.face(l+.06,.898,l+width/2-.05,1.97,.104,q.flat(0x416071,.32));
      for (let j=0;j<(trailer?5:2);j++) q.box(l+.053,1.878-j*.109,.105,l+width/2-.05,1.94-j*.109,.17,q.flat(0xb8b7a6));
    }
    q.box(x-.04,.748,0,x+width+.04,.818,.194,trim);
  };
  window(b.at(0,0,1.15),-w+.262,w+.239);
  for (const side of [-1,1]) window(b.at(side*w,0,0,side*Math.PI/2),-.795,1.59);
  if (trailer) {
    a.box(-2.31,.397,-1.13,2.31,floor,1.13,a.flat(charcoal));
    for (const x of [-1.39,-.674]) for (const s of [-1,1]) {
      a.tube(x,.332,s*.935,x,.332,s*1.21,.332,a.flat(0x242223),.332,10,true);
      M.disc(a.at(x,.332,s*1.25,s<0?Math.PI:0),0,0,0,.178,0,.04,a.flat(0x8d847c),9);
    }
    for (const s of [-1,1]) {
      a.tube(2.1,.43,s*.89,3.44,.392,0,.068,trim,.068,4);
      a.box(1.83,0,s*.829-.078,1.98,.4,s*.829+.078,trim);
    }
    for (let i=0;i<3;i++) a.box(.723,0,1.286+i*.292,1.925,.53-.177*i,1.578+i*.292,b.tex('steel',0x726554,.5));
    b.box(-1.672,2.42,-.516,-.516,2.791,.406,b.flat(0x797773));
    for (let i=0;i<6;i++) b.face(-1.58+i*.17,2.49,-1.48+i*.17,2.72,.44,trim);
  } else {
    a.box(-w-.1,0,-1.224,w+.1,floor,1.538,a.flat(0x868584));
    for (let i=0;i<13;i++) {
      const l = -2.21+i*.34, p = i%2?b.flat(cream):b.flat(0xbb3228);
      b.quad([l,2.155,1.835],[l+.34,2.155,1.835],[l+.34,2.405,1.19],[l,2.405,1.19],p);
      b.face(l,1.994,l+.34,2.155,1.835,p);
    }
    for (const x of [-2.06,2.06]) b.tube(x,1.42,1.18,x,2.165,1.79,.034,trim);
    b.box(-1.414,2.419,-.15,1.414,3.222,.15,trim);
    lettering(b,'SALE',2.55,.194,.544,b.flat(cream,1));
  }
}

/** Flatten the closed donor shells in metres. Read the original paint at each
 * corner and bake it into the same mesh as the straps. Never mutate car data. */
function pressedCars(a: Shape, cars: CarModels) {
  const m = a.m;
  const pixel = (u: number) => Math.min(SKIN-1, Math.floor(u*SKIN));
  for (const [i,key] of (['sedan','wreck','hatch'] as const).entries()) {
    const g = cars.kinds[key].whole, p = g.attributes.position, uv = g.attributes.uv;
    const skin = KIND[key].skins[key === 'hatch' ? 2 : 0], offset = m.verts;
    const angle = [.025,-.071,.064][i], c = Math.cos(angle), s = Math.sin(angle);
    for (let j=0;j<p.count;j++) {
      const x = p.getZ(j)*UNIT, h = p.getY(j)*UNIT, z = -p.getX(j)*UNIT;
      const k = ((skin*SKIN+pixel(uv.getY(j)))*SKIN+pixel(uv.getX(j)))*4;
      const [r,g,b,alpha] = cars.skins.subarray(k,k+4);
      const paint = alpha===0?0x29272a:(r<<16)|(g<<8)|b;
      m.pen(a.tex('steel',paint,.74,.61));
      const dent = Math.sin(4*x+z+i)*.061;
      const y = i*.442+Math.max(0,Math.min(.55,h*.51+dent-.079));
      const v = a.world(x*c+z*s,y,z*c-x*s+dent);
      m.vert(...v,x,h,.855+.32*Math.min(1,h));
    }
    const indices = g.index!.array;
    for (let j=0;j<indices.length;j+=3) m.tri(offset+indices[j],offset+indices[j+1],offset+indices[j+2]);
  }
  // Binding straps fold over the crushed roof rather than spanning empty air.
  const strap = a.flat(0x896046);
  for (const x of [-.65,.65]) {
    for (const side of [-1,1]) {
      a.tube(x,0,.965*side,x,1.15,.953*side,.05,strap,.05,4);
      a.tube(x,1.15,.953*side,x,1.458,.59*side,.05,strap,.05,4);
    }
    a.tube(x,1.458,-.59,x,1.458,.59,.05,strap,.05,4);
  }
}

export const CAR_LOT_PIECES = {
  fence(a: Shape) {
    for (const x of [-4,-2,2,4]) {
      a.box(x-.082,0,-.1,x+.082,2.35,.1,a.tex('steel',0x673c2d,.7));
      a.box(x-.113,2.35,-.13,x+.113,2.42,.13,a.flat(rust));
    }
    siding(a,-3.94,1.86,2.16,14);
    siding(a,2.08,1.86,2.16,14);
  },
  scrapSign(a: Shape) {
    const post = a.tex('grain',0x7c5939,.6);
    for (const x of [-.858,.858]) a.box(x-.066,0,-.103,x+.066,1.922,.015,post);
    for (let i=0;i<4;i++) a.box(-1.32+.043*(i%2),.847+.276*i,.015,1.28+.037*(i%3),1.107+.276*i,.134,a.tex('grain',i%2?0xad6635:0xa6572b,.65));
    lettering(a,'RUST',1.106,.175,.569,a.flat(cream),true);
    for (const x of [-1.132,1.132]) for (const y of [.974,1.814]) M.disc(a,x,y,.162,.043,0,.183,a.flat(charcoal),6);
  },
  trailer(a: Shape) { office(a,true); },
  tires(a: Shape) {
    for (const [x,z,n] of [[-.406,.198,3],[.326,.143,2],[.042,-.456,1]])
      for (let i=0;i<n;i++) M.tyre(a,x+.026*Math.sin(i*5),i*.195,z+.018*i,.332,.195);
  },
  crushed: pressedCars,
  pennants(a: Shape) {
    const y = (x: number) => .54+.058*x*x;
    for (let i=0;i<16;i++) {
      const x = -3.2+.4*i, p = a.flat([0xec4432,cream,blue,gold][i%4]);
      a.tube(x,y(x),0,x+.4,y(x+.4),0,.014,a.flat(charcoal),.014,4);
      const l = [x+.028,y(x+.028),0], r = [x+.372,y(x+.372),0], tip = [x+.201,y(x+.2)-.514,.061*Math.sin(i)];
      a.quad(tip,r,l,l,p);
      a.quad(tip,l,r,r,p);
    }
  },
  poleSign(a: Shape) {
    const navy = a.flat(blue);
    a.lathe(0,0,[[.33,0],[.33,.38],[.131,.46],[.131,4.34]],navy,10);
    a.block(-1.7,3.87,-.217,1.7,5.18,.217,navy,undefined,.078);
    for (const s of [0,Math.PI]) {
      const b = a.at(0,0,0,s);
      lettering(b,'AUTO',4.193,.27,.697,b.flat(cream,1));
      for (const y of [4.004,5.04]) for (let i=0;i<15;i++) M.disc(b,-1.5+i*.214,y,.269,.047,0,.286,b.flat(gold,1),6);
      b.face(-.89,3.28,.89,3.832,.155,b.flat(0xbf3223));
      lettering(b,'SALE',3.396,.199,.31,b.flat(cream,1));
    }
  },
  salesOffice(a: Shape) { office(a,false); },
  lightPole(a: Shape) {
    const iron = a.flat(0x65727a);
    a.lathe(0,0,[[.28,0],[.28,.52],[.136,.62],[.078,5.37],[0,5.4]],iron,8);
    for (const x of [-.76,.76]) {
      a.tube(0,5.08,0,x,5.366,0,.046,iron);
      a.tube(0,5.343,0,x,5.343,0,.045,iron);
      a.block(x-.267,5.087,-.16,x+.267,5.475,.305,iron,undefined,.044);
      a.box(x-.219,5.038,-.107,x+.219,5.36,.347,a.flat(0xffefbd,1));
    }
  },
  windshield(a: Shape) {
    a.box(-.334,0,-.017,.334,.265,.017,a.flat(0xffce3d,.65));
    a.face(-.31,.027,.31,.238,.041,a.flat(0x872324));
  },
  glassPanels(a: Shape) {
    const trim = a.flat(0x9daab6);
    for (const x of [-1.96,0,1.96]) a.box(x-.04,0,-.078,x+.04,3.24,.078,trim);
    for (const y of [0,3.125]) a.box(-2,y,-.105,2,y+.115,.105,trim);
    a.box(-2,.14,-.09,2,.178,.09,a.flat(0x384758));
  },
  platform(a: Shape) {
    a.lathe(0,0,[[2.869,0],[2.869,.093],[2.854,.093],[2.854,.151],[2.79,.193],[0,.193]],
      [a.flat(charcoal),a.flat(blue),a.flat(0x7cecff,1),a.flat(steelGrey),a.flat(charcoal)],36);
  },
  salesDesk(a: Shape) {
    const oak = a.tex('grain',0x633229,.85), trim = a.flat(steelGrey);
    for (const x of [-.975,.536]) a.block(x,0,-.381,x+.439,.738,.378,oak,undefined,.027);
    a.box(-.535,.174,.174,.535,.714,.269,oak);
    a.block(-1.11,.735,-.496,1.11,.817,.496,oak,trim,.035);
    M.papers(a,-.316,.817,.006,.046);
    M.deskLamp(a,.764,.817,-.125,0xeedcb2);
    M.officeChair(a.at(-.23,0,-1.16),charcoal);
    for (const x of [-.486,.486]) M.cafeChair(a.at(x+.2,0,1.16,Math.PI),blue);
  },
  dealerSign(a: Shape) {
    const metal = a.tex('steel',steelGrey,.88);
    a.block(-.979,0,-.479,.979,.32,.479,a.flat(charcoal),metal,.055);
    a.block(-.78,.32,-.274,.78,5.98,.274,metal,undefined,.089);
    for (const x of [-.64,.64]) a.box(x-.037,.435,-.315,x+.037,5.86,.315,a.flat(0x71dcff,1));
    for (const turn of [0,Math.PI]) {
      const b = a.at(0,0,0,turn);
      b.box(-.556,.462,.274,.556,5.82,.334,b.flat(0x19283f));
      for (let i=0;i<3;i++) lettering(b,'ARC'[i],3.311-i*1.037,.389,.716,b.flat(cream,1));
      for (let i=0;i<3;i++) {
        const w = .455-.124*i, h = 4.359+.25*i;
        for (const s of [-1,1]) b.tube(w*s,h,.407,0,h+.24,.407,.039,b.flat(0x7cecff,1));
      }
    }
  },
};

export type CarLotPiece = keyof typeof CAR_LOT_PIECES;
const meshes = new Map<CarLotPiece | 'gate' | 'turntable', THREE.BufferGeometry>();
function geometry(key: CarLotPiece | 'gate' | 'turntable', cars: CarModels) {
  const shared = meshes.get(key);
  if (shared) return shared;
  const m = new MeshBuilder(), a = new Shape(m,0,0,0);
  a.glow = .5;
  if (key === 'gate') {
    const iron = a.tex('steel',0x523931,.8);
    siding(a,-1.956,3.912,1.94,26);
    for (const x of [-1.956,0,1.956]) a.box(x-.042,.065,-.097,x+.042,2.034,.119,iron);
    for (const y of [.073,1.955]) a.box(-2,y,-.071,2,y+.08,.128,iron);
    for (const s of [-1,1]) a.tube(s*1.916,.152,.145,0,1.932,.145,.048,iron,.048,4);
    a.box(-.29,.827,.129,.29,1.123,.183,a.flat(0x453734));
    a.box(-.223,.965,.183,.223,1.025,.251,a.flat(steelGrey));
  } else if (key === 'turntable') {
    a.can(0,0,2.72,0,.105,a.flat(steelGrey),a.tex('steel',0x65778b,1.4),36);
    for (let i=0;i<12;i++) {
      const b = a.at(0,0,0,i*Math.PI/6);
      b.box(-.134,.104,2.421,.134,.132,2.575,b.flat(i%3?0xc1def1:0x59e1ff,1));
    }
  } else CAR_LOT_PIECES[key](a,cars);
  const g = m.build();
  meshes.set(key,g);
  return g;
}

let showroom: THREE.InstancedMesh | undefined;
function panes() {
  if (!showroom) {
    const glass = new Glass(2);
    for (const x of [-1.93,.03]) glass.add(0x8fcae0,.36,new THREE.Matrix4().makeScale(1.9,2.96,1).setPosition(x,.174,0));
    glass.cull(0,0,0,1,10,1);
    showroom = glass.mesh;
    showroom.frustumCulled = true;
  }
  return showroom.clone();
}

/** Shared world material, except for the game's instanced showroom glass.
 * price is optional display text only. Dispose the unique price insert on removal. */
export function carLotPiece(key: CarLotPiece, material: THREE.Material, cars: CarModels, price?: number) {
  const piece = new THREE.Mesh(geometry(key,cars),material);
  if (key === 'glassPanels') piece.add(panes());
  if (key === 'fence' || key === 'platform') {
    const name = key === 'fence' ? 'gate' : 'turntable';
    const part = new THREE.Mesh(geometry(name,cars),material);
    part.name = name;
    if (key === 'fence') part.position.z = .272;
    else part.position.y = .193;
    piece.add(part);
  }
  if (key === 'windshield') {
    if (price !== undefined && (!Number.isSafeInteger(price) || price < 0)) throw new RangeError('Expected a nonnegative whole dollar amount');
    const m = new MeshBuilder(), a = new Shape(m,0,0,0);
    const text = price === undefined ? 'SALE' : '$'+price, h = Math.min(.147,.728/text.length);
    lettering(a,text,.132-h/2,.067,h,a.flat(cream,1));
    const label = new THREE.Mesh(m.build(),material);
    label.name = 'price';
    piece.add(label);
  }
  return piece;
}

/** Slide left along the outside of the fence. Set the open fraction from the caller. */
export function slideLotGate(fence: THREE.Mesh, fraction: number) {
  const gate = fence.getObjectByName('gate');
  if (gate) gate.position.x = -4*Math.max(0,Math.min(1,fraction));
}

/** Parent a display model to the turntable at local y = 0.105. */
export function turnDisplay(platform: THREE.Mesh, seconds: number) {
  const top = platform.getObjectByName('turntable');
  if (top) top.rotation.y = seconds*Math.PI/18;
}
