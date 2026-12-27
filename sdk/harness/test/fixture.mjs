// 12 gateways across 5 jurisdictions, as the sites describe the fleet.
// This is a test fixture, not a live fleet inventory.
export const JURS = ['US-VA', 'US-CA', 'EU-DE', 'EU-FR', 'UK-LDN'];
const TIERS = ['NANO', 'STANDARD', 'FRONTIER'];
export const GATEWAYS = Array.from({ length: 12 }, (_, i) => ({
  id: 'gw-' + String(i + 1).padStart(2, '0'),
  jur: JURS[i % 5],
  tier: TIERS[i % 3],
  tee: i % 2 === 0,
  locked: false,
  costMilli: [100, 500, 1000][i % 3],
}));
export const ECON = { params: { BS: 10000, BC: 500, e3: 250, e4Bps: 1000, gammaBps: 5000 }, Vopen: 0, dCensor: 0, margin: 12 };
export const AIR = { airBps: 10200, n: 400, betaBps: 500, floorBps: 10000 };
