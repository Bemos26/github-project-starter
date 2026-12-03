import React from 'react'
import { Body, Container, Head, Heading, Hr, Html, Img, Preview, Section, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'

interface Ticket { ticketCode: string; tier: string; qrUrl: string }
interface Props {
  buyerName?: string
  eventTitle?: string
  eventWhen?: string
  venue?: string
  totalKes?: number
  tickets?: Ticket[]
}

const TicketEmail = ({ buyerName, eventTitle = 'our concert', eventWhen, venue, totalKes, tickets = [] }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Your tickets for {eventTitle}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={brand}>KIAMBU PHILHARMONIC ORCHESTRA</Text>
        <Heading style={h1}>Your tickets are confirmed</Heading>
        <Text style={text}>{buyerName ? `Dear ${buyerName},` : 'Hello,'} thank you for your purchase. Show the QR code below at the entrance.</Text>
        <Text style={text}><strong>{eventTitle}</strong>{eventWhen ? <><br />{eventWhen}</> : null}{venue ? <><br />{venue}</> : null}</Text>
        {typeof totalKes === 'number' && <Text style={muted}>Total paid: KES {totalKes.toLocaleString('en-KE')}</Text>}
        {tickets.map((t) => (
          <Section key={t.ticketCode} style={card}>
            <Img src={t.qrUrl} width="200" height="200" alt={`QR code for ${t.ticketCode}`} style={{ margin: '0 auto' }} />
            <Text style={code}>{t.ticketCode}</Text>
            <Text style={tierStyle}>{t.tier}</Text>
          </Section>
        ))}
        <Hr style={{ borderColor: '#e5ddd0' }} />
        <Text style={muted}>Each QR code admits one person and can be scanned once.</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: TicketEmail,
  subject: (d: Record<string, any>) => `Your tickets for ${d['eventTitle'] ?? 'the concert'}`,
  displayName: 'Ticket confirmation',
  previewData: {
    buyerName: 'Jane Wanjiku',
    eventTitle: 'Christmas Carols',
    eventWhen: 'Saturday evening',
    venue: 'Kiambu',
    totalKes: 2300,
    tickets: [{ ticketCode: 'KPO-ABC234', tier: 'Regular', qrUrl: 'https://kiambuphilharmonic.co.ke/api/public/qr/' + '0'.repeat(48) + '.png' }],
  },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Georgia, serif' }
const container = { padding: '28px 24px', maxWidth: '560px' }
const brand = { color: '#b08d3c', fontSize: '12px', letterSpacing: '2px', margin: 0 }
const h1 = { color: '#4a0e17', fontSize: '28px', margin: '12px 0 16px' }
const text = { color: '#2b2b2b', fontSize: '15px', lineHeight: '24px', fontFamily: 'Arial, sans-serif' }
const muted = { color: '#6b6b6b', fontSize: '13px', fontFamily: 'Arial, sans-serif' }
const card = { border: '1px solid #e5ddd0', borderRadius: '8px', padding: '20px', margin: '16px 0', textAlign: 'center' as const }
const code = { color: '#4a0e17', fontSize: '20px', fontWeight: 'bold', letterSpacing: '1px', margin: '12px 0 0', fontFamily: 'Arial, sans-serif' }
const tierStyle = { color: '#b08d3c', fontSize: '14px', margin: '4px 0 0', fontFamily: 'Arial, sans-serif' }
