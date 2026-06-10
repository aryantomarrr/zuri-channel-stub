import express from 'express'
import cors from 'cors'

const app = express()
app.use(cors())
app.use(express.json())

const DELIVERY_RATES = {
  WhatsApp: { delivered: 0.91, read: 0.68, clicked: 0.22, converted: 0.05 },
  Email: { delivered: 0.88, read: 0.35, clicked: 0.09, converted: 0.03 },
  SMS: { delivered: 0.94, read: 0.45, clicked: 0.12, converted: 0.04 },
}

async function fireCallback(url: string, data: object, retries = 3) {
  console.log(`Firing callback to ${url}`, data)
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      console.log(`Callback response: ${res.status}`)
      if (res.ok) return
    } catch (e) {
      console.log(`Callback failed attempt ${i+1}:`, e)
    }
    await new Promise(r => setTimeout(r, 1000 * (i + 1)))
  }
}

function simulateDelivery(
  campaignMemberId: string,
  channel: string,
  crmReceiptUrl: string
) {
  const rates = DELIVERY_RATES[channel as keyof typeof DELIVERY_RATES] || DELIVERY_RATES.WhatsApp

  // Sent immediately
  fireCallback(crmReceiptUrl, { campaignMemberId, eventType: 'sent' })

  const delay = (ms: number) => new Promise(r => setTimeout(r, ms))

  setTimeout(async () => {
    // Delivered
    if (Math.random() < rates.delivered) {
      await fireCallback(crmReceiptUrl, { campaignMemberId, eventType: 'delivered' })
      await delay(Math.random() * 3000 + 2000)

      // Read
      if (Math.random() < rates.read) {
        await fireCallback(crmReceiptUrl, { campaignMemberId, eventType: 'read' })
        await delay(Math.random() * 4000 + 2000)

        // Clicked
        if (Math.random() < rates.clicked) {
          await fireCallback(crmReceiptUrl, { campaignMemberId, eventType: 'clicked' })
          await delay(Math.random() * 5000 + 3000)

          // Converted
          if (Math.random() < rates.converted) {
            await fireCallback(crmReceiptUrl, { campaignMemberId, eventType: 'order_placed' })
          }
        }
      }
    } else {
      await fireCallback(crmReceiptUrl, { campaignMemberId, eventType: 'failed' })
    }
  }, Math.random() * 2000 + 1000)
}

app.post('/send', (req, res) => {
  const { campaignMemberId, channel, crmReceiptUrl } = req.body

  if (!campaignMemberId || !crmReceiptUrl) {
    return res.status(400).json({ error: 'Missing required fields' })
  }

  // Return 202 immediately — fire and forget
  res.status(202).json({ accepted: true, campaignMemberId })

  // Simulate async delivery
  simulateDelivery(campaignMemberId, channel || 'WhatsApp', crmReceiptUrl)
})

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'zuri-channel-stub' })
})

const PORT = process.env.PORT || 4000
app.listen(PORT, () => {
  console.log(`Channel stub running on port ${PORT}`)
})