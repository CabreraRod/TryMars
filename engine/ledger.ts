// Double-entry ledger for energy and materials.
// Every holding in the game (a battery, a building's inventory, what a robot
// carries) is an account. Things only move by posting from one account to
// another, so nothing can appear or vanish. Sources (the Sun, the ground,
// Earth, 'alien' for the specimens killed creatures leave, 'atmosphere' for captured CO2,
// 'deep' for the power that what lies under Mars gives, and what is put into it) go negative;
// sinks (consumed, curtailed, wrecked, metabolised by the crew, loaded on a ship) go positive.
// Recipes convert materials through the `process` account and must balance
// by mass.

import { KG_PER_UNIT, MATERIALS, type Material } from './constants.ts';

export const SOURCE_ACCOUNTS = new Set(['sun', 'ground', 'earth', 'alien', 'atmosphere', 'deep']);

export class Ledger {
  /** `${account}|${material}` → balance. Kept as a plain object so it serialises. */
  balances: Record<string, number>;

  constructor(balances: Record<string, number> = {}) {
    this.balances = balances;
  }

  get(account: string, m: Material): number {
    return this.balances[account + '|' + m] ?? 0;
  }

  post(m: Material, from: string, to: string, qty: number): void {
    if (!Number.isInteger(qty) || qty < 0) throw new Error(`bad quantity ${qty} of ${m}`);
    if (qty === 0) return;
    if (!SOURCE_ACCOUNTS.has(from) && from !== 'process' && this.get(from, m) < qty) {
      throw new Error(`overdraw: ${from} has ${this.get(from, m)} ${m}, needs ${qty}`);
    }
    const fk = from + '|' + m;
    const tk = to + '|' + m;
    this.balances[fk] = (this.balances[fk] ?? 0) - qty;
    this.balances[tk] = (this.balances[tk] ?? 0) + qty;
    if (this.balances[fk] === 0) delete this.balances[fk];
  }

  /** Converts inputs held by `account` into outputs in the same account. Mass must balance. */
  convert(account: string, inputs: Partial<Record<Material, number>>, outputs: Partial<Record<Material, number>>): void {
    let massIn = 0;
    let massOut = 0;
    for (const [m, q] of Object.entries(inputs) as [Material, number][]) massIn += q * KG_PER_UNIT[m];
    for (const [m, q] of Object.entries(outputs) as [Material, number][]) massOut += q * KG_PER_UNIT[m];
    if (massIn !== massOut) throw new Error(`recipe does not balance: ${massIn} kg in, ${massOut} kg out`);
    for (const [m, q] of Object.entries(inputs) as [Material, number][]) this.post(m, account, 'process', q);
    for (const [m, q] of Object.entries(outputs) as [Material, number][]) this.post(m, 'process', account, q);
  }

  /** Moves everything an account holds to another account. */
  transferAll(from: string, to: string): void {
    for (const m of MATERIALS) {
      const q = this.get(from, m);
      if (q > 0) this.post(m, from, to, q);
    }
  }

  /**
   * Conservation check. Returns a list of problems (empty = the books close):
   * every material's balances sum to zero, the process account holds zero
   * mass, and no ordinary account is negative.
   */
  audit(): string[] {
    const problems: string[] = [];
    const sums: Record<string, number> = {};
    let processMass = 0;
    for (const [key, bal] of Object.entries(this.balances)) {
      const [account, m] = key.split('|') as [string, Material];
      sums[m] = (sums[m] ?? 0) + bal;
      if (account === 'process') processMass += bal * KG_PER_UNIT[m];
      else if (!SOURCE_ACCOUNTS.has(account) && bal < 0) problems.push(`${account} holds ${bal} ${m}`);
    }
    for (const [m, s] of Object.entries(sums)) if (s !== 0) problems.push(`${m} does not sum to zero: ${s}`);
    if (processMass !== 0) problems.push(`process holds ${processMass} kg`);
    return problems;
  }
}
