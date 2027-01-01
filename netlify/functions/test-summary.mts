import type { Config, Context } from '@netlify/functions'
import { sendDailySummary } from './lib/summary-service.ts'

export default async (req: Request, context: Context) => {
  const url = new URL(req.url)
  const format = url.searchParams.get('format')
  const hoursParam = Number(url.searchParams.get('hours')) || 24

  const result = await sendDailySummary(hoursParam)

  if (format === 'html') {
    return new Response(result.summaryHtml, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store, max-age=0',
      },
    })
  }

  if (format === 'text') {
    return new Response(result.summaryText, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store, max-age=0',
      },
    })
  }

  return Response.json(
    {
      status: result.success ? 'ok' : 'error',
      scheduledCron: '0 6 * * * (Every morning at 06:00 UTC / 09:00 EAT)',
      recipient: result.recipient,
      messageCount: result.messageCount,
      emailDelivered: result.emailSent,
      provider: result.provider,
      error: result.error,
      links: {
        previewHtml: '/.netlify/functions/test-summary?format=html',
        previewText: '/.netlify/functions/test-summary?format=text',
      },
    },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  )
}

export const config: Config = {
  path: '/api/summary',
}
