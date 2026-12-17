const power10 = n => 10n ** BigInt(n);

// Exact decimal arithmetic for money and configurable price factors.
export class Decimal {
  constructor(units, scale = 0) {
    while (scale > 0 && units % 10n === 0n) {
      units /= 10n;
      scale--;
    }
    this.units = units;
    this.scale = scale;
    Object.freeze(this);
  }

  static from(value) {
    if (value instanceof Decimal) return value;
    const [, sign, whole, fraction = '', exponent = '0'] =
      /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(value)) ?? [];
    if (!whole) throw new RangeError('Invalid decimal');
    const scale = fraction.length - Number(exponent);
    const units = BigInt(sign + whole + fraction);
    return new Decimal(scale < 0 ? units * power10(-scale) : units, Math.max(0, scale));
  }

  aligned(value) {
    const other = Decimal.from(value);
    const scale = Math.max(this.scale, other.scale);
    return [this.units * power10(scale-this.scale), other.units * power10(scale-other.scale), scale];
  }

  add(value) {
    const [a,b,scale] = this.aligned(value);
    return new Decimal(a+b,scale);
  }

  sub(value) {
    const [a,b,scale] = this.aligned(value);
    return new Decimal(a-b,scale);
  }

  mul(value) {
    const other = Decimal.from(value);
    return new Decimal(this.units*other.units,this.scale+other.scale);
  }

  div(value, precision = 12) {
    const [a,b] = this.aligned(value);
    return new Decimal(a*power10(precision)/b,precision);
  }

  pow(exponent) {
    return new Decimal(this.units ** BigInt(exponent),this.scale*exponent);
  }

  cmp(value) {
    const [a,b] = this.aligned(value);
    return a < b ? -1 : a > b ? 1 : 0;
  }

  ceil() {
    const divisor = power10(this.scale);
    return new Decimal(this.units/divisor + (this.units%divisor > 0n ? 1n : 0n));
  }

  magnitude() {
    return (this.units < 0n ? -this.units : this.units).toString().length - this.scale - 1;
  }

  log10() {
    if (this.units <= 0n) return this.units === 0n ? -Infinity : NaN;
    const digits = this.units.toString();
    return this.magnitude()+Math.log10(Number(digits[0]+'.'+digits.slice(1,16)));
  }

  toString() {
    const sign = this.units < 0n ? '-' : '';
    const digits = (this.units < 0n ? -this.units : this.units).toString().padStart(this.scale+1,'0');
    return sign+(this.scale ? digits.slice(0,-this.scale)+'.'+digits.slice(-this.scale) : digits);
  }

  toJSON() { return this.toString(); }
}

export const zero = Decimal.from(0);
const suffixes = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No',
  'Dc', 'UDc', 'DDc', 'TDc', 'QaDc', 'QiDc', 'SxDc', 'SpDc', 'OcDc', 'NoDc',
  'Vg', 'UVg', 'DVg', 'TVg', 'QaVg', 'QiVg', 'SxVg', 'SpVg', 'OcVg', 'NoVg', 'Tg'];
const superscript = exponent => String(exponent).replace(/\d/g,d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);

export function formatMoney(value, scientific = true) {
  const amount = Decimal.from(value);
  if (!amount.units) return '$0';
  const sign = amount.units < 0n ? '−' : '';
  const digits = (amount.units < 0n ? -amount.units : amount.units).toString();
  let exponent = amount.magnitude();
  if (exponent < 3) {
    // Small values retain cents; values below a cent use a threshold label.
    const cents = Decimal.from(amount.toString().replace('-','')).mul(100).add('0.5');
    const display = new Decimal(cents.units/power10(cents.scale),2);
    if (display.cmp(1000)<0) return sign+'$'+(display.units ? display : '<0.01');
  }
  let significant = Number(digits.slice(0,3).padEnd(3,'0')) + (Number(digits[3] ?? 0) >= 5 ? 1 : 0);
  if (significant === 1000) {
    significant = 100;
    exponent++;
  }
  const group = Math.floor(exponent/3);
  if ((scientific && amount.magnitude()>=10) || group >= suffixes.length) {
    return sign+'$'+(significant/100).toPrecision(3)+' × 10'+superscript(exponent);
  }
  return sign+'$'+String(significant/10**(2-exponent%3))+suffixes[group];
}
