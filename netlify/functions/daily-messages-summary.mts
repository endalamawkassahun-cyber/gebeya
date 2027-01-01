import type { Config } from '@netlify/functions'
import { sendDailySummary } from './lib/summary-service.ts'

export default async (req: Request) => {
  let nextRun: string | undefined
  try {
    const body = await req.json()
    nextRun = body.next_run
  } catch {
    // Not all invocations pass a JSON body
  }

  console.log(`[ScheduledFunction] Triggering morning messages summary. Next run: ${nextRun || 'N/A'}`)
  const result = await sendDailySummary(24)
  console.log(
    `[ScheduledFunction] Completed morning summary. Messages: ${result.messageCount}, EmailSent: ${result.emailSent}, Provider: ${result.provider}`
  )
}

export const config: Config = {
  schedule: '0 6 * * *', // Runs every morning at 06:00 UTC (09:00 EAT)
}
