import * as THREE from 'three';
import { MeshBuilder } from './mesh';
import * as M from './models';
import { Shape } from './shape';

const brass = 0xe1ac54, ebony = 0x191724, wine = 0x8c2344, steel = 0x8894a1;
const lamps = [0xff477e, 0xffb639, 0x42e2ff, 0xac76ff];

/** Static pieces can also go straight into a room's existing Shape. +Z faces customers. */
export const CLUB_PIECES = {
  marquee(a: Shape) {
    const casework = a.flat(ebony), gold = a.flat(brass), pink = a.flat(lamps[0], 1);
    a.block(-1.8, 0, -.76, 1.8, .24, .76, casework, gold, .05);
    for (const x of [-1.8,1.8]) a.box(x-.032,.094,-.755,x+.032,.157,.756,pink);
    a.block(-1.68, .24, .32, 1.68, 1.02, .72, a.tex('steel', 0x382344, 1), casework, .055);
    for (const y of [.3, .95]) a.box(-1.66, y, .72, 1.66, y + .04, .76, gold);
    for (const x of [-1.72, 1.72]) {
      for (let i = 0; i < 6; i++) a.can(x, -.61 + i * .24, .046, -.04, 0, a.flat(0xffedbc, 1), undefined, 6);
    }
    for (let i = 0; i < 21; i++) M.disc(a, -1.6 + i * .16, .12, .8, .047, 0, .83, a.flat(0xffdf75, 1), 6);
    // Bent tubes spelling LUX, with matching speed lines.
    for (const [x,y,u,v] of [[-.68,.87,-.68,.42],[-.68,.42,-.35,.42],[-.19,.87,-.19,.49],
      [-.19,.49,-.11,.42],[-.11,.42,.11,.42],[.11,.42,.19,.49],[.19,.49,.19,.87],
      [.35,.87,.7,.42],[.35,.42,.7,.87]]) a.tube(x,y,.79,u,v,.79,.04,pink,.04,6);
    for (const s of [-1,1]) for (let i=0;i<3;i++) a.tube(.87*s,.51+i*.12,.8,(1.33+i*.1)*s,.51+i*.12,.8,.025,a.flat(lamps[2],1));
  },
  velvetRope(a: Shape) {
    const metal = a.flat(brass);
    for (const x of [-.85,.85]) {
      a.lathe(x,0,[[.165,0],[.155,.045],[.055,.085],[.032,.16],[.032,.85],[.062,.88],[.043,.92],[.08,.964],[.066,1.025],[0,1.06]],metal,9);
    }
    for (let i=0;i<10;i++) {
      const y = (n: number) => .55 + .33*((n-5)/5)**2;
      a.tube(-.85+i*.17,y(i),0,-.85+(i+1)*.17,y(i+1),0,.042,a.tex('fabric',0xc32048,.4));
    }
  },
  coatCheck(a: Shape) {
    const dark = a.flat(ebony), gold = a.flat(brass);
    a.block(-1.28,0,.14,1.28,1,.61,a.tex('fabric',wine,.5),dark,.04);
    a.block(-1.34,1,.07,1.34,1.09,.68,dark,gold,.026);
    for (let i=-4;i<=4;i++) a.box(i*.27-.018,.09,.61,i*.27+.018,.96,.655,gold);
    for (const x of [-1.18,1.18]) a.tube(x,0,-.49,x,1.97,-.49,.037,gold);
    a.tube(-1.23,1.96,-.49,1.23,1.96,-.49,.039,gold);
    for (let i=0;i<6;i++) {
      const x = -.96+i*.376, c = a.tex('cloth',[0x436072,0x663653,0xa37649,0x303144][i%4],.56);
      a.tube(x,1.96,-.49,x,1.8,-.49,.016,gold);
      a.cushion(x-.14,.54+.14*(i%3),-.66,x+.14,1.81,-.32,c,.082);
      a.box(x-.1,1.57,-.32,x+.008,1.71,-.28,a.flat(0xffe4a7));
    }
    a.can(.92,.4,.1,1.09,1.13,dark);
    a.lathe(.92,.4,[[.082,1.13],[.074,1.18],[.025,1.21],[.02,1.24],[0,1.24]],gold,8);
  },
  neon(a: Shape) {
    const pink = a.flat(0xff328f,1), blue = a.flat(0x44eaff,1);
    a.block(-1.08,0,-.08,1.08,1.32,.03,a.tex('steel',0x231737,.6),undefined,.06);
    for (const x of [-.68,.68]) {
      a.tube(x,1,.104,0,.47,.104,.03,blue);
      for (let j=0;j<3;j++) a.tube(x,.36+j*.16,.1,x*1.4,.36+j*.16,.1,.018,pink);
    }
    a.tube(-.68,1,.104,.68,1,.104,.03,blue);
    a.tube(0,.47,.104,0,.18,.104,.03,blue);
    a.tube(-.31,.17,.104,.31,.17,.104,.03,blue);
    a.tube(-.4,.84,.13,.4,.84,.13,.025,pink);
    a.tube(.19,.68,.17,.49,1.24,.17,.021,a.flat(0xffcd77,1));
    M.disc(a,.29,.878,.2,.087,0,.217,a.flat(0xb5ff55,1));
  },
  djBooth(a: Shape) {
    const iron = a.flat(steel), black = a.flat(ebony);
    for (const x of [-1,1]) for (const z of [-.32,.32]) {
      a.can(x,z,.088,0,.06,black);
      a.tube(x,.06,z,x,1,z,.047,iron);
      a.tube(x,.13,z,0,.9,z,.029,iron);
      a.tube(x,.91,z,0,.13,z,.029,iron);
    }
    for (const y of [.13,.9]) for (const z of [-.32,.32]) a.tube(-1,y,z,1,y,z,.035,iron);
    a.block(-1.12,.98,-.44,1.12,1.07,.44,black,a.tex('steel',steel,.65),.03);
    a.box(-.39,.29,.36,.39,.8,.44,black);
    for (let i=0;i<9;i++) a.face(-.34+i*.08,.35,-.29+i*.08,.43+(i*5%7)*.05,.476,a.flat(lamps[i%4],1));
    // The block party's pair of direct drives, with the mixer between them.
    for (const s of [-1,1]) {
      const x = s*.605;
      a.box(x-.345,1.07,-.31,x+.345,1.14,.31,black);
      a.can(x,0,.244,1.14,1.174,a.flat(steel),a.flat(0x27282f),12);
      a.can(x,0,.075,1.174,1.2,a.flat(s>0?lamps[0]:lamps[2],1),undefined,8);
      a.tube(x+s*.288,1.174,.24,x+s*.14,1.215,-.07,.016,iron);
    }
    a.box(-.217,1.07,-.3,.217,1.17,.3,black);
    for (let i=0;i<4;i++) {
      const x = -.15+i*.1;
      a.box(x-.013,1.17,-.24,x+.013,1.196,.12,iron);
      a.box(x-.033,1.196,-.21+i*.074,x+.033,1.232,-.16+i*.074,a.flat(lamps[i],1));
    }
  },
  speakerStack(a: Shape) {
    const trim = a.flat(steel);
    for (let i=0;i<3;i++) {
      const w = 1-i*.08, y = i*.87;
      const b = a.at(0,y,0);
      b.box(-w/2,0,-.36,w/2,.86,.31,b.tex('fabric',0x22232a,.5));
      for (const x of [-w/2,w/2]) {
        b.box(x-.024,.294,-.13,x+.024,.527,.13,a.flat(0x101115));
        for (const h of [.02,.764]) b.box(x-.046,h,.24,x+.046,h+.083,.366,trim);
      }
      const r = i===2?.225:.331;
      for (const [r0,r1,z,t,c] of [[r,r*.84,.345,.38,0x565861],[r*.84,r*.31,.38,.342,0x151620],[r*.31,0,.342,.409,0x696872]])
        M.disc(b,0,.395,z,r0,r1,t,b.flat(c),12);
      if (i===2) b.box(-.26,.67,.31,.26,.79,.365,b.flat(0x080909));
    }
  },
  truss(a: Shape) {
    const metal = a.flat(steel);
    for (const z of [-.15,.15]) {
      for (const y of [.58,.93]) a.tube(-2,y,z,2,y,z,.039,metal);
      for (let i=0;i<10;i++) a.tube(-2+i*.4,i%2?.93:.58,z,-1.6+i*.4,i%2?.58:.93,z,.021,metal,.021,4);
    }
    for (const x of [-2,-1.5,-.5,.5,1.5,2]) {
      a.tube(x,.93,-.15,x,.93,.15,.033,metal);
      a.tube(x,.58,-.15,x,.58,.15,.033,metal);
      if (Math.abs(x)<2) for (const d of [-.18,.18]) a.box(x+d-.024,.27,-.04,x+d+.024,.61,.04,metal);
    }
  },
  palletBar(a: Shape) {
    for (const x of [-1.13,1.13]) M.drum(a,x,0,0x98432b,.94,.329);
    const plank = a.tex('grain',0xb38455,.8);
    for (let i=0;i<6;i++) a.box(-.76,.038+i*.155,.19,.76,.166+i*.155,.29,plank);
    for (const x of [-.673,0,.673]) a.box(x-.05,0,.072,x+.05,.94,.19,a.tex('grain',0x775238,.8));
    M.pallet(a.at(-1.56,.94,-.423),3.12,.846,0xa4774b);
    a.box(-1.59,1.068,-.45,1.59,1.122,.45,a.tex('steel',0x44434b,.5));
    a.tube(-1.4,.19,.5,1.4,.19,.5,.032,a.flat(steel));
    for (const x of [-1.13,1.13]) a.tube(x,.19,.18,x,.19,.5,.032,a.flat(steel));
    M.bottle(a,-1.21,1.122,.1,0x427146);
  },
  hostStand(a: Shape) {
    const oak = a.tex('grain',0x522833,.62), gold = a.flat(brass);
    a.block(-.48,0,-.31,.48,.11,.31,oak,gold,.025);
    a.block(-.4,.11,-.24,.4,1,.24,oak,oak,.03);
    for (let i=-3;i<=3;i++) a.box(i*.09-.014,.17,.24,i*.09+.014,.91,.28,gold);
    a.block(-.49,1,-.32,.49,1.083,.32,oak,gold,.025);
    for (const x of [-.277,.014]) a.box(x,1.083,-.258,x+.263,1.117,.091,a.flat(0xffe6bc));
    a.box(-.446,1.083,.19,.446,1.19,.29,oak);
    M.disc(a,0,.627,.319,.166,0,.342,gold);
    M.disc(a,0,.627,.374,.112,0,.39,a.flat(wine));
  },
  banquette(a: Shape) {
    const velvet = a.tex('fabric',wine,.48), gold = a.flat(brass);
    // Concentric bands form one continuous arc with seams between back pads.
    const profile = [[1.39,0],[1.39,.18],[1.47,.24],[1.51,1.12],[1.44,1.19],[1.31,1.16],
      [1.23,1.06],[1.18,.48],[.836,.48],[.774,.421],[.774,.285],[.848,.23],[.848,0]];
    const point = ([r,y]: number[], t: number) => [Math.sin(t)*r,y,.929-Math.cos(t)*r];
    for (let j=0;j<14;j++) {
      const l = (j-7)*.18, r = l+.18;
      for (let i=1;i<profile.length;i++) {
        const p = profile[i-1], q = profile[i];
        a.quad(point(p,l),point(q,l),point(q,r),point(p,r),[2,4,11].includes(i)?gold:i===1||i===12?a.flat(ebony):velvet,i===7&&j%2?.78:1);
      }
    }
    // Close both ends in bands, following the inside corner at the seat.
    for (const t of [-1.26,1.26]) {
      for (const band of [[0,1,11,12],[1,2,10,11],[2,7,9,10],[7,8,9,9],[2,3,6,7],[3,4,5,6]]) {
        const [u,v,w,x] = (t > 0 ? band : band.reverse()).map(i => point(profile[i],t));
        a.quad(u,v,w,x,velvet);
      }
    }
  },
  lampTable(a: Shape) {
    const cloth = a.tex('cloth',0xf1dfb9,.86);
    a.lathe(0,0,[[.32,0],[.31,.06],[.073,.13],[.063,.69],[.46,.73]],a.flat(brass),12);
    a.lathe(0,0,[[.612,.41],[.612,.46],[.565,.739],[.525,.768],[0,.768]],[a.flat(wine),cloth,cloth,cloth],16);
    M.deskLamp(a,0,.768,0,0xffac51,brass);
    for (const x of [-.36,.36]) a.lathe(x,0,[[.142,.768],[.157,.806],[.113,.795],[0,.795]],a.flat(0xffffee),10);
  },
  stage(a: Shape) {
    const velvet = a.tex('fabric',wine,.55), gold = a.flat(brass);
    a.block(-2,0,-1,2,.32,1,a.tex('grain',0x532829,1),a.tex('grain',0xae774c,1),.03);
    a.box(-1.98,.22,1,1.98,.269,1.04,gold);
    a.box(-1.97,.32,-1,1.97,2.97,-.92,a.flat(0x2a1123));
    for (let i=0;i<24;i++) {
      const x = -1.86+i*.162;
      a.lathe(x,-.793,[[.115,.34],[.095,1.31],[.113,2.86]],a.tex('fabric',i%2?0x741834:wine,.55),5,1,1.3);
    }
    for (const x of [-1.72,1.72]) {
      a.lathe(x,-.47,[[.28,.32],[.138,1.38],[.138,1.48],[.3,2.85]],[velvet,gold,velvet],9);
      a.tube(x,1.41,-.31,x,1.05,-.24,.023,gold,.05);
    }
    a.block(-2,2.735,-1,2,3,-.166,velvet,gold,.05);
    a.box(-2,2.684,-.246,2,2.735,-.166,gold);
    for (let i=-3;i<=3;i++) a.can(i*.52,.83,.073,.32,.386,a.flat(ebony),a.flat(0xffd976,1),8);
  },
  piano(a: Shape) {
    const shell = a.flat(0x191821), rim = a.flat(0x393443), gold = a.flat(brass);
    for (const [x,z] of [[-.64,.756],[.64,.756],[-.29,-.899]]) {
      a.lathe(x,z,[[.052,0],[.052,.077],[.041,.077],[.082,.677]],[gold,shell,shell],7);
    }
    // Cross-sections of the soundboard. The open lid rises away from its left hinge.
    const profile = [[-.52,-.182,-1.09],[-.704,.044,-.956],[-.763,.208,-.58],[-.763,.295,-.21],
      [-.763,.672,.127],[-.763,.763,.32],[-.763,.763,.76]];
    for (let i=1;i<profile.length;i++) {
      const [l,r,z] = profile[i-1], [L,R,Z] = profile[i];
      a.quad([L,.935,Z],[R,.935,Z],[r,.935,z],[l,.935,z],a.tex('grain',0xb07d40,.5));
      for (const [x,u,t,v] of [[l,L,z,Z],[R,r,Z,z]]) a.quad([x,.63,t],[u,.63,v],[u,.97,v],[x,.97,t],shell);
      const lid = (x: number, t: number, h: number) => [x,1.01+(x+.763)*.42+h,t];
      a.quad(lid(L,Z,.044),lid(R,Z,.044),lid(r,z,.044),lid(l,z,.044),rim);
      a.quad(lid(l,z,0),lid(r,z,0),lid(R,Z,0),lid(L,Z,0),shell);
      for (const [x,u,t,v] of [[l,L,z,Z],[R,r,Z,z]]) a.quad(lid(x,t,0),lid(u,v,0),lid(u,v,.044),lid(x,t,.044),shell);
    }
    a.face(-.763,.63,.763,.97,.76,shell);
    a.face(-.182,.63,-.52,.97,-1.09,shell);
    a.quad([-.763,1.01,.76],[.763,1.651,.76],[.763,1.695,.76],[-.763,1.054,.76],shell);
    a.tube(.626,.934,.5,.688,1.624,.53,.022,gold);
    a.block(-.765,.617,.76,.765,.69,1.085,shell,undefined,.02);
    a.box(-.694,.69,.76,.694,.743,1.048,a.flat(0xffefd4));
    for (let i=1;i<35;i++) if (![0,3].includes(i%7)) a.box(i*.04-.715,.743,.76,i*.04-.685,.787,.937,shell);
    for (const x of [-.725,.725]) a.box(x-.036,.69,.76,x+.036,.811,1.085,shell);
    a.box(-.132,.1,.69,.132,.65,.737,shell);
    for (const x of [-.083,0,.083]) a.box(x-.02,.064,.69,x+.02,.113,.89,gold);
  },
  chandelier(a: Shape) {
    const gold = a.flat(brass);
    a.lathe(0,0,[[0,0],[.112,.18],[.07,.38],[.16,.55],[.037,.69],[.023,1.12],[.13,1.19],[.13,1.23]],gold,9);
    for (let i=0;i<8;i++) {
      const b = a.at(0,0,0,i*Math.PI/4);
      b.tube(0,.424,0,0,.288,.44,.029,gold);
      b.tube(0,.288,.44,0,.47,.615,.029,gold);
      b.lathe(0,.615,[[.04,.45],[.105,.51],[.048,.538],[.048,.704],[0,.794]],[gold,gold,b.flat(0xffe7a1,1),b.flat(0xffb13b,1)],6);
      b.lathe(0,.44,[[0,.081],[.056,.21],[0,.309]],b.flat(0xffe2b4,.85),5);
    }
  },
  backBar(a: Shape) {
    const oak = a.tex('grain',0x502630,.73), gold = a.flat(brass);
    a.block(-1.53,0,-.28,1.53,.823,.28,oak,gold,.03);
    a.box(-1.51,.823,-.28,1.51,2.57,-.194,a.flat(0x354353));
    for (const x of [-1.44,0,1.44]) a.block(x-.065,.823,-.194,x+.065,2.585,.189,oak,undefined,.025);
    a.block(-1.58,2.54,-.28,1.58,2.716,.28,oak,gold,.038);
    for (let j=0;j<3;j++) {
      const y = .823+.556*j;
      a.box(-1.49,y,-.194,1.49,y+.065,.224,oak);
      a.box(-1.39,y+.453,-.19,1.39,y+.493,-.141,a.flat(0xffbb53,1));
      for (let i=0;i<10;i++) {
        const x = (i-4.5)*.265+Math.sign(i-4.5)*.071, h = y+.065, top = h+.297+.042*((i+j)%3);
        const glass = a.flat([0x34604d,0xa85828,0x824043,0x4c7780][(i+j)%4]);
        a.lathe(x,.029,[[.063,h],[.063,h+.084],[.063,h+.174],[.024,top-.087],[.024,top]],[glass,a.flat(0xf1d8a4),glass,glass],4);
      }
    }
    for (const x of [-1.1,-.396,.396,1.1]) a.block(x-.312,.086,.28,x+.312,.716,.336,oak,undefined,.026);
  },
};

export type ClubPiece = keyof typeof CLUB_PIECES;
const cache = new Map<ClubPiece | 'heads', THREE.BufferGeometry>();
function geometry(key: ClubPiece | 'heads') {
  const old = cache.get(key);
  if (old) return old;
  const m = new MeshBuilder(), a = new Shape(m,0,0,0);
  a.glow = .62;
  if (key === 'heads') {
    for (let i=0;i<4;i++) {
      const x = i-1.5;
      a.tube(x,0,-.19,x,0,.16,.134,a.flat(ebony),.148,8,true);
      M.disc(a,x,0,.193,.129,0,.209,a.flat(lamps[i],1),9);
    }
  } else CLUB_PIECES[key](a);
  const g = m.build();
  cache.set(key,g);
  return g;
}

/** One shared geometry per design plus one moving bank on the truss. Supply the world material. */
export function clubPiece(key: ClubPiece, material: THREE.Material) {
  const mesh = new THREE.Mesh(geometry(key),material);
  if (key === 'truss') {
    const bank = new THREE.Mesh(geometry('heads'),material);
    bank.position.y = .29;
    bank.name = 'heads';
    mesh.add(bank);
  }
  return mesh;
}

/** Seconds on the scene clock. The caller owns the update loop. */
export function aimClubLights(truss: THREE.Mesh, seconds: number) {
  const bank = truss.getObjectByName('heads');
  if (bank) bank.rotation.x = .72 + .57*Math.sin(seconds*1.68);
}
