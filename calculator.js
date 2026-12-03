export function insert(expression, key) {
	return expression + (['ln', 'exp'].includes(key) ? key + '(' : key)
}

const imaginaryPi = { op: 'constant', text: 'iπ' }
const imaginaryUnit = { op: 'constant', text: 'i' }
const pi = { op: 'constant', text: 'π' }

/** Represent an angle as an exact multiple of iπ/2. */
function angle(turns) {
	if (turns === 0n) return integer(0n)
	if (turns === 2n) return imaginaryPi
	return { op: 'angle', turns }
}

/** Read the signed number of quarter turns in a purely imaginary exponent. */
function quarterTurns(node) {
	if (node === imaginaryPi) return 2n
	if (node.op === 'angle') return node.turns
	if (node.value === 0n) return 0n
	return undefined
}

/** Format the coefficient of iπ exactly, reducing even multiples of iπ/2. */
function formatAngle(turns) {
	const odd = turns % 2n !== 0n
	const coefficient = odd ? turns : turns / 2n
	const prefix = coefficient === 1n ? '' : coefficient === -1n ? '-' : String(coefficient)
	return prefix + 'iπ' + (odd ? '/2' : '')
}

/** Encode a decimal integer as a signed sum of numbers consisting only of ones. */
export function integerExpression(value) { // Convert an integer into calculator keys using 1, minus, and parentheses.
	if (value === 0n) return '1-1' // Write zero as one minus one.
	if (value < 0n) return '-(' + integerExpression(-value) + ')' // For a negative number, convert its positive magnitude first, then negate the whole expression.
	const positive = [] // Collect the numbers that will be added.
	const negative = [] // Collect the numbers that will be subtracted.
	let remainder = value // Start with the full value still to represent.
	while (remainder !== 0n) { // Choose another term while there is still a difference to account for.
		const magnitude = remainder < 0n ? -remainder : remainder // Ignore the sign for now so we can compare distances.
		const sameLength = BigInt('1'.repeat(magnitude.toString().length)) // Make a number with one 1 per decimal digit, such as 111 for 250.
		const lower = sameLength <= magnitude ? sameLength : sameLength / 10n // Find the largest all-ones number at or below the magnitude, dropping a digit if necessary.
		const upper = lower * 10n + 1n // Append a 1 to get the next larger candidate, such as 11 becoming 111.
		const term = upper - magnitude < magnitude - lower ? upper : lower // Pick the closer candidate, using the smaller one if the distances tie.
		const terms = remainder > 0n ? positive : negative // A positive difference calls for addition, and a negative difference calls for subtraction.
		terms.push(term.toString()) // Save the chosen number as text in the corresponding list.
		remainder += remainder > 0n ? -term : term // Subtract an added term or add back a subtracted term to find the difference still needed.
	} // At this point the signed terms add up to the requested value.
	let expression = positive.shift() // Use the first positive term to start the expression and remove it from the list.
	if (positive.length) expression += '-(-' + positive.join('-') + ')' // Add the remaining positive terms by subtracting a negative group, as in 1-(-1-1).
	if (negative.length) expression += '-' + negative.join('-') // Append each term to subtract with its own minus sign, as in 11-1-1-1.
	return expression // Return the finished expression as text.
} // End the integer conversion function.

/** Count opening parentheses that still need a closing match. */
export function closingsNeeded(expression) {
	let open = 0
	for (const character of expression) {
		if (character === '(') open++
		if (character === ')' && open > 0) open--
	}
	return open
}

function integer(value) {
	return { op: 'integer', value }
}

/** Fold integer signs and cancel consecutive negations. */
function negate(arg) {
	if (arg.op === 'integer') return integer(-arg.value)
	const turns = quarterTurns(arg)
	if (turns !== undefined) return angle(-turns)
	if (arg.op === 'neg') return arg.arg
	return { op: 'neg', arg }
}

function isEulerNumber(node) {
	return node.op === 'exp' && node.arg.value === 1n
}

/** Format an exact expression with parentheses wherever grouping requires them. */
function format(node) {
	if (isEulerNumber(node)) return 'e'
	switch (node.op) {
		case 'integer': return String(node.value)
		case 'constant': return node.text
		case 'angle': return formatAngle(node.turns)
		case 'neg': return '−' + grouped(node.arg)
		case 'sum': return format(node.left) + ' + ' + format(node.right)
		case 'diff': return format(node.left) + ' − ' + grouped(node.right)
		case 'product':
			if (node.left.op === 'integer' && node.right === imaginaryUnit) return String(node.left.value) + 'i'
			return grouped(node.left) + ' × ' + grouped(node.right)
		case 'quotient': return grouped(node.left) + ' / ' + grouped(node.right)
		default: return node.op + '(' + format(node.arg) + ')'
	}
}

function grouped(node) {
	return ['sum', 'diff', 'neg', 'product', 'quotient'].includes(node.op) ? '(' + format(node) + ')' : format(node)
}

/** Perform exact integer subtraction and cancel matching symbolic operands. */
function subtract(left, right) {
	if (left.op === 'integer' && right.op === 'integer') return integer(left.value - right.value)
	if (right.value === 0n) return left
	if (left.value === 0n) return negate(right)
	const leftTurns = quarterTurns(left)
	const rightTurns = quarterTurns(right)
	if (leftTurns !== undefined && rightTurns !== undefined) return angle(leftTurns - rightTurns)
	if (format(left) === format(right)) return integer(0n)
	if (right.op === 'neg') return { op: 'sum', left, right: right.arg }
	return { op: 'diff', left, right }
}

/** Recognize expressions known to be real before simplifying a principal logarithm. */
function real(node) {
	if (node.op === 'integer' || node === pi) return true
	if (['diff', 'sum', 'product', 'quotient'].includes(node.op)) return real(node.left) && real(node.right)
	if (node.op === 'ln') return node.arg.value > 0n || node.arg.op === 'exp' && real(node.arg.arg)
	return ['exp', 'neg'].includes(node.op) && real(node.arg)
}

/** Apply Euler's formula at quarter turns, using its four-value cycle. */
function euler(turns) {
	const phase = Number((turns % 4n + 4n) % 4n)
	return [integer(1n), imaginaryUnit, integer(-1n), negate(imaginaryUnit)][phase]
}

/** Multiply exact factors produced by the exponential sum law. */
function multiply(left, right) {
	if (left.op === 'neg') return negate(multiply(left.arg, right))
	if (right.op === 'neg') return negate(multiply(left, right.arg))
	if (left.value === 1n) return right
	if (right.value === 1n) return left
	if (left.value === -1n) return negate(right)
	if (right.value === -1n) return negate(left)
	if (left.op === 'integer' && right.op === 'integer') return integer(left.value * right.value)
	if (left === imaginaryUnit && right === imaginaryUnit) return integer(-1n)
	if ((left === pi && right === imaginaryUnit) || (right === pi && left === imaginaryUnit)) return imaginaryPi
	if (left.op === 'quotient') return divide(multiply(left.left, right), left.right)
	if (right.op === 'quotient') return divide(multiply(left, right.left), right.right)
	return { op: 'product', left, right }
}

/** Reduce an exact integer ratio to lowest terms. */
function ratio(numerator, denominator) {
	if (denominator < 0n) return ratio(-numerator, -denominator)
	let a = numerator < 0n ? -numerator : numerator
	let b = denominator
	while (b !== 0n) [a, b] = [b, a % b]
	if (denominator === a) return integer(numerator / a)
	return { op: 'quotient', left: integer(numerator / a), right: integer(denominator / a) }
}

/** Divide nonzero exponential factors, preserving exact symbolic values. */
function divide(left, right) {
	if (right.value === 0n) throw Error('Division by zero')
	if (left.op === 'neg') return negate(divide(left.arg, right))
	if (right.op === 'neg') return negate(divide(left, right.arg))
	if (right.value === 1n) return left
	if (right.value === -1n) return negate(left)
	if (format(left) === format(right)) return integer(1n)
	if (left.op === 'integer' && right.op === 'integer') return ratio(left.value, right.value)
	const turns = quarterTurns(left)
	if (turns !== undefined && right === imaginaryUnit) return multiply(pi, ratio(turns, 2n))
	if (right === imaginaryUnit && left.op === 'integer') return negate(multiply(left, imaginaryUnit))
	if (turns !== undefined && right.op === 'integer' && turns % right.value === 0n) return angle(turns / right.value)
	if (right.op === 'quotient') return divide(multiply(left, right.right), right.left)
	return { op: 'quotient', left, right }
}

/** Recognize positive real factors for the principal logarithm laws. */
function positive(node) {
	if (node.op === 'integer') return node.value > 0n
	if (node === pi || node.op === 'exp' && real(node.arg)) return true
	if (node.op === 'product' || node.op === 'quotient') return positive(node.left) && positive(node.right)
	return node.op === 'ln' && node.arg.value > 1n
}

/** Evaluate exp(n ln(a)) exactly when the integer result is practical to display. */
function integerPower(product) {
	const factor = product.left.op === 'ln' ? product.left : product.right
	const exponent = factor === product.left ? product.right : product.left
	if (factor.op !== 'ln' || factor.arg.op !== 'integer' || exponent.op !== 'integer') return
	const n = exponent.value
	const magnitude = n < 0n ? -n : n
	if (BigInt(factor.arg.value.toString().length) * magnitude > 10000n) return
	const power = integer(factor.arg.value ** magnitude)
	return n < 0n ? divide(integer(1n), power) : power
}

/** Reduce exponentials and principal logarithms using exact identities. */
function apply(op, arg) {
	if (op === 'exp') {
		if (arg.value === 0n) return integer(1n)
		if (arg.op === 'ln') return arg.arg
		const turns = quarterTurns(arg)
		if (turns !== undefined) return euler(turns)
		if (arg.op === 'neg') return divide(integer(1n), apply('exp', arg.arg))
		if (arg.op === 'sum') return multiply(apply('exp', arg.left), apply('exp', arg.right))
		if (arg.op === 'diff') return divide(apply('exp', arg.left), apply('exp', arg.right))
		if (arg.op === 'product') return integerPower(arg) ?? { op, arg }
	} else {
		if (arg.value === 0n) throw Error('ln(0) is undefined')
		if (arg.value === 1n) return integer(0n)
		if (arg.value === -1n) return imaginaryPi
		if (arg === imaginaryUnit) return angle(1n)
		if (arg.op === 'neg' && arg.arg === imaginaryUnit) return angle(-1n)
		if (arg.value < 0n) return { op: 'sum', left: apply('ln', negate(arg)), right: imaginaryPi }
		if (arg.op === 'exp' && real(arg.arg)) return arg.arg
		if ((arg.op === 'product' || arg.op === 'quotient') && positive(arg.left) && positive(arg.right)) {
			const left = apply('ln', arg.left)
			const right = apply('ln', arg.right)
			return arg.op === 'quotient' ? subtract(left, right) : subtract(left, negate(right))
		}
	}
	return { op, arg }
}

/** Parse a signed operand, grouped expression, or function call. */
function operand(state) {
	const token = state.tokens[state.index++]
	if (token === '-') return negate(operand(state))
	if (/^[0-9]+$/.test(token)) return integer(BigInt(token))
	if (token === 'i') return imaginaryUnit
	if (!['(', 'ln', 'exp'].includes(token)) throw Error('Expected an operand')
	if (token !== '(' && state.tokens[state.index++] !== '(') throw Error('Expected (')
	const arg = difference(state)
	if (state.tokens[state.index++] !== ')') throw Error('Expected )')
	return token === '(' ? arg : apply(token, arg)
}

/** Parse explicit products, quotients and imaginary coefficients such as 36i. */
function product(state) {
	let value = operand(state)
	while (['*', '/', 'i'].includes(state.tokens[state.index])) {
		const op = state.tokens[state.index]
		if (op !== 'i') state.index++
		const right = operand(state)
		value = op === '/' ? divide(value, right) : multiply(value, right)
	}
	return value
}

/** Parse sums and differences after their products have been grouped. */
function difference(state) {
	let value = product(state)
	while (['-', '+'].includes(state.tokens[state.index])) {
		const op = state.tokens[state.index++]
		const right = product(state)
		value = subtract(value, op === '+' ? negate(right) : right)
	}
	return value
}

/** Sum ln(x) = 2(z + z³/3 + ...), with z = (x-1)/(x+1) and 1 ≤ x ≤ 2. */
function logSeries(x) {
	const z = (x - 1) / (x + 1)
	let power = z
	let sum = 0
	for (let odd = 1; odd < 101; odd += 2) {
		const next = sum + power / odd
		if (next === sum) break
		sum = next
		power *= z * z
	}
	return 2 * sum
}

/** Reduce a positive BigInt to a binary mantissa before summing the log series. */
function logInteger(value) {
	const bits = value.toString(2)
	const leading = bits.slice(0, 53)
	const mantissa = parseInt(leading, 2) / 2 ** (leading.length - 1)
	return logSeries(mantissa) + (bits.length - 1) * logSeries(2)
}

/** Use Euler's formula for an exponential given its real and imaginary parts. */
function complexExp(a, b) {
	const radius = Math.exp(a)
	return [radius * Math.cos(b), radius * Math.sin(b)]
}

/** Evaluate a simplified expression as a pair of real and imaginary components. */
function complexValue(node) {
	if (node.op === 'integer') return [Number(node.value), 0]
	if (node === pi) return [Math.PI, 0]
	if (node === imaginaryUnit) return [0, 1]
	const turns = quarterTurns(node)
	if (turns !== undefined) return [0, Number(turns) * Math.PI / 2]
	if (node.arg) {
		const [a, b] = complexValue(node.arg)
		if (node.op === 'neg') return [-a, -b]
		if (node.op === 'exp') return complexExp(a, b)
		return [Math.log(Math.hypot(a, b)), Math.atan2(b || 0, a)]
	}
	if (node.op === 'quotient' && node.left.value === 1n && node.right.op === 'exp') {
		const [a, b] = complexValue(node.right.arg)
		return complexExp(-a, -b)
	}
	const [a, b] = complexValue(node.left)
	const [c, d] = complexValue(node.right)
	if (node.op === 'sum') return [a + c, b + d]
	if (node.op === 'diff') return [a - c, b - d]
	if (node.op === 'product') return [a * c - b * d, a * d + b * c]
	const scale = Math.max(Math.abs(c), Math.abs(d))
	const x = c / scale
	const y = d / scale
	const denominator = x * x + y * y
	return [((a / scale) * x + (b / scale) * y) / denominator,
		((b / scale) * x - (a / scale) * y) / denominator]
}

/** Identify expressions whose remaining symbolic terms include imaginary values. */
function hasImaginaryTerm(node) {
	if (node === imaginaryUnit || node === imaginaryPi || node.op === 'angle') return true
	if (node.arg) return hasImaginaryTerm(node.arg)
	return Boolean(node.left && (hasImaginaryTerm(node.left) || hasImaginaryTerm(node.right)))
}

/** Approximate Euler's number and principal logarithms of nonzero integers. */
function decimalApproximation(node) {
	if (isEulerNumber(node)) return Number(Math.E.toPrecision(12)).toString()
	if (node.op === 'ln' && node.arg.value > 0n) return Number(logInteger(node.arg.value).toPrecision(12)).toString()
	if (node === imaginaryPi) return Number(Math.PI.toPrecision(12)) + 'i'
	if (node.op === 'sum' && node.right === imaginaryPi && node.left.op === 'ln' && node.left.arg.value > 0n) {
		return decimalApproximation(node.left) + ' + ' + decimalApproximation(imaginaryPi)
	}
	if (hasImaginaryTerm(node)) {
		const [realPart, imaginaryPart] = complexValue(node)
		if (Number.isFinite(realPart) && imaginaryPart === 0) return Number(realPart.toPrecision(12)).toString()
	}
}

/** Parse the expression and optionally append a series approximation for integer logs. */
export function evaluate(expression, showDecimal = false) {
	const tokens = expression.replaceAll('−', '-').replaceAll('×', '*').match(/[0-9]+|exp|ln|\S/g) ?? []
	const state = { tokens, index: 0 }
	const result = difference(state)
	if (state.index !== tokens.length) throw Error('Unexpected input')
	const decimal = showDecimal && decimalApproximation(result)
	return decimal ? format(result) + ' ≈ ' + decimal : format(result)
}
