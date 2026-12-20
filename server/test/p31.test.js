import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(resolve(ROOT, p), 'utf8');

test('Phase 31 — Banque Royale : guichet accueil, 3D et dette sans plafond', () => {
  const bank = read('src/economy/bank.ts');
  assert.ok(bank.includes('export function bankLoanBorrow'));
  assert.ok(bank.includes("'Emprunt à la Banque Royale'"));
  assert.ok(bank.includes("'loan'"));
  assert.ok(!/bankLoanBorrow[\s\S]{0,400}>\s*\d{3,}_?\d*\)\s*return null/.test(bank));
  const loan = read('src/economy/royalBank.ts');
  assert.ok(loan.includes('QUICK_LOAN_AMOUNTS = [100, 1000, 10000, 100000]'));
  assert.ok(loan.includes('Number.isSafeInteger(value)'));
  const panel = read('src/ui/bank/BankPanel.tsx');
  assert.ok(panel.includes('bank-quick-'));
  assert.ok(panel.includes('bank-amount-input'));
  assert.ok(panel.includes('bank-repay'));
  assert.ok(read('src/ui/MainMenu.tsx').includes('menu-bank'));
  assert.ok(read('src/ui/App.tsx').includes('<BankPanel'));
  assert.ok(read('src/three/scenes/rooms/roomBuilders.ts').includes("id: 'hall-banque'"));
  assert.ok(read('src/three/assets/ModelLibrary.ts').includes("'banque_comptoir'"));
  assert.ok(read('tools/blender/p31.py').includes('banquier'));
  assert.ok(read('src/game/Game.ts').includes('target.bank'));
});
