import { describe, expect, it } from 'vitest';
import type { Service, Staff } from './catalog.js';

describe('catalog types', () => {
  it('accepts public service responses', () => {
    const service: Service = {
      id: 1,
      name: 'Haircut',
      durationMinutes: 45,
      price: 30,
      active: true,
    };
    expect(service.name).toBe('Haircut');
  });

  it('accepts staff with weekly hours', () => {
    const staff: Staff = {
      id: 1,
      fullName: 'Anna Novak',
      active: true,
      services: [],
      workingHours: [],
    };
    expect(staff.fullName).toBe('Anna Novak');
  });
});
