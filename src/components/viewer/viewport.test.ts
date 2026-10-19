import { describe, expect, it } from 'vitest';
import { naturalHfov, resizedHfov } from './viewport';

describe('natural panorama camera', () => {
  it('keeps a 60-degree vertical view on a typical laptop and horizontal view on a phone', () => {
    const horizontal = naturalHfov(1600, 865) * Math.PI / 180;
    const vertical = 2 * Math.atan(Math.tan(horizontal / 2) * 865 / 1600) * 180 / Math.PI;
    expect(vertical).toBeCloseTo(60);
    expect(naturalHfov(390, 650)).toBeCloseTo(60);
    expect(naturalHfov(4000, 500)).toBe(105);
  });
  it('preserves relative zoom through landscape/portrait and back without resetting to default', () => {
    const desktop = naturalHfov(1600, 865), phone = naturalHfov(390, 650);
    const portrait = resizedHfov(80, desktop, phone);
    expect(portrait).toBeLessThan(phone);
    expect(resizedHfov(portrait, phone, desktop)).toBeCloseTo(80);
    expect(resizedHfov(desktop, desktop, phone)).toBeCloseTo(phone);
  });
  it('bounds extreme resize zoom and tolerates an initially hidden container', () => {
    expect(naturalHfov(0, 0)).toBe(90);
    expect(resizedHfov(45, 105, 60)).toBe(45);
    expect(resizedHfov(105, 60, 105)).toBe(105);
  });
});
