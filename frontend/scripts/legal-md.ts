/** Regenerates PRIVACY.md and TERMS.md from src/data/legal.ts: `node scripts/legal-md.ts` */
import { writeFileSync } from 'node:fs'
import { PRIVACY, TERMS, toMarkdown } from '../src/data/legal.ts'

writeFileSync('../docs/PRIVACY.md', toMarkdown(PRIVACY))
writeFileSync('../docs/TERMS.md', toMarkdown(TERMS))
console.log('Wrote docs/PRIVACY.md and docs/TERMS.md')
