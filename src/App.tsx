import { useCallback, useEffect, useState } from 'react'
import { StoreProvider, useStore } from './store'
import { ToastProvider, FilePicker, useToast } from './components/ui'
import { ClosetScreen } from './screens/Closet'
import { OutfitsScreen } from './screens/Outfits'
import { InspirationScreen, saveInspirationFiles } from './screens/Inspiration'
import { CalendarScreen } from './screens/Calendar'
import { SettingsScreen } from './screens/Settings'
import { AddItemsSheet } from './screens/AddItems'
import { OutfitBuilderSheet } from './screens/OutfitBuilder'

type Tab = 'closet' | 'outfits' | 'inspiration' | 'calendar' | 'settings'

const TABS: { id: Tab; label: string; icon: string; title: string; sub: string }[] = [
  { id: 'closet', label: 'Closet', icon: '🧺', title: 'My closet', sub: 'Everything you own' },
  { id: 'outfits', label: 'Outfits', icon: '✨', title: 'Outfits', sub: 'Looks you can wear' },
  {
    id: 'inspiration',
    label: 'Inspo',
    icon: '📌',
    title: 'Inspiration',
    sub: 'Looks you want to try',
  },
  { id: 'calendar', label: 'Calendar', icon: '📅', title: 'Wear log', sub: 'What you wore, when' },
  { id: 'settings', label: 'Settings', icon: '⚙️', title: 'Settings', sub: 'Backup and setup' },
]

function useTheme() {
  const { settings } = useStore()
  useEffect(() => {
    const root = document.documentElement
    const apply = () => {
      const dark =
        settings.theme === 'dark' ||
        (settings.theme === 'system' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches)
      root.setAttribute('data-theme', dark ? 'dark' : 'light')
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', dark ? '#1a1512' : '#fbf6ef')
    }
    apply()
    if (settings.theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [settings.theme])
}

function Shell() {
  const { ready, items, saveInspiration } = useStore()
  const toast = useToast()
  useTheme()

  const [tab, setTab] = useState<Tab>('closet')
  const [pendingFiles, setPendingFiles] = useState<File[] | null>(null)
  const [builderOpen, setBuilderOpen] = useState(false)
  const [savingInspo, setSavingInspo] = useState(false)

  const addInspiration = useCallback(
    async (files: File[]) => {
      setSavingInspo(true)
      try {
        const n = await saveInspirationFiles(files, saveInspiration)
        toast(n === 1 ? 'Added — tap it to add details' : `${n} looks added`)
      } catch (err) {
        toast(`Could not add: ${(err as Error).message}`, { error: true })
      } finally {
        setSavingInspo(false)
      }
    },
    [saveInspiration, toast],
  )

  if (!ready)
    return (
      <div className="center-page">
        <div className="spinner" />
        <p className="muted">Opening your closet…</p>
      </div>
    )

  const meta = TABS.find((t) => t.id === tab)!

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>{meta.title}</h1>
          <div className="sub">{meta.sub}</div>
        </div>
        <div className="topbar-actions">
          {tab === 'closet' ? (
            <FilePicker multiple onFiles={setPendingFiles} className="icon-btn">
              ＋
            </FilePicker>
          ) : null}
        </div>
      </header>

      {tab === 'closet' ? <ClosetScreen onAddFiles={setPendingFiles} /> : null}
      {tab === 'outfits' ? <OutfitsScreen /> : null}
      {tab === 'inspiration' ? (
        <InspirationScreen onAddFiles={(f) => void addInspiration(f)} />
      ) : null}
      {tab === 'calendar' ? <CalendarScreen /> : null}
      {tab === 'settings' ? <SettingsScreen /> : null}

      {tab === 'closet' ? (
        <FilePicker multiple onFiles={setPendingFiles} className="fab">
          <span aria-hidden>＋</span> Add pieces
        </FilePicker>
      ) : null}
      {tab === 'outfits' && items.length ? (
        <button className="fab" onClick={() => setBuilderOpen(true)}>
          <span aria-hidden>＋</span> Build outfit
        </button>
      ) : null}
      {tab === 'inspiration' ? (
        <FilePicker multiple onFiles={(f) => void addInspiration(f)} className="fab">
          <span aria-hidden>＋</span> Add look
        </FilePicker>
      ) : null}

      <nav className="navbar">
        <div className="navbar-inner">
          {TABS.map((t) => (
            <button
              key={t.id}
              className="nav-btn"
              aria-current={tab === t.id ? 'page' : undefined}
              onClick={() => setTab(t.id)}
            >
              <span className="icon" aria-hidden>
                {t.icon}
              </span>
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      {pendingFiles?.length ? (
        <AddItemsSheet files={pendingFiles} onClose={() => setPendingFiles(null)} />
      ) : null}
      {builderOpen ? <OutfitBuilderSheet onClose={() => setBuilderOpen(false)} /> : null}
      {savingInspo ? (
        <>
          <div className="scrim" />
          <div className="sheet" style={{ padding: 24 }}>
            <div className="row">
              <div className="spinner" />
              <strong>Saving your inspiration…</strong>
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}

export default function App() {
  return (
    <StoreProvider>
      <ToastProvider>
        <Shell />
      </ToastProvider>
    </StoreProvider>
  )
}
