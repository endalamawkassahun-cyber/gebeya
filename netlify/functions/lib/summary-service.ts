import nodemailer from 'nodemailer'

export interface MessageItem {
  id: string
  formName: string
  createdAt: string
  name: string
  email: string
  phone?: string
  topic?: string
  message: string
  subject?: string
}

export interface SummaryResult {
  success: boolean
  messageCount: number
  emailSent: boolean
  recipient: string
  provider: string
  summaryText: string
  summaryHtml: string
  error?: string
}

function getEnv(key: string): string | undefined {
  if (typeof Netlify !== 'undefined' && Netlify?.env?.get) {
    return Netlify.env.get(key)
  }
  return process.env[key]
}

export async function fetchRecentSubmissions(siteId?: string, apiToken?: string, hoursBack: number = 24): Promise<MessageItem[]> {
  const token = apiToken || getEnv('NETLIFY_AUTH_TOKEN') || getEnv('NETLIFY_API_TOKEN')
  const targetSiteId = siteId || getEnv('SITE_ID') || getEnv('NETLIFY_SITE_ID') || '1ea8f0fa-d29a-44ed-9abc-47f5de08d508'

  if (!token) {
    console.warn('[SummaryService] No NETLIFY_AUTH_TOKEN or NETLIFY_API_TOKEN found in environment.')
    return []
  }

  try {
    const cutoff = new Date(Date.now() - hoursBack * 60 * 60 * 1000)
    const response = await fetch(`https://api.netlify.com/api/v1/sites/${targetSiteId}/submissions`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      console.error(`[SummaryService] Failed to fetch submissions: ${response.status} ${response.statusText}`)
      return []
    }

    const submissions: any[] = await response.json()
    const recent = submissions.filter(s => {
      const created = new Date(s.created_at)
      return created >= cutoff
    })

    return recent.map(s => {
      const data = s.data || {}
      return {
        id: s.id,
        formName: s.form_name || 'contact',
        createdAt: s.created_at,
        name: data.name || data.fullName || 'Anonymous Visitor',
        email: data.email || 'No email provided',
        phone: data.phone || data.tel || '',
        topic: data.topic || data.subject || 'General Inquiry',
        message: data.message || data.body || '(Empty message)',
        subject: data.subject || '',
      }
    })
  } catch (err) {
    console.error('[SummaryService] Error fetching submissions:', err)
    return []
  }
}

export function buildSummaryContent(messages: MessageItem[], dateStr: string) {
  const count = messages.length
  const siteUrl = getEnv('URL') || 'https://gebeya.casa'

  // Plain Text Version
  let text = `====================================================\n`
  text += `GEBEYA MARKETPLACE — MORNING MESSAGE SUMMARY\n`
  text += `Date: ${dateStr}\n`
  text += `Total New Messages (Past 24 Hours): ${count}\n`
  text += `====================================================\n\n`

  if (count === 0) {
    text += `No new customer or seller messages were received in the past 24 hours.\n`
    text += `Site URL: ${siteUrl}\n`
  } else {
    messages.forEach((m, idx) => {
      text += `[#${idx + 1}] From: ${m.name} <${m.email}>\n`
      if (m.phone) text += `    Phone: ${m.phone}\n`
      text += `    Topic/Type: ${m.topic}\n`
      text += `    Received: ${new Date(m.createdAt).toLocaleString('en-US', { timeZone: 'Africa/Addis_Ababa' })} (EAT)\n`
      text += `    Message:\n    ${m.message.replace(/\n/g, '\n    ')}\n`
      text += `----------------------------------------------------\n`
    })
  }

  text += `\nView all form submissions in your Netlify dashboard:\n`
  text += `https://app.netlify.com/projects/fastidious-dasik-37acbc/forms\n`

  // HTML Version
  const itemsHtml = count === 0
    ? `<div style="padding: 24px; text-align: center; color: #6b7280; font-size: 15px; background: #f9fafb; border-radius: 8px;">
         No new messages were received in the past 24 hours. Your marketplace is running smoothly!
       </div>`
    : messages.map((m, idx) => `
      <div style="background: #ffffff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 20px; margin-bottom: 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; border-bottom: 1px solid #f3f4f6; padding-bottom: 10px;">
          <div>
            <strong style="font-size: 16px; color: #111827;">#${idx + 1} — ${escapeHtml(m.name)}</strong>
            <div style="font-size: 13px; color: #6b7280; margin-top: 2px;">
              <a href="mailto:${escapeHtml(m.email)}" style="color: #008a2e; text-decoration: none;">${escapeHtml(m.email)}</a>
              ${m.phone ? ` • <a href="tel:${escapeHtml(m.phone)}" style="color: #374151; text-decoration: none;">${escapeHtml(m.phone)}</a>` : ''}
            </div>
          </div>
          <span style="background: #e8f5e9; color: #008a2e; font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 999px; text-transform: uppercase;">
            ${escapeHtml(m.topic || m.formName)}
          </span>
        </div>
        <div style="font-size: 14px; color: #374151; line-height: 1.6; white-space: pre-wrap; background: #f9fafb; padding: 12px 14px; border-radius: 8px; border-left: 3px solid #00b53f;">${escapeHtml(m.message)}</div>
        <div style="font-size: 12px; color: #9ca3af; margin-top: 10px; text-align: right;">
          Received: ${new Date(m.createdAt).toLocaleString('en-US', { timeZone: 'Africa/Addis_Ababa' })} EAT
        </div>
      </div>
    `).join('')

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8" />
      <title>Gebeya Morning Message Summary</title>
    </head>
    <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f4f6f8; margin: 0; padding: 24px; color: #1f2937;">
      <div style="max-width: 640px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.06); border: 1px solid #e5e7eb;">
        <!-- Header -->
        <div style="background: #00b53f; color: #ffffff; padding: 24px 28px;">
          <div style="display: flex; align-items: center; gap: 10px; font-size: 22px; font-weight: 700;">
            <span style="background: #ffffff; color: #00b53f; padding: 2px 10px; border-radius: 6px; font-size: 18px; font-weight: 800;">G</span>
            Gebeya Marketplace
          </div>
          <h1 style="font-size: 18px; font-weight: 600; margin: 12px 0 4px 0;">Daily Messages & Inquiries Summary</h1>
          <p style="margin: 0; font-size: 13px; opacity: 0.9;">${dateStr} • 24-Hour Digest</p>
        </div>

        <!-- Metric Banner -->
        <div style="background: #f0fdf4; border-bottom: 1px solid #dcfce7; padding: 16px 28px; display: flex; align-items: center; justify-content: space-between;">
          <div>
            <span style="font-size: 13px; color: #166534; font-weight: 600; text-transform: uppercase;">New Messages</span>
            <div style="font-size: 28px; font-weight: 700; color: #15803d;">${count}</div>
          </div>
          <a href="https://app.netlify.com/projects/fastidious-dasik-37acbc/forms" style="display: inline-block; background: #00b53f; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 600; padding: 8px 16px; border-radius: 6px;">
            Open Forms Dashboard →
          </a>
        </div>

        <!-- Content -->
        <div style="padding: 24px 28px;">
          ${itemsHtml}
        </div>

        <!-- Footer -->
        <div style="background: #f9fafb; border-top: 1px solid #e5e7eb; padding: 18px 28px; text-align: center; font-size: 12px; color: #6b7280;">
          <p style="margin: 0 0 6px 0;">This automated summary was generated by the Gebeya morning digest scheduler.</p>
          <p style="margin: 0;">Marketplace: <a href="${siteUrl}" style="color: #008a2e; text-decoration: none;">${siteUrl}</a></p>
        </div>
      </div>
    </body>
    </html>
  `

  return { text, html }
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

export async function sendDailySummary(customHours: number = 24): Promise<SummaryResult> {
  const recipient =
    getEnv('SUMMARY_EMAIL_TO') ||
    getEnv('NOTIFICATION_EMAIL') ||
    'gebeya12@gmail.com'

  const fromAddress =
    getEnv('SUMMARY_EMAIL_FROM') ||
    'Gebeya Marketplace <support@gebeya.casa>'

  const now = new Date()
  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Africa/Addis_Ababa',
  })

  // 1. Fetch recent messages
  const messages = await fetchRecentSubmissions(undefined, undefined, customHours)
  console.log(`[DailySummary] Found ${messages.length} messages in the last ${customHours} hours.`)

  // 2. Build email content
  const { text, html } = buildSummaryContent(messages, dateStr)
  const subject = `[Gebeya Summary] ${messages.length} new message${messages.length === 1 ? '' : 's'} — ${dateStr}`

  // 3. Attempt delivery via configured provider
  // Option A: SMTP
  const smtpHost = getEnv('SMTP_HOST')
  const smtpPort = Number(getEnv('SMTP_PORT')) || 587
  const smtpUser = getEnv('SMTP_USER')
  const smtpPass = getEnv('SMTP_PASS')
  const smtpUrl = getEnv('SMTP_URL')

  if (smtpHost || smtpUrl) {
    try {
      const transporter = smtpUrl
        ? nodemailer.createTransport(smtpUrl)
        : nodemailer.createTransport({
            host: smtpHost,
            port: smtpPort,
            secure: smtpPort === 465,
            auth: smtpUser ? { user: smtpUser, pass: smtpPass } : undefined,
          })

      await transporter.sendMail({
        from: fromAddress,
        to: recipient,
        subject,
        text,
        html,
      })

      console.log(`[DailySummary] Sent morning digest via SMTP to ${recipient}`)
      return {
        success: true,
        messageCount: messages.length,
        emailSent: true,
        recipient,
        provider: 'SMTP',
        summaryText: text,
        summaryHtml: html,
      }
    } catch (smtpErr: any) {
      console.error('[DailySummary] SMTP delivery failed:', smtpErr)
      return {
        success: false,
        messageCount: messages.length,
        emailSent: false,
        recipient,
        provider: 'SMTP (failed)',
        summaryText: text,
        summaryHtml: html,
        error: smtpErr.message,
      }
    }
  }

  // Option B: Resend API
  const resendApiKey = getEnv('RESEND_API_KEY')
  if (resendApiKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: recipient,
          subject,
          text,
          html,
        }),
      })

      if (res.ok) {
        console.log(`[DailySummary] Sent morning digest via Resend to ${recipient}`)
        return {
          success: true,
          messageCount: messages.length,
          emailSent: true,
          recipient,
          provider: 'Resend',
          summaryText: text,
          summaryHtml: html,
        }
      } else {
        const errText = await res.text()
        console.error('[DailySummary] Resend API error:', errText)
      }
    } catch (resendErr: any) {
      console.error('[DailySummary] Resend delivery failed:', resendErr)
    }
  }

  // Option C: Notification Webhook
  const webhookUrl = getEnv('NOTIFICATION_WEBHOOK_URL')
  if (webhookUrl) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient,
          subject,
          messageCount: messages.length,
          date: dateStr,
          text,
          html,
          messages,
        }),
      })
      if (res.ok) {
        console.log(`[DailySummary] Sent morning digest via webhook to ${webhookUrl}`)
        return {
          success: true,
          messageCount: messages.length,
          emailSent: true,
          recipient,
          provider: 'Webhook',
          summaryText: text,
          summaryHtml: html,
        }
      }
    } catch (whErr) {
      console.error('[DailySummary] Webhook delivery failed:', whErr)
    }
  }

  // Default fallback: Logged cleanly to Netlify Function execution logs
  console.log(`[DailySummary] Email credentials not yet configured. Summary prepared for ${recipient}:`)
  console.log(text)

  return {
    success: true,
    messageCount: messages.length,
    emailSent: false,
    recipient,
    provider: 'Console Log (configure SMTP_HOST or RESEND_API_KEY to deliver live emails)',
    summaryText: text,
    summaryHtml: html,
  }
}
