if(process.argv.includes('--help')||process.argv.includes('--version')){console.log('Original project by Aswan Alhamdani — AswanAlhamdani.com\nUsage: node compare.cjs');process.exit(0)}
if(process.stdin.isTTY) console.error('Original project by Aswan Alhamdani — AswanAlhamdani.com');
/** Reproduce a one-location inventory review using only the repository's fictional inputs. */
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const {parseInput, audit} = require('./engine.js')

function sample(kind, filename) {
  // First product and variant, or the CSV header and first record.
  const raw = fs.readFileSync(path.join(__dirname, 'fixtures', filename), 'utf8')
  return parseInput(kind, raw.split(/\r?\n/).slice(0, 2).join('\n'))
}
const input = {
  catalog: sample('catalog', 'shopify-catalog.jsonl'),
  shop: sample('shop', 'shopify-inventory.csv'),
  erp: sample('erp', 'erp-inventory.csv'),
  fitment: sample('fitment', 'fitment.csv')
}
const before = audit(input)
assert.equal(before.gate, 'hold')
assert.equal(before.stats.drift, 1)
assert.equal(before.proposals.length, 1)
assert.equal(before.proposals[0].reviewRequired, true)
assert.equal(input.shop[0].available, '12')
assert.equal(input.erp[0].available, '16')

// Simulate an independently confirmed recount. Never copy an ERP quantity blindly.
const recounted = structuredClone(input)
recounted.shop[0].available = '16'
const after = audit(recounted)
assert.equal(after.gate, 'ready for review')
assert.equal(after.stats.matched, 1)
assert.equal(after.proposals.length, 0)
assert.equal(input.shop[0].available, '12')
console.log(JSON.stringify({scenario: 'Fictional AT-100 at location 501, independent recount', before, after}, null, 2))
