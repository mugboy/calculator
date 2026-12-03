import React, { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { closingsNeeded, evaluate, insert, integerExpression } from './calculator.js'
import './style.css'
import { expandVariables, loadMemory } from './memory.js'

const keys = ['1', '−', 'exp', 'ln', '(', ')', 'AC', 'DEL', '=']
/** Apply a keypad action to the selection in the expression field. */
function press(field, setExpression, setResult, history, event) {
	const input = field.current
	const key = event.currentTarget.value
	let start = input.selectionStart
	let end = input.selectionEnd
	if (key === '=') {
		try {
			setResult(evaluate(expandVariables(input.value, history), true))
		} catch (error) {
			setResult(error.message)
		}
	} else {
		let replacement = ''
		if (key === 'AC') {
			start = 0
			end = input.value.length
		} else if (key === 'DEL' && start === end) {
			const previous = input.value.slice(0, start).match(/(?:V[0-9]+|exp\(|ln\(|.)$/u)
			start -= previous?.[0].length ?? 0
		} else if (key !== 'DEL') {
			replacement = insert('', key)
		}
		input.setRangeText(replacement, start, end, 'end')
		setExpression(input.value)
		setResult('')
	}
	input.focus({ preventScroll: true })
}

function preventFieldEdit(event) {
	event.preventDefault()
}

/** Paste plain text at the current selection and sync the calculator display. */
function pasteExpression(setExpression, setResult, event) {
	event.preventDefault()
	const text = event.clipboardData.getData('text/plain')
	if (!text) return
	const input = event.currentTarget
	input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end')
	setExpression(input.value)
	setResult('')
}

/** Block native text edits while retaining the field's caret and selection. */
function blockNativeEdits(field) {
	const input = field.current
	input.addEventListener('beforeinput', preventFieldEdit)
	return input.removeEventListener.bind(input, 'beforeinput', preventFieldEdit)
}

const imaginaryUnitExpression = 'exp(exp(ln(ln(-1))-ln(1-(-1))))'

/** Group a converted integer when inserting it into a larger expression. */
function insertInteger(field, setExpression, setResult, event) {
	event.preventDefault()
	const input = field.current
	let text = integerExpression(BigInt(event.currentTarget.elements.integer.value))
	if (input.selectionEnd - input.selectionStart < input.value.length && !/^1+$/.test(text)) {
		text = '(' + text + ')'
	}
	insertOperand(field, setExpression, setResult, text)
}

/** Replace the selection with a cheat-panel operand and return to the keypad. */
function insertOperand(field, setExpression, setResult, text) {
	const input = field.current
	input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end')
	setExpression(input.value)
	setResult('')
	input.focus({ preventScroll: true })
}

/** Keep the current session usable even if browser storage is unavailable. */
function updateMemory(setHistory, entries) {
	setHistory(entries)
	try {
		localStorage.setItem('calculator.variables', JSON.stringify(entries))
	} catch {
		// Browser storage may be disabled or full.
	}
}

/** Save a valid expression and freeze the values of any variables it references. */
function saveVariable(expression, history, setHistory, setResult) {
	try {
		const expanded = expandVariables(expression, history)
		evaluate(expanded)
		const name = 'V' + (history.length + 1)
		updateMemory(setHistory, [...history, { name, source: expression, expanded }])
	} catch (error) {
		setResult(error.message)
	}
}

/** Expand every reference in the editor before optionally clearing its definitions. */
function expandEditor(field, history, setExpression, setResult, setHistory, clear) {
	try {
		const text = expandVariables(field.current.value, history)
		setExpression(text)
		setResult('')
	} catch (error) {
		setResult(error.message)
	}
	if (clear) updateMemory(setHistory, [])
}

/** Show each saved definition with a reusable insertion button. */
function renderVariable(insertVariable, entry) {
	return (
		<li key={entry.name}>
			<code>{entry.name} = {entry.source}</code>
			<button type="button" onClick={insertVariable.bind(null, entry.name)}>Insert {entry.name}</button>
		</li>
	)
}

/** Render the named functions, calculation display, and nine-key keypad. */
function Calculator() {
	const field = useRef(null)
	React.useEffect(blockNativeEdits.bind(null, field), [])
	const [expression, setExpression] = useState('')
	const [result, setResult] = useState('')
	const [history, setHistory] = useState(loadMemory)
	const onKey = press.bind(null, field, setExpression, setResult, history)
	const insertVariable = insertOperand.bind(null, field, setExpression, setResult)
	const expand = expandEditor.bind(null, field, history, setExpression, setResult, setHistory)
	return (
		<>
			<h1>Complex calculator</h1>
			<section aria-label="Calculator">
				<div className="screen count-screen">
					<label htmlFor="closing-count">Closing parentheses needed</label>
					<output id="closing-count">{closingsNeeded(expression)}</output>
				</div>
				<div className="screen">
					<textarea ref={field} className="expression" aria-label="Expression" rows={1} wrap="soft" placeholder="0" inputMode="none" autoComplete="off" spellCheck={false} value={expression} onPaste={pasteExpression.bind(null, setExpression, setResult)} onChange={preventFieldEdit} />
					<output aria-label="Result">{result}</output>
				</div>
				<div className="keys">
					{keys.map(renderKey.bind(null, onKey))}
				</div>
			</section>
			<aside className="integer-panel">
				<form onSubmit={insertInteger.bind(null, field, setExpression, setResult)}>
					<label htmlFor="cheat-integer">Integer cheat panel</label>
					<input id="cheat-integer" name="integer" type="text" required pattern="[+\-]?[0-9]+" placeholder="e.g. 8" />
					<button type="submit">Insert integer</button>
					<button type="button" onClick={insertOperand.bind(null, field, setExpression, setResult, imaginaryUnitExpression)}>Insert i</button>
				</form>
				<h2>Variable memory</h2>
				<button type="button" disabled={!expression.trim()} onClick={saveVariable.bind(null, expression, history, setHistory, setResult)}>Save as V{history.length + 1}</button>
				<ol aria-label="Variable history">{history.map(renderVariable.bind(null, insertVariable))}</ol>
				<button type="button" disabled={!/V[0-9]+/.test(expression)} onClick={expand.bind(null, false)}>Expand all variables</button>
				<button type="button" disabled={!history.length} onClick={expand.bind(null, true)}>CLEAR MEMORY</button>
			</aside>
			<p>These are the minimum elementary functions needed to create any complex number.</p>
		</>
	)
}

function renderKey(onKey, key) {
	return <button key={key} value={key} onClick={onKey}>{key}</button>
}

/** Explain arithmetic and show how to enter each operation with the nine keys. */
function Guide() {
	return (
		<article className="guide">
			<h1>Guide to basic operations</h1>
			<p>Press <kbd>1</kbd> twice to enter eleven. A minus sign before a number makes it negative. Press <kbd>=</kbd> to evaluate an expression.</p>
			<h2>Addition</h2>
			<p>To add two numbers, subtract the negative of the second. For 11 + 1, enter <code>11-(-1)</code> to get 12.</p>
			<h2>Subtraction</h2>
			<p>Enter the starting number, then minus, then the amount to take away. For 11 − 1, enter <code>11-1</code> to get 10.</p>
			<h2>Multiplication</h2>
			<p>Multiplication scales one number by another. For positive numbers, add their natural logarithms and apply <code>exp</code>. For 11 × 11, enter <code>exp(ln(11)-(-ln(11)))</code> to get 121.</p>
			<h2>Division</h2>
			<p>Division asks how many times the second number fits into the first. For positive numbers, subtract their logarithms and apply <code>exp</code>. For 11 ÷ 11, enter <code>exp(ln(11)-ln(11))</code> to get 1. Division by zero is undefined.</p>
			<h2>Powers with exp and ln</h2>
			<p>For a positive base, raising a to the power b gives exp(b × ln(a)). To square 11, add two copies of its logarithm inside the exponential. Enter <code>exp(ln(11)-(-ln(11)))</code> to get 121.</p>
			<p>For positive factors, taking a logarithm reverses these rules: ln(a × b) = ln(a) + ln(b), and ln(a ÷ b) = ln(a) − ln(b).</p>
			<h2>Grouping with parentheses</h2>
			<p>Work from the innermost group outward. The <kbd>ln</kbd> and <kbd>exp</kbd> keys each open a group automatically. Press <kbd>)</kbd> when its argument is complete. The counter shows how many groups still need closing.</p>
			<h2>Getting irrational numbers</h2>
			<p>An irrational number is a real number that cannot be written as a ratio of two integers. Its decimal digits go on forever without settling into a repeating pattern.</p>
			<p>To get Euler’s number <var>e</var>, enter <code>exp(1)</code> and press <kbd>=</kbd>. The calculator displays <code>e ≈ 2.71828182846</code>.</p>
			<p>To get the natural logarithm of 2, press <kbd>AC</kbd> and enter <code>ln(1-(-1))</code>. Subtracting negative one from one gives 2, so pressing <kbd>=</kbd> displays <code>ln(2)</code>, approximately 0.69315.</p>
			<p>For complex logarithms and Euler’s formula, see the <a href="#imaginary-numbers">Imaginary</a> tab.</p>
		</article>
	)
}

/** Introduce imaginary numbers through examples supported by the keypad. */
function ImaginaryNumbers() {
	return (
		<article className="guide">
			<h1>Imaginary numbers</h1>
			<p>The imaginary unit <var>i</var> satisfies <var>i² = −1</var>. Multiples such as <var>2i</var> and <var>−i</var> lie on the imaginary axis. In <var>0 + 1i</var>, the real part is zero and the imaginary part is one, so we write simply <var>i</var>.</p>
			<h2>Getting complex numbers</h2>
			<p>A complex number has the form <var>a + bi</var>, where <var>a</var> is the real part and <var>i² = −1</var>. You can produce an imaginary part by taking the natural logarithm of a negative number.</p>
			<p>Start with <kbd>AC</kbd>, then press <kbd>ln</kbd>, <kbd>-</kbd>, <kbd>1</kbd>, <kbd>)</kbd>, and <kbd>=</kbd>. The result is <code>iπ</code>, which has real part zero and imaginary part π.</p>
			<p>To get both a real and an imaginary part, press <kbd>AC</kbd> and enter <code>1-ln(-1)</code>. Press <kbd>=</kbd> to see <code>1 − iπ</code>. Its real part is 1 and its imaginary part is −π.</p>
			<p>For the imaginary unit <var>i</var> itself, use the cheat panel’s <strong>Insert i</strong> button or enter <code>{imaginaryUnitExpression}</code>. The inner exponential gives iπ/2. By Euler’s formula, the outer exponential gives cos(π/2) + i sin(π/2) = i.</p>
			<p>To get π, enter <code>exp(ln(ln(-1))-exp(ln(ln(-1))-ln(1-(-1))))</code>. The exponential difference rule turns this into iπ divided by i, giving π.</p>
		</article>
	)
}

function subscribeToPageChange(listener) {
	window.addEventListener('hashchange', listener)
	return unsubscribeFromPageChange.bind(null, listener)
}

function unsubscribeFromPageChange(listener) {
	window.removeEventListener('hashchange', listener)
}

function currentPage() {
	const hash = window.location.hash
	return ['#guide', '#imaginary-numbers'].includes(hash) ? hash : '#calculator'
}

/** Switch between pages while preserving the current calculation. */
function App() {
	const page = React.useSyncExternalStore(subscribeToPageChange, currentPage)
	return (
		<main>
			<nav aria-label="Pages">
				<a href="#calculator" aria-current={page === '#calculator' ? 'page' : undefined}>Calculator</a>
				<a href="#guide" aria-current={page === '#guide' ? 'page' : undefined}>Guide</a>
				<a href="#imaginary-numbers" aria-current={page === '#imaginary-numbers' ? 'page' : undefined}>Imaginary</a>
			</nav>
			<div className="calculator-page" hidden={page !== '#calculator'}>
				<Calculator />
			</div>
			{page === '#guide' && <Guide />}
			{page === '#imaginary-numbers' && <ImaginaryNumbers />}
		</main>
	)
}

createRoot(document.getElementById('root')).render(<App />)

