import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const OPERATIONAL_TABLES = [
  'parties',
  'materials',
  'trucks',
  'trips',
  'payments',
  'truck_statements',
  'truck_statement_rows',
  'truck_statement_custodies',
] as const

const OPTIONAL_BACKUP_TABLES = [
  'crusher_statements',
  'crusher_statement_rows',
] as const

const VALID_SCOPES = new Set(['trips', 'payments', 'truck_statements', 'transactions'])

function normalizeArabic(value: string): string {
  return value.trim().replace(/\s+/g, ' ').replace(/[أإآ]/g, 'ا')
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  })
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
      return jsonResponse({ error: 'إدارة قاعدة البيانات متاحة لمدير النظام فقط.' }, 403)
    }

    let body: Record<string, unknown>
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      return jsonResponse({ error: 'صيغة البيانات المرسلة غير صحيحة.' }, 400)
    }

    const action = typeof body.action === 'string' ? body.action.trim() : ''

    if (action === 'stats') {
      const { data: stats, error: statsErr } = await supabaseAdmin.rpc('admin_db_stats')
      if (statsErr) {
        return jsonResponse({ error: statsErr.message || 'تعذر قراءة إحصائيات قاعدة البيانات.' }, 500)
      }
      return jsonResponse({ stats }, 200)
    }

    if (action === 'export_backup') {
      const exportTables = [...OPERATIONAL_TABLES, ...OPTIONAL_BACKUP_TABLES]
      const results = await Promise.all([
        ...exportTables.map((t) =>
          supabaseAdmin.from(t).select('*').order('id', { ascending: true }),
        ),
        supabaseAdmin.from('company_settings').select('*').order('id', { ascending: true }),
      ])

      const firstErr = results.find((r) => r.error)?.error
      if (firstErr) {
        return jsonResponse({ error: firstErr.message || 'تعذر تصدير بيانات الجداول.' }, 500)
      }

      const tables: Record<string, unknown[]> = {}
      const counts: Record<string, number> = {}
      exportTables.forEach((t, idx) => {
        const rows = results[idx].data ?? []
        tables[t] = rows
        counts[t] = rows.length
      })
      const companyRows = results[exportTables.length].data ?? []
      tables.company_settings = companyRows
      counts.company_settings = companyRows.length

      return jsonResponse(
        {
          backup: {
            schemaVersion: 1,
            app: 'albadr-system',
            exportedAt: new Date().toISOString(),
            counts,
            tables,
          },
        },
        200,
      )
    }

    if (action === 'restore_backup') {
      const confirmText = typeof body.confirmText === 'string' ? body.confirmText : ''
      if (normalizeArabic(confirmText) !== normalizeArabic('استعادة')) {
        return jsonResponse({ error: 'يرجى كتابة كلمة "استعادة" للتأكيد.' }, 400)
      }

      const backup = body.backup as Record<string, unknown> | undefined
      if (!backup || typeof backup !== 'object') {
        return jsonResponse({ error: 'ملف النسخة الاحتياطية غير صالح.' }, 400)
      }
      if (backup.schemaVersion !== 1 || backup.app !== 'albadr-system') {
        return jsonResponse({ error: 'هذا الملف ليس نسخة احتياطية متوافقة مع نظام البدر.' }, 400)
      }
      const tables = backup.tables as Record<string, unknown> | undefined
      if (!tables || typeof tables !== 'object') {
        return jsonResponse({ error: 'بيانات الجداول غير موجودة داخل الملف.' }, 400)
      }
      for (const tbl of OPERATIONAL_TABLES) {
        if (!Array.isArray(tables[tbl])) {
          return jsonResponse({ error: `الجدول (${tbl}) مفقود أو تالف داخل ملف النسخة الاحتياطية.` }, 400)
        }
      }
      for (const tbl of OPTIONAL_BACKUP_TABLES) {
        if (tbl in tables && !Array.isArray(tables[tbl])) {
          return jsonResponse({ error: `الجدول (${tbl}) تالف داخل ملف النسخة الاحتياطية.` }, 400)
        }
      }

      const { data: restored, error: restoreErr } = await supabaseAdmin.rpc('admin_restore_backup', {
        payload: tables,
      })
      if (restoreErr) {
        return jsonResponse(
          { error: restoreErr.message || 'فشلت عملية الاستعادة، تم التراجع تلقائياً دون تغيير البيانات.' },
          400,
        )
      }
      return jsonResponse({ restored }, 200)
    }

    if (action === 'cleanup') {
      const scope = typeof body.scope === 'string' ? body.scope.trim() : ''
      const confirmText = typeof body.confirmText === 'string' ? body.confirmText : ''
      const resetOpeningBalances = Boolean(body.resetOpeningBalances)

      if (!VALID_SCOPES.has(scope)) {
        return jsonResponse({ error: 'نطاق التنظيف غير صالح.' }, 400)
      }
      if (normalizeArabic(confirmText) !== normalizeArabic('تأكيد الحذف')) {
        return jsonResponse({ error: 'يرجى كتابة عبارة "تأكيد الحذف" للمتابعة.' }, 400)
      }

      const { data: result, error: cleanupErr } = await supabaseAdmin.rpc('admin_cleanup_data', {
        scope,
        reset_opening_balances: resetOpeningBalances,
      })
      if (cleanupErr) {
        return jsonResponse({ error: cleanupErr.message || 'تعذر تنفيذ عملية التنظيف.' }, 400)
      }
      return jsonResponse({ result }, 200)
    }

    return jsonResponse({ error: 'عملية غير معروفة.' }, 400)
  } catch (e) {
    const message = e instanceof Error ? e.message : 'حدث خطأ غير متوقع في الخادم.'
    return jsonResponse({ error: message }, 500)
  }
})
