import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { App as NativeApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import { useTheme } from '../contexts/ThemeContext'

/**
 * Native Android shell integration: hardware back button and system status bar.
 * On the web every branch is a no-op.
 */
export function NativeBridge() {
  const location = useLocation()
  const navigate = useNavigate()
  const { resolved } = useTheme()
  const pathRef = useRef(location.pathname)

  pathRef.current = location.pathname

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return

    let disposed = false
    let removeListener: (() => void) | undefined

    void NativeApp.addListener('backButton', ({ canGoBack }) => {
      // Close an open modal before leaving the screen.
      if (document.querySelector('[role="dialog"]')) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
        return
      }
      const path = pathRef.current
      if (path === '/dashboard' || path === '/login' || path === '/register') {
        void NativeApp.exitApp()
        return
      }
      if (canGoBack) {
        navigate(-1)
        return
      }
      navigate('/dashboard')
    }).then((handle) => {
      if (disposed) void handle.remove()
      else removeListener = () => void handle.remove()
    })

    return () => {
      disposed = true
      removeListener?.()
    }
  }, [navigate])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return

    const dark = resolved === 'dark'
    void StatusBar.setStyle({ style: dark ? Style.Light : Style.Dark }).catch(() => {})
    void StatusBar.setBackgroundColor({ color: dark ? '#080D19' : '#F5F7FA' }).catch(() => {})
    void StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {})
  }, [resolved])

  return null
}
