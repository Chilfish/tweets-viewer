#!/usr/bin/env bun
/**
 * 反复执行时间线抓取，直到归档拉完或被限流。
 *
 *   bun apps/scripts/fetch.ts
 *   bun apps/scripts/fetch.ts --max-tasks 200 --timeout-ms 30000
 *
 * 目标脚本的退出码即契约：0 成功（有下一页）、104 没有更多数据、129 被限流。
 * 其它非 0 视为临时失败，按 `--max-retries` 重试；单次尝试超过 `--timeout-ms`
 * 就杀掉重来。没有更多数据是正常收尾，限流与重试耗尽才以非 0 退出。
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

/** `fetchTimeline` 的退出码契约。 */
const EXIT_NO_DATA = 104
const EXIT_RATE_LIMIT = 129

const USAGE = `用法：bun apps/scripts/fetch.ts [选项]

    --max-tasks <n>     最多执行多少轮抓取（默认 100）
    --script <path>     目标脚本，相对 apps/scripts（默认 src/fetchTimeline.ts）
    --max-retries <n>   单轮失败重试次数（默认 3）
    --timeout-ms <n>    单次尝试的超时毫秒数（默认 20000）
    -h, --help          显示帮助
`

interface RunResult {
  exitCode: number | null
  timedOut: boolean
  error?: string
}

function parseInteger(name: string, raw: string, min: number): number {
  const value = Number(raw)
  if (!Number.isInteger(value) || value < min) {
    console.error(`参数 --${name} 需要 ≥ ${min} 的整数，收到：${raw}`)
    process.exit(2)
  }
  return value
}

function runOnce(scriptPath: string, timeoutMs: number): Promise<RunResult> {
  return new Promise((done) => {
    let settled = false
    let timedOut = false

    const child = spawn('bun', [scriptPath], { stdio: 'inherit' })

    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGKILL')
      finish({ exitCode: null, timedOut: true })
    }, timeoutMs)

    function finish(result: RunResult): void {
      if (settled)
        return
      settled = true
      clearTimeout(timer)
      done(result)
    }

    child.on('error', error => finish({ exitCode: null, timedOut: false, error: error.message }))
    child.on('close', (code) => {
      finish({ exitCode: code, timedOut })
    })
  })
}

const sleep = (ms: number) => new Promise<void>(resolveSleep => setTimeout(resolveSleep, ms))

function readOptions() {
  try {
    return parseArgs({
      options: {
        'max-tasks': { type: 'string', default: '100' },
        'script': { type: 'string', default: 'src/fetchTimeline.ts' },
        'max-retries': { type: 'string', default: '3' },
        'timeout-ms': { type: 'string', default: '20000' },
        'help': { type: 'boolean', short: 'h', default: false },
      },
    }).values
  }
  catch (error) {
    console.error(error instanceof Error
      ? error.message
      : String(error))
    console.error()
    console.error(USAGE)
    process.exit(2)
  }
}

const values = readOptions()

if (values.help) {
  console.log(USAGE)
  process.exit(0)
}

const maxTasks = parseInteger('max-tasks', values['max-tasks'], 1)
const maxRetries = parseInteger('max-retries', values['max-retries'], 1)
const timeoutMs = parseInteger('timeout-ms', values['timeout-ms'], 1)
const scriptPath = resolve(dirname(fileURLToPath(import.meta.url)), values.script)

if (!existsSync(scriptPath)) {
  console.error(`CRITICAL: Target script not found at [${scriptPath}]`)
  process.exit(1)
}

console.log('Configuration Loaded:')
console.log(` - ScriptPath: ${scriptPath}`)
console.log(` - MaxTasks: ${maxTasks}`)

for (let task = 1; task <= maxTasks; task++) {
  let succeeded = false

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    console.log(`[Task ${task}][Attempt ${attempt}] Executing...`)

    const result = await runOnce(scriptPath, timeoutMs)

    if (result.error) {
      console.warn(` -> Result: Exception. ${result.error}`)
    }
    else if (result.timedOut) {
      console.warn(' -> Result: Timeout. Terminating process.')
    }
    else if (result.exitCode === 0) {
      console.log(' -> Result: Success.')
      succeeded = true
      break
    }
    else if (result.exitCode === EXIT_NO_DATA) {
      console.log(' -> Result: No data. Timeline exhausted.')
      process.exit(0)
    }
    else if (result.exitCode === EXIT_RATE_LIMIT) {
      console.error(' -> Result: Fatal Error 429 (Rate Limit Exceeded). Aborting.')
      process.exit(1)
    }
    else {
      console.warn(` -> Result: Non-zero Exit Code (${result.exitCode}).`)
    }

    if (attempt < maxRetries) {
      await sleep(1000)
    }
  }

  if (!succeeded) {
    console.error(`CRITICAL: Task ${task} failed after ${maxRetries} attempts.`)
    process.exit(1)
  }
}
