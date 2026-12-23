/**
 * The home newsletter form posts to Formspree with fetch instead of
 * @formspree/react (which pulled Stripe onto the home page).
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { submitFormspree, FORMSPREE_ENDPOINT } from '../lib/formspree'

const jsonRes = (status, body) => ({ ok: status < 300, status, json: async () => body })

describe('submitFormspree', () => {
  it('POSTs JSON to the form endpoint and reports success', async () => {
    const fetchImpl = vi.fn(async () => jsonRes(200, { ok: true }))
    expect(await submitFormspree('abc', { email: 'a@b.co' }, fetchImpl)).toEqual({ ok: true })
    const [url, init] = fetchImpl.mock.calls[0]
    expect(url).toBe(`${FORMSPREE_ENDPOINT}abc`)
    expect(init.method).toBe('POST')
    expect(init.headers.Accept).toBe('application/json')
    expect(JSON.parse(init.body)).toEqual({ email: 'a@b.co' })
  })

  it('returns Formspree field errors', async () => {
    const fetchImpl = async () => jsonRes(422, { errors: [{ field: 'email', message: 'should be an email' }] })
    expect(await submitFormspree('abc', { email: 'x' }, fetchImpl))
      .toEqual({ ok: false, errors: [{ field: 'email', message: 'should be an email' }] })
  })

  it('gives a generic error for non-JSON failures and network errors, never throws', async () => {
    const html = async () => ({ ok: false, status: 500, json: async () => { throw new Error('not json') } })
    expect((await submitFormspree('abc', {}, html)).errors[0].message).toMatch(/something went wrong/i)
    const offline = async () => { throw new TypeError('Failed to fetch') }
    expect((await submitFormspree('abc', {}, offline)).errors[0].message).toMatch(/network error/i)
  })
})

// ── EmailCapture on the home page ────────────────────────────────────────────

vi.mock('../components/ui/VtopiaGlobe', () => ({ default: () => null }))
const { EmailCapture, NEWSLETTER_FORM_ID } = await import('../pages/HomePage')

afterEach(() => vi.unstubAllGlobals())

function submitEmail(value = 'fan@example.com') {
  render(<MemoryRouter><EmailCapture /></MemoryRouter>)
  fireEvent.change(screen.getByPlaceholderText('your@email.com'), { target: { value } })
  fireEvent.click(screen.getByRole('button', { name: /get insider tips/i }))
}

describe('EmailCapture', () => {
  it('shows the success message after Formspree accepts the email', async () => {
    const fetchMock = vi.fn(async () => jsonRes(200, { ok: true }))
    vi.stubGlobal('fetch', fetchMock)
    submitEmail()
    expect(await screen.findByText(/you're on the list/i)).toBeInTheDocument()
    expect(fetchMock.mock.calls[0][0]).toBe(`${FORMSPREE_ENDPOINT}${NEWSLETTER_FORM_ID}`)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ email: 'fan@example.com' })
  })

  it('shows the error and keeps the form when Formspree rejects it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonRes(422, { errors: [{ field: 'email', message: 'should be an email' }] })))
    submitEmail()
    expect(await screen.findByRole('alert')).toHaveTextContent('should be an email')
    expect(screen.getByRole('button', { name: /get insider tips/i })).toBeEnabled()
  })
})
