import { Product, CompanyEntity } from '../types';
import { apiRequest } from './api';

let cachedProducts: Product[] | null = null;
let fetchPromise: Promise<Product[]> | null = null;

export async function getRegisteredProducts(company?: CompanyEntity | 'ALL'): Promise<Product[]> {
  if (cachedProducts && cachedProducts.length > 0) {
    if (company && company !== 'ALL') {
      return cachedProducts.filter((p) => p.company === company || !p.company);
    }
    return cachedProducts;
  }

  if (!fetchPromise) {
    fetchPromise = apiRequest<{ products: Product[] }>('/products')
      .then((res) => {
        cachedProducts = res.products || [];
        fetchPromise = null;
        return cachedProducts;
      })
      .catch((err) => {
        fetchPromise = null;
        console.error('Failed to load registered products:', err);
        return [];
      });
  }

  const all = await fetchPromise;
  if (company && company !== 'ALL') {
    return all.filter((p) => p.company === company || !p.company);
  }
  return all;
}

export function clearProductCache() {
  cachedProducts = null;
}

export function getSuggestedHsn(desc: string): string {
  const d = (desc || '').toLowerCase();

  // 1. Stainless Steel Press Plates / Moulds
  if (
    d.includes('press plate') ||
    d.includes('ss plate') ||
    d.includes('s.s plate') ||
    d.includes('s.s press plate') ||
    d.includes('stainless steel press plate') ||
    d.includes('mould') ||
    d.includes('texture plate') ||
    d.includes('textured plate')
  ) {
    return '73269099';
  }

  // 2. Cushion Press Pads / Press Pads
  if (d.includes('cushion') || d.includes('press pad') || d.includes('cushion pad')) {
    return '84799090';
  }

  // 3. Hydraulic Pumps & Pump Components (SCY, YCY, A4VSO, PV2R, Vane, Cartridge, Gear pump, etc.)
  if (
    d.includes('pump') ||
    d.includes('scy') ||
    d.includes('ycy') ||
    d.includes('mcy') ||
    d.includes('pv2r') ||
    d.includes('a4vso') ||
    d.includes('a10vso') ||
    d.includes('a2fo') ||
    d.includes('a7v') ||
    d.includes('a4vg') ||
    d.includes('danfoss') ||
    d.includes('vane') ||
    d.includes('cartridge kit') ||
    d.includes('gpa1') ||
    d.includes('gpa2') ||
    d.includes('cbn') ||
    d.includes('hy125') ||
    d.includes('hy80') ||
    d.includes('hy63') ||
    d.includes('hc80') ||
    d.includes('plunger') ||
    d.includes('cylinder block') ||
    d.includes('piston') ||
    d.includes('retainer plate') ||
    d.includes('valve plate') ||
    d.includes('denison') ||
    d.includes('veljan') ||
    d.includes('eckerle') ||
    d.includes('etny')
  ) {
    return '84139190';
  }

  // 4. Valves (Solenoid, Check, Directional, Poppet, Relief, Prefill, Cartridge valves)
  if (
    d.includes('valve') ||
    d.includes('poppet') ||
    d.includes('cock') ||
    d.includes('solenoid') ||
    d.includes('4we') ||
    d.includes('23qdf') ||
    d.includes('dg4v') ||
    d.includes('z2fs') ||
    d.includes('m3sed') ||
    d.includes('prefill') ||
    d.includes('relief') ||
    d.includes('cvi') ||
    d.includes('cvu') ||
    d.includes('lsv6') ||
    d.includes('logic cartridge') ||
    d.includes('throttle') ||
    d.includes('dbds') ||
    d.includes('dbw') ||
    d.includes('dr6dp') ||
    d.includes('zdb') ||
    d.includes('sv6') ||
    d.includes('sl6') ||
    d.includes('swh-g02') ||
    d.includes('swh-g03') ||
    d.includes('dsg-01') ||
    d.includes('dsg-03')
  ) {
    return '84812000';
  }

  // 5. Heating Platens, Boilers & Thermal Fluid elements
  if (
    d.includes('platen') ||
    d.includes('heating plate') ||
    d.includes('hot platen') ||
    d.includes('thermal fluid') ||
    d.includes('rotary joint') ||
    d.includes('metallic hose') ||
    d.includes('expansion joint')
  ) {
    return '84198990';
  }

  // 6. Pressure Gauges, Temperature Indicators, Sensors & Transmitters
  if (
    d.includes('gauge') ||
    d.includes('gage') ||
    d.includes('transmitter') ||
    d.includes('sensor') ||
    d.includes('transducer') ||
    d.includes('rtd') ||
    d.includes('thermocouple') ||
    d.includes('indicator') ||
    d.includes('hyline') ||
    d.includes('wika') ||
    d.includes('baumer')
  ) {
    return '90262000';
  }

  // 7. Electrical Controls, PLCs, HMIs, Relay, Inverters
  if (
    d.includes('relay') ||
    d.includes('plc') ||
    d.includes('hmi') ||
    d.includes('contact') ||
    d.includes('inverter') ||
    d.includes('vfd') ||
    d.includes('smps') ||
    d.includes('contactor') ||
    d.includes('mcb') ||
    d.includes('panel')
  ) {
    return '85371000';
  }

  // 8. Motors (Electric / Hydraulic / Geared)
  if (d.includes('motor') || d.includes('a2fm') || d.includes('msr') || d.includes('omr') || d.includes('oms')) {
    return '85015290';
  }

  // 9. Asbestos & Insulation Mill Boards
  if (d.includes('asbestos') || d.includes('mill board') || d.includes('insulation')) {
    return '68129990';
  }

  // 10. Rubber Parts, Vacuum Cups, Seals, O-Rings
  if (
    d.includes('seal') ||
    d.includes('o-ring') ||
    d.includes('oring') ||
    d.includes('gasket') ||
    d.includes('vaccum cup') ||
    d.includes('vacuum cup')
  ) {
    return '40169320';
  }

  // 11. Lubricants & Oils
  if (d.includes('oil') || d.includes('lubricant') || d.includes('grease')) {
    return '27101990';
  }

  // 12. Complete Press Machines & Powerpacks
  if (d.includes('press machine') || d.includes('powerpack') || d.includes('powepack') || d.includes('plant') || d.includes('machine')) {
    return '84798999';
  }

  return '84799090';
}
