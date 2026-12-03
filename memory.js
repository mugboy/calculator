/** Substitute grouped snapshots so each variable acts as a single operand. */
export function expandVariables(expression, history) {
	const parts = []
	let end = 0
	for (const match of expression.matchAll(/V[0-9]+/g)) {
		const entry = history[Number(match[0].slice(1)) - 1]
		if (!entry || entry.name !== match[0]) throw Error('Unknown variable ' + match[0])
		parts.push(expression.slice(end, match.index), '(' + entry.expanded + ')')
		end = match.index + match[0].length
	}
	return parts.join('') + expression.slice(end)
}

/** Restore variable history when browser storage is available. */
export function loadMemory() {
	try {
		const entries = JSON.parse(localStorage.getItem('calculator.variables') ?? '[]')
		return Array.isArray(entries) && entries.every(validEntry) ? entries : []
	} catch {
		return []
	}
}

function validEntry(entry, index) {
	return entry?.name === 'V' + (index + 1) && typeof entry.source === 'string' && typeof entry.expanded === 'string'
}
