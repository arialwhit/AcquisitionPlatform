import assert from 'node:assert/strict'
import test from 'node:test'
import { blankLead, csvCell, normalizePhone, parseCsv, validateLead } from '../src/workspace.ts'

test('normalizes Nigerian numbers and rejects invalid numbers', () => {
  assert.equal(normalizePhone('0803 123 4567'), '+2348031234567')
  assert.equal(normalizePhone('00234 803 123 4567'), '+2348031234567')
  assert.equal(normalizePhone('+2341234567890'), '')
})
test('reads spreadsheet quotes, escaped quotes and line breaks', () => {
  assert.deepEqual(parseCsv('\uFEFFName,Notes\r\n"Motor, Works","First\nsaid ""yes"""\r\n'), [['Name','Notes'], ['Motor, Works','First\nsaid "yes"']])
  assert.throws(() => parseCsv('"unclosed'), /unclosed/)
})
test('flags shared normalized numbers without merging them', () => {
  const record = { ...blankLead('Mechanic'), name: 'Contact', phone: '+2348031234567' }
  const second = { ...blankLead('Customer'), name: 'Another contact', phone: '08031234567' }
  assert.match(validateLead(second, [record]), /Duplicate phone/)
  assert.equal(validateLead(record, [record]), '')
})
test('escapes potentially executable CSV cells', () => {
  assert.equal(csvCell(' =SUM(1,2)'), `"\' =SUM(1,2)"`)
  assert.equal(csvCell('a"b'), '"a""b"')
})
