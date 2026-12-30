import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

type UserRole = 'admin' | 'accountant' | 'viewer'

const USERNAME_RE = /^[a-z0-9._-]{3,30}$/
const VALID_ROLES = new Set<UserRole>(['admin', 'accountant', 'viewer'])
const INTERNAL_EMAIL_DOMAIN = '@albadr-eg.com'
const BAN_DURATION = '876000h'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  })
}

function mapProfileRow(row: {
  user_id: string
  username: string | null
  full_name: string
  email: string
  role: string
  is_active: boolean
}) {
  return {
    userId: row.user_id,
    username: row.username ?? undefined,
    fullName: row.full_name,
    email: row.email,
    role: (VALID_ROLES.has(row.role as UserRole) ? row.role : 'accountant') as UserRole,
    isActive: Boolean(row.is_active),
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'طريقة الطلب غير مدعومة.' }, 405)
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: 'إعدادات الخادم غير مكتملة.' }, 500)
    }

    const authHeader = req.headers.get('Authorization') ?? ''
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
    if (!token) {
      return jsonResponse({ error: 'جلسة الدخول غير صالحة، أعد تسجيل الدخول.' }, 401)
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })

    const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token)
    if (userErr || !userData?.user) {
      return jsonResponse({ error: 'جلسة الدخول غير صالحة، أعد تسجيل الدخول.' }, 401)
    }

    const caller = userData.user
    const { data: callerProfile, error: callerProfileErr } = await supabaseAdmin
      .from('profiles')
      .select('role, is_active')
      .eq('user_id', caller.id)
      .maybeSingle()

    if (
      callerProfileErr ||
      !callerProfile ||
      !callerProfile.is_active ||
      callerProfile.role !== 'admin'
    ) {
      return jsonResponse({ error: 'هذه العملية متاحة لمدير النظام فقط.' }, 403)
    }

    let body: Record<string, unknown>
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      return jsonResponse({ error: 'صيغة البيانات المرسلة غير صحيحة.' }, 400)
    }

    const action = typeof body.action === 'string' ? body.action.trim() : ''

    if (action === 'create') {
      const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : ''
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      const role = typeof body.role === 'string' ? (body.role.trim() as UserRole) : ('' as UserRole)
      const isActive = typeof body.isActive === 'boolean' ? body.isActive : true

      if (!USERNAME_RE.test(username)) {
        return jsonResponse(
          { error: 'اسم المستخدم يجب أن يتكون من 3 إلى 30 حرفاً إنجليزياً صغيراً أو أرقاماً أو (._-).' },
          400,
        )
      }
      if (fullName.length < 2) {
        return jsonResponse({ error: 'الاسم الكامل يجب ألا يقل عن حرفين.' }, 400)
      }
      if (password.length < 6) {
        return jsonResponse({ error: 'كلمة المرور يجب ألا تقل عن 6 أحرف أو أرقام.' }, 400)
      }
      if (!VALID_ROLES.has(role)) {
        return jsonResponse({ error: 'الصلاحية المختارة غير صالحة.' }, 400)
      }

      const { data: existingUsername, error: checkErr } = await supabaseAdmin
        .from('profiles')
        .select('user_id')
        .eq('username', username)
        .maybeSingle()

      if (checkErr) {
        return jsonResponse({ error: 'تعذر التحقق من اسم المستخدم.' }, 500)
      }
      if (existingUsername) {
        return jsonResponse({ error: 'اسم المستخدم مسجل بالفعل، اختر اسماً آخر.' }, 409)
      }

      const email = `${username}${INTERNAL_EMAIL_DOMAIN}`
      const { data: created, error: createAuthErr } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          username,
        },
      })

      if (createAuthErr || !created?.user) {
        const msg = createAuthErr?.message?.toLowerCase() ?? ''
        if (msg.includes('already') || msg.includes('registered') || msg.includes('exists')) {
          return jsonResponse({ error: 'اسم المستخدم أو البريد الإلكتروني مسجل بالفعل.' }, 409)
        }
        return jsonResponse({ error: createAuthErr?.message || 'تعذر إنشاء حساب المستخدم.' }, 400)
      }

      if (!isActive) {
        await supabaseAdmin.auth.admin.updateUserById(created.user.id, {
          ban_duration: BAN_DURATION,
        })
      }

      const { data: insertedProfile, error: insertProfileErr } = await supabaseAdmin
        .from('profiles')
        .insert({
          user_id: created.user.id,
          username,
          full_name: fullName,
          email,
          role,
          is_active: isActive,
        })
        .select('user_id, username, full_name, email, role, is_active')
        .single()

      if (insertProfileErr || !insertedProfile) {
        await supabaseAdmin.auth.admin.deleteUser(created.user.id)
        if (insertProfileErr?.code === '23505') {
          return jsonResponse({ error: 'اسم المستخدم مسجل بالفعل، اختر اسماً آخر.' }, 409)
        }
        return jsonResponse({ error: insertProfileErr?.message || 'تعذر حفظ بيانات المستخدم.' }, 400)
      }

      return jsonResponse({ user: mapProfileRow(insertedProfile) }, 200)
    }

    if (action === 'update') {
      const userId = typeof body.userId === 'string' ? body.userId.trim() : ''
      if (!userId) {
        return jsonResponse({ error: 'معرف المستخدم مطلوب.' }, 400)
      }

      const { data: existing, error: fetchErr } = await supabaseAdmin
        .from('profiles')
        .select('user_id, username, full_name, email, role, is_active')
        .eq('user_id', userId)
        .maybeSingle()

      if (fetchErr) {
        return jsonResponse({ error: 'تعذر قراءة بيانات المستخدم.' }, 500)
      }
      if (!existing) {
        return jsonResponse({ error: 'المستخدم غير موجود.' }, 404)
      }

      const nextFullName =
        typeof body.fullName === 'string' ? body.fullName.trim() : existing.full_name
      const nextUsername =
        typeof body.username === 'string'
          ? body.username.trim().toLowerCase()
          : (existing.username ?? '')
      const nextRole =
        typeof body.role === 'string' ? (body.role.trim() as UserRole) : (existing.role as UserRole)
      const hasIsActive = typeof body.isActive === 'boolean'
      const nextIsActive = hasIsActive ? (body.isActive as boolean) : Boolean(existing.is_active)
      const password = typeof body.password === 'string' ? body.password : ''

      if (nextFullName.length < 2) {
        return jsonResponse({ error: 'الاسم الكامل يجب ألا يقل عن حرفين.' }, 400)
      }
      if (!VALID_ROLES.has(nextRole)) {
        return jsonResponse({ error: 'الصلاحية المختارة غير صالحة.' }, 400)
      }
      if (password.length > 0 && password.length < 6) {
        return jsonResponse({ error: 'كلمة المرور يجب ألا تقل عن 6 أحرف أو أرقام.' }, 400)
      }
      if (userId === caller.id && !nextIsActive) {
        return jsonResponse({ error: 'لا يمكنك إيقاف حسابك الحالي.' }, 400)
      }
      if (userId === caller.id && nextRole !== 'admin') {
        return jsonResponse({ error: 'لا يمكنك تخفيض صلاحية حسابك الحالي.' }, 400)
      }
      if (existing.username === 'admin' && nextUsername !== 'admin') {
        return jsonResponse({ error: 'لا يمكن تغيير اسم المستخدم لحساب المدير الرئيسي (admin).' }, 400)
      }

      if (existing.role === 'admin' && existing.is_active && (nextRole !== 'admin' || !nextIsActive)) {
        const { count, error: countErr } = await supabaseAdmin
          .from('profiles')
          .select('user_id', { count: 'exact', head: true })
          .eq('role', 'admin')
          .eq('is_active', true)

        if (countErr) {
          return jsonResponse({ error: 'تعذر التحقق من عدد مديري النظام.' }, 500)
        }
        if ((count ?? 0) <= 1) {
          return jsonResponse({ error: 'يجب أن يظل هناك مدير نظام نشط واحد على الأقل.' }, 400)
        }
      }

      let nextEmail = existing.email
      const usernameChanged = nextUsername !== (existing.username ?? '')
      if (usernameChanged) {
        if (!USERNAME_RE.test(nextUsername)) {
          return jsonResponse(
            { error: 'اسم المستخدم يجب أن يتكون من 3 إلى 30 حرفاً إنجليزياً صغيراً أو أرقاماً أو (._-).' },
            400,
          )
        }
        const { data: dupUser, error: dupErr } = await supabaseAdmin
          .from('profiles')
          .select('user_id')
          .eq('username', nextUsername)
          .neq('user_id', userId)
          .maybeSingle()

        if (dupErr) {
          return jsonResponse({ error: 'تعذر التحقق من اسم المستخدم.' }, 500)
        }
        if (dupUser) {
          return jsonResponse({ error: 'اسم المستخدم مسجل بالفعل، اختر اسماً آخر.' }, 409)
        }

        if (existing.email.endsWith(INTERNAL_EMAIL_DOMAIN)) {
          nextEmail = `${nextUsername}${INTERNAL_EMAIL_DOMAIN}`
        }
      }

      const authPayload: Record<string, unknown> = {
        user_metadata: {
          full_name: nextFullName,
          username: nextUsername || undefined,
        },
      }
      if (nextEmail !== existing.email) {
        authPayload.email = nextEmail
        authPayload.email_confirm = true
      }
      if (password.length > 0) {
        authPayload.password = password
      }
      if (hasIsActive) {
        authPayload.ban_duration = nextIsActive ? 'none' : BAN_DURATION
      }

      const { error: authUpdateErr } = await supabaseAdmin.auth.admin.updateUserById(
        userId,
        authPayload,
      )
      if (authUpdateErr) {
        return jsonResponse({ error: authUpdateErr.message || 'تعذر تحديث بيانات الدخول.' }, 400)
      }

      const { data: updatedProfile, error: updateProfileErr } = await supabaseAdmin
        .from('profiles')
        .update({
          username: nextUsername || existing.username,
          full_name: nextFullName,
          email: nextEmail,
          role: nextRole,
          is_active: nextIsActive,
        })
        .eq('user_id', userId)
        .select('user_id, username, full_name, email, role, is_active')
        .single()

      if (updateProfileErr || !updatedProfile) {
        return jsonResponse({ error: updateProfileErr?.message || 'تعذر تحديث ملف المستخدم.' }, 400)
      }

      return jsonResponse({ user: mapProfileRow(updatedProfile) }, 200)
    }

    if (action === 'delete') {
      const userId = typeof body.userId === 'string' ? body.userId.trim() : ''
      if (!userId) {
        return jsonResponse({ error: 'معرف المستخدم مطلوب.' }, 400)
      }
      if (userId === caller.id) {
        return jsonResponse({ error: 'لا يمكنك حذف حسابك الحالي.' }, 400)
      }

      const { data: existing, error: fetchErr } = await supabaseAdmin
        .from('profiles')
        .select('user_id, username, role, is_active')
        .eq('user_id', userId)
        .maybeSingle()

      if (fetchErr) {
        return jsonResponse({ error: 'تعذر قراءة بيانات المستخدم.' }, 500)
      }
      if (!existing) {
        return jsonResponse({ error: 'المستخدم غير موجود.' }, 404)
      }
      if (existing.username === 'admin') {
        return jsonResponse({ error: 'لا يمكن حذف حساب المدير الرئيسي (admin).' }, 400)
      }

      if (existing.role === 'admin' && existing.is_active) {
        const { count, error: countErr } = await supabaseAdmin
          .from('profiles')
          .select('user_id', { count: 'exact', head: true })
          .eq('role', 'admin')
          .eq('is_active', true)

        if (countErr) {
          return jsonResponse({ error: 'تعذر التحقق من عدد مديري النظام.' }, 500)
        }
        if ((count ?? 0) <= 1) {
          return jsonResponse({ error: 'يجب أن يظل هناك مدير نظام نشط واحد على الأقل.' }, 400)
        }
      }

      const { error: deleteErr } = await supabaseAdmin.auth.admin.deleteUser(userId)
      if (deleteErr) {
        return jsonResponse({ error: deleteErr.message || 'تعذر حذف المستخدم.' }, 400)
      }

      return jsonResponse({ deletedUserId: userId }, 200)
    }

    return jsonResponse({ error: 'عملية غير معروفة.' }, 400)
  } catch (e) {
    const message = e instanceof Error ? e.message : 'حدث خطأ غير متوقع في الخادم.'
    return jsonResponse({ error: message }, 500)
  }
})
