import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { UserProfile } from '../types'

interface AuthContextValue {
  user: User | null
  profile: UserProfile | null
  loading: boolean
  signIn: (username: string, password: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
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

  const loadProfile = useCallback(async (u: User | null) => {
    if (!u) {
      setProfile(null)
      return
    }
    const { data, error } = await supabase
      .from('profiles')
      .select('user_id, username, full_name, email, role, is_active')
      .eq('user_id', u.id)
      .maybeSingle()

    if (error || !data) {
      setProfile(null)
      return
    }
    setProfile(mapProfile(data))
  }, [])

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!active) return
      const currentUser = session?.user ?? null
      setUser(currentUser)
      await loadProfile(currentUser)
      if (active) setLoading(false)
    })

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null
      setUser(nextUser)
      loadProfile(nextUser).finally(() => {
        if (active) setLoading(false)
      })
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [loadProfile])

  const signIn = async (username: string, password: string): Promise<{ error: string | null }> => {
    const email = resolveAuthEmail(username)
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })
    if (error) {
      if (error.message.toLowerCase().includes('invalid login credentials')) {
        return { error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' }
      }
      return { error: `تعذر تسجيل الدخول: ${error.message}` }
    }
    setUser(data.user)
    await loadProfile(data.user)
    return { error: null }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
    setUser(null)
    setProfile(null)
  }

  return (
    <AuthContext.Provider value={{ user, profile, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
