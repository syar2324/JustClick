/**
 * fix-agents.js
 * Fixes two bugs in all upgraded agents:
 * 1. `this.llm || this.model` → `this.getLanguageModel()`
 * 2. catch blocks calling `super.process()` → graceful error emit
 */
import { readFileSync, writeFileSync, readdirSync } from 'fs';
import { join } from 'path';

const base = decodeURIComponent(
  new URL('./backend/src/agents/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')
);

const agentFiles = readdirSync(base).filter(f => f.endsWith('Agent.js') && f !== 'BaseAgent.js');

let fixed = 0;
for (const fname of agentFiles) {
  const fpath = join(base, fname);
  let src = readFileSync(fpath, 'utf8');
  let changed = false;

  // Fix 1: Replace `this.llm || this.model` with `this.getLanguageModel()`
  if (src.includes('this.llm || this.model')) {
    src = src.replaceAll('this.llm || this.model', 'this.getLanguageModel()');
    changed = true;
  }

  // Fix 2: Replace bad super.process() catch fallback with graceful emit
  const badFallback = `    } catch (e) {
      return super.process(message, context);
    }`;

  const goodFallback = `    } catch (e) {
      console.error('[' + this.id + '] process error:', e.message);
      const errMsg = 'Sorry, I ran into an issue. Please make sure Ollama is running and try again.';
      this.stream.emitToken(context.sessionId, this.id, errMsg);
      this.stream.emitDone(context.sessionId, this.id);
      return errMsg;
    }`;

  if (src.includes(badFallback)) {
    src = src.replaceAll(badFallback, goodFallback);
    changed = true;
  }

  if (changed) {
    writeFileSync(fpath, src, 'utf8');
    console.log('Fixed:', fname);
    fixed++;
  } else {
    console.log('Skip:', fname, '(no changes needed)');
  }
}

console.log(`\nDone. Fixed ${fixed} agent files.`);
