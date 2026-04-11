import { describe, it, expect } from 'vitest';
import { searchPorts, getPort, estimateFreight } from './freight';

describe('searchPorts', () => {
  it('retourne vide pour requête vide', () => {
    expect(searchPorts('')).toEqual([]);
    expect(searchPorts('   ')).toEqual([]);
  });

  it('trouve un port par code UNLOCODE exact', () => {
    const results = searchPorts('CNSHA');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].code).toBe('CNSHA');
    expect(results[0].name).toBe('Shanghai');
  });

  it('trouve un port par code partiel (insensible à la casse)', () => {
    const results = searchPorts('cnsha');
    expect(results.some(p => p.code === 'CNSHA')).toBe(true);
  });

  it('trouve des ports par nom de ville', () => {
    const results = searchPorts('Singapore');
    expect(results.some(p => p.code === 'SGSIN')).toBe(true);
  });

  it('trouve des ports par pays', () => {
    const results = searchPorts('JP');
    expect(results.some(p => p.country === 'JP')).toBe(true);
  });

  it('retourne au maximum 10 résultats', () => {
    // "CN" est dans beaucoup de codes et pays
    const results = searchPorts('cn');
    expect(results.length).toBeLessThanOrEqual(10);
  });

  it('chaque résultat contient code, name, country, region', () => {
    const results = searchPorts('sha');
    expect(results.length).toBeGreaterThan(0);
    for (const p of results) {
      expect(p).toHaveProperty('code');
      expect(p).toHaveProperty('name');
      expect(p).toHaveProperty('country');
      expect(p).toHaveProperty('region');
    }
  });

  it('requête sans correspondance retourne tableau vide', () => {
    expect(searchPorts('ZZZZNOTEXIST')).toEqual([]);
  });
});

describe('getPort', () => {
  it('retourne le port pour un code valide', () => {
    const port = getPort('CNSHA');
    expect(port).toBeDefined();
    expect(port!.code).toBe('CNSHA');
    expect(port!.name).toBe('Shanghai');
  });

  it('insensible à la casse', () => {
    const port = getPort('cnsha');
    expect(port).toBeDefined();
    expect(port!.code).toBe('CNSHA');
  });

  it('retourne undefined pour un code inexistant', () => {
    expect(getPort('ZZZZZ')).toBeUndefined();
  });

  it('retourne le bon pays et la bonne région', () => {
    const port = getPort('SGSIN');
    expect(port!.country).toBe('SG');
    expect(port!.region).toBe('Asia');
  });

  it('fonctionne pour un port européen', () => {
    const port = getPort('NLRTM'); // Rotterdam
    expect(port).toBeDefined();
    expect(port!.name).toBe('Rotterdam');
  });
});

describe('estimateFreight', () => {
  const baseReq = {
    pol: 'CNSHA',
    pod: 'NLRTM',
    container_type: '20GP' as const,
    departure_date: '2026-04-01',
  };

  it('retourne une estimation valide Asia→Europe', () => {
    const r = estimateFreight(baseReq);
    expect(r.pol).toBe('CNSHA');
    expect(r.pod).toBe('NLRTM');
    expect(r.container_type).toBe('20GP');
    expect(r.currency).toBe('USD');
    expect(r.data_source).toBe('snapshot');
  });

  it('total = base + BAF + THC + ECA', () => {
    const r = estimateFreight(baseReq);
    expect(r.total).toBe(r.base_rate + r.surcharges.BAF + r.surcharges.THC + r.surcharges.ECA);
  });

  it('min_rate ≤ base_rate ≤ max_rate', () => {
    const r = estimateFreight(baseReq);
    expect(r.base_rate).toBeGreaterThanOrEqual(r.min_rate);
    expect(r.base_rate).toBeLessThanOrEqual(r.max_rate);
  });

  it('estimation 40HC > 20GP (même route)', () => {
    const r20  = estimateFreight(baseReq);
    const r40hc = estimateFreight({ ...baseReq, container_type: '40HC' });
    expect(r40hc.base_rate).toBeGreaterThan(r20.base_rate);
  });

  it('résultat déterministe — même entrée = même résultat', () => {
    const r1 = estimateFreight(baseReq);
    const r2 = estimateFreight(baseReq);
    expect(r1.total).toBe(r2.total);
    expect(r1.transit_days).toBe(r2.transit_days);
  });

  it('transit_days > 0', () => {
    const r = estimateFreight(baseReq);
    expect(r.transit_days).toBeGreaterThan(0);
  });

  it('intra-Asia moins cher que Asia→Europe', () => {
    const intra = estimateFreight({ ...baseReq, pol: 'CNSHA', pod: 'SGSIN' });
    const long  = estimateFreight(baseReq);
    expect(intra.base_rate).toBeLessThan(long.base_rate);
  });

  it('ECA = 0 pour route intra-Asia', () => {
    const r = estimateFreight({ ...baseReq, pol: 'CNSHA', pod: 'SGSIN' });
    expect(r.surcharges.ECA).toBe(0);
  });

  it('ECA > 0 pour route Asia→Europe', () => {
    const r = estimateFreight(baseReq);
    expect(r.surcharges.ECA).toBeGreaterThan(0);
  });

  it('BAF > 0', () => {
    const r = estimateFreight(baseReq);
    expect(r.surcharges.BAF).toBeGreaterThan(0);
  });
});
