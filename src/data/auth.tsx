import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { UserProfile } from '../types'

interface AuthContextValue {
  user: User | null
  profile: UserProfile | null
  loading: boolean
  signIn: (username: string, password: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function resolveAuthEmail(identifier: string): string {
  const normalized = identifier.trim().toLowerCase()
  if (normalized === 'admin') return 'm.mahfouz1024@gmail.com'
  if (normalized.includes('@')) return normalized
  return `${normalized}@albadr-eg.com`
}

function mapProfile(row: {
  user_id: string
  username: string | null
  full_name: string
  email: string
  role: string
  is_active: boolean
}): UserProfile {
  return {
    userId: row.user_id,
    username: row.username ?? undefined,
    fullName: row.full_name,
    email: row.email,
    role: (row.role === 'admin' || row.role === 'viewer' ? row.role : 'accountant') as UserProfile['role'],
    isActive: row.is_active,
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const mountedRef = useRef(true)
  const syncIdRef = useRef(0)
  const inFlightRef = useRef<{ id: number; userId: string; promise: Promise<UserProfile | null> } | null>(null)

  const fetchProfile = useCallback(async (u: User | null): Promise<UserProfile | null> => {
    if (!u) return null
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('user_id, username, full_name, email, role, is_active')
        .eq('user_id', u.id)
        .maybeSingle()

      if (error || !data) return null
      return mapProfile(data)
    } catch {
      return null
    }
  }, [])

  const syncAuth = useCallback(
    async (nextUser: User | null): Promise<UserProfile | null> => {
      if (!nextUser) {
        syncIdRef.current += 1
        inFlightRef.current = null
        if (mountedRef.current) {
          setUser(null)
          setProfile(null)
          setLoading(false)
        }
        return null
      }

      if (inFlightRef.current?.userId === nextUser.id) {
        return inFlightRef.current.promise
      }

      const id = ++syncIdRef.current
      const promise = (async (): Promise<UserProfile | null> => {
        try {
          const nextProfile = await fetchProfile(nextUser)
          if (!mountedRef.current || id !== syncIdRef.current) return nextProfile
          if (nextProfile && !nextProfile.isActive) {
            await supabase.auth.signOut()
            if (mountedRef.current) {
              setUser(null)
              setProfile(null)
              setLoading(false)
            }
            return nextProfile
          }
          setUser(nextUser)
          if (nextProfile) {
            setProfile(nextProfile)
          }
          setLoading(false)
          return nextProfile
        } finally {
          if (inFlightRef.current?.id === id) {
            inFlightRef.current = null
          }
        }
      })()

      inFlightRef.current = { id, userId: nextUser.id, promise }
      return promise
    },
    [fetchProfile],
  )

  useEffect(() => {
    mountedRef.current = true

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (mountedRef.current) {
        void syncAuth(session?.user ?? null)
      }
    })

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return
      const nextUser = session?.user ?? null
      if (!nextUser) {
        void syncAuth(null)
        return
      }
      setTimeout(() => {
        if (mountedRef.current) {
          void syncAuth(nextUser)
        }
      }, 0)
    })

    return () => {
      mountedRef.current = false
      inFlightRef.current = null
      sub.subscription.unsubscribe()
    }
  }, [syncAuth])

  const signIn = async (username: string, password: string): Promise<{ error: string | null }> => {
    const email = resolveAuthEmail(username)
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })
    if (error) {
      const msg = error.message.toLowerCase()
      if (msg.includes('banned')) {
        return { error: 'هذا الحساب موقوف. تواصل مع مدير النظام لإعادة تفعيله.' }
      }
      if (msg.includes('invalid login credentials')) {
        return { error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' }
      }
      return { error: `تعذر تسجيل الدخول: ${error.message}` }
    }
    const loadedProfile = await syncAuth(data.user)
    if (loadedProfile && !loadedProfile.isActive) {
      return { error: 'هذا الحساب غير مفعّل داخل قائمة المستخدمين المصرح لهم.' }
    }
    return { error: null }
  }

  const refreshProfile = useCallback(async () => {
    if (!user) return
    const nextProfile = await fetchProfile(user)
    if (!mountedRef.current || !nextProfile) return
    if (!nextProfile.isActive) {
      await supabase.auth.signOut()
      setUser(null)
      setProfile(null)
      return
    }
    setProfile(nextProfile)
  }, [user, fetchProfile])

  const signOut = async () => {
    await supabase.auth.signOut()
    await syncAuth(null)
  }

  return (
    <AuthContext.Provider value={{ user, profile, loading, signIn, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
