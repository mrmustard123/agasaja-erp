import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { t, type Language } from '../i18n'
import { useAuth } from '../auth/authContext'

const DATETIME_FORMAT = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/

const formatLocalDateTime = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

type AccountSuggestion = {
  account_id: number
  account_code: string
  name: string
}

type RecentEntry = {
  entry_id: number
  entry_date: string
  account_code: string | null
  account_name: string | null
  details: string | null
  balance: number | string | null
  document_number: string | null
}

export function EntryForm({ language }: { language: Language }) {
  const { apiFetch } = useAuth()
  const [entryDate, setEntryDate] = useState(formatLocalDateTime(new Date()))
  const [accountQuery, setAccountQuery] = useState('')
  const [accountId, setAccountId] = useState<number | null>(null)
  const [accountSuggestions, setAccountSuggestions] = useState<AccountSuggestion[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [isSearching, setIsSearching] = useState(false)
  const [details, setDetails] = useState('')
  const [documentType, setDocumentType] = useState('')
  const [documentNumber, setDocumentNumber] = useState('')
  const [balance, setBalance] = useState('')
  const [recentEntries, setRecentEntries] = useState<RecentEntry[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const fetchRecentEntries = async () => {
    try {
      const response = await apiFetch('/api/journal-entries/recent?limit=20')
      if (!response.ok) return
      const data = await response.json()
      setRecentEntries(Array.isArray(data) ? data : [])
    } catch {
      setRecentEntries([])
    }
  }

  useEffect(() => {
    void fetchRecentEntries()
  }, [])

  const searchAccounts = async (searchValue: string) => {
    const trimmed = searchValue.trim()
    if (trimmed.length < 2) {
      setAccountSuggestions([])
      setShowSuggestions(false)
      return
    }

    setIsSearching(true)
    try {
      const response = await apiFetch(`/api/accounts/search?search=${encodeURIComponent(trimmed)}`)
      if (!response.ok) {
        setAccountSuggestions([])
        setShowSuggestions(false)
        return
      }
      const data = await response.json()
      const options = Array.isArray(data) ? data : []
      setAccountSuggestions(options)
      setShowSuggestions(options.length > 0)
    } catch {
      setAccountSuggestions([])
      setShowSuggestions(false)
    } finally {
      setIsSearching(false)
    }
  }

  const handleAccountChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value
    setAccountQuery(nextValue)
    setAccountId(null)
    setShowSuggestions(true)
    void searchAccounts(nextValue)
  }

  const selectAccount = (account: AccountSuggestion) => {
    setAccountId(account.account_id)
    setAccountQuery(`${account.account_code} - ${account.name}`)
    setAccountSuggestions([])
    setShowSuggestions(false)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (!DATETIME_FORMAT.test(entryDate)) {
      setError(t('entry.form.invalidDateFormat', language))
      return
    }
    if (!accountId) {
      setError(t('entry.form.accountRequired', language))
      return
    }

    setIsSubmitting(true)
    try {
      const response = await apiFetch('/api/journal-entries', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          entry_date: entryDate,
          account_id: accountId,
          details,
          balance: Number(balance),
          document_type: documentType,
          document_number: documentNumber,
        }),
      })

      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data.message || t('entry.form.error', language))
      }

      setSuccess(t('entry.form.success', language))
      setEntryDate(formatLocalDateTime(new Date()))
      setAccountQuery('')
      setAccountId(null)
      setDetails('')
      setDocumentType('')
      setDocumentNumber('')
      setBalance('')
      void fetchRecentEntries()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : t('entry.form.error', language))
    } finally {
      setIsSubmitting(false)
    }
  }

  const formatBalance = (value: number | string | null) => {
    const amount = typeof value === 'number' ? value : Number(value ?? 0)
    return new Intl.NumberFormat(language === 'es' ? 'es-AR' : 'en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Math.abs(Number.isFinite(amount) ? amount : 0))
  }

  return (
    <div className="entry-form-layout">
      <form className="entry-form" onSubmit={handleSubmit}>
        <div className="form-grid">
          <label className="field">
            <span>{t('entry.form.date', language)}</span>
            <input value={entryDate} onChange={(event) => setEntryDate(event.target.value)} placeholder="yyyy-mm-dd HH:mm:ss" required />
          </label>

          <label className="field account-search-field">
            <span>{t('entry.form.account', language)}</span>
            <input
              value={accountQuery}
              onChange={handleAccountChange}
              placeholder={t('entry.form.accountPlaceholder', language)}
              autoComplete="off"
              required
            />
            {showSuggestions && accountSuggestions.length > 0 && (
              <div className="autocomplete-list" role="listbox">
                {accountSuggestions.map((account) => (
                  <button key={account.account_id} type="button" className="autocomplete-item" onClick={() => selectAccount(account)}>
                    <span>{account.account_code} - {account.name}</span>
                  </button>
                ))}
              </div>
            )}
            {isSearching && accountQuery.trim().length >= 2 && (
              <small className="autocomplete-status">{t('entry.form.searching', language)}</small>
            )}
          </label>

          <label className="field">
            <span>{t('entry.form.documentType', language)}</span>
            <input
              name="document_type"
              autoComplete="on"
              value={documentType}
              onChange={(event) => setDocumentType(event.target.value)}
              maxLength={30}
            />
          </label>

          <label className="field">
            <span>{t('entry.form.documentNumber', language)}</span>
            <input value={documentNumber} onChange={(event) => setDocumentNumber(event.target.value)} maxLength={30} />
          </label>

          <label className="field">
            <span>{t('entry.form.balance', language)}</span>
            <input type="number" step="0.00001" value={balance} onChange={(event) => setBalance(event.target.value)} required />
          </label>

          <label className="field full-width">
            <span>{t('entry.form.details', language)}</span>
            <textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={500} />
          </label>
        </div>

        {error && <p className="alert-banner">{error}</p>}
        {success && <p className="status-banner">{success}</p>}

        <div className="form-actions">
          <button type="submit" className="primary-button" disabled={isSubmitting || !accountId || !balance}>
            {isSubmitting ? t('entry.form.saving', language) : t('entry.form.save', language)}
          </button>
        </div>
      </form>

      <section className="recent-entries-panel">
        <h3>{t('entry.recent.title', language)}</h3>
        {recentEntries.length === 0 ? (
          <p className="status-banner">{t('entry.recent.empty', language)}</p>
        ) : (
          <div className="journal-table-wrapper recent-entries-table-wrapper">
            <table className="journal-table recent-entries-table">
              <thead>
                <tr>
                  <th>{t('journalBook.table.date', language)}</th>
                  <th>{t('journalBook.table.accountName', language)}</th>
                  <th>{t('journalBook.table.debit', language)}</th>
                  <th>{t('journalBook.table.credit', language)}</th>
                </tr>
              </thead>
              <tbody>
                {recentEntries.map((entry) => {
                  const amount = typeof entry.balance === 'number' ? entry.balance : Number(entry.balance ?? 0)
                  return (
                    <tr key={entry.entry_id}>
                      <td>{entry.entry_date}</td>
                      <td>{entry.account_name ?? '—'}</td>
                      <td>{amount >= 0 ? formatBalance(amount) : ''}</td>
                      <td>{amount < 0 ? formatBalance(amount) : ''}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
