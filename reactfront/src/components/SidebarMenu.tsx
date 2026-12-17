import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { menuSections } from '../data/menu'
import { t, type Language } from '../i18n'

type SidebarMenuProps = {
  language: Language
  allowedIds?: number[] | null
  isOpen: boolean
  onClose: () => void
}

export function SidebarMenu({ language, allowedIds, isOpen, onClose }: SidebarMenuProps) {
  const location = useLocation()
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  useEffect(() => {
    const currentPath = location.pathname
    const nextExpanded: Record<string, boolean> = {}

    for (const section of menuSections) {
      if (section.items.some((item) => item.path === currentPath)) {
        nextExpanded[section.key] = true
      }
    }

    setExpanded((previous) => ({ ...previous, ...nextExpanded }))
  }, [location.pathname])

  const toggleSection = (key: string) => {
    setExpanded((previous) => ({
      ...previous,
      [key]: !previous[key],
    }))
  }

  return (
    <aside className={`dashboard-sidebar ${isOpen ? 'open' : 'closed'}`} aria-label="Menú lateral">
      {isOpen && (
        <button type="button" className="sidebar-close-button" aria-label="Cerrar menú" onClick={onClose}>
          ×
        </button>
      )}

      {menuSections.map((section) => {
        const isSectionOpen = Boolean(expanded[section.key])

        return (
          <div key={section.key} className="menu-group">
            <button
              type="button"
              className="menu-section-toggle"
              aria-expanded={isSectionOpen}
              aria-controls={`${section.key}-items`}
              onClick={() => toggleSection(section.key)}
            >
              <span>{t(section.titleKey, language)}</span>
              <span className="menu-chevron" aria-hidden="true">
                {isSectionOpen ? '▾' : '▸'}
              </span>
            </button>

            {isSectionOpen && (
              <nav id={`${section.key}-items`} className="menu-items" aria-label={t(section.titleKey, language)}>
                {section.items.map((item) => {
                  const isActive = location.pathname === item.path
                  const hasPermission = !allowedIds || allowedIds.includes(item.permissionId)

                  if (!hasPermission) {
                    return (
                      <span
                        key={item.path}
                        className="menu-link locked"
                        role="link"
                        aria-disabled="true"
                      >
                        <span>{t(item.key, language)}</span>
                        <svg
                          className="menu-lock-icon"
                          viewBox="0 0 16 16"
                          fill="none"
                          aria-hidden="true"
                        >
                          <rect x="3" y="7" width="10" height="7" rx="1.5" />
                          <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
                        </svg>
                      </span>
                    )
                  }

                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      className={`menu-link ${isActive ? 'active' : ''}`}
                    >
                      {t(item.key, language)}
                    </Link>
                  )
                })}
              </nav>
            )}
          </div>
        )
      })}
    </aside>
  )
}
