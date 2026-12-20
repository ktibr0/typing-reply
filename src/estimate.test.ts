import { describe, expect, it } from 'vitest';
import { estimate, record, parseCalibration } from './estimate';

describe('video estimates and calibration', () => {
  it.each([4, 60])('gives plausible positive estimates for %s seconds', (duration) => {
    for (const audio of [false, true]) {
      const result = estimate(duration, audio);
      expect(result.bytes).toBeGreaterThan(duration * 1000);
      expect(result.bytes).toBeLessThan(duration * 2_000_000);
      expect(result.seconds).toBeGreaterThan(0);
      expect(result.seconds).toBeLessThan(duration * 100);
      expect(result.calibrated).toBe(false);
    }
    expect(estimate(duration, true).bytes).toBeGreaterThan(estimate(duration, false).bytes);
  });

  it('uses a valid measurement and predicts it again without drift', () => {
    const initial = estimate(12, true);
    const history = record(undefined, 12, true, 432123, 7.25);
    expect(history).toBeDefined();
    const calibrated = estimate(12, true, history);
    expect(calibrated.calibrated).toBe(true);
    expect(calibrated).not.toEqual(initial);
    expect(Math.abs(calibrated.bytes - 432123)).toBeLessThanOrEqual(1024);
    expect(Math.abs(calibrated.seconds - 7.25)).toBeLessThanOrEqual(0.1);
    expect(estimate(12, true, record(history, 12, true, 432123, 7.25))).toEqual(calibrated);
    expect(parseCalibration(JSON.stringify(history))).toEqual(history);
  });

  it.each([null, '', '{', '{}', 'null', '[]', '{"bytes":0}', '{"seconds":-1}', '{"rate":"NaN"}'])(
    'rejects malformed or invalid stored calibration %s', (raw) => {
      expect(parseCalibration(raw)).toBeUndefined();
    });

  it.each([0, -1, NaN, Infinity])('rejects invalid measurements %s', (value) => {
    expect(record(undefined, value, true, 100000, 2)).toBeUndefined();
    expect(record(undefined, 12, true, value, 2)).toBeUndefined();
    expect(record(undefined, 12, true, 100000, value)).toBeUndefined();
  });
});
