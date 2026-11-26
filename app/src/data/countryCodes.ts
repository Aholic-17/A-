/**
 * ISO 3166-1 alpha-2 → numeric 对照表
 * world-atlas 的 countries-110m.json 用 numeric id 标识国家，
 * 而我们的城市库用 alpha-2，需要这张表做桥接。
 * 中国香港 / 中国澳门 在世界 110m 数据中无独立面，回落到中国（156）。
 */
export const ALPHA2_TO_NUMERIC: Record<string, number> = {
  CN: 156, HK: 156, MO: 156, TW: 158,
  JP: 392, KR: 410, KP: 408, MN: 496,
  TH: 764, SG: 702, MY: 458, ID: 360, PH: 608,
  VN: 704, KH: 116, LA: 418, MM: 104,
  NP: 524, IN: 356, LK: 144, MV: 462, BT: 64, PK: 586, BD: 50,
  AE: 784, QA: 634, SA: 682, TR: 792, JO: 400, IL: 376, LB: 422,
  SY: 760, IQ: 368, IR: 364, OM: 512, KW: 414, BH: 48, GE: 268, AM: 51, AZ: 31, KZ: 398, UZ: 860,
  GB: 826, FR: 250, IT: 380, DE: 276, ES: 724, PT: 620,
  NL: 528, BE: 56, CH: 756, AT: 40, CZ: 203, PL: 616,
  HU: 348, GR: 300, DK: 208, SE: 752, NO: 578, FI: 246,
  IS: 352, IE: 372, RU: 643, HR: 191, SI: 705, SK: 703,
  RO: 642, BG: 100, RS: 688, UA: 804, EE: 233, LV: 428, LT: 440, LU: 442, MT: 470, CY: 196,
  US: 840, CA: 124, MX: 484, CU: 192, CR: 188, PA: 591, BS: 44, JM: 388,
  BR: 76, AR: 32, CL: 152, PE: 604, BO: 68, CO: 170, EC: 218, UY: 858, PY: 600, VE: 862,
  EG: 818, MA: 504, ZA: 710, ZW: 716, KE: 404, TZ: 834,
  NG: 566, GH: 288, ET: 231, SN: 686, TZ2: 834, UG: 800, NA: 516, BW: 72, MZ: 508, AO: 24, DZ: 12, TN: 788,
  AU: 36, NZ: 554, FJ: 242, PF: 258, PG: 598, WS: 882, VU: 548, NC: 540,
  GL: 304, AQ: 10,
};

export const alpha2ToNumeric = (code?: string): number | null => {
  if (!code) return null;
  const key = code.trim().toUpperCase();
  const v = ALPHA2_TO_NUMERIC[key];
  return typeof v === 'number' ? v : null;
};
