import { describe, expect, it } from 'vitest';
import log from '../CHANGELOG.md?raw';
import pkg from '../package.json';

describe('version', () => {
  it('has its changes written down', () => {
    expect(log.match(/^## (\d+\.\d+\.\d+)/m)?.[1]).toBe(pkg.version);
  });
});
