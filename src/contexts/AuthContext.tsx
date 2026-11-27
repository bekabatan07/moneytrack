import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Profile, ProfilePatch } from '../types'
import {
  deleteAccount as backendDeleteAccount,
  getSessionProfile,
  isDemoProfile,
  isSupabaseMode,
  onAuthStateChange,
  resetPassword as backendResetPassword,
  requestPasswordReset as backendRequestPasswordReset,
  setRecoveredPassword,
  signIn as backendSignIn,
  signInDemo as backendSignInDemo,
  signOut as backendSignOut,
  signUp as backendSignUp,
  updatePassword as backendUpdatePassword,
  updateProfile as backendUpdateProfile,
  type SignUpResult,
} from '../lib/backend'
import { useTheme } from './ThemeContext'
import { useI18n } from './I18nContext'

interface AuthContextValue {
  profile: Profile | null
  loading: boolean
  mode: 'supabase' | 'local'
  isDemo: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (name: string, email: string, password: string) => Promise<SignUpResult>
  signInDemo: () => Promise<void>
  signOut: () => Promise<void>
  requestPasswordReset: (email: string) => Promise<{ exists: boolean }>
  resetPassword: (email: string, code: string, password: string) => Promise<void>
  updatePassword: (current: string, next: string) => Promise<void>
  saveRecoveredPassword: (password: string) => Promise<void>
  updateProfile: (patch: ProfilePatch) => Promise<Profile>
  deleteAccount: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const { setPref } = useTheme()
  const { setLanguage } = useI18n()

  useEffect(() => {
    let active = true
    getSessionProfile()
      .then((p) => {
        if (active) setProfile(p)
      })
      .catch(() => {
        if (active) setProfile(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!isSupabaseMode) return
    const unsubscribe = onAuthStateChange((next) => {
      setProfile((prev) => {
        if (!next) return null
        return next
      })
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    if (!profile) return
    setPref(profile.theme)
    setLanguage(profile.language)
    // Only sync when the account changes or preferences are saved server-side.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id, profile?.theme, profile?.language])

  const signIn = useCallback(async (email: string, password: string) => {
    const p = await backendSignIn(email, password)
    setProfile(p)
  }, [])

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    const result = await backendSignUp(name, email, password)
    if (result.profile) setProfile(result.profile)
    return result
  }, [])

  const signInDemo = useCallback(async () => {
    const p = await backendSignInDemo()
    setProfile(p)
  }, [])

  const signOut = useCallback(async () => {
    await backendSignOut()
    setProfile(null)
  }, [])

  const requestPasswordReset = useCallback(async (email: string) => {
    return backendRequestPasswordReset(email)
  }, [])

  const resetPassword = useCallback(async (email: string, code: string, password: string) => {
    await backendResetPassword(email, code, password)
  }, [])

  const updatePassword = useCallback(async (current: string, next: string) => {
    await backendUpdatePassword(current, next)
  }, [])

  const saveRecoveredPassword = useCallback(async (password: string) => {
    await setRecoveredPassword(password)
  }, [])

  const updateProfile = useCallback(
    async (patch: ProfilePatch) => {
      if (!profile) throw new Error('Not authenticated')
      const updated = await backendUpdateProfile(profile, patch)
      setProfile(updated)
      return updated
    },
    [profile],
  )

  const deleteAccount = useCallback(async () => {
    if (!profile) throw new Error('Not authenticated')
    await backendDeleteAccount(profile)
    setProfile(null)
  }, [profile])

  const refreshProfile = useCallback(async () => {
    const p = await getSessionProfile()
    setProfile(p)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      profile,
      loading,
      mode: isSupabaseMode ? 'supabase' : 'local',
      isDemo: isDemoProfile(profile),
      signIn,
      signUp,
      signInDemo,
      signOut,
      requestPasswordReset,
      resetPassword,
      updatePassword,
      saveRecoveredPassword,
      updateProfile,
      deleteAccount,
      refreshProfile,
    }),
    [
      profile,
      loading,
      signIn,
      signUp,
      signInDemo,
      signOut,
      requestPasswordReset,
      resetPassword,
      updatePassword,
      saveRecoveredPassword,
      updateProfile,
      deleteAccount,
      refreshProfile,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
