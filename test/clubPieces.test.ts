import * as THREE from 'three';
import { expect, it } from 'vitest';
import { aimClubLights, CLUB_PIECES, clubPiece, type ClubPiece } from '../src/render/clubPieces';

const material = new THREE.MeshBasicMaterial();
it.each(Object.keys(CLUB_PIECES) as ClubPiece[])('%s shares its mesh data and fits the club budget', key => {
  const piece = clubPiece(key, material), copy = clubPiece(key, material);
  expect(piece.geometry).toBe(copy.geometry);
  expect(piece.material).toBe(material);
  let count = 0;
  piece.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    const g = child.geometry;
    expect(g.attributes.position.array.every(Number.isFinite)).toBe(true);
    expect(Math.max(...g.index.array)).toBeLessThan(g.attributes.position.count);
    count += g.index.count / 3;
  });
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThanOrEqual(1300);
});

it('pivots a shared lamp bank independently of the truss and other copies', () => {
  const a = clubPiece('truss', material), b = clubPiece('truss', material);
  aimClubLights(a, 1);
  expect(a.rotation.x).toBe(0);
  expect(a.children[0].rotation.x).not.toBe(b.children[0].rotation.x);
  expect((a.children[0] as THREE.Mesh).geometry).toBe((b.children[0] as THREE.Mesh).geometry);
});
